import { database, databaseUnavailable } from "@/lib/server/db";

export async function GET() {
  const missingConfiguration = process.env.NODE_ENV === "production"
    ? ["PUBLIC_APP_ORIGIN", "RATE_LIMIT_IP_SALT", "MAINTENANCE_SECRET", "OCCUPANCY_INGEST_SECRET", "CLIENT_IP_HEADER"]
        .filter((name) => !process.env[name])
    : [];
  if (missingConfiguration.length) {
    return Response.json({ status: "not-ready", reason: "configuration" }, { status: 503 });
  }

  try {
    await database()`select 1 as healthy`;
    return Response.json(
      { status: "ok" },
      { headers: { "cache-control": "no-store" } }
    );
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ status: "not-ready", reason: "database" }, { status: 503 });
  }
}
