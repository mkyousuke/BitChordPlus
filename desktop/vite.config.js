import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const I18N_JSX_RUNTIME = path.resolve(__dirname, "src/core/jsx-i18n-runtime.js");

function i18nJsxRuntimePlugin() {
  return {
    name: "bitchord-i18n-jsx-runtime",
    enforce: "pre",
    resolveId(source, importer) {
      if (
        (source === "react/jsx-runtime" || source === "react/jsx-dev-runtime") &&
        importer &&
        !importer.includes("node_modules") &&
        path.resolve(importer) !== I18N_JSX_RUNTIME
      ) {
        return I18N_JSX_RUNTIME;
      }
      return null;
    },
  };
}

export default defineConfig({
  plugins: [i18nJsxRuntimePlugin(), react()],
  server: {
    port: 5174,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:5173",
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: false,
    target: "es2022",
    cssMinify: true,
    rollupOptions: {
      output: {
        manualChunks: {
          "react-vendor": ["react", "react-dom"],
          lucide: ["lucide-react"],
          hls: ["hls.js"],
        },
      },
    },
  },
});
