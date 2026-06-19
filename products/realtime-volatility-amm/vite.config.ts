import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5177,
  },
  test: {
    exclude: ["node_modules/**", "dist/**", "tests/e2e/**"],
  },
});
