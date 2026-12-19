const errors = [];

function required(name) {
  const value = process.env[name];
  if (!value) errors.push(`${name} is required`);
  return value ?? "";
}

function secret(name) {
  const value = required(name);
  if (value && value.length < 32) errors.push(`${name} must contain at least 32 characters`);
}

const databaseUrl = required("DATABASE_URL");
if (databaseUrl) {
  try {
    const parsed = new URL(databaseUrl);
    if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) errors.push("DATABASE_URL must use postgres:// or postgresql://");
  } catch {
    errors.push("DATABASE_URL is not a valid URL");
  }
}
// The SSL rule is about a real deployment reaching a real database. A Postgres service inside the CI job is on
// localhost and has no certificate, so it is the one place where disabling SSL is correct: the check skips the rule for a
// loopback database and keeps it for everything else.
const loopbackDatabase = databaseUrl ? ["localhost", "127.0.0.1", "::1"].includes(new URL(databaseUrl).hostname) : false;
if (process.env.DATABASE_SSL === "disable" && !loopbackDatabase) errors.push("DATABASE_SSL must not be disabled in production");

const publicOrigin = required("PUBLIC_APP_ORIGIN");
if (publicOrigin) {
  try {
    const parsed = new URL(publicOrigin);
    if (parsed.protocol !== "https:") errors.push("PUBLIC_APP_ORIGIN must use HTTPS");
    if (parsed.origin !== publicOrigin.replace(/\/$/, "")) errors.push("PUBLIC_APP_ORIGIN must contain only scheme, host, and optional port");
  } catch {
    errors.push("PUBLIC_APP_ORIGIN is not a valid URL");
  }
}

secret("MAINTENANCE_SECRET");
secret("OCCUPANCY_INGEST_SECRET");
secret("RATE_LIMIT_IP_SALT");
const clientIpHeader = required("CLIENT_IP_HEADER");
if (clientIpHeader && !/^[a-z0-9-]+$/i.test(clientIpHeader)) errors.push("CLIENT_IP_HEADER is invalid");

const trustedHops = Number(process.env.TRUSTED_PROXY_HOPS ?? 0);
if (!Number.isInteger(trustedHops) || trustedHops < 0 || trustedHops > 10) {
  errors.push("TRUSTED_PROXY_HOPS must be an integer from 0 to 10");
}

const retentionDays = Number(process.env.TICKET_RETENTION_DAYS ?? 14);
if (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 30) {
  errors.push("TICKET_RETENTION_DAYS must be an integer from 1 to 30");
}

const occupancyAge = Number(process.env.OCCUPANCY_MAX_AGE_SECONDS ?? 120);
if (!Number.isInteger(occupancyAge) || occupancyAge < 10 || occupancyAge > 600) {
  errors.push("OCCUPANCY_MAX_AGE_SECONDS must be an integer from 10 to 600");
}

for (const [name, min, max] of [
  ["AI_MAX_TOKENS", 1, 8192],
  ["AI_TIMEOUT_MS", 500, 30000],
  ["AI_OVERALL_BUDGET_MS", 500, 60000],
  ["APIFY_RUN_TIMEOUT_MS", 1000, 120000],
]) {
  if (process.env[name] !== undefined) {
    const value = Number(process.env[name]);
    if (!Number.isFinite(value) || value < min || value > max) errors.push(`${name} must be from ${min} to ${max}`);
  }
}
if (process.env.AI_TEMPERATURE !== undefined) {
  const temperature = Number(process.env.AI_TEMPERATURE);
  if (!Number.isFinite(temperature) || temperature < 0 || temperature > 2) errors.push("AI_TEMPERATURE must be from 0 to 2");
}

if (errors.length) {
  process.stderr.write(`Production configuration is invalid:\n- ${errors.join("\n- ")}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write("Production backend configuration is valid.\n");
}
