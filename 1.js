
"use strict";

/* ============================================================
   StadiumSense AI — application layer (Qatar-replica frontend)
   ============================================================ */

const ZONE_IDS = ZONES.map(function (z) { return z.id; });
const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const HOVER_CAPABLE = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

const state = {
  occupancy: {
    "gate-a": 42, "gate-b": 35, "gate-c": 71, "gate-d": 28,
    "concourse-n": 55, "concourse-s": 48, "section-100s": 63, "section-130s": 38
  },
  incidents: [],        // newest first: { id, zoneId, zoneName, severity, category, summary, recommendedAction, rationale, timestampMs }
  advisories: [],       // newest first, max 3: { id, zoneId, zoneLabel, severity, translations, timestampMs }
  shuttleMins: 12,
  cups: 1284,
  weather: "CLEAR SKIES 24°C",
  language: "English",
  fanZone: "gate-a",
  simpleLanguage: false,
  tts: false,
  volunteer: null,      // set on verified check-in: { name, id, languages }
  volunteerTasks: [      // newest first: { id, zoneId, title, description, languagesNeeded, status: "open"|"claimed"|"done", assignee, createdMs }
    { id: "t-1", zoneId: "gate-c", title: "Guide fans through the south plaza surge", description: "Gate C is running hot pre-kickoff — help direct arriving fans toward the shorter Gate B line.", languagesNeeded: ["English", "Spanish"], status: "open", assignee: null, createdMs: Date.now() - 240000 },
    { id: "t-2", zoneId: "section-100s", title: "Escort a wheelchair-accessible group to Section 114", description: "Family of four, one wheelchair user, requested an escort from Gate C.", languagesNeeded: ["English", "Hindi"], status: "open", assignee: null, createdMs: Date.now() - 120000 },
    { id: "t-3", zoneId: "gate-b", title: "Staff the sensory-friendly lane", description: "Two-hour shift supporting fans using the sensory-friendly entrance at Gate B.", languagesNeeded: ["English"], status: "claimed", assignee: { name: "Amara O.", volunteerId: "V-2210", languages: ["English", "French"] }, createdMs: Date.now() - 600000 }
  ],
  matches: [
    { home: "MEX", away: "BRA", scoreH: 1, scoreA: 1, minute: 63, live: true },
    { home: "USA", away: "JPN", scoreH: 0, scoreA: 2, minute: 41, live: true },
    { home: "FRA", away: "ARG", scoreH: 3, scoreA: 2, minute: 78, live: true }
  ]
};

/* ---------------- helpers ---------------- */

const lastCallAt = {};
function allowCall(key, minMs) {
  const now = Date.now();
  if (lastCallAt[key] && now - lastCallAt[key] < minMs) return false;
  lastCallAt[key] = now;
  return true;
}

function zoneName(zoneId) {
  const z = ZONES.find(function (zz) { return zz.id === zoneId; });
  return z ? z.name : zoneId;
}

function occupancySnapshot() {
  const snap = {};
  ZONES.forEach(function (z) { snap[z.name] = state.occupancy[z.id]; });
  return snap;
}

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/* Single Claude API entry point: fixed model, capped tokens, hard timeout.
   No API key is set here — the hosting environment authenticates the call. */
async function callClaude(systemPrompt, userText) {
  const controller = new AbortController();
  const timer = setTimeout(function () { controller.abort(); }, 8500);
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 1000,
        system: systemPrompt,
        messages: [{ role: "user", content: userText }]
      }),
      signal: controller.signal
    });
    if (!res.ok) throw new Error("API error " + res.status);
    const data = await res.json();
    const text = (data.content || [])
      .filter(function (b) { return b.type === "text"; })
      .map(function (b) { return b.text; })
      .join("\n")
      .trim();
    if (!text) throw new Error("Empty model response");
    return text;
  } finally {
    clearTimeout(timer);
  }
}

/* Tolerant strict-JSON extraction: strips accidental code fences, then parses. */
function parseStrictJSON(raw) {
  let t = String(raw).trim();
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) throw new Error("No JSON object in response");
  return JSON.parse(t.slice(start, end + 1));
}

/* All user- and model-authored text goes through textContent — never innerHTML. */
function appendMessage(container, role, text, note) {
  const wrap = document.createElement("div");
  wrap.className = "msg " + role;
  const p = document.createElement("p");
  p.textContent = text;
  wrap.appendChild(p);
  if (note) {
    const small = document.createElement("small");
    small.className = "msg-note";
    small.textContent = note;
    wrap.appendChild(small);
  }
  container.appendChild(wrap);
  container.scrollTop = container.scrollHeight;
  return { wrap: wrap, body: p };
}

function addNote(msg, text) {
  const small = document.createElement("small");
  small.className = "msg-note";
  small.textContent = text;
  msg.wrap.appendChild(small);
}

/* ---------------- scroll effects: reveal + hero parallax + 3D tilt ---------------- */

const revealObserver = new IntersectionObserver(function (entries) {
  entries.forEach(function (en) {
    if (en.isIntersecting) {
      en.target.classList.add("in");
      revealObserver.unobserve(en.target);
    }
  });
}, { threshold: 0.14 });

document.querySelectorAll(".reveal").forEach(function (el) {
  revealObserver.observe(el);
});

if (REDUCED_MOTION) {
  // No motion: also stop the pitch ball's SMIL animation while keeping data live.
  document.querySelectorAll("#pitch-ball animateMotion").forEach(function (a) { a.remove(); });
}

/* Hero parallax: player, trophy and ghost word drift at different depths.
   Computed synchronously on scroll (rAF can be suspended in background tabs)
   with an rAF pass on top purely for frame-aligned smoothing. */
const heroPlayer = document.getElementById("hero-player");
const heroTrophy = document.getElementById("hero-trophy");
const ghostWord = document.getElementById("ghost-word");

if (!REDUCED_MOTION && heroPlayer) {
  const applyParallax = function () {
    const y = window.scrollY;
    heroPlayer.style.transform = "translate3d(0," + (y * 0.16) + "px,0) rotate(" + (y * 0.008) + "deg)";
    heroTrophy.style.transform = "translate3d(0," + (y * 0.06) + "px,0)";
    if (ghostWord) ghostWord.style.transform = "translate3d(" + (y * -0.05) + "px,0,0)";
  };
  let parallaxRaf = false;
  const onParallaxScroll = function () {
    applyParallax();
    if (parallaxRaf) return;
    parallaxRaf = true;
    requestAnimationFrame(function () { parallaxRaf = false; applyParallax(); });
  };
  window.addEventListener("scroll", onParallaxScroll, { passive: true });
  applyParallax();
}

/* 3D tilt on cards (pointer devices only, motion allowed only) */
if (!REDUCED_MOTION && HOVER_CAPABLE) {
  document.querySelectorAll(".tilt").forEach(function (card) {
    card.addEventListener("pointermove", function (e) {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = "perspective(700px) rotateY(" + (px * 9) + "deg) rotateX(" + (py * -9) + "deg) translateY(-4px)";
    });
    card.addEventListener("pointerleave", function () {
      card.style.transform = "";
    });
  });
}

/* players carousel arrows */
const playersTrack = document.getElementById("players-track");
document.getElementById("players-prev").addEventListener("click", function () {
  playersTrack.scrollBy({ left: -380, behavior: REDUCED_MOTION ? "auto" : "smooth" });
});
document.getElementById("players-next").addEventListener("click", function () {
  playersTrack.scrollBy({ left: 380, behavior: REDUCED_MOTION ? "auto" : "smooth" });
});

/* ---------------- ticker ---------------- */

const tickerA = document.getElementById("ticker-a");
const tickerB = document.getElementById("ticker-b");
const tickerSr = document.getElementById("ticker-sr");

function matchLine() {
  const m = state.matches[0];
  return m.home + " " + m.scoreH + "-" + m.scoreA + " " + m.away + " " + (m.live ? m.minute + "'" : "FT");
}

function updateTicker() {
  const line = "⚽ " + matchLine() + "  ·  GATE C " + state.occupancy["gate-c"] + "%  ·  NEXT SHUTTLE " +
    state.shuttleMins + " MIN  ·  " + state.weather + "  ·  OPEN INCIDENTS " + state.incidents.length +
    "  ·  REUSABLE CUPS TODAY " + state.cups;
  tickerA.textContent = line;
  tickerB.textContent = line;
  tickerSr.textContent = "Score: " + matchLine() + ". Gate C occupancy " + state.occupancy["gate-c"] +
    " percent. Next shuttle in " + state.shuttleMins + " minutes. Clear skies, 24 degrees. " +
    state.incidents.length + " open incidents. " + state.cups + " reusable cups used today.";
}

/* ---------------- header toggles ---------------- */

const langSelect = document.getElementById("lang-select");
langSelect.addEventListener("change", function () {
  state.language = langSelect.value;
  renderFanAdvisory();
  if (fanWelcomeMsg) fanWelcomeMsg.body.textContent = WELCOME_I18N[state.language] || WELCOME_I18N.English;
});

const simpleToggle = document.getElementById("simple-toggle");
const simpleToggleAnnounce = document.getElementById("simple-toggle-announce");
simpleToggle.addEventListener("click", function () {
  state.simpleLanguage = !state.simpleLanguage;
  simpleToggle.setAttribute("aria-pressed", state.simpleLanguage ? "true" : "false");
  simpleToggleAnnounce.textContent = state.simpleLanguage ?
    "Simple language on — new Fan Companion and SOP assistant replies will use short sentences and plain words." :
    "Simple language off.";
});

const contrastToggle = document.getElementById("contrast-toggle");
contrastToggle.addEventListener("click", function () {
  const on = document.documentElement.classList.toggle("hc");
  contrastToggle.setAttribute("aria-pressed", on ? "true" : "false");
});

/* ---------------- zone selects ---------------- */

function fillZoneSelect(select, includeAll) {
  while (select.firstChild) select.removeChild(select.firstChild);
  if (includeAll) {
    const optAll = document.createElement("option");
    optAll.value = "all";
    optAll.textContent = "All zones";
    select.appendChild(optAll);
  }
  ZONES.forEach(function (z) {
    const opt = document.createElement("option");
    opt.value = z.id;
    opt.textContent = z.name;
    select.appendChild(opt);
  });
}

const fanZoneSelect = document.getElementById("fan-zone");
const incidentZoneSelect = document.getElementById("incident-zone");
const advZoneSelect = document.getElementById("adv-zone");
const taskZoneSelect = document.getElementById("task-zone");
fillZoneSelect(fanZoneSelect, false);
fillZoneSelect(incidentZoneSelect, false);
fillZoneSelect(advZoneSelect, true);
fillZoneSelect(taskZoneSelect, false);
fanZoneSelect.value = state.fanZone;

fanZoneSelect.addEventListener("change", function () {
  if (!isValidZoneId(fanZoneSelect.value, ZONE_IDS)) return;
  state.fanZone = fanZoneSelect.value;
  renderFanAdvisory();
});

/* ---------------- route finder (A* over the venue graph) ---------------- */

const routeFromSelect = document.getElementById("route-from");
const routeToSelect = document.getElementById("route-to");
const routeModeSelect = document.getElementById("route-mode");
const routeForm = document.getElementById("route-form");
const routeStatus = document.getElementById("route-status");
const routeStepsList = document.getElementById("route-steps");
const routeExplain = document.getElementById("route-explain");

fillZoneSelect(routeFromSelect, false);
fillZoneSelect(routeToSelect, false);
routeFromSelect.value = state.fanZone;
routeToSelect.value = "section-100s";

/* "From" tracks the fan's self-reported zone by default — on a real
   deployment this is the QR/NFC checkpoint scan setting current position;
   here the existing zone selector already plays that role. */
fanZoneSelect.addEventListener("change", function () {
  if (isValidZoneId(fanZoneSelect.value, ZONE_IDS)) routeFromSelect.value = fanZoneSelect.value;
});

const ROUTE_SYSTEM = "You are the wayfinding assistant for " + STADIUM_KB.venue + ". " +
  "You will be given an already-computed route as JSON (steps with zone names, distance, mode of travel, and whether each leg is currently busy) — never invent or alter the route, distances, or step order, only explain it. " +
  "Explain the route in one short, warm paragraph a fan can follow while walking, noting briefly why this route was chosen (e.g. avoids stairs, avoids crowding) where the data supports it. Keep it under 70 words.";

let lastRoute = null; // { fromId, toId, mode } of the most recently displayed route, refreshed live as occupancy changes

function renderRouteSteps(result) {
  while (routeStepsList.firstChild) routeStepsList.removeChild(routeStepsList.firstChild);
  describeRoute(result).forEach(function (line) {
    const li = document.createElement("li");
    li.textContent = line;
    routeStepsList.appendChild(li);
  });
}

/* Re-run the same route against current occupancy on every crowd tick so a
   displayed route's steps and totals stay live — without re-spending an AI
   call on the explanation each time. */
function refreshActiveRoute() {
  if (!lastRoute) return;
  renderRouteSteps(findRoute(lastRoute.fromId, lastRoute.toId, lastRoute.mode, state.occupancy));
}

routeForm.addEventListener("submit", async function (e) {
  e.preventDefault();
  const fromId = routeFromSelect.value;
  const toId = routeToSelect.value;
  const mode = routeModeSelect.value;
  if (!isValidZoneId(fromId, ZONE_IDS) || !isValidZoneId(toId, ZONE_IDS)) return;
  if (!allowCall("route-finder", 2500)) return;

  const result = findRoute(fromId, toId, mode, state.occupancy);
  lastRoute = { fromId: fromId, toId: toId, mode: mode };
  renderRouteSteps(result);
  routeExplain.textContent = "";

  if (!result.reachable) {
    routeStatus.textContent = "No route found for that combination.";
    return;
  }
  routeStatus.textContent = "Route ready.";

  const payload = {
    priority: (ROUTE_MODES[mode] || {}).label || mode,
    from: nodeLabel(fromId),
    to: nodeLabel(toId),
    totalDistanceMeters: result.totalDistance,
    totalTimeSeconds: result.totalTimeSec,
    steps: result.steps.map(function (s) {
      return {
        to: nodeLabel(s.to),
        distanceMeters: s.distance,
        via: s.lift ? "lift" : (s.stairs ? "stairs" : "walkway"),
        busy: s.crowd >= 0.65
      };
    })
  };

  try {
    routeExplain.textContent = await callClaude(ROUTE_SYSTEM, JSON.stringify(payload));
  } catch (err) {
    routeExplain.textContent = describeRoute(result).join(" ") + " (Offline routing summary — the AI assistant could not be reached.)";
  }
});

/* ---------------- fan advisory banner ---------------- */

const fanAdvisory = document.getElementById("fan-advisory");
const fanAdvisoryLabel = document.getElementById("fan-advisory-label");
const fanAdvisoryText = document.getElementById("fan-advisory-text");
const SEV_LABELS = { notice: "Notice", elevated: "Elevated", critical: "Critical" };

function renderFanAdvisory() {
  const adv = state.advisories.find(function (a) {
    return a.zoneId === "all" || a.zoneId === state.fanZone;
  });
  if (!adv) {
    fanAdvisory.hidden = true;
    fanAdvisoryLabel.textContent = "";
    fanAdvisoryText.textContent = "";
    return;
  }
  fanAdvisory.hidden = false;
  fanAdvisory.className = "advisory-banner adv-" + adv.severity;
  fanAdvisoryLabel.textContent = (SEV_LABELS[adv.severity] || "Notice") + " · " + adv.zoneLabel;
  fanAdvisoryText.textContent = adv.translations[state.language] || adv.translations.English;
}

/* ---------------- fan chat ---------------- */

const fanChat = document.getElementById("fan-chat");
const fanInput = document.getElementById("fan-input");
const fanSend = document.getElementById("fan-send");

const WELCOME_I18N = {
  English: "Welcome to Meridian Field. Ask me about routes, gates, transport, water stations, or accessibility — in any of the seven languages above.",
  Spanish: "Bienvenido a Meridian Field. Pregúntame sobre rutas, puertas, transporte, estaciones de agua o accesibilidad, en cualquiera de los siete idiomas de arriba.",
  Portuguese: "Bem-vindo ao Meridian Field. Pergunte-me sobre rotas, portões, transporte, estações de água ou acessibilidade, em qualquer um dos sete idiomas acima.",
  French: "Bienvenue à Meridian Field. Posez-moi des questions sur les itinéraires, les portes, le transport, les points d'eau ou l'accessibilité, dans l'une des sept langues ci-dessus.",
  Hindi: "मेरिडियन फील्ड में आपका स्वागत है। मार्गों, गेटों, परिवहन, पानी के स्टेशनों या पहुँच-योग्यता के बारे में मुझसे ऊपर दी गई सात भाषाओं में से किसी में भी पूछें।",
  Japanese: "メリディアン・フィールドへようこそ。ルート、ゲート、交通機関、給水所、アクセシビリティについて、上記の7つの言語のいずれかでお尋ねください。",
  Arabic: "مرحبًا بك في ميريديان فيلد. اسألني عن المسارات أو البوابات أو وسائل النقل أو محطات المياه أو إمكانية الوصول — بأي من اللغات السبع أعلاه."
};

const fanWelcomeMsg = appendMessage(fanChat, "assistant", WELCOME_I18N.English);

function buildFanSystemPrompt() {
  let p = "You are the on-site fan assistant for " + STADIUM_KB.venue + " during FIFA World Cup 2026. ";
  p += "Answer ONLY from the venue facts provided at the end of this prompt. If the facts do not cover the question, say you are not certain and advise the fan to ask staff — never invent details. ";
  p += "The fan is currently near: " + zoneName(state.fanZone) + ". ";
  p += "Current zone occupancy snapshot (percent full): " + JSON.stringify(occupancySnapshot()) + ". ";
  p += "If a route or gate you would recommend is at 65% occupancy or higher, proactively suggest a less congested alternative and briefly say why. ";
  p += "Respond in " + state.language + ". ";
  if (state.simpleLanguage) p += "Use simple language: short sentences and plain everyday words. ";
  p += "Keep responses under about 100 words. ";
  p += "Venue facts (JSON): " + JSON.stringify(STADIUM_KB);
  return p;
}

let fanBusy = false;
async function sendFanMessage(raw) {
  const text = sanitizeUserText(raw, 500);
  if (!text || fanBusy) return;
  if (!allowCall("fan-chat", 2500)) return;
  fanBusy = true;
  fanSend.disabled = true;
  appendMessage(fanChat, "user", text);
  const pending = appendMessage(fanChat, "assistant", "…");
  try {
    const reply = await callClaude(buildFanSystemPrompt(), text);
    pending.body.textContent = reply;
    maybeSpeak(reply);
  } catch (err) {
    const fallback = answerFromKBFallback(text, STADIUM_KB, state.language);
    pending.body.textContent = fallback;
    addNote(pending, "From the offline venue guide — the AI assistant could not be reached.");
    maybeSpeak(fallback);
  } finally {
    fanBusy = false;
    fanSend.disabled = false;
    fanChat.scrollTop = fanChat.scrollHeight;
  }
}

fanSend.addEventListener("click", function () {
  const value = fanInput.value;
  fanInput.value = "";
  sendFanMessage(value);
});

fanInput.addEventListener("keydown", function (e) {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    const value = fanInput.value;
    fanInput.value = "";
    sendFanMessage(value);
  }
});

document.getElementById("fan-chips").addEventListener("click", function (e) {
  const btn = e.target.closest("button[data-prompt]");
  if (btn) sendFanMessage(btn.dataset.prompt);
});

/* ---------------- voice: speech-to-text and text-to-speech ---------------- */

const micBtn = document.getElementById("mic-btn");
const ttsBtn = document.getElementById("tts-btn");
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
let listening = false;

if (SR) {
  micBtn.addEventListener("click", function () {
    if (listening && recognition) {
      recognition.stop();
      return;
    }
    recognition = new SR();
    recognition.lang = LANG_CODES[state.language] || "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = function (ev) {
      if (ev.results && ev.results[0] && ev.results[0][0]) {
        fanInput.value = ev.results[0][0].transcript;
        fanInput.focus();
      }
    };
    recognition.onend = function () {
      listening = false;
      micBtn.setAttribute("aria-pressed", "false");
    };
    recognition.onerror = function () {
      listening = false;
      micBtn.setAttribute("aria-pressed", "false");
    };
    recognition.start();
    listening = true;
    micBtn.setAttribute("aria-pressed", "true");
  });
} else {
  micBtn.disabled = true;
  micBtn.title = "Voice input is not supported in this browser";
}

if ("speechSynthesis" in window && "SpeechSynthesisUtterance" in window) {
  ttsBtn.addEventListener("click", function () {
    state.tts = !state.tts;
    ttsBtn.setAttribute("aria-pressed", state.tts ? "true" : "false");
    if (!state.tts) window.speechSynthesis.cancel();
  });
} else {
  ttsBtn.disabled = true;
  ttsBtn.title = "Text-to-speech is not supported in this browser";
}

function maybeSpeak(text) {
  if (!state.tts || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = LANG_CODES[state.language] || "en-US";
    window.speechSynthesis.speak(u);
  } catch (err) { /* speech is best-effort */ }
}

/* ---------------- stadium bowl visualization ---------------- */

const BOWL = { cx: 320, cy: 200, rxO: 296, ryO: 186, rxI: 212, ryI: 128 };
const BOWL_ORDER = ["gate-a", "concourse-n", "gate-b", "section-100s", "gate-c", "concourse-s", "gate-d", "section-130s"];
const BOWL_SHORT = {
  "gate-a": "GATE A", "gate-b": "GATE B", "gate-c": "GATE C", "gate-d": "GATE D",
  "concourse-n": "N CONC", "concourse-s": "S CONC", "section-100s": "SEC 100s", "section-130s": "SEC 130s"
};
const ZONE_COLORS = { low: "var(--z-low)", normal: "var(--z-normal)", elevated: "var(--z-elevated)", critical: "var(--z-critical)" };

function bowlPoint(rx, ry, deg) {
  const rad = (deg - 90) * Math.PI / 180;
  return [BOWL.cx + rx * Math.cos(rad), BOWL.cy + ry * Math.sin(rad)];
}

function bowlSegmentPath(a1, a2) {
  const p1 = bowlPoint(BOWL.rxO, BOWL.ryO, a1);
  const p2 = bowlPoint(BOWL.rxO, BOWL.ryO, a2);
  const p3 = bowlPoint(BOWL.rxI, BOWL.ryI, a2);
  const p4 = bowlPoint(BOWL.rxI, BOWL.ryI, a1);
  return "M" + p1[0].toFixed(1) + " " + p1[1].toFixed(1) +
    " A" + BOWL.rxO + " " + BOWL.ryO + " 0 0 1 " + p2[0].toFixed(1) + " " + p2[1].toFixed(1) +
    " L" + p3[0].toFixed(1) + " " + p3[1].toFixed(1) +
    " A" + BOWL.rxI + " " + BOWL.ryI + " 0 0 0 " + p4[0].toFixed(1) + " " + p4[1].toFixed(1) + " Z";
}

const SVG_NS = "http://www.w3.org/2000/svg";
const bowlSegments = document.getElementById("bowl-segments");
const bowlEls = {};
const readoutList = document.getElementById("zone-readout");
const readoutEls = {};

BOWL_ORDER.forEach(function (zoneId, i) {
  const mid = i * 45;
  const a1 = mid - 22.5 + 2;
  const a2 = mid + 22.5 - 2;

  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", bowlSegmentPath(a1, a2));
  path.setAttribute("class", "zone-seg");
  path.setAttribute("stroke", "rgba(16,21,30,0.9)");
  path.setAttribute("stroke-width", "2");
  const title = document.createElementNS(SVG_NS, "title");
  path.appendChild(title);
  bowlSegments.appendChild(path);

  const rxM = (BOWL.rxO + BOWL.rxI) / 2;
  const ryM = (BOWL.ryO + BOWL.ryI) / 2;
  const pm = bowlPoint(rxM, ryM, mid);
  const label = document.createElementNS(SVG_NS, "text");
  label.setAttribute("class", "seg-label");
  label.setAttribute("x", pm[0].toFixed(1));
  label.setAttribute("y", (pm[1] - 4).toFixed(1));
  label.textContent = BOWL_SHORT[zoneId];
  bowlSegments.appendChild(label);

  const pct = document.createElementNS(SVG_NS, "text");
  pct.setAttribute("class", "seg-pct");
  pct.setAttribute("x", pm[0].toFixed(1));
  pct.setAttribute("y", (pm[1] + 13).toFixed(1));
  bowlSegments.appendChild(pct);

  bowlEls[zoneId] = { path: path, title: title, pct: pct };

  // readout row
  const li = document.createElement("li");
  const dot = document.createElement("i");
  dot.style.cssText = "width:9px;height:9px;display:inline-block;flex-shrink:0;transition:background 1.2s;";
  const rz = document.createElement("span");
  rz.className = "rz";
  rz.textContent = zoneName(zoneId);
  const rp = document.createElement("span");
  rp.className = "rp";
  const rs = document.createElement("span");
  rs.className = "rs";
  li.appendChild(dot);
  li.appendChild(rz);
  li.appendChild(rp);
  li.appendChild(rs);
  readoutList.appendChild(li);
  readoutEls[zoneId] = { dot: dot, rp: rp, rs: rs };
});

const attentionStrip = document.getElementById("attention-strip");
const attentionLabel = document.getElementById("attention-label");
const attentionText = document.getElementById("attention-text");
const bowlFigure = document.getElementById("bowl-figure");
const discPcts = document.querySelectorAll(".disc-pct[data-zone]");

function updateZoneViz() {
  const hot = [];
  BOWL_ORDER.forEach(function (zoneId) {
    const value = state.occupancy[zoneId];
    const status = occupancyStatus(value);
    const color = ZONE_COLORS[status.level];
    const els = bowlEls[zoneId];
    els.path.style.fill = color;
    els.path.setAttribute("class", "zone-seg" + (status.level === "critical" ? " critical" : ""));
    els.title.textContent = zoneName(zoneId) + " — " + value + "% (" + status.label + ")";
    els.pct.textContent = value + "%";
    const ro = readoutEls[zoneId];
    ro.dot.style.background = color;
    ro.rp.textContent = value + "%";
    ro.rs.textContent = status.label;
    ro.rs.style.color = color;
    if (status.level === "elevated" || status.level === "critical") {
      hot.push(zoneName(zoneId) + " " + value + "%");
    }
  });
  // live badges on the Discover Stadiums gate discs
  discPcts.forEach(function (el) {
    const zoneId = el.getAttribute("data-zone");
    if (state.occupancy[zoneId] !== undefined) el.textContent = state.occupancy[zoneId] + "%";
  });
  if (hot.length) {
    attentionStrip.className = "attention hot";
    attentionLabel.textContent = "Watch";
    attentionText.textContent = hot.join(" · ");
  } else {
    attentionStrip.className = "attention calm";
    attentionLabel.textContent = "All clear";
    attentionText.textContent = "Every zone is flowing normally.";
  }
  bowlFigure.setAttribute("aria-label",
    "Stadium bowl diagram. " + BOWL_ORDER.map(function (id) {
      return zoneName(id) + " " + state.occupancy[id] + " percent";
    }).join(", ") + ".");
}

/* ---------------- match + crowd simulation ---------------- */

const matchCards = document.querySelectorAll(".match-card[data-match]");
const matchScoreSr = document.getElementById("match-score");

function updateScoreboard() {
  matchCards.forEach(function (card) {
    const m = state.matches[parseInt(card.getAttribute("data-match"), 10)];
    if (!m) return;
    card.querySelector(".mc-min").textContent = m.live ? m.minute + "'" : "90'";
    const stateEl = card.querySelector(".mc-state") || card.querySelector("#match-state");
    if (stateEl) stateEl.textContent = m.live ? "LIVE" : "FULL TIME";
    card.querySelector(".mc-sh").textContent = m.scoreH;
    card.querySelector(".mc-sa").textContent = m.scoreA;
  });
  const m0 = state.matches[0];
  if (matchScoreSr) matchScoreSr.textContent = m0.scoreH + " – " + m0.scoreA;
}

function simTick() {
  ZONES.forEach(function (z) {
    const delta = Math.round(Math.random() * 8) - 4;
    state.occupancy[z.id] = Math.min(100, Math.max(2, state.occupancy[z.id] + delta));
  });
  state.shuttleMins -= 1;
  if (state.shuttleMins <= 0) state.shuttleMins = 15;
  state.cups += 3 + Math.floor(Math.random() * 10);

  state.matches.forEach(function (m) {
    if (!m.live) return;
    m.minute += 1;
    if (Math.random() < 0.05) {
      if (Math.random() < 0.5) m.scoreH += 1; else m.scoreA += 1;
    }
    if (m.minute >= 90) { m.minute = 90; m.live = false; }
  });

  updateZoneViz();
  updateTicker();
  updateScoreboard();
  refreshActiveRoute();
}

setInterval(simTick, 6000);

/* ---------------- incident intake and triage ---------------- */

const incidentForm = document.getElementById("incident-form");
const incidentText = document.getElementById("incident-text");
const incidentStatus = document.getElementById("incident-status");
const incidentFeed = document.getElementById("incident-feed");
const incidentSubmit = document.getElementById("incident-submit");

const TRIAGE_SYSTEM = "You are the incident triage assistant for stadium operations at " + STADIUM_KB.venue + ". " +
  "Respond with STRICT JSON only — no markdown, no code fences, no commentary. Use exactly this shape: " +
  '{"severity":"low|medium|high|critical","category":"safety|operations|medical|general","recommended_action":"...","summary":"...","rationale":"..."}. ' +
  "Set severity by risk to life and safety first, then operational impact. recommended_action is one concrete instruction for staff. " +
  "summary is one short sentence. rationale explains the classification in one sentence.";

const TRIAGE_SEVERITIES = ["low", "medium", "high", "critical"];
const TRIAGE_CATEGORIES = ["safety", "operations", "medical", "general"];
const SEV_RANK = { unknown: 0, low: 1, medium: 2, high: 3, critical: 4 };

const FALLBACK_ACTIONS = {
  critical: "Dispatch medical and security to the zone immediately and clear space around the incident.",
  high: "Send the nearest staff team to assess now and report back within five minutes.",
  medium: "Assign a staff member to monitor and resolve, and update the log when done.",
  low: "Log and monitor; no immediate action required.",
  unknown: "Gather more detail from the reporter and resubmit."
};

function validateTriage(obj) {
  if (!obj || typeof obj !== "object") throw new Error("Triage response is not an object");
  if (TRIAGE_SEVERITIES.indexOf(obj.severity) === -1) throw new Error("Bad severity");
  if (TRIAGE_CATEGORIES.indexOf(obj.category) === -1) throw new Error("Bad category");
  if (typeof obj.recommended_action !== "string" || !obj.recommended_action.trim()) throw new Error("Bad recommended_action");
  if (typeof obj.summary !== "string" || !obj.summary.trim()) throw new Error("Bad summary");
  if (typeof obj.rationale !== "string" || !obj.rationale.trim()) throw new Error("Bad rationale");
  return {
    severity: obj.severity,
    category: obj.category,
    recommendedAction: sanitizeUserText(obj.recommended_action, 300),
    summary: sanitizeUserText(obj.summary, 200),
    rationale: sanitizeUserText(obj.rationale, 300)
  };
}

function persistIncidents() {
  try {
    if (window.storage && typeof window.storage.set === "function") {
      window.storage.set("incidents-log", JSON.stringify(state.incidents), { shared: false });
    }
  } catch (err) { /* persistence unavailable — skip silently */ }
}

function renderIncidentItem(incident) {
  const li = document.createElement("li");
  li.className = "sev-" + incident.severity;
  const head = document.createElement("div");
  head.className = "incident-head";
  const badge = document.createElement("span");
  badge.className = "badge " + incident.severity;
  badge.textContent = incident.severity;
  const zone = document.createElement("span");
  zone.className = "incident-zone";
  zone.textContent = incident.zoneName + " · " + incident.category;
  const time = document.createElement("span");
  time.className = "incident-time";
  time.textContent = formatTime(incident.timestampMs);
  head.appendChild(badge);
  head.appendChild(zone);
  head.appendChild(time);
  const summary = document.createElement("p");
  summary.className = "incident-summary";
  summary.textContent = incident.summary;
  const action = document.createElement("p");
  action.className = "incident-action";
  action.textContent = incident.recommendedAction;
  const why = document.createElement("p");
  why.className = "incident-why";
  why.textContent = "Why: " + incident.rationale;
  li.appendChild(head);
  li.appendChild(summary);
  li.appendChild(action);
  li.appendChild(why);
  incidentFeed.insertBefore(li, incidentFeed.firstChild);
}

let incidentBusy = false;
incidentForm.addEventListener("submit", async function (e) {
  e.preventDefault();
  if (incidentBusy) return;
  const zoneId = incidentZoneSelect.value;
  if (!isValidZoneId(zoneId, ZONE_IDS)) return;
  const text = sanitizeUserText(incidentText.value, 500);
  if (!text) return;
  if (!allowCall("incident", 3000)) return;

  incidentBusy = true;
  incidentSubmit.disabled = true;
  incidentStatus.textContent = "Triaging…";

  let triage;
  let offline = false;
  try {
    const raw = await callClaude(TRIAGE_SYSTEM, "Zone: " + zoneName(zoneId) + ". Report: " + text);
    triage = validateTriage(parseStrictJSON(raw));
  } catch (err) {
    offline = true;
    const fb = classifyIncidentFallback(text);
    triage = {
      severity: fb.severity,
      category: fb.category,
      recommendedAction: FALLBACK_ACTIONS[fb.severity] || FALLBACK_ACTIONS.low,
      summary: text.length > 90 ? text.slice(0, 90) + "…" : text,
      rationale: fb.rationale
    };
  }

  const now = Date.now();
  const incident = {
    id: "inc-" + now,
    zoneId: zoneId,
    zoneName: zoneName(zoneId),
    severity: triage.severity,
    category: triage.category,
    summary: triage.summary,
    recommendedAction: triage.recommendedAction,
    rationale: triage.rationale,
    timestampMs: now
  };

  // Cluster check counts this report together with prior ones in the zone,
  // so the second report in a 10-minute window escalates visibly.
  const clustered = detectCluster(state.incidents.concat([incident]), zoneId, now, 10, 2);
  if (clustered) {
    if (SEV_RANK[incident.severity] < SEV_RANK.high) incident.severity = "high";
    incident.recommendedAction += " Escalation: multiple reports from this zone within 10 minutes — notify the zone supervisor.";
    incident.rationale += " Escalated by cluster detection: 2 or more incidents in this zone within a 10-minute window.";
  }

  state.incidents.unshift(incident);
  persistIncidents();
  renderIncidentItem(incident);
  updateTicker();
  incidentText.value = "";
  incidentStatus.textContent = offline
    ? "Triaged by offline rules — AI unavailable."
    : (clustered ? "Triaged — escalated by cluster detection." : "Triaged.");
  incidentBusy = false;
  incidentSubmit.disabled = false;
});

/* ---------------- shift briefing ---------------- */

const briefingBtn = document.getElementById("briefing-btn");
const briefingBox = document.getElementById("briefing-box");
const briefingStatus = document.getElementById("briefing-status");

const BRIEFING_SYSTEM = "You write shift handover briefings for stadium venue staff at " + STADIUM_KB.venue + ". " +
  "Write 4 to 6 sentences in plain language. Prioritize anything that needs attention first, then routine status. " +
  "No headings, no bullet points, no markdown.";

let briefingBusy = false;
briefingBtn.addEventListener("click", async function () {
  if (briefingBusy) return;
  if (!allowCall("briefing", 5000)) return;
  briefingBusy = true;
  briefingBtn.disabled = true;
  briefingStatus.textContent = "Writing briefing…";
  const recent = state.incidents.slice(0, 5).map(function (i) {
    return {
      zone: i.zoneName,
      severity: i.severity,
      summary: i.summary,
      minutesAgo: Math.round((Date.now() - i.timestampMs) / 60000)
    };
  });
  const userText = "Zone occupancy right now (percent full): " + JSON.stringify(occupancySnapshot()) +
    ". Recent incidents, newest first: " + JSON.stringify(recent) +
    (recent.length === 0 ? " (no incidents reported this shift)" : "");
  try {
    briefingBox.textContent = await callClaude(BRIEFING_SYSTEM, userText);
    briefingStatus.textContent = "";
  } catch (err) {
    briefingBox.textContent = "Briefing unavailable — the AI could not be reached. Review the live bowl and the incident log directly before handover.";
    briefingStatus.textContent = "AI unavailable.";
  }
  briefingBusy = false;
  briefingBtn.disabled = false;
});

/* ---------------- crowd advisory broadcast ---------------- */

const advForm = document.getElementById("adv-form");
const advSevSelect = document.getElementById("adv-sev");
const advText = document.getElementById("adv-text");
const advStatus = document.getElementById("adv-status");
const advList = document.getElementById("adv-list");
const advSubmit = document.getElementById("adv-submit");

const ADV_SYSTEM = "You translate stadium crowd advisories for fans. Respond with STRICT JSON only — no markdown, no code fences. " +
  'Return exactly these 7 keys: "English","Spanish","Portuguese","French","Hindi","Japanese","Arabic". ' +
  "Each value is a natural translation of the advisory in that language, under 30 words, calm and directive in tone.";

function renderAdvisories() {
  while (advList.firstChild) advList.removeChild(advList.firstChild);
  state.advisories.forEach(function (adv) {
    const li = document.createElement("li");
    const badge = document.createElement("span");
    badge.className = "badge " + (adv.severity === "notice" ? "normal" : adv.severity);
    badge.textContent = SEV_LABELS[adv.severity] || adv.severity;
    const body = document.createElement("div");
    body.className = "adv-body";
    const msg = document.createElement("p");
    msg.textContent = adv.translations.English;
    const meta = document.createElement("p");
    meta.className = "adv-meta";
    meta.textContent = adv.zoneLabel + " · " + formatTime(adv.timestampMs) + " · live in 7 languages";
    body.appendChild(msg);
    body.appendChild(meta);
    const clear = document.createElement("button");
    clear.className = "adv-clear";
    clear.type = "button";
    clear.textContent = "Clear";
    clear.setAttribute("aria-label", "Clear advisory for " + adv.zoneLabel);
    clear.addEventListener("click", function () {
      state.advisories = state.advisories.filter(function (a) { return a.id !== adv.id; });
      renderAdvisories();
      renderFanAdvisory();
    });
    li.appendChild(badge);
    li.appendChild(body);
    li.appendChild(clear);
    advList.appendChild(li);
  });
}

let advBusy = false;
advForm.addEventListener("submit", async function (e) {
  e.preventDefault();
  if (advBusy) return;
  const zoneVal = advZoneSelect.value;
  if (zoneVal !== "all" && !isValidZoneId(zoneVal, ZONE_IDS)) return;
  const severity = ["notice", "elevated", "critical"].indexOf(advSevSelect.value) !== -1 ? advSevSelect.value : "notice";
  const text = sanitizeUserText(advText.value, 300);
  if (!text) return;
  if (!allowCall("advisory", 3000)) return;

  advBusy = true;
  advSubmit.disabled = true;
  advStatus.textContent = "Translating…";

  let translations = null;
  let note = "";
  try {
    const obj = parseStrictJSON(await callClaude(ADV_SYSTEM, text));
    translations = {};
    Object.keys(LANG_CODES).forEach(function (lang) {
      if (typeof obj[lang] !== "string" || !obj[lang].trim()) throw new Error("Missing translation for " + lang);
      translations[lang] = sanitizeUserText(obj[lang], 200);
    });
  } catch (err) {
    translations = {};
    Object.keys(LANG_CODES).forEach(function (lang) { translations[lang] = text; });
    note = "Translation unavailable — broadcast in English for all languages.";
  }

  const now = Date.now();
  state.advisories.unshift({
    id: "adv-" + now,
    zoneId: zoneVal,
    zoneLabel: zoneVal === "all" ? "All zones" : zoneName(zoneVal),
    severity: severity,
    translations: translations,
    timestampMs: now
  });
  state.advisories = state.advisories.slice(0, 3);

  renderAdvisories();
  renderFanAdvisory();
  advText.value = "";
  advStatus.textContent = note || "Broadcast live.";
  advBusy = false;
  advSubmit.disabled = false;
});

/* ---------------- volunteer SOP assistant ---------------- */

const sopChat = document.getElementById("sop-chat");
const sopForm = document.getElementById("sop-form");
const sopInput = document.getElementById("sop-input");
const sopSend = document.getElementById("sop-send");

function buildSopSystemPrompt() {
  let p = "You support stadium volunteers at " + STADIUM_KB.venue + " during live operations. ";
  p += "Answer ONLY from the standard operating procedures in the JSON below. If a situation is not covered by them, ";
  p += "say so plainly and tell the volunteer to radio dispatch. Keep answers under about 80 words. ";
  if (state.simpleLanguage) p += "Use simple language: short sentences and plain everyday words. ";
  p += "Procedures (JSON): " + JSON.stringify(SOP_KB);
  return p;
}

appendMessage(sopChat, "assistant",
  "Ask about any procedure — lost child, medical, severe weather, or evacuation. If in doubt, radio dispatch.");

let sopBusy = false;
async function askSop(raw) {
  const text = sanitizeUserText(raw, 300);
  if (!text || sopBusy) return;
  if (!allowCall("sop-chat", 2500)) return;
  sopBusy = true;
  sopSend.disabled = true;
  appendMessage(sopChat, "user", text);
  const pending = appendMessage(sopChat, "assistant", "…");
  try {
    pending.body.textContent = await callClaude(buildSopSystemPrompt(), text);
  } catch (err) {
    pending.wrap.className = "msg error";
    pending.body.textContent = "The assistant could not be reached — radio dispatch now for guidance on this situation.";
  } finally {
    sopBusy = false;
    sopSend.disabled = false;
    sopChat.scrollTop = sopChat.scrollHeight;
  }
}

sopForm.addEventListener("submit", function (e) {
  e.preventDefault();
  const value = sopInput.value;
  sopInput.value = "";
  askSop(value);
});

sopInput.addEventListener("keydown", function (e) {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    const value = sopInput.value;
    sopInput.value = "";
    askSop(value);
  }
});

document.getElementById("sop-chips").addEventListener("click", function (e) {
  const btn = e.target.closest("button[data-prompt]");
  if (btn) askSop(btn.dataset.prompt);
});

/* ---------------- volunteer check-in ---------------- */

const volCheckinForm = document.getElementById("vol-checkin-form");
const volNameInput = document.getElementById("vol-name");
const volIdInput = document.getElementById("vol-id");
const volLangsInput = document.getElementById("vol-langs");
const volCheckinStatus = document.getElementById("vol-checkin-status");
const volCheckinSubmit = document.getElementById("vol-checkin-submit");

volCheckinForm.addEventListener("submit", function (e) {
  e.preventDefault();
  const name = sanitizeUserText(volNameInput.value, 60);
  const id = volIdInput.value.trim();
  const languages = parseLanguageList(volLangsInput.value);

  if (!name) {
    volCheckinStatus.textContent = "Enter your name to check in.";
    return;
  }
  if (!isValidVolunteerId(id)) {
    volCheckinStatus.textContent = "Volunteer ID must look like V-1042 (letters, dash, digits).";
    return;
  }

  state.volunteer = { name: name, id: id.toUpperCase(), languages: languages };
  volCheckinStatus.textContent = "Checked in as " + name + " (" + state.volunteer.id + ").";
  volCheckinSubmit.textContent = "Re-verify check-in";
  renderTaskBoard();
});

/* ---------------- volunteer task board ---------------- */

const taskForm = document.getElementById("task-form");
const taskTitleInput = document.getElementById("task-title");
const taskDescInput = document.getElementById("task-desc");
const taskLangsInput = document.getElementById("task-langs");
const taskStatus = document.getElementById("task-status");
const taskBoard = document.getElementById("task-board");

let taskCounter = state.volunteerTasks.length;

const TASK_STATUS_LABELS = { open: "Open", claimed: "In progress", done: "Done" };

function renderTaskBoard() {
  while (taskBoard.firstChild) taskBoard.removeChild(taskBoard.firstChild);

  state.volunteerTasks.forEach(function (task) {
    const li = document.createElement("li");

    const head = document.createElement("div");
    head.className = "task-head";
    const prId = document.createElement("span");
    prId.className = "task-pr-id";
    prId.textContent = "#" + task.id.replace("t-", "");
    const title = document.createElement("h4");
    title.textContent = task.title;
    const pill = document.createElement("span");
    pill.className = "badge " + task.status;
    pill.textContent = TASK_STATUS_LABELS[task.status] || task.status;
    head.appendChild(prId);
    head.appendChild(title);
    head.appendChild(pill);
    li.appendChild(head);

    const zone = document.createElement("p");
    zone.className = "task-zone";
    zone.textContent = zoneName(task.zoneId);
    li.appendChild(zone);

    if (task.description) {
      const desc = document.createElement("p");
      desc.className = "task-desc";
      desc.textContent = task.description;
      li.appendChild(desc);
    }

    if (task.languagesNeeded.length) {
      const tags = document.createElement("div");
      tags.className = "lang-tags";
      task.languagesNeeded.forEach(function (lang) {
        const tag = document.createElement("span");
        tag.className = "lang-tag";
        tag.textContent = lang;
        tags.appendChild(tag);
      });
      li.appendChild(tags);
    }

    const actions = document.createElement("div");
    actions.className = "task-actions";

    if (task.status === "open") {
      const btn = document.createElement("button");
      btn.className = "wine-btn";
      btn.type = "button";
      btn.textContent = "Accept task";
      btn.dataset.taskId = task.id;
      btn.dataset.action = "accept";
      actions.appendChild(btn);
      li.appendChild(actions);
    } else {
      const diff = document.createElement("div");
      diff.className = "task-diff";

      const removeLine = document.createElement("div");
      removeLine.className = "diff-line diff-remove";
      removeLine.textContent = "- assignee: unassigned";
      diff.appendChild(removeLine);

      const addLine = document.createElement("div");
      addLine.className = "diff-line diff-add";
      const langCoverage = task.assignee.languages.length ? task.assignee.languages.join(", ") : "—";
      addLine.textContent = "+ assignee: " + task.assignee.name + " (" + task.assignee.volunteerId + ") · speaks " + langCoverage;
      diff.appendChild(addLine);

      if (task.status === "done") {
        const statusRemove = document.createElement("div");
        statusRemove.className = "diff-line diff-remove";
        statusRemove.textContent = "- status: in progress";
        diff.appendChild(statusRemove);
        const statusAdd = document.createElement("div");
        statusAdd.className = "diff-line diff-add";
        statusAdd.textContent = "+ status: done";
        diff.appendChild(statusAdd);
      }
      li.appendChild(diff);

      if (task.status === "claimed" && state.volunteer && state.volunteer.id === task.assignee.volunteerId) {
        const doneBtn = document.createElement("button");
        doneBtn.className = "wine-btn";
        doneBtn.type = "button";
        doneBtn.textContent = "Mark done";
        doneBtn.dataset.taskId = task.id;
        doneBtn.dataset.action = "done";
        actions.appendChild(doneBtn);
        li.appendChild(actions);
      }
    }

    taskBoard.appendChild(li);
  });
}

taskForm.addEventListener("submit", function (e) {
  e.preventDefault();
  if (!state.volunteer) {
    taskStatus.textContent = "Verify your check-in above before submitting a task.";
    return;
  }
  const zoneId = taskZoneSelect.value;
  const title = sanitizeUserText(taskTitleInput.value, 80);
  const description = sanitizeUserText(taskDescInput.value, 300);
  const languagesNeeded = parseLanguageList(taskLangsInput.value);

  if (!isValidZoneId(zoneId, ZONE_IDS) || !title) {
    taskStatus.textContent = "Enter a zone and a task title.";
    return;
  }

  taskCounter++;
  state.volunteerTasks.unshift({
    id: "t-" + taskCounter,
    zoneId: zoneId,
    title: title,
    description: description,
    languagesNeeded: languagesNeeded,
    status: "open",
    assignee: null,
    createdMs: Date.now()
  });

  taskTitleInput.value = "";
  taskDescInput.value = "";
  taskLangsInput.value = "";
  taskStatus.textContent = "Task posted.";
  renderTaskBoard();
});

taskBoard.addEventListener("click", function (e) {
  const btn = e.target.closest("button[data-task-id]");
  if (!btn) return;
  const task = state.volunteerTasks.find(function (t) { return t.id === btn.dataset.taskId; });
  if (!task) return;

  if (!state.volunteer) {
    volCheckinStatus.textContent = "Verify your check-in above before accepting a task.";
    return;
  }

  if (btn.dataset.action === "accept" && task.status === "open") {
    task.status = "claimed";
    task.assignee = { name: state.volunteer.name, volunteerId: state.volunteer.id, languages: state.volunteer.languages };
    renderTaskBoard();
  } else if (btn.dataset.action === "done" && task.status === "claimed" && task.assignee.volunteerId === state.volunteer.id) {
    task.status = "done";
    renderTaskBoard();
  }
});

/* ---------------- init ---------------- */

updateZoneViz();
updateTicker();
updateScoreboard();
renderFanAdvisory();
renderTaskBoard();
