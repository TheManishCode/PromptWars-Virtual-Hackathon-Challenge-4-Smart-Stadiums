import { randomUUID } from "node:crypto";
import { database } from "./db";
import { constantTimeEqual, hashToken, readCookie, sessionCookieName } from "./security";
import { writeAuditWith } from "./audit";

export type AccountRole = "volunteer" | "supervisor" | "ops_lead";

export interface AuthenticatedAccount {
  id: string;
  email: string;
  displayName: string;
  role: AccountRole;
  volunteerId: string | null;
  verificationStatus: string | null;
  phone: string | null;
  languages: string[] | null;
}

export async function getAuthenticatedAccount(request: Request): Promise<AuthenticatedAccount | null> {
  const token = readCookie(request, sessionCookieName());
  if (!token) return null;
  const sql = database();
  const rows = await sql<AuthenticatedAccount[]>`
    select a.id, a.email, a.display_name as "displayName", a.role,
           v.volunteer_id as "volunteerId", v.verification_status as "verificationStatus",
           v.phone, v.languages
      from auth_sessions s
      join accounts a on a.id = s.account_id
      left join volunteer_profiles v on v.account_id = a.id
     where s.token_hash = ${hashToken(token)}
       and s.expires_at > now()
       and a.account_status = 'active'
     limit 1
  `;
  return rows[0] ?? null;
}

export async function deleteSession(request: Request): Promise<void> {
  const token = readCookie(request, sessionCookieName());
  if (!token) return;
  const sql = database();
  await sql.begin(async (tx) => {
    const rows = await tx<{ accountId: string }[]>`
      delete from auth_sessions where token_hash = ${hashToken(token)}
      returning account_id as "accountId"
    `;
    if (rows[0]) await writeAuditWith(tx, rows[0].accountId, "auth.logout", "account", rows[0].accountId);
  });
}

export async function requireVolunteer(request: Request): Promise<AuthenticatedAccount | null> {
  const account = await getAuthenticatedAccount(request);
  return account?.role === "volunteer" && account.verificationStatus === "verified" ? account : null;
}

export async function hasStaffSession(request: Request): Promise<boolean> {
  const account = await getAuthenticatedAccount(request);
  return account?.role === "supervisor" || account?.role === "ops_lead";
}

export async function hasOpsLeadSession(request: Request): Promise<boolean> {
  const account = await getAuthenticatedAccount(request);
  return account?.role === "ops_lead";
}

/** Normal staff APIs accept only individually attributable staff sessions. */
export async function authorizeStaff(request: Request): Promise<boolean> {
  try {
    return await hasStaffSession(request);
  } catch {
    return false;
  }
}

export async function authorizeOpsLead(request: Request): Promise<boolean> {
  try {
    return await hasOpsLeadSession(request);
  } catch {
    return false;
  }
}

/** The shared bootstrap key is accepted only by invitation creation, so it
 * cannot become a permanent anonymous admin credential. */
export async function authorizeBootstrap(request: Request): Promise<boolean> {
  if (await authorizeOpsLead(request)) return true;
  const configured = process.env.OPS_ACCESS_KEY;
  const supplied = request.headers.get("x-ops-key");
  if (configured && supplied && constantTimeEqual(configured, supplied)) return true;
  return false;
}

export async function authorizeMaintenance(request: Request): Promise<boolean> {
  if (await authorizeOpsLead(request)) return true;
  const configured = process.env.MAINTENANCE_SECRET;
  const supplied = request.headers.get("x-maintenance-secret");
  return !!configured && !!supplied && constantTimeEqual(configured, supplied);
}

export function authorizeOccupancyIngest(request: Request): boolean {
  const configured = process.env.OCCUPANCY_INGEST_SECRET;
  const supplied = request.headers.get("x-occupancy-secret");
  return !!configured && !!supplied && constantTimeEqual(configured, supplied);
}

export async function authorizeOperationsUser(request: Request): Promise<boolean> {
  try {
    const account = await getAuthenticatedAccount(request);
    return !!account && (account.role !== "volunteer" || account.verificationStatus === "verified");
  } catch {
    return false;
  }
}

export function newRecordId(): string {
  return randomUUID();
}
