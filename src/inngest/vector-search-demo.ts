import { retentionWindow } from "../env";
import { dataset, resolveQuery } from "../lib/dataset";
import {
  createConnection,
  createDatabase,
  deleteDatabase,
  findDatabaseByName,
  waitUntilReady,
} from "../lib/prisma-management";
import { searchSimilar, seedDocuments, setupSchema } from "../lib/vector-store";
import { inngest, VECTOR_SEARCH_EVENT, type VectorSearchRequested } from "./client";

/**
 * The durable workflow: provision an ephemeral Prisma Postgres database, run a
 * pgvector similarity search against it, keep it alive for inspection, then
 * delete it. Every side-effecting operation is its own step so a failure
 * retries only that step — the provisioned database survives retries of later
 * steps because completed steps are memoized.
 *
 * Note: the ephemeral database's connection string passes through Inngest step
 * state. Acceptable for a demo database that lives minutes; not a pattern for
 * long-lived credentials.
 */
export const vectorSearchDemo = inngest.createFunction(
  { id: "vector-search-demo", triggers: { event: VECTOR_SEARCH_EVENT } },
  async ({ event, step, runId, attempt }) => {
    const data = (event.data ?? {}) as VectorSearchRequested;
    const query = resolveQuery(data.query);

    const db = await step.run("provision-database", async () => {
      const name = `wf-${runId.toLowerCase()}`;
      const database = (await findDatabaseByName(name)) ?? (await createDatabase(name));
      await waitUntilReady(database.id);
      const connectionString = await createConnection(database.id, "workflow");
      return { id: database.id, name, connectionString };
    });

    await step.run("setup-schema", () => setupSchema(db.connectionString, dataset.dimensions));

    const seeded = await step.run("seed-embeddings", () =>
      seedDocuments(db.connectionString, dataset.documents),
    );

    const results = await step.run("similarity-search", async () => {
      if (data.simulateFailure && attempt === 0) {
        throw new Error(
          "Simulated transient failure — watch this step retry while provision-database stays memoized",
        );
      }
      return searchSimilar(db.connectionString, query.embedding, 3);
    });

    await step.sleep("retention-window", retentionWindow());

    await step.run("teardown-database", () => deleteDatabase(db.id));

    return {
      database: { id: db.id, name: db.name, deleted: true },
      seededDocuments: seeded,
      query: { label: query.label, text: query.text },
      results,
    };
  },
);
