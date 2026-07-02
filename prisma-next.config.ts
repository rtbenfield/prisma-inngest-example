import "dotenv/config";
import pgvector from "@prisma-next/extension-pgvector/control";
import { defineConfig } from "@prisma-next/postgres/config";

/**
 * The app has no long-lived database — every workflow run provisions its own
 * ephemeral Prisma Postgres instance, so commands that need a connection take
 * an explicit --db URL (or DATABASE_URL when set for local iteration).
 */
export default defineConfig({
  contract: "./src/prisma/contract.ts",
  db: {
    connection: process.env["DATABASE_URL"],
  },
  extensions: [pgvector],
});
