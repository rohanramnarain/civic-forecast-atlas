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

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
    // Prerender "/" into dist/client/index.html so the build is also a plain static
    // site — that is what Firebase Hosting (static only) needs to serve this app.
    prerender: { enabled: true, crawlLinks: false, routes: ["/"] },
  },
  // Nitro's prerender pass is what actually writes dist/client/index.html, which turns the
  // build into a plain static site — what Firebase Hosting (static-only) needs to serve this app.
  // The wrapper's `nitro` type doesn't list `prerender`, but it forwards unknown keys to nitro.
  nitro: {
    prerender: { routes: ["/"], crawlLinks: false, failOnError: false },
  } as unknown as never,
});
