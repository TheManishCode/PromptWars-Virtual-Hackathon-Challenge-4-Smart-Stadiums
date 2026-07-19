import "server-only";

/* Sends transactional email via Resend's HTTP API — no SDK needed for one
   call. Requires RESEND_API_KEY (and optionally CONTACT_FROM_EMAIL, which
   must be a verified sender/domain in the Resend account) to be configured;
   without it this throws, so callers must not treat "sent" as guaranteed
   until an operator has set that up. */

export class EmailNotConfiguredError extends Error {
  constructor() {
    super("RESEND_API_KEY is not configured");
    this.name = "EmailNotConfiguredError";
  }
}

export async function sendEmail(options: { to: string; replyTo?: string; subject: string; text: string }): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new EmailNotConfiguredError();

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: process.env.CONTACT_FROM_EMAIL || "StadiumSense <onboarding@resend.dev>",
      to: [options.to],
      reply_to: options.replyTo,
      subject: options.subject,
      text: options.text,
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Resend API ${res.status}: ${body.slice(0, 300)}`);
  }
}
