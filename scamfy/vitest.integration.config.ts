import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "node",
    globals: true,
    fileParallelism: false,
    testTimeout: 20000,
    setupFiles: ["./vitest.setup.ts"],
    include: ["lib/prisma.test.ts", "**/*.integration.test.ts"],
    exclude: ["node_modules", "backend", ".next"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./"),
    },
  },
});
