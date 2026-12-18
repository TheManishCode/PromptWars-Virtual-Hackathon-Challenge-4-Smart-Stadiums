import { z } from "zod";
import { badRequest, forbidden, isAllowedOrigin, serviceUnavailable } from "@/lib/apiShared";
import { enforceRateLimit } from "@/lib/rateLimit";
import { EmailNotConfiguredError, sendEmail } from "@/lib/server/email";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { sanitizeUserText } from "@/lib/logic.js";

const CONTACT_TO = "contact@manishp.dev";

const schema = z.object({
  name: z.string().trim().min(1).max(80),
  fromEmail: z.email().max(254).optional(),
  message: z.string().trim().min(1).max(1000),
});

/* POST /api/contact — sends a message straight to the operator's inbox via
   Resend, so a visitor never has to have a mail client installed or
   configured. Public route: rate-limited per IP and length-capped instead
   of requiring a session, since anyone should be able to reach out. */
export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return forbidden();
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Enter your name and a message.");
  const limit = await enforceRateLimit("contact", request, 30_000);
  if (limit) return limit;

  const name = sanitizeUserText(parsed.data.name, 80);
  const message = sanitizeUserText(parsed.data.message, 1000);
  if (!name || !message) return badRequest("Enter your name and a message.");

  try {
    await sendEmail({
      to: CONTACT_TO,
      replyTo: parsed.data.fromEmail,
      subject: `StadiumSense contact form — ${name}`,
      text: `From: ${name}${parsed.data.fromEmail ? ` <${parsed.data.fromEmail}>` : ""}\n\n${message}`,
    });
    return Response.json({ sent: true });
  } catch (error) {
    if (error instanceof EmailNotConfiguredError) {
      return serviceUnavailable("Contact email isn't configured on this deployment yet");
    }
    console.error("Contact email failed:", error);
    return serviceUnavailable("Could not send the message right now");
  }
}
