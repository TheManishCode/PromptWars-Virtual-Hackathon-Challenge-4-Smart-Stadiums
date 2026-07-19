import assert from "node:assert/strict";
import test from "node:test";

const origin = process.env.PUBLIC_APP_ORIGIN ?? "https://stadiumsense.test";
const bootstrapKey = process.env.OPS_ACCESS_KEY ?? "integration-bootstrap-key-32-characters";
const occupancyKey = process.env.OCCUPANCY_INGEST_SECRET ?? "integration-occupancy-key-32-characters";

function jsonRequest(path: string, body: unknown, headers: Record<string, string> = {}) {
  return new Request(`${origin}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin, ...headers },
    body: JSON.stringify(body),
  });
}

function cookieFrom(response: Response): string {
  const value = response.headers.get("set-cookie");
  assert.ok(value, "response must set a session cookie");
  return value.split(";", 1)[0];
}

test("production backend lifecycle and authorization boundaries", async () => {
  const databaseUrl = process.env.DATABASE_URL;
  assert.ok(databaseUrl, "DATABASE_URL is required for integration tests");
  const databaseName = new URL(databaseUrl).pathname.slice(1);
  assert.match(databaseName, /(?:^|[_-])test$/, "integration tests only run against a database ending in _test or -test");

  const { database } = await import("@/lib/server/db");
  const sql = database();
  await sql.unsafe(`truncate table audit_events, api_rate_limits, advisories, incidents, volunteer_tasks, auth_sessions, account_invitations, volunteer_profiles, accounts, ticket_registrations, zone_occupancy_current restart identity cascade`);

  try {
    const invitations = await import("@/app/api/ops/invitations/route");
    const redeem = await import("@/app/api/auth/redeem-invitation/route");
    const session = await import("@/app/api/auth/session/route");
    const tasks = await import("@/app/api/volunteers/tasks/route");
    const claim = await import("@/app/api/volunteers/tasks/[id]/claim/route");
    const complete = await import("@/app/api/volunteers/tasks/[id]/complete/route");
    const registrations = await import("@/app/api/ticket-registrations/route");
    const lookup = await import("@/app/api/volunteers/ticket-lookup/route");
    const registration = await import("@/app/api/ticket-registrations/[id]/route");
    const advisories = await import("@/app/api/ops/advisories/route");
    const maintenance = await import("@/app/api/ops/maintenance/route");
    const occupancy = await import("@/app/api/occupancy/route");
    const sop = await import("@/app/api/sop-chat/route");
    const incidents = await import("@/app/api/ops/incidents/route");

    let response = await invitations.POST(jsonRequest("/api/ops/invitations", {
      email: "lead@stadiumsense.test", displayName: "Test Lead", role: "ops_lead",
    }, { "x-ops-key": bootstrapKey }));
    assert.equal(response.status, 201);
    const leadInvitation = (await response.json()) as { token: string };

    response = await redeem.POST(jsonRequest("/api/auth/redeem-invitation", { token: leadInvitation.token }, {
      "x-forwarded-for": "192.0.2.10",
    }));
    assert.equal(response.status, 200);
    const leadCookie = cookieFrom(response);

    response = await session.GET(new Request(`${origin}/api/auth/session`, { headers: { cookie: leadCookie } }));
    assert.equal(response.status, 200);
    assert.equal(((await response.json()) as { account: { role: string } }).account.role, "ops_lead");

    response = await invitations.POST(jsonRequest("/api/ops/invitations", {
      email: "volunteer@stadiumsense.test", displayName: "Test Volunteer", role: "volunteer",
      volunteerId: "VOL-1001", phone: "+1 555 000 1234", languages: ["English"],
    }, { cookie: leadCookie }));
    assert.equal(response.status, 201);
    const volunteerInvitation = (await response.json()) as { token: string };

    response = await redeem.POST(jsonRequest("/api/auth/redeem-invitation", { token: volunteerInvitation.token }, {
      "x-forwarded-for": "192.0.2.11",
    }));
    assert.equal(response.status, 200);
    const volunteerCookie = cookieFrom(response);

    response = await redeem.POST(jsonRequest("/api/auth/redeem-invitation", { token: volunteerInvitation.token }, {
      "x-forwarded-for": "192.0.2.15",
    }));
    assert.equal(response.status, 401, "an invitation must be single-use");

    response = await sop.POST(jsonRequest("/api/sop-chat", { question: "Lost child", simpleLanguage: true }));
    assert.equal(response.status, 401, "operational SOPs must not be exposed publicly");

    const zoneOccupancy = {
      "gate-a": 42, "gate-b": 35, "gate-c": 71, "gate-d": 28,
      "concourse-n": 55, "concourse-s": 48, "section-100s": 63, "section-130s": 38,
    };
    response = await occupancy.POST(jsonRequest("/api/occupancy", {
      occupancy: zoneOccupancy, observedAt: new Date().toISOString(), source: "integration-test",
    }, { "x-occupancy-secret": occupancyKey }));
    assert.equal(response.status, 204);
    response = await occupancy.GET();
    assert.equal(response.status, 200);
    assert.deepEqual(((await response.json()) as { occupancy: Record<string, number> }).occupancy, zoneOccupancy);

    response = await tasks.POST(jsonRequest("/api/volunteers/tasks", {
      zoneId: "gate-a", title: "Gate support", description: "Assist arrivals", languagesNeeded: ["English"],
    }, { cookie: volunteerCookie }));
    assert.equal(response.status, 401, "volunteers must not create assignments");

    response = await tasks.POST(jsonRequest("/api/volunteers/tasks", {
      zoneId: "gate-a", title: "Gate support", description: "Assist arrivals", languagesNeeded: ["English"],
    }, { cookie: leadCookie }));
    assert.equal(response.status, 201);
    const task = (await response.json()) as { id: string };

    const claimContext = () => ({ params: Promise.resolve({ id: task.id }) });
    const claimResponses = await Promise.all([
      claim.POST(jsonRequest(`/api/volunteers/tasks/${task.id}/claim`, {}, { cookie: volunteerCookie }), claimContext()),
      claim.POST(jsonRequest(`/api/volunteers/tasks/${task.id}/claim`, {}, { cookie: volunteerCookie }), claimContext()),
    ]);
    assert.deepEqual(claimResponses.map((item) => item.status).sort(), [200, 409], "only one concurrent claim may win");
    response = await complete.POST(jsonRequest(`/api/volunteers/tasks/${task.id}/complete`, {}, { cookie: volunteerCookie }), {
      params: Promise.resolve({ id: task.id }),
    });
    assert.equal(response.status, 200);

    response = await registrations.POST(jsonRequest("/api/ticket-registrations", {
      name: "Ticket Holder", phone: "+1 555 111 6789", seatDetails: "A-12-4", orderRef: "ORDER-9001", consent: true,
    }, { "x-forwarded-for": "192.0.2.12" }));
    assert.equal(response.status, 201);
    const ticket = (await response.json()) as { id: string; managementToken: string };

    response = await lookup.POST(jsonRequest("/api/volunteers/ticket-lookup", {
      orderRef: "ORDER-9001", phoneLast4: "6789",
    }, { cookie: volunteerCookie, "x-forwarded-for": "192.0.2.13" }));
    assert.equal(response.status, 200);
    assert.equal(((await response.json()) as { registrations: unknown[] }).registrations.length, 1);

    response = await registration.DELETE(jsonRequest(`/api/ticket-registrations/${ticket.id}`, {
      managementToken: ticket.managementToken,
    }, { "x-forwarded-for": "192.0.2.14" }), { params: Promise.resolve({ id: ticket.id }) });
    assert.equal(response.status, 204);

    const translations = Object.fromEntries(["English", "Spanish", "Portuguese", "French", "Hindi", "Japanese", "Arabic"].map((language) => [language, "Use Gate A"]));
    response = await advisories.POST(jsonRequest("/api/ops/advisories", {
      zoneId: "all", severity: "notice", translations,
    }, { cookie: leadCookie }));
    assert.equal(response.status, 201);

    const incidentBody = {
      zoneId: "gate-b", severity: "low", category: "operations", summary: "Queue building",
      recommendedAction: "Notify the zone supervisor.", rationale: "Observed by staff.",
    };
    response = await incidents.POST(jsonRequest("/api/ops/incidents", incidentBody, { cookie: leadCookie }));
    assert.equal(response.status, 201);
    response = await incidents.POST(jsonRequest("/api/ops/incidents", incidentBody, { cookie: leadCookie }));
    assert.equal(response.status, 201);
    const clusteredIncident = (await response.json()) as { clustered: boolean; severity: string };
    assert.equal(clusteredIncident.clustered, true);
    assert.equal(clusteredIncident.severity, "high", "repeat zone reports must escalate transactionally");

    response = await maintenance.POST(jsonRequest("/api/ops/maintenance", {}, { cookie: leadCookie }));
    assert.equal(response.status, 200);

    const audit = await sql<{ count: number }[]>`select count(*)::int as count from audit_events`;
    assert.ok(audit[0].count >= 10, "security-sensitive mutations must produce audit events");
  } finally {
    await sql.end({ timeout: 5 });
  }
});
