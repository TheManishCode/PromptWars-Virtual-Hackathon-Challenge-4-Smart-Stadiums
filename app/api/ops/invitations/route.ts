import { z } from "zod";
import { authorizeBootstrap, getAuthenticatedAccount } from "@/lib/server/auth";
import { database, databaseUnavailable } from "@/lib/server/db";
import { createOpaqueToken, hashToken } from "@/lib/server/security";
import { badRequest, forbidden, isAllowedOrigin, privateJson, unauthorized } from "@/lib/apiShared";
import { writeAuditWith } from "@/lib/server/audit";

const schema = z.object({
  email: z.email().max(254),
  displayName: z.string().trim().min(1).max(80),
  role: z.enum(["volunteer", "supervisor", "ops_lead"]),
  volunteerId: z.string().trim().regex(/^[A-Za-z]{1,4}-\d{2,8}$/).optional(),
  phone: z.string().trim().max(30).default(""),
  languages: z.array(z.string().trim().min(1).max(40)).max(8).default([]),
  expiresInHours: z.number().int().min(1).max(168).default(48),
}).superRefine((value, ctx) => {
  if (value.role === "volunteer" && !value.volunteerId) {
    ctx.addIssue({ code: "custom", path: ["volunteerId"], message: "Volunteer ID is required" });
  }
  if (value.role !== "volunteer" && value.volunteerId) {
    ctx.addIssue({ code: "custom", path: ["volunteerId"], message: "Volunteer ID is only valid for volunteers" });
  }
});

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return forbidden();
  if (!(await authorizeBootstrap(request))) return unauthorized();
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid invitation details");

  const token = createOpaqueToken();
  const expiresAt = new Date(Date.now() + parsed.data.expiresInHours * 60 * 60 * 1000);
  try {
    const sql = database();
    const actor = await getAuthenticatedAccount(request).catch(() => null);
    await sql.begin(async (tx) => {
      await tx`
        insert into account_invitations
          (token_hash, email, display_name, role, volunteer_id, phone, languages, expires_at, created_by)
        values (${hashToken(token)}, ${parsed.data.email.toLowerCase()}, ${parsed.data.displayName},
          ${parsed.data.role}, ${parsed.data.volunteerId?.toUpperCase() ?? null}, ${parsed.data.phone},
          ${tx.json(parsed.data.languages)}, ${expiresAt}, ${actor?.id ?? null})
      `;
      await writeAuditWith(tx, actor?.id ?? null, "invitation.created", "account_invitation", hashToken(token), {
        role: parsed.data.role,
        volunteerId: parsed.data.volunteerId ?? null,
      });
    });
    return privateJson({ token, expiresAt: expiresAt.toISOString() }, { status: 201 });
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ error: "Unable to create invitation" }, { status: 500 });
  }
}
