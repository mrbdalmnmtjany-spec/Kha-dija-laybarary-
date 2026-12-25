import "dotenv/config";
import { connectDB } from "../config/database.js";
import express from "express";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { toNodeHandler } from "@modelcontextprotocol/node";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { createLibraryMcpServer } from "./server.js";

async function startHttp() {
  const port = Number(process.env.MCP_PORT || process.env.PORT || 3001);
  const app = express();

  // Render terminates TLS and forwards requests through one trusted proxy hop.
  app.set("trust proxy", 1);

  // Modern MCP uses Mcp-Method/Mcp-Name/Mcp-Protocol-Version headers.
  // Keep legacy session headers allowed for older clients.
  app.use(cors({
    origin: true,
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Mcp-Method",
      "Mcp-Name",
      "Mcp-Protocol-Version",
      "Mcp-Session-Id",
      "Authorization"
    ],
    exposedHeaders: ["Mcp-Protocol-Version", "Mcp-Session-Id"]
  }));
  app.use(express.json({ limit: "4mb" }));
  app.use("/mcp", rateLimit({
    windowMs: 60_000,
    limit: 90,
    standardHeaders: "draft-8",
    legacyHeaders: false
  }));

  app.get("/health", (_req, res) => {
    res.json({ status: "ok", service: "khadija-library-mcp" });
  });

  // One handler supports both MCP 2026-07-28 (modern) and 2025-era clients.
  // This replaces the legacy-only StreamableHTTPServerTransport wiring.
  const mcpHandler = createMcpHandler(({ era }) => {
    console.info("[MCP_SERVER_CREATE]", JSON.stringify({ era }));
    return createLibraryMcpServer();
  }, {
    legacy: "stateless",
    responseMode: "json",
    onerror: (error) => {
      console.error("[MCP_HANDLER_ERROR]", error?.message || String(error));
    }
  });
  const nodeMcpHandler = toNodeHandler(mcpHandler, {
    onerror: (error) => {
      console.error("[MCP_NODE_ADAPTER_ERROR]", error?.message || String(error));
    }
  });

  app.all("/mcp", async (req, res) => {
    const requestStartedAt = performance.now();
    const rpcMethod = typeof req.body?.method === "string" ? req.body.method : "unknown";
    console.info("[MCP_HTTP_IN]", JSON.stringify({
      method: req.method,
      rpcMethod,
      requestId: req.body?.id ?? null,
      protocolVersion: req.headers["mcp-protocol-version"] ?? req.body?.params?.protocolVersion ?? req.body?.params?._meta?.["io.modelcontextprotocol/protocolVersion"] ?? null,
      initializeCapabilityKeys: Object.keys(req.body?.params?.capabilities ?? {}),
      discoverMetaKeys: Object.keys(req.body?.params?._meta ?? {}),
      hasMcpMethodHeader: Boolean(req.headers["mcp-method"]),
      hasMcpNameHeader: Boolean(req.headers["mcp-name"])
    }));
    res.once("finish", () => {
      console.info("[MCP_HTTP_OUT]", JSON.stringify({
        rpcMethod,
        status: res.statusCode,
        durationMs: Math.round(performance.now() - requestStartedAt)
      }));
    });

    try {
      await nodeMcpHandler(req, res, req.body);
    } catch (error) {
      console.error("[MCP_HTTP_FAILURE]", error?.message || String(error));
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: "2.0",
          error: { code: -32603, message: "Internal server error" },
          id: req.body?.id ?? null
        });
      }
    }
  });

  const httpServer = app.listen(port, "0.0.0.0", () => {
    console.log(`Khadija Library MCP listening on port ${port}`);
  });

  const shutdown = () => {
    httpServer.close(() => {
      mcpHandler.close()
        .catch(() => {})
        .finally(() => process.exit(0));
    });
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

async function main() {
  if (process.argv.includes("--stdio")) {
    await connectDB();
    await createLibraryMcpServer().connect(new StdioServerTransport());
    return;
  }

  // Start the MCP endpoint before MongoDB connects. The static UI resource
  // can be served immediately; data tools await the shared DB connection.
  await startHttp();
  connectDB().catch((error) => {
    console.error("[MCP_DB_STARTUP_FAILED]", error.message);
  });
}

main().catch((error) => {
  console.error("MCP startup failed:", error.message);
  process.exit(1);
});
