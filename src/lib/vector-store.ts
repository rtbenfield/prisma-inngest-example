import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import pgvectorControl from "@prisma-next/extension-pgvector/control";
import { createPostgresControlClient } from "@prisma-next/postgres/control";

import contractJson from "../prisma/contract.json" with { type: "json" };
import { createDb, type Db } from "../prisma/db";

/**
 * pgvector workload against an ephemeral database, via Prisma Next. Each
 * function opens and closes its own client because each Inngest step executes
 * as an independent HTTP request.
 */

export interface SearchResult {
  content: string;
  distance: number;
}

/**
 * Repo root when running from source (this file sits in src/lib/); entry-adjacent
 * in the deployed artifact, where the bundler inlines this module into index.js
 * and the build copies migrations/ next to it.
 */
const migrationsDir =
  [new URL("../../migrations", import.meta.url), new URL("./migrations", import.meta.url)]
    .map((url) => fileURLToPath(url))
    .find(existsSync) ?? "migrations";

async function withDb<T>(connectionString: string, run: (db: Db) => Promise<T>): Promise<T> {
  const db = createDb(connectionString);
  try {
    return await run(db);
  } finally {
    await db.close();
  }
}

/**
 * Applies the committed Prisma Next migrations to a freshly provisioned
 * database — the pgvector extension's baseline migration (CREATE EXTENSION
 * vector) plus this app's migration packages — via the programmatic control
 * API (the same graph walk `prisma-next migrate` performs). Resume-safe:
 * an Inngest retry of this step picks up from the last applied migration.
 */
export async function applyMigrations(connectionString: string): Promise<void> {
  const control = createPostgresControlClient({
    connection: connectionString,
    extensionPacks: [pgvectorControl],
  });
  try {
    const result = await control.migrate({ contract: contractJson, migrationsDir });
    if (!result.ok) {
      const { code, summary, why } = result.failure;
      throw new Error(`migrate failed (${code}): ${summary}${why ? ` — ${why}` : ""}`);
    }
  } finally {
    await control.close();
  }
}

export function seedDocuments(
  connectionString: string,
  documents: ReadonlyArray<{ content: string; embedding: readonly number[] }>,
): Promise<number> {
  return withDb(connectionString, async (db) => {
    for (const document of documents) {
      await db.orm.public.Document.create({
        content: document.content,
        embedding: [...document.embedding],
      });
    }
    return documents.length;
  });
}

/** Exact top-k nearest neighbours by cosine distance — no index needed at demo scale. */
export function searchSimilar(
  connectionString: string,
  queryEmbedding: readonly number[],
  k: number,
): Promise<SearchResult[]> {
  return withDb(connectionString, async (db) => {
    const query = [...queryEmbedding];
    const plan = db.sql.public.documents
      .select("content")
      .select("distance", (f, fns) => fns.cosineDistance(f.embedding, query))
      .orderBy((f, fns) => fns.cosineDistance(f.embedding, query), { direction: "asc" })
      .limit(k)
      .build();
    return (await db.runtime().execute(plan)) as SearchResult[];
  });
}
