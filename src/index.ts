import { Hono } from "hono";
import { serve } from "inngest/hono";

import { inngest, VECTOR_SEARCH_EVENT, type VectorSearchRequested } from "./inngest/client";
import { vectorSearchDemo } from "./inngest/vector-search-demo";
import { queryLabels } from "./lib/dataset";

const app = new Hono();

app.get("/", (c) =>
  c.json({
    name: "prisma-inngest-example",
    trigger: "POST /demo/run",
    queries: queryLabels,
    options: { query: "one of the labels above", simulateFailure: "boolean" },
  }),
);

app.on(
  ["GET", "PUT", "POST"],
  "/api/inngest",
  serve({ client: inngest, functions: [vectorSearchDemo] }),
);

app.post("/demo/run", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as VectorSearchRequested;

  if (body.query !== undefined && !queryLabels.includes(body.query)) {
    return c.json({ error: `Unknown query "${body.query}"`, available: queryLabels }, 400);
  }

  const { ids } = await inngest.send({
    name: VECTOR_SEARCH_EVENT,
    data: { query: body.query, simulateFailure: body.simulateFailure === true },
  });

  return c.json({
    eventId: ids[0],
    observe:
      process.env.INNGEST_DEV === "1"
        ? "http://localhost:8288/runs"
        : "https://app.inngest.com — Runs view for app prisma-compute-pgvector",
  });
});

export default {
  port: Number(process.env.PORT ?? 8080),
  fetch: app.fetch,
};
