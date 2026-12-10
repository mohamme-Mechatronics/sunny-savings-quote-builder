// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { VitePWA } from "vite-plugin-pwa";
import offlineAssets from "./src/data/offline-assets.json";

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    plugins: [
      VitePWA({
        strategies: "generateSW",
        registerType: "autoUpdate",
        injectRegister: null,
        filename: "sw.js",
        outDir: "dist/client",
        manifest: false,
        devOptions: { enabled: false },
        workbox: {
          navigateFallback: null,
          additionalManifestEntries: offlineAssets.map((url) => ({ url, revision: null })),
          cleanupOutdatedCaches: true,
          globPatterns: ["**/*.{js,css,woff2,png,jpg,webp,ico,svg,webmanifest}"],
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
          runtimeCaching: [
            {
              urlPattern: ({ request, url }) => request.mode === "navigate" && !url.pathname.startsWith("/~oauth"),
              handler: "NetworkFirst",
              options: {
                networkTimeoutSeconds: 3,
                plugins: [{
                  // An error page from the host (site unpublished or down) must never replace the saved app.
                  fetchDidSucceed: async ({ response }) => {
                    if (response.status >= 400) throw new Error("host answered " + response.status);
                    return response;
                  },
                  handlerDidError: async () => (await caches.match("/", { ignoreSearch: true })) ?? undefined,
                }],
              },
            },
            {
              urlPattern: ({ url }) => url.origin === self.location.origin && (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/files/")),
              handler: "CacheFirst",
              options: { cacheName: "rafal-assets" },
            },
          ],
        },
      }),
    ],
  },
});
