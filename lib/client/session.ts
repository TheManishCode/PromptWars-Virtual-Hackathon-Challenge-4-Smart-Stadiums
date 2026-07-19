"use client";

export interface SessionAccount {
  id: string;
  email: string;
  displayName: string;
  role: "volunteer" | "supervisor" | "ops_lead";
  volunteerId: string | null;
  verificationStatus: string | null;
  phone: string | null;
  languages: string[] | null;
}

export async function fetchSession(): Promise<SessionAccount | null> {
  const res = await fetch("/api/auth/session");
  if (!res.ok) return null;
  const data = await res.json();
  return (data.account as SessionAccount) ?? null;
}

export async function redeemInvitation(token: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await fetch("/api/auth/redeem-invitation", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token: token.trim() }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    return { ok: false, error: data.error || "That invitation code is invalid or has expired." };
  }
  return { ok: true };
}

export async function endSession(): Promise<void> {
  await fetch("/api/auth/session", { method: "DELETE" });
}
