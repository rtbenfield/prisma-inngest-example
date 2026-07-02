import { Inngest } from "inngest";

export const inngest = new Inngest({ id: "prisma-compute-pgvector" });

export const VECTOR_SEARCH_EVENT = "demo/vector-search.requested" as const;

export interface VectorSearchRequested {
  /** Label of a precomputed query from the committed dataset. */
  query?: string;
  /** When true, the search step throws on its first attempt to demonstrate step-level retry. */
  simulateFailure?: boolean;
}
