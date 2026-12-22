import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// BASE_PATH lets the same build run on GitHub Pages (/piece-tracker/) or Vercel (/).
export default defineConfig({
  base: process.env.BASE_PATH || "/",
  plugins: [react()],
  test: { environment: "node" },
});
