# Security policy

Do not open a public issue for a suspected vulnerability involving authentication, personal data, secrets, operational safety, or infrastructure. Report it privately to the repository owner/security contact configured by the organization and include the affected endpoint, reproduction steps, impact, and any evidence with credentials removed.

The supported version is the current production release. Critical fixes should revoke exposed credentials/sessions immediately, preserve audit evidence, receive focused review, pass backend and PostgreSQL integration gates, and be deployed through the normal immutable release process unless incident command explicitly authorizes an emergency path.

Never include session cookies, invitation or ticket-management tokens, full phone numbers, database URLs, provider keys, occupancy-ingest secrets, or raw production data in a report. Use synthetic data for reproduction.
