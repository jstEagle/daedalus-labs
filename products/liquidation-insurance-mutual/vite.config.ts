/// <reference types="vitest" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5178,
  },
  test: {
    exclude: ["node_modules/**", "tests/e2e/**"],
  },
});
