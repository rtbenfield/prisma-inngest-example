import pgvectorRuntime from "@prisma-next/extension-pgvector/runtime";
import postgres from "@prisma-next/postgres/runtime";
import type { Contract } from "./contract.d";
import contractJson from "./contract.json" with { type: "json" };

/**
 * There is no long-lived database in this app — every workflow run provisions
 * its own ephemeral Prisma Postgres instance. So instead of the usual
 * module-level singleton, this module exports a factory: callers construct a
 * client against a run's connection string and close it when their step ends.
 */
export function createDb(connectionString: string) {
  return postgres<Contract>({
    contractJson,
    url: connectionString,
    extensions: [pgvectorRuntime],
  });
}

export type Db = ReturnType<typeof createDb>;
