import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { nodePolyfills } from "vite-plugin-node-polyfills";

export default defineConfig({
  plugins: [
    react(),
    nodePolyfills({
      include: ["buffer", "process", "stream", "util", "events", "assert"],
      globals: { Buffer: true, process: true, global: true },
    }),
  ],
  server: {
    proxy: {
      "/api": "http://localhost:3001",
    },
  },
  define: {
    "process.env": {},
  },
  optimizeDeps: {
    include: ["snarkjs", "circomlibjs"],
  },
});
