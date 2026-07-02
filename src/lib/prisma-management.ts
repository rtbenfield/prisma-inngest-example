import { createManagementApiClient } from "@prisma/management-api-sdk";

import { databaseRegion, requireEnv } from "../env";

/**
 * Prisma Postgres Management API access via the official typed SDK.
 *
 * Connection-string secrets are only returned when a connection is created or
 * rotated — never on GET — so callers must persist the string from
 * `createConnection` (the durable function memoizes it in step state).
 */

export interface ProvisionedDatabase {
  id: string;
  name: string;
  status: "provisioning" | "ready" | "failure" | "recovering";
}

function client() {
  return createManagementApiClient({ token: requireEnv("PRISMA_SERVICE_TOKEN") });
}

function unwrap<T>(result: { data?: T; error?: unknown }, operation: string): T {
  if (result.error || result.data === undefined) {
    throw new Error(`Management API ${operation} failed: ${JSON.stringify(result.error)}`);
  }
  return result.data;
}

/** Look up a database by name so a retried provision step reuses it instead of leaking a duplicate. */
export async function findDatabaseByName(name: string): Promise<ProvisionedDatabase | undefined> {
  const result = await client().GET("/v1/databases", {
    params: { query: { projectId: requireEnv("PRISMA_PROJECT_ID") } },
  });
  const { data } = unwrap(result, "list databases");
  return data.find((database) => database.name === name);
}

export async function createDatabase(name: string): Promise<ProvisionedDatabase> {
  const result = await client().POST("/v1/databases", {
    body: {
      projectId: requireEnv("PRISMA_PROJECT_ID"),
      region: databaseRegion(),
      name,
      isDefault: false,
    },
  });
  return unwrap(result, "create database").data;
}

export async function waitUntilReady(databaseId: string, timeoutMs = 30_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const result = await client().GET("/v1/databases/{databaseId}", {
      params: { path: { databaseId } },
    });
    const { data } = unwrap(result, "get database");
    if (data.status === "ready") return;
    if (data.status === "failure") {
      throw new Error(`Database ${databaseId} entered status "failure" while provisioning`);
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Database ${databaseId} not ready within ${timeoutMs}ms`);
}

/** Mints fresh credentials; the direct endpoint supports DDL and is what the workload uses. */
export async function createConnection(databaseId: string, name: string): Promise<string> {
  const result = await client().POST("/v1/databases/{databaseId}/connections", {
    params: { path: { databaseId } },
    body: { name },
  });
  const { data } = unwrap(result, "create connection");
  const connectionString =
    data.endpoints.direct?.connectionString ?? data.endpoints.pooled?.connectionString;
  if (!connectionString) {
    throw new Error(`Connection created for database ${databaseId} but no connection string returned`);
  }
  return connectionString;
}

export async function deleteDatabase(databaseId: string): Promise<void> {
  const result = await client().DELETE("/v1/databases/{databaseId}", {
    params: { path: { databaseId } },
  });
  if (result.error) {
    throw new Error(`Management API delete database failed: ${JSON.stringify(result.error)}`);
  }
}
