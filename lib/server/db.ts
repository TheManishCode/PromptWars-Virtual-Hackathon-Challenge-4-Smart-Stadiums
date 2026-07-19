import postgres from "postgres";

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super("DATABASE_URL is not configured");
    this.name = "DatabaseNotConfiguredError";
  }
}

let client: ReturnType<typeof postgres> | undefined;

function poolSize(): number {
  const parsed = Number(process.env.DATABASE_POOL_SIZE ?? 10);
  return Number.isFinite(parsed) ? Math.min(20, Math.max(1, Math.floor(parsed))) : 10;
}

export function database() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new DatabaseNotConfiguredError();
  if (!client) {
    client = postgres(url, {
      max: poolSize(),
      idle_timeout: 20,
      connect_timeout: 10,
      ssl: process.env.DATABASE_SSL === "disable" ? false : "require",
      transform: { undefined: null },
    });
  }
  return client;
}

export function databaseUnavailable(error: unknown): Response | null {
  if (error instanceof DatabaseNotConfiguredError) {
    return Response.json({ error: "Persistent storage is not configured" }, { status: 503 });
  }
  const code = typeof error === "object" && error !== null && "code" in error
    ? String((error as { code?: unknown }).code ?? "")
    : "";
  if (code.startsWith("08") || code.startsWith("53") || code.startsWith("57") || code.startsWith("58")
    || ["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "ENOTFOUND"].includes(code)) {
    return Response.json({ error: "Persistent storage is temporarily unavailable" }, { status: 503 });
  }
  return null;
}

export function databaseConflict(error: unknown, message: string): Response | null {
  const code = typeof error === "object" && error !== null && "code" in error
    ? String((error as { code?: unknown }).code ?? "")
    : "";
  return code === "23505" ? Response.json({ error: message }, { status: 409 }) : null;
}
