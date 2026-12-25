import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import path from "node:path";

export default defineConfig({
  plugins: [viteSingleFile()],
  build: {
    rollupOptions: {
      input: path.resolve("src/mcp/library-app.html")
    },
    outDir: "dist/mcp",
    emptyOutDir: true,
    assetsInlineLimit: 100000000,
    cssCodeSplit: false
  }
});
