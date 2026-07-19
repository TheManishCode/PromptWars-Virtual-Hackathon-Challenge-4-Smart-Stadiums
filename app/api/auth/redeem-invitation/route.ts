import { randomUUID } from "node:crypto";
import { z } from "zod";
import { badRequest, forbidden, isAllowedOrigin } from "@/lib/apiShared";
import { database, databaseConflict, databaseUnavailable } from "@/lib/server/db";
import { createOpaqueToken, hashToken, readCookie, sessionCookie, sessionCookieName } from "@/lib/server/security";
import { enforceRateLimit } from "@/lib/rateLimit";

const schema = z.object({ token: z.string().min(32).max(256) });

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return forbidden();
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid invitation");
  const limit = await enforceRateLimit("invitation-redeem", request, 2_000);
  if (limit) return limit;

  try {
    const sql = database();
    const sessionToken = createOpaqueToken();
    const previousSessionToken = readCookie(request, sessionCookieName());
    const sessionSeconds = 12 * 60 * 60;
    const sessionExpiresAt = new Date(Date.now() + sessionSeconds * 1000);
    const accountId = await sql.begin(async (tx) => {
      const invites = await tx<{
        email: string; displayName: string; role: "volunteer" | "supervisor" | "ops_lead";
        volunteerId: string | null; phone: string; languages: string[];
      }[]>`
        select email, display_name as "displayName", role, volunteer_id as "volunteerId", phone, languages
          from account_invitations
         where token_hash = ${hashToken(parsed.data.token)}
           and redeemed_at is null and expires_at > now()
         for update
      `;
      const invite = invites[0];
      if (!invite) return null;

      const existing = await tx<{ id: string }[]>`
        select id from accounts where lower(email) = lower(${invite.email}) limit 1
      `;
      const id = existing[0]?.id ?? randomUUID();
      await tx`
        insert into accounts (id, email, display_name, role)
        values (${id}, ${invite.email.toLowerCase()}, ${invite.displayName}, ${invite.role})
        on conflict (id) do update set display_name = excluded.display_name,
          role = excluded.role, account_status = 'active', updated_at = now()
      `;
      if (invite.role === "volunteer" && invite.volunteerId) {
        await tx`
          insert into volunteer_profiles
            (account_id, volunteer_id, phone, languages, verification_status, verified_at)
          values (${id}, ${invite.volunteerId.toUpperCase()}, ${invite.phone}, ${tx.json(invite.languages)}, 'verified', now())
          on conflict (account_id) do update set phone = excluded.phone,
            languages = excluded.languages, verification_status = 'verified',
            verified_at = now(), updated_at = now()
        `;
      }
      await tx`
        update account_invitations set redeemed_at = now()
         where token_hash = ${hashToken(parsed.data.token)}
      `;
      await tx`
        insert into audit_events (id, actor_account_id, action, entity_type, entity_id, metadata)
        values (${randomUUID()}, ${id}, 'invitation.redeemed', 'account', ${id}, ${tx.json({ role: invite.role })})
      `;
      // Invitation redemption rotates all existing credentials for this
      // account, preventing session fixation and unbounded active sessions.
      await tx`delete from auth_sessions where account_id = ${id}`;
      await tx`
        insert into auth_sessions (token_hash, account_id, expires_at)
        values (${hashToken(sessionToken)}, ${id}, ${sessionExpiresAt})
      `;
      if (previousSessionToken) {
        await tx`delete from auth_sessions where token_hash = ${hashToken(previousSessionToken)}`;
      }
      return id;
    });

    if (!accountId) return Response.json({ error: "Invitation is invalid or expired" }, { status: 401 });
    return Response.json(
      { verified: true },
      { headers: { "set-cookie": sessionCookie(sessionToken), "cache-control": "no-store" } }
    );
  } catch (error) {
    return databaseConflict(error, "This volunteer badge is already assigned")
      ?? databaseUnavailable(error)
      ?? Response.json({ error: "Unable to redeem invitation" }, { status: 500 });
  }
}
