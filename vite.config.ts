import {defineConfig} from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        main: "index.html",
        app: "app.html",
        kit: "kit.html",
      },
    },
  },
  test: {
    include: ["tests/**/*.test.{ts,js}"],
  },
});
