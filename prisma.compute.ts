import { defineComputeConfig } from "@prisma/compute-sdk/config";

/**
 * Custom build instead of the built-in hono/bun strategy: the built-in path
 * bundles the entrypoint and ships only traced imports, which drops the
 * migrations/ directory that apply-migrations reads from disk at runtime.
 * The custom artifact is the bundled app plus migrations/ side by side.
 */
export default defineComputeConfig({
  app: {
    framework: "custom",
    httpPort: 8080,
    build: {
      command: "bun run build:compute",
      outputDirectory: "dist",
      entrypoint: "index.js",
    },
  },
});
