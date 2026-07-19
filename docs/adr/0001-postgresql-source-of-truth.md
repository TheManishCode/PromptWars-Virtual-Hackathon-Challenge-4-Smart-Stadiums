# ADR 0001: PostgreSQL is the production source of truth

Status: accepted

Production identity, sessions, verification, tasks, tickets, incidents, advisories, audits, and shared rate limits require consistency across instances and durable revocation. PostgreSQL provides transactions, row locking, constraints, indexing, and established backup/restore tooling in one operational dependency.

Browser storage and process memory may support presentation or local demos but cannot authorize access. Redis may be introduced later for high-volume rate limiting, but PostgreSQL remains authoritative. The tradeoff is database availability on authenticated and stateful paths; those paths fail closed with 503 rather than accepting inconsistent state.
