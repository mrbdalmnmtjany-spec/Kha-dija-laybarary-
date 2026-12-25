import "dotenv/config";
import { connectDB } from "../config/database.js";
import { createMcpExpressApp } from "@modelcontextprotocol/express";
import { NodeStreamableHTTPServerTransport } from "@modelcontextprotocol/node";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import { createLibraryMcpServer } from "./server.js";

async function startHttp() {
  const port = Number(process.env.MCP_PORT || process.env.PORT || 3001);
  const app = createMcpExpressApp({ host: "0.0.0.0" });
  // Render terminates TLS and forwards requests through one trusted proxy hop.
  // Set this before express-rate-limit inspects X-Forwarded-For.
  app.set("trust proxy", 1);
  app.use(cors({ origin: true, methods: ["GET", "POST", "OPTIONS"], allowedHeaders: ["Content-Type", "mcp-session-id", "mcp-protocol-version", "authorization"] }));
  app.use("/mcp", rateLimit({ windowMs: 60_000, limit: 90, standardHeaders: "draft-8", legacyHeaders: false }));

  app.get("/health", (_req, res) => res.json({ status: "ok", service: "khadija-library-mcp" }));
  app.all("/mcp", async (req, res) => {
    const requestStartedAt = performance.now();
    const rpcMethod = typeof req.body?.method === "string" ? req.body.method : "unknown";
    console.info("[MCP_HTTP_IN]", JSON.stringify({
      method: req.method,
      rpcMethod,
      requestId: req.body?.id ?? null,
      contentType: req.headers["content-type"] ?? null
    }));
    res.once("finish", () => {
      console.info("[MCP_HTTP_OUT]", JSON.stringify({
        rpcMethod,
        status: res.statusCode,
        durationMs: Math.round(performance.now() - requestStartedAt)
      }));
    });
    const server = createLibraryMcpServer();
    const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on("close", () => {
      transport.close().catch(() => {});
      server.close().catch(() => {});
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      console.error("MCP request failed:", error.message);
      if (!res.headersSent) res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "Internal server error" }, id: null });
    }
  });

  const httpServer = app.listen(port, "0.0.0.0", () => {
    console.log(`Khadija Library MCP listening on port ${port}`);
  });
  const shutdown = () => httpServer.close(() => process.exit(0));
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

async function main() {
  await connectDB();
  if (process.argv.includes("--stdio")) {
    await createLibraryMcpServer().connect(new StdioServerTransport());
  } else {
    await startHttp();
  }
}

main().catch((error) => {
  console.error("MCP startup failed:", error.message);
  process.exit(1);
});
