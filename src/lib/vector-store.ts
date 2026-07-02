import { SQL } from "bun";

/**
 * pgvector workload against an ephemeral database, using Bun's built-in
 * Postgres client. Each function opens and closes its own connection because
 * each Inngest step executes as an independent HTTP request.
 */

export interface SearchResult {
  content: string;
  distance: number;
}

async function withDb<T>(connectionString: string, run: (sql: SQL) => Promise<T>): Promise<T> {
  const sql = new SQL(connectionString);
  try {
    return await run(sql);
  } finally {
    await sql.close();
  }
}

export function setupSchema(connectionString: string, dimensions: number): Promise<void> {
  return withDb(connectionString, async (sql) => {
    await sql`CREATE EXTENSION IF NOT EXISTS vector`;
    await sql.unsafe(`
      CREATE TABLE IF NOT EXISTS documents (
        id SERIAL PRIMARY KEY,
        content TEXT NOT NULL,
        embedding VECTOR(${dimensions}) NOT NULL
      )
    `);
  });
}

export function seedDocuments(
  connectionString: string,
  documents: ReadonlyArray<{ content: string; embedding: readonly number[] }>,
): Promise<number> {
  return withDb(connectionString, async (sql) => {
    for (const document of documents) {
      await sql`
        INSERT INTO documents (content, embedding)
        VALUES (${document.content}, ${JSON.stringify(document.embedding)}::vector)
      `;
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
  return withDb(connectionString, async (sql) => {
    const vector = JSON.stringify(queryEmbedding);
    const rows = await sql`
      SELECT content, (embedding <=> ${vector}::vector)::float8 AS distance
      FROM documents
      ORDER BY embedding <=> ${vector}::vector
      LIMIT ${k}
    `;
    return rows as SearchResult[];
  });
}
