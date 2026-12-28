import { defineConfig, transformWithEsbuild, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { voskCsp } from "./scripts/vosk-csp.mjs";
import path from "path";
import { prepareIntro } from "./scripts/shyrak-media/prepare-intro.mjs";

prepareIntro(__dirname);

const BUILD_ID = new Date().toISOString().slice(0, 16).replace("T", " ");

/** The PDF worker is copied as a file, so Vite leaves its syntax alone. Safari before 16.4 cannot read one class block
 *  in it, and no PDF would open on an iPhone with iOS 15 or 16.0–16.3. */
const pdfWorker: Plugin = {
  name: "pdf-worker-for-older-safari", apply: "build",
  async generateBundle(_, bundle) {
    for (const file of Object.values(bundle)) if (file.type === "asset" && /pdf\.worker-[^/]*\.js$/.test(file.fileName)) {
      const source = String(file.source), licence = /^\s*\/\*[\s\S]*?\*\//.exec(source)?.[0] ?? "";
      file.source = licence + "\n" + (await transformWithEsbuild(source, "pdf.worker.js", { target: "safari15", format: "esm", minify: true, sourcemap: false })).code;
    }
  },
};

export default defineConfig({
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  plugins: [voskCsp(), react(), pdfWorker],
  resolve: { alias: [
    // Only native distribution builds select StoreKit. The web and the explicit
    // RevenueCat Test Store retain their original purchase implementation.
    ...(process.env.VITE_IOS_STOREKIT_MONTHLY === "1" ? [
      { find: "@/lib/purchases", replacement: path.resolve(__dirname, "src/lib/appleMonthly.ts") },
    ] : []),
    { find: "@", replacement: path.resolve(__dirname, "src") },
  ] },
  build: {
    rollupOptions: {
      output: {
        // Nginx and WKWebView may serve .mjs as octet-stream with nosniff.
        // Keep PDF.js's module exports for its built-in main-thread fallback.
        assetFileNames: asset => asset.names.includes("pdf.worker.min.mjs")
          ? "assets/pdf.worker-s15-[hash].js"
          : "assets/[name]-[hash][extname]",
        manualChunks: {
          firebase: ["firebase/app", "firebase/auth", "firebase/firestore"],
          react: ["react", "react-dom", "wouter"],
        },
      },
    },
  },
});
