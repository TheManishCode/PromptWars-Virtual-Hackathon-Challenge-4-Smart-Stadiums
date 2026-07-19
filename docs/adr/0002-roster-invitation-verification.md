# ADR 0002: Verify volunteers through roster invitations

Status: accepted

Volunteer self-attestation is insufficient for access to fan and venue operations data. An organizer issues a short-lived invitation tied to the expected email and volunteer badge ID. Redemption consumes the hashed token and creates a revocable server-side identity.

This design supports auditability, suspension, duplicate badge prevention, and controlled recovery without storing identity documents. If legal or venue policy later requires document checks, use a specialized identity provider and persist only the provider result/reference—not document images—in the application database.
