import type postgres from "postgres";
import { randomUUID } from "node:crypto";
import { database } from "./db";

export async function writeAudit(
  actorAccountId: string | null,
  action: string,
  entityType: string,
  entityId: string,
  metadata: postgres.JSONValue = {}
) {
  await writeAuditWith(database(), actorAccountId, action, entityType, entityId, metadata);
}

export async function writeAuditWith(
  sql: postgres.Sql | postgres.TransactionSql,
  actorAccountId: string | null,
  action: string,
  entityType: string,
  entityId: string,
  metadata: postgres.JSONValue = {}
) {
  await sql`
    insert into audit_events (id, actor_account_id, action, entity_type, entity_id, metadata)
    values (${randomUUID()}, ${actorAccountId}, ${action}, ${entityType}, ${entityId}, ${sql.json(metadata)})
  `;
}
