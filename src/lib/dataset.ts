import embeddings from "../../data/embeddings.json";

/**
 * Precomputed embedding dataset, generated once by scripts/generate-embeddings.ts
 * and committed — the app never generates embeddings at runtime.
 */

export interface EmbeddedDocument {
  content: string;
  embedding: number[];
}

export interface EmbeddedQuery {
  label: string;
  text: string;
  embedding: number[];
}

export const dataset: {
  model: string;
  dimensions: number;
  defaultQuery: string;
  queries: EmbeddedQuery[];
  documents: EmbeddedDocument[];
} = embeddings;

export const queryLabels = dataset.queries.map((query) => query.label);

/** Resolves a query by label, falling back to the dataset's default; throws on unknown labels. */
export function resolveQuery(label?: string): EmbeddedQuery {
  const wanted = label ?? dataset.defaultQuery;
  const query = dataset.queries.find((candidate) => candidate.label === wanted);
  if (!query) {
    throw new Error(`Unknown query "${wanted}" — available: ${queryLabels.join(", ")}`);
  }
  return query;
}
