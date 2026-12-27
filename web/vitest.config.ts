import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": import.meta.dirname, "server-only": `${import.meta.dirname}/tests/empty.ts` } },
  test: { environment: "jsdom", globals: true, setupFiles: "tests/setup.ts" },
});
