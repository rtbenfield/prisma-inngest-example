import { vector } from "@prisma-next/extension-pgvector/column-types";
import pgvector from "@prisma-next/extension-pgvector/pack";
import { defineContract } from "@prisma-next/postgres/contract-builder";

/**
 * Data contract for the pgvector workload: one table of documents with a
 * 384-dimension embedding (Xenova/all-MiniLM-L6-v2 — see data/embeddings.json).
 */
export const contract = defineContract(
  { extensionPacks: { pgvector } },
  ({ field, model }) => ({
    models: {
      Document: model("Document", {
        fields: {
          id: field.id.uuidv7String(),
          content: field.text(),
          embedding: field.column(vector(384)),
        },
      }).sql({ table: "documents" }),
    },
  }),
);
