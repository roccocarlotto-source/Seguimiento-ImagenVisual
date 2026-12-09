import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname) } },
  test: {
    env: { ...loadEnv("test", process.cwd(), ""), RESEND_API_KEY: "" },
    fileParallelism: false,
    include: ["tests/**/*.test.ts"],
  },
});
