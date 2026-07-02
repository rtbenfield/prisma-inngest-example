/** Central access to required configuration; throws with a actionable message when unset. */
export function requireEnv(name: "PRISMA_SERVICE_TOKEN" | "PRISMA_PROJECT_ID"): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable ${name} — see .env.example`);
  }
  return value;
}

const DATABASE_REGIONS = [
  "us-east-1",
  "us-west-1",
  "eu-west-3",
  "eu-central-1",
  "ap-northeast-1",
  "ap-southeast-1",
] as const;

type DatabaseRegion = (typeof DATABASE_REGIONS)[number];

export function databaseRegion(): DatabaseRegion {
  const region = process.env.PRISMA_DATABASE_REGION ?? "us-east-1";
  if (!DATABASE_REGIONS.includes(region as DatabaseRegion)) {
    throw new Error(
      `Invalid PRISMA_DATABASE_REGION "${region}" — expected one of ${DATABASE_REGIONS.join(", ")}`,
    );
  }
  return region as DatabaseRegion;
}

export const retentionWindow = () => process.env.RETENTION_WINDOW ?? "10m";
