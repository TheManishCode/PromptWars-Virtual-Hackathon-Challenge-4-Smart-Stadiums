# StadiumSense AI

A GenAI-enabled smart stadium operations system for FIFA World Cup 2026 — one Claude-powered reasoning layer serving a multilingual fan companion and a live ops command center over shared state.

## The problem

Mega-event stadiums concentrate tens of thousands of people from dozens of countries into a single venue for a few hours, and the 2026 World Cup does this across an unprecedented three-country footprint. Fans who don't speak the local language get lost, miss accessible entrances, and queue at the wrong gates — not because the information doesn't exist, but because it isn't reachable in their language, at their location, at the moment they need it.

On the operations side, crowd bottlenecks at gates and concourses build gradually and are usually noticed by staff only after they've become a problem. Occupancy data, transport schedules, and incident reports typically live in disconnected systems, so nobody sees the pattern of "three separate complaints from the same concourse in ten minutes" until it's an emergency.

The people meant to bridge this gap — thousands of tournament volunteers — are enthusiastic but undertrained. In a live situation they need fast, authoritative triage ("what do I do right now about a lost child?"), not a 200-page manual. And the ops leads handing over between shifts need a synthesis of what happened, not a raw log.

StadiumSense AI serves all four personas: **fans** get multilingual, accessible, congestion-aware guidance; **volunteers** get an SOP assistant that answers only from approved procedures; **venue staff** get AI incident triage with automatic cluster escalation; and **organizers/ops leads** get live occupancy, shift briefings, and one-click multilingual crowd advisories.

## Why GenAI, specifically

- **Fan chat** — a data lookup can return the shuttle timetable, but it can't answer "my dad uses a wheelchair and we're at Gate D, what do we do?" in Hindi, cross-reference live congestion, and proactively reroute around a gate at 65%+ occupancy. The model reasons over the venue knowledge base *plus* a live occupancy snapshot and responds in the fan's language, at the fan's reading level.
- **Incident triage** — incident reports arrive as messy free text ("guy passed out near the beer stand??"). Classifying severity, category, and a concrete recommended action from unstructured language is exactly what an LLM does that keyword rules can't do reliably — which is why the keyword classifier here is deliberately the *fallback*, not the primary.
- **Shift briefing** — turning a JSON occupancy snapshot and five recent incidents into a 4–6 sentence prioritized handover is synthesis, not retrieval. A template would either drown the reader in everything or hide the one thing that matters.
- **Advisory translation** — broadcasting "Gate C is congested, use Gate B" to fans in seven languages in one API call, with natural phrasing rather than word-for-word machine output, makes multilingual crowd communication a single button press for ops.

## System design

Two surfaces, one system, organized around a named-agent architecture — every panel on the page is labelled with the agent responsible for it, so the ten-capability story reads clearly instead of being an undifferentiated pile of features:

- **Fan Companion** — Fan Concierge Agent (multilingual chat, voice input/output), Navigation Agent (A* route finder), Accessibility Agent (accessible gate/seating status and a one-tap wheelchair-route shortcut), Vendor Intelligence Agent (per-zone concession wait estimate, sharing `estimateConcessionWaitMinutes()`'s thresholds with the rest of the page).
- **Ops Command Center** — Security & Medical Agent (incident intake with AI triage and cluster escalation), Operations Intelligence Agent (shift briefing), Transportation Agent (shuttle-vs-occupancy congestion risk via `predictTransportRisk()`), Crowd Intelligence Agent (the Live Pulse bowl and crowd advisory broadcast), Emergency Coordinator (a deterministic evacuation-routing draft via `draftEvacuationPlan()`, requiring explicit "Mark reviewed by supervisor" sign-off — it never broadcasts), Volunteer Assistant (SOP chat, task board, volunteer directory).

Incidents now carry a status (`open → acknowledged → resolved`), set only by a human clicking the corresponding button in the feed — mirroring the task board's accept/done pattern — and the ticker's open-incident count reflects that status rather than a raw incident count.

Both surfaces read and write **one shared in-page state**: the simulated occupancy feed drives the ops grid, the ticker, *and* the fan chat's system prompt (the model is told the current occupancy of every zone and instructed to reroute around anything at 65%+). Advisories drafted in ops are translated once into seven languages and appear instantly in the fan panel's banner, matched to the fan's self-reported zone and rendered in the fan's selected language. Incident submissions update the ticker's open-incident count and feed the shift briefing. This is deliberately not two apps with the same logo — occupancy influences fan answers, and ops decisions reach fans without a page reload.

All AI calls go through a single `callClaude()` entry point (model `claude-sonnet-4-6`, `max_tokens: 1000`, 8.5-second `AbortController` timeout), and every AI feature has a non-AI degradation path.

## What makes this more than a wayfinding chatbot

- **Cross-surface state** — ops advisories appear to fans in their language instantly, and live congestion changes what the fan chat recommends. Chosen because the core failure of stadium ops is disconnected systems; connecting them is the product.
- **Cluster detection** — a pure function flags 2+ incidents in the same zone within 10 minutes and escalates the new incident's severity, action, and rationale. Chosen because individual reports look minor; the pattern is the emergency.
- **Explainability** — every triaged incident carries a visible "Why: …" rationale line, whether it came from the model or the fallback rules. Chosen because staff won't act on a black-box severity label.
- **Offline fallbacks everywhere** — fan chat falls back to a keyword-routed knowledge-base answer, triage falls back to keyword classification, advisories fall back to English-for-all-languages, and the SOP assistant fails loudly with "radio dispatch." Chosen because match-day networks fail and a safety tool that goes blank is worse than none.
- **SOP assistant** — answers only from approved standard operating procedures and says so when a situation isn't covered. Chosen because volunteers need triage speed with zero tolerance for invented protocol.
- **Voice** — speech-to-text input and per-language text-to-speech output. Chosen because fans navigating a crowd with luggage, kids, or low vision often can't type.
- **Route finder** — an A* search over a weighted graph of the venue (gates, concourses, sections, with parallel stairs/lift edges) picks a path under one of five priorities: fastest, least crowded, wheelchair-accessible, safest, or family-friendly. Live occupancy feeds edge cost every simulation tick, so a displayed route's steps and total time update as crowding changes, and the AI is used only to explain the already-computed route in plain language — never to compute it — with a deterministic offline fallback when the AI is unreachable. Chosen because "ask the chatbot for directions" doesn't scale past a handful of canned answers; a real venue needs pathfinding, and GenAI belongs in the explanation layer, not the routing layer.

## Tech stack

**Next.js (App Router) + TypeScript + Tailwind CSS**. The original hand-written single-file build (`stadiumsense.html`) has been fully retired — the Next.js app is the only implementation.

- **UI** — React components under `components/`, styled with the "FLOODLIT" token system in `app/globals.css` (dark pitch base, volt accent, condensed display type) exposed through Tailwind. Fonts are self-hosted via `next/font`.
- **State** — one Zustand store (`lib/store/`) in five slices (simulation, incidents, preferences, volunteer, tickets); the 6-second crowd/match simulation tick drives the ticker, the bowl, the vendor waits, the transport watch and the fan chat's prompt context, exactly as before.
- **3D world** — one persistent `react-three-fiber` canvas (`components/three/WorldCanvas.tsx`) renders a procedural floodlit stadium behind the whole page; the camera flies a waypoint path through the bowl as you scroll, and the Live Pulse zone data colors a physical occupancy halo around the pitch. Basic materials only, DPR capped, low-power GL; hardware-WebGL detection falls back to a static poster, `prefers-reduced-motion` renders a single static frame, and `?static3d` freezes the world for screenshot/e2e tooling.
- **Motion** — a shared vocabulary in `lib/motion.ts` (Motion for React): mask-rise display type, staggered scroll reveals, pointer-tilt cards via motion values, Lenis smooth scrolling — every effect disabled under `prefers-reduced-motion`.
- **GenAI layer** — the Claude API (`claude-sonnet-4-6`) called **server-side only**, from eight Next.js API routes (`app/api/*`) through a single `callClaude()` entry point (`lib/claude.ts`) holding `ANTHROPIC_API_KEY` in `.env.local`. Each route re-validates its inputs with zod plus the same allowlist/sanitization functions the client uses, recomputes deterministic results (routes, evacuation plans) server-side, and rate-limits per IP. Every AI feature keeps its non-AI degradation path in the client.
- **Business logic** — `lib/logic.js` and `lib/logic.test.js` moved **verbatim** from the original build (zero content rewrite); the pure functions are imported by both client components and API routes, and the test suite still runs with Node alone.

## Judging criteria

| Criterion | How this build satisfies it |
|---|---|
| Problem alignment | All four personas served: fan chat (multilingual, accessible, congestion-aware), volunteer SOP assistant, staff incident triage with cluster escalation, organizer briefings and advisory broadcast — over one shared live state. |
| Code quality | Pure logic isolated in `lib/logic.js`, imported by both client components and API routes; single `callClaude()` entry point; typed components and store slices; no placeholders. |
| Security | `ANTHROPIC_API_KEY` lives server-side only (`.env.local`, read by the API routes — never shipped to the browser); clients send only small dynamic values (message text, zone id, language), never prompt shape; every route re-validates with zod + `isValidZoneId()` allowlists and `sanitizeUserText()` on every free-text input; per-action client rate limits plus per-IP server rate limits; request timeouts on every call; all user/model text rendered as React text (no `dangerouslySetInnerHTML`). |
| Efficiency | Knowledge bases defined once as constants; crowd simulation on a fixed 6-second `setInterval`; zone cards, ticker, and chat messages updated element-by-element rather than re-rendering sections. |
| Testing | 92 zero-dependency tests in `logic.test.js` (`node:assert/strict` only) — every pure function has multiple cases including boundary values, empty inputs, wrong types, and empty arrays, with per-test PASS/FAIL output, a summary count line, and a non-zero exit code on failure. |
| Accessibility | Skip link, labelled inputs (`.sr-only` where visually redundant), `aria-live` chat and feeds, visible `:focus-visible` outlines, high-contrast mode, simple-language mode, `prefers-reduced-motion` support (all animation including the 3D world stops; data keeps updating), voice input, and text-to-speech. |

## Running it

**The app:**

```
npm install
cp .env.local.example .env.local   # add your ANTHROPIC_API_KEY
npm run dev                        # http://localhost:3000
```

Without an API key every AI feature degrades gracefully to its offline fallback, so the app remains fully usable. `npm run build && npm start` for a production build.

**The tests:**

```
npm run test:logic
```

Expected output: one `PASS` line per test and a final `92 passed, 0 failed, 92 total`, exiting `0` on success and `1` on any failure. (`lib/logic.test.js` is the original zero-dependency suite, unchanged.)

## Honest limitations & next steps

Being plain about what this is: the occupancy data is a simulated random walk, not sensor input; **Meridian Field is a fictional venue** with a fictional layout; the venue graph the route finder searches is a hand-built 8-node approximation, not a real floor plan. AI calls now go through server-side API routes holding the key, but the per-IP rate limiter is in-memory — it does not survive multi-instance scaling and would need a shared store (e.g. Redis) in a real deployment. Advisory and incident state is per-browser, not shared across real clients. Volunteer verification follows the security handoff's shape — no ID documents, selfies, or biometric data are ever collected, and the pending-to-verified step is an explicit, clearly-labeled demo control standing in for the organizer's invitation flow (a real deployment issues single-use roster invitations server-side).

Concrete next steps:

1. **Real sensor integration** — replace the simulated occupancy walk with gate turnstile counts and computer-vision crowd density feeds, keeping `occupancyStatus()` as the shared classification layer and feeding the same numbers into the route finder's edge weights.
2. **Finer-grained venue graph** — extend `ROUTE_NODES`/`ROUTE_EDGES` from today's 8 zone-level nodes to a real floor-plan graph (individual hallways, restrooms, first aid points), and set a fan's position via QR/NFC checkpoint scans instead of the current self-reported zone.
3. **Crowd forecasting** — instead of routing on current occupancy, predict occupancy 5-10 minutes out (time-series or graph-based models fed by match events) so the route finder avoids a bottleneck before it forms, not after.
4. **Live transit APIs** — swap the static shuttle/metro strings for GTFS-realtime feeds so the fan companion and ticker reflect actual departures and disruptions.
5. **Staff authentication and roles** — put the ops command center behind SSO with per-role permissions (volunteer vs. supervisor vs. ops lead) and an audited advisory-broadcast approval step.
6. **Load and failure testing** — soak-test the API proxy at match-day concurrency, chaos-test the offline fallbacks, and add end-to-end tests for the cross-surface advisory and escalation flows.
