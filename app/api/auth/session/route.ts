import { databaseUnavailable } from "@/lib/server/db";
import { deleteSession, getAuthenticatedAccount } from "@/lib/server/auth";
import { clearSessionCookie } from "@/lib/server/security";
import { privateJson } from "@/lib/apiShared";

export async function GET(request: Request) {
  try {
    const account = await getAuthenticatedAccount(request);
    if (!account) return Response.json(
      { authenticated: false },
      { status: 401, headers: { "cache-control": "no-store", vary: "Cookie" } }
    );
    return privateJson({ authenticated: true, account });
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ error: "Unable to read session" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    await deleteSession(request);
    return new Response(null, {
      status: 204,
      headers: {
        "set-cookie": clearSessionCookie(),
        "cache-control": "no-store",
        "clear-site-data": '"cache", "cookies"',
      },
    });
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ error: "Unable to end session" }, { status: 500 });
  }
}
