import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The audio thread has no `self`, which the default format reads.
  worker: { format: "es" },
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
  server: {
    host: "127.0.0.1",
    port: 5174,
    strictPort: true,
    // The SDK comes from the repository beside this one.
    fs: { allow: [".", "../../blindrtc/web/sdk"] },
  },
  preview: { host: "127.0.0.1", port: 4174, strictPort: true },
});
