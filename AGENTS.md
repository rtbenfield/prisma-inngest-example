# Agent Rules

- Prefer official Prisma SDK packages over hand-rolled clients for platform APIs (e.g. `@prisma/management-api-sdk` for the Management API). Only fall back to bare `fetch` when no maintained SDK covers the surface.
