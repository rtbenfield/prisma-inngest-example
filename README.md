# Inngest durable functions on Prisma Compute

An example that combines three things:

- **[Prisma Compute](https://www.prisma.io/compute)** hosts a small [Hono](https://hono.dev) app as a long-lived Bun process.
- **[Inngest](https://www.inngest.com)** drives a durable function inside that app — each step is delivered as a separate HTTP request, so multi-step background work runs on a platform that is otherwise HTTP-only.
- **[Prisma Postgres](https://www.prisma.io/postgres)** provides a **fresh database per workflow execution**, provisioned at the start of the run via the [Management API](https://www.prisma.io/docs/postgres/introduction/management-api) and deleted at the end.

The workload is a [pgvector](https://github.com/pgvector/pgvector) semantic search: the workflow enables the `vector` extension, seeds 20 movie-plot embeddings (precomputed and committed — no embedding API key needed), and returns the top-3 matches for a query by cosine distance.

## The durable function

One run of `vector-search-demo` executes these steps, each an independent, retriable checkpoint:

```mermaid
flowchart LR
    A[provision-database] --> B[setup-schema] --> C[seed-embeddings] --> D[similarity-search] --> E[retention-window<br/>durable sleep] --> F[teardown-database]
```

1. **provision-database** — creates a Prisma Postgres database named after the run ID (looked up by name first, so a retry never leaks a duplicate), waits until `ready`, mints a connection string.
2. **setup-schema** — `CREATE EXTENSION vector` + one table with a `VECTOR(384)` column, via Bun's built-in Postgres client.
3. **seed-embeddings** — inserts the committed dataset.
4. **similarity-search** — `ORDER BY embedding <=> $query LIMIT 3`.
5. **retention-window** — `step.sleep` (default 10 minutes) so you can inspect the live database in [Prisma Console](https://console.prisma.io); no compute is held while sleeping.
6. **teardown-database** — deletes the database.

Because completed steps are memoized by Inngest, a failure in a later step retries **only that step** — the database provisioned in step 1 survives. Trigger a run with `"simulateFailure": true` to watch this happen.

## Prerequisites

- [Bun](https://bun.sh) (the app uses `Bun.sql`, so Node.js won't run it)
- A [Prisma Console](https://console.prisma.io) workspace, with:
  - a **service token** (workspace Settings → Service Tokens)
  - a **project** to hold the ephemeral databases (its ID looks like `proj_…`; the Management API accepts the ID without the `proj_` prefix)
- An [Inngest](https://app.inngest.com) account (free tier is fine) — only needed for the deployed setup; local development uses the Inngest dev server without any keys

## Run locally

```sh
bun install
cp .env.example .env   # fill in PRISMA_SERVICE_TOKEN and PRISMA_PROJECT_ID; keep INNGEST_DEV=1
```

Start the app and the Inngest dev server in two terminals:

```sh
bun run dev
npx inngest-cli@latest dev -u http://localhost:8080/api/inngest
```

Trigger a run:

```sh
curl -X POST http://localhost:8080/demo/run
```

Open <http://localhost:8288/runs> to watch the run. While it sits in `retention-window`, the database (named `wf-<run-id>`) is visible in Prisma Console. Tip: set `RETENTION_WINDOW=1m` in `.env` to shorten the wait while iterating.

Available request options:

```sh
curl -X POST http://localhost:8080/demo/run \
  -H 'Content-Type: application/json' \
  -d '{"query": "heist", "simulateFailure": true}'
```

`GET /` lists the available query labels.

## Deploy to Prisma Compute

```sh
npx @prisma/cli@latest auth login
npx @prisma/cli@latest app deploy --project <your-project-id-or-name>
```

Set production environment variables (values are read from your shell environment; Compute env vars are write-only once saved), then redeploy so they take effect:

```sh
set -a; source .env; set +a
npx @prisma/cli@latest project env add PRISMA_SERVICE_TOKEN --role production
npx @prisma/cli@latest project env add PRISMA_PROJECT_ID --role production
npx @prisma/cli@latest project env add PRISMA_DATABASE_REGION --role production
npx @prisma/cli@latest project env add INNGEST_EVENT_KEY --role production
npx @prisma/cli@latest project env add INNGEST_SIGNING_KEY --role production
npx @prisma/cli@latest app deploy --prod
```

Don't set `INNGEST_DEV` in production — the SDK defaults to cloud mode. `INNGEST_EVENT_KEY` and `INNGEST_SIGNING_KEY` come from the [Inngest dashboard](https://app.inngest.com) (Settings → Keys).

Register the deployed app with Inngest Cloud (or use the dashboard's "Sync new app" button):

```sh
curl -X PUT https://<your-app>.prisma.build/api/inngest
```

Trigger and observe:

```sh
curl -X POST https://<your-app>.prisma.build/demo/run \
  -H 'Content-Type: application/json' -d '{"simulateFailure": true}'
```

The run appears in the Inngest dashboard's Runs view. Re-sync (the `PUT` above) after any deploy that changes function configuration.

## Regenerating the dataset

Embeddings are committed in `data/embeddings.json` (384-dim, `Xenova/all-MiniLM-L6-v2`). To change the corpus or queries, edit `scripts/generate-embeddings.ts` and run:

```sh
bun run generate:embeddings
```

The model (~23 MB) downloads on first run; it is a dev-only dependency and never runs in the deployed app.

## Caveats and extension points

- **Connection string in step state.** The ephemeral database's connection string is returned from the provision step, which means Inngest memoizes it in run state. Acceptable for a demo database that lives minutes; not a pattern for long-lived credentials.
- **Orphaned databases.** If a run exhausts all retries mid-workflow, its database is never deleted. Workflow databases are named `wf-<run-id>`, so orphans are easy to identify and delete in Console. A production version would add an `onFailure` handler that runs the teardown.
- **No vector index.** At 20 rows, pgvector's exact scan is instant and has perfect recall. At scale you'd add an HNSW index (`CREATE INDEX ON documents USING hnsw (embedding vector_cosine_ops)`).
