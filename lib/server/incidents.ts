import { database } from "./db";
import { writeAuditWith } from "./audit";
import { newRecordId } from "./auth";

export interface IncidentInput {
  zoneId: string;
  severity: "unknown" | "low" | "medium" | "high" | "critical";
  category: string;
  summary: string;
  recommendedAction: string;
  rationale: string;
}

export async function loadRecentIncidents() {
  return database()<{
    zone: string; severity: string; summary: string; minutesAgo: number;
  }[]>`
    select zone_id as zone, severity, summary,
           greatest(0, extract(epoch from (now() - created_at)) / 60)::int as "minutesAgo"
      from incidents
     where status <> 'resolved'
     order by created_at desc limit 5
  `;
}

export async function createIncident(actorAccountId: string, input: IncidentInput) {
  const id = newRecordId();
  const outcome = await database().begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext(${input.zoneId}))`;
    const recent = await tx<{ count: number }[]>`
      select count(*)::int as count from incidents
       where zone_id = ${input.zoneId} and created_at >= now() - interval '10 minutes'
    `;
    const clustered = (recent[0]?.count ?? 0) >= 1;
    const severity = clustered && ["unknown", "low", "medium"].includes(input.severity)
      ? "high" : input.severity;
    const escalation = clustered
      ? " Escalation: multiple reports from this zone within 10 minutes - notify the zone supervisor."
      : "";
    const rationale = input.rationale + (clustered ? " Escalated by server-side cluster detection." : "");
    await tx`
      insert into incidents
        (id, zone_id, severity, category, summary, recommended_action, rationale, created_by)
      values (${id}, ${input.zoneId}, ${severity}, ${input.category}, ${input.summary},
              ${input.recommendedAction + escalation}, ${rationale}, ${actorAccountId})
    `;
    await writeAuditWith(tx, actorAccountId, "incident.created", "incident", id, { clustered, severity });
    return { severity, clustered };
  });
  return { id, status: "open" as const, ...outcome };
}
