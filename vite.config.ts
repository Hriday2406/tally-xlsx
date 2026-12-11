import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    // ExcelJS alone minifies to ~930 kB. It is loaded with import() only when
    // a workpaper is generated, so the page's initial bundle stays ~280 kB.
    chunkSizeWarningLimit: 1000,
  },
});
