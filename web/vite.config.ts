import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

/** Beside the page, as in Caddyfile. Without the service the app has no button for files. */
const proxy = { "/files": loadEnv("", ".", "FILES").FILES_SERVICE ?? "http://127.0.0.1:8082" };

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The audio thread has no `self`, which the default format reads.
  worker: { format: "es" },
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
  server: { host: "127.0.0.1", port: 5174, strictPort: true, proxy },
  preview: { host: "127.0.0.1", port: 4174, strictPort: true, proxy },
});
