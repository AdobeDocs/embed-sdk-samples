import { defineConfig } from "vite";
import mkcert from "vite-plugin-mkcert";

const local = {
  host: "localhost",
  port: 5555,
  strictPort: true,
  proxy: {
    "/api/token": {
      target: "http://127.0.0.1:3000",
      changeOrigin: true,
    },
  },
};

export default defineConfig({
  root: "src",
  envDir: ".", // Relative to the src root.
  plugins: [mkcert()],
  server: local,
  preview: local,
  build: { outDir: "../dist", emptyOutDir: true },
});
