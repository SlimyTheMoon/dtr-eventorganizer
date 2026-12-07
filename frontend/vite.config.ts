import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Built into app/web/static, which FastAPI serves. `npm run dev` proxies the API to uvicorn on :8000.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { outDir: "../app/web/static", emptyOutDir: true, assetsInlineLimit: 0 },
  server: {
    proxy: { "/api": "http://localhost:8000", "/auth": "http://localhost:8000", "/media": "http://localhost:8000" },
  },
});
