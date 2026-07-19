"use client";

import { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { allowCall } from "@/hooks/useRateLimitedAction";
import { postAi } from "@/hooks/useAiCall";
import { ZONE_LIST } from "@/lib/helpers";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { sanitizeUserText, answerFromKBFallback, STADIUM_KB, LANG_CODES, isValidZoneId } from "@/lib/logic.js";

const WELCOME_I18N: Record<string, string> = {
  English: "Welcome to Meridian Field. Ask me about routes, gates, transport, water stations, or accessibility — in any of the seven languages above.",
  Spanish: "Bienvenido a Meridian Field. Pregúntame sobre rutas, puertas, transporte, estaciones de agua o accesibilidad, en cualquiera de los siete idiomas de arriba.",
  Portuguese: "Bem-vindo ao Meridian Field. Pergunte-me sobre rotas, portões, transporte, estações de água ou acessibilidade, em qualquer um dos sete idiomas acima.",
  French: "Bienvenue à Meridian Field. Posez-moi des questions sur les itinéraires, les portes, le transport, les points d'eau ou l'accessibilité, dans l'une des sept langues ci-dessus.",
  Hindi: "मेरिडियन फील्ड में आपका स्वागत है। मार्गों, गेटों, परिवहन, पानी के स्टेशनों या पहुँच-योग्यता के बारे में मुझसे ऊपर दी गई सात भाषाओं में से किसी में भी पूछें।",
  Japanese: "メリディアン・フィールドへようこそ。ルート、ゲート、交通機関、給水所、アクセシビリティについて、上記の7つの言語のいずれかでお尋ねください。",
  Arabic: "مرحبًا بك في ميريديان فيلد. اسألني عن المسارات أو البوابات أو وسائل النقل أو محطات المياه أو إمكانية الوصول — بأي من اللغات السبع أعلاه.",
};

interface ChatMsg {
  role: "user" | "assistant" | "error";
  text: string;
  note?: string;
  isWelcome?: boolean;
}

const SEV_LABELS: Record<string, string> = { notice: "Notice", elevated: "Elevated", critical: "Critical" };
const SEV_STYLES: Record<string, string> = {
  notice: "border-line text-ink",
  elevated: "border-z-elevated/60 text-z-elevated",
  critical: "border-z-critical/60 text-z-critical",
};

/* A distress signal deserves reassurance before any network round trip,
   not after — this is local and instant, never gated on the AI call. */
const DISTRESS_PATTERN =
  /dizzy|can'?t breathe|chest pain|unconscious|passed out|bleeding|choking|seizure|allergic reaction|heart attack|collapsed/i;
const DISTRESS_REASSURANCE =
  "Help is close. If this is an emergency, flag the nearest steward or staff member right now — don't wait for a reply here. I'm looking up guidance too.";

const QUICK_PROMPTS: { label: string; prompt: string }[] = [
  {
    label: "Accessible route to my seat",
    prompt: "What is the fastest accessible route from Gate C to a wheelchair-accessible seat in Section 114?",
  },
  { label: "Nearest water station", prompt: "Where is the nearest water refill or cooling station to Gate B?" },
  {
    label: "Next shuttle downtown",
    prompt: "When is the next shuttle from the stadium to downtown, and where do I board it?",
  },
  { label: "Sustainability tip", prompt: "Give me one practical sustainability tip for attending today's match." },
];

/* Minimal typings for the vendor-prefixed Web Speech API. */
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: { results?: { [i: number]: { [i: number]: { transcript: string } } } }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start(): void;
  stop(): void;
}

export function FanChatPanel() {
  const fanZone = useStore((s) => s.fanZone);
  const setFanZone = useStore((s) => s.setFanZone);
  const language = useStore((s) => s.language);
  const tts = useStore((s) => s.tts);
  const toggleTts = useStore((s) => s.toggleTts);
  const advisories = useStore((s) => s.advisories);

  const [messages, setMessages] = useState<ChatMsg[]>([
    { role: "assistant", text: WELCOME_I18N.English, isWelcome: true },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const chatRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  // Client-only component (mounted with ssr:false), so the browser
  // capabilities can be read once at first render.
  const [speechSupported] = useState(() => {
    if (typeof window === "undefined") return { sr: false, tts: false };
    const w = window as unknown as Record<string, unknown>;
    return {
      sr: !!(w.SpeechRecognition || w.webkitSpeechRecognition),
      tts: "speechSynthesis" in window && "SpeechSynthesisUtterance" in window,
    };
  });

  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [messages]);

  function maybeSpeak(text: string) {
    const state = useStore.getState();
    if (!state.tts || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = (LANG_CODES as Record<string, string>)[state.language] || "en-US";
      window.speechSynthesis.speak(u);
    } catch {
      /* speech is best-effort */
    }
  }

  async function sendFanMessage(raw: string) {
    const text = sanitizeUserText(raw, 500);
    if (!text || busy) return;
    if (!allowCall("fan-chat", 2500)) return;
    setBusy(true);
    const distress = DISTRESS_PATTERN.test(text);
    setMessages((m) => [
      ...m,
      { role: "user", text },
      ...(distress ? [{ role: "assistant" as const, text: DISTRESS_REASSURANCE }] : []),
      { role: "assistant", text: "…" },
    ]);
    const state = useStore.getState();
    try {
      const { reply } = await postAi<{ reply: string }>("/api/fan-chat", {
        message: text,
        zone: state.fanZone,
        language: state.language,
        simpleLanguage: state.simpleLanguage,
        occupancy: state.occupancy,
      });
      setMessages((m) => [...m.slice(0, -1), { role: "assistant", text: reply }]);
      maybeSpeak(reply);
    } catch {
      const fallback = answerFromKBFallback(text, STADIUM_KB, state.language);
      setMessages((m) => [
        ...m.slice(0, -1),
        { role: "assistant", text: fallback, note: "From the offline venue guide — the AI assistant could not be reached." },
      ]);
      maybeSpeak(fallback);
    } finally {
      setBusy(false);
    }
  }

  function onMicClick() {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      return;
    }
    const w = window as unknown as Record<string, unknown>;
    const SR = (w.SpeechRecognition || w.webkitSpeechRecognition) as { new (): SpeechRecognitionLike } | undefined;
    if (!SR) return;
    const recognition = new SR();
    recognitionRef.current = recognition;
    recognition.lang = (LANG_CODES as Record<string, string>)[useStore.getState().language] || "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (ev) => {
      if (ev.results && ev.results[0] && ev.results[0][0]) {
        setInput(ev.results[0][0].transcript);
        document.getElementById("fan-input")?.focus();
      }
    };
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    recognition.start();
    setListening(true);
  }

  const adv = advisories.find((a) => a.zoneId === "all" || a.zoneId === fanZone);

  const submit = () => {
    const value = input;
    setInput("");
    sendFanMessage(value);
  };

  return (
    <div className="blade console flex h-full flex-col p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="agent-tag">Fan Concierge Agent</span>
        <span className="flex items-center gap-2 text-[13px] text-muted">
          <label htmlFor="fan-zone">I&apos;m currently near</label>
          <select
            id="fan-zone"
            className="field !w-auto !py-1.5 text-[13px]"
            value={fanZone}
            onChange={(e) => {
              if (isValidZoneId(e.target.value, ZONE_LIST.map((z) => z.id))) setFanZone(e.target.value);
            }}
          >
            {ZONE_LIST.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </select>
        </span>
      </div>

      {adv && (
        <div
          className={"mt-4 rounded border px-3 py-2 text-[13px] " + (SEV_STYLES[adv.severity] || SEV_STYLES.notice)}
          aria-live="polite"
        >
          <strong className="mr-2">{(SEV_LABELS[adv.severity] || "Notice") + " / " + adv.zoneLabel}</strong>
          <span>{adv.translations[language] || adv.translations.English}</span>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((q) => (
          <button key={q.label} className="chip" onClick={() => sendFanMessage(q.prompt)}>
            {q.label}
          </button>
        ))}
      </div>

      <div
        ref={chatRef}
        role="log"
        aria-live="polite"
        aria-label="Fan chat messages"
        className="i18n-skip mt-4 h-64 flex-1 space-y-3 overflow-y-auto rounded border border-line-soft bg-pitch/60 p-4"
      >
        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
            <div
              className={
                "max-w-[85%] rounded px-3 py-2 text-[13.5px] leading-relaxed " +
                (m.role === "user" ? "bg-volt text-pitch" : "bg-surface-2 text-ink")
              }
            >
              {/* the welcome bubble follows the selected language */}
              <p className="m-0">{m.isWelcome ? WELCOME_I18N[language] || WELCOME_I18N.English : m.text}</p>
              {m.note && <small className="mt-1 block text-[11.5px] text-muted">{m.note}</small>}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 flex items-end gap-2">
        <label className="sr-only" htmlFor="fan-input">
          Ask the fan assistant
        </label>
        <textarea
          id="fan-input"
          className="field flex-1 resize-none"
          maxLength={500}
          rows={2}
          placeholder="Ask about routes, transport, food, accessibility…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
        />
        <button
          className="chip !py-3"
          aria-pressed={listening}
          aria-label="Voice input"
          title={speechSupported.sr ? "Voice input" : "Voice input is not supported in this browser"}
          disabled={!speechSupported.sr}
          onClick={onMicClick}
        >
          {listening ? "Stop" : "Voice"}
        </button>
        <button
          className="chip !py-3"
          aria-pressed={tts}
          aria-label="Read replies aloud"
          title={speechSupported.tts ? "Read replies aloud" : "Text-to-speech is not supported in this browser"}
          disabled={!speechSupported.tts}
          onClick={() => {
            if (tts) {
              window.speechSynthesis?.cancel();
            } else {
              // Speak once, synchronously, inside this click — not inside the
              // later async AI-reply callback. Browsers tie speechSynthesis
              // permission to a direct user gesture; calling it only after an
              // awaited fetch resolves can silently be blocked. This both
              // confirms the toggle worked and "warms up" the engine so the
              // reply that follows is allowed to speak too.
              try {
                window.speechSynthesis?.cancel();
                const confirmUtterance = new SpeechSynthesisUtterance("Reading replies aloud.");
                confirmUtterance.lang = (LANG_CODES as Record<string, string>)[language] || "en-US";
                window.speechSynthesis?.speak(confirmUtterance);
              } catch {
                /* best-effort — the toggle still switches state either way */
              }
            }
            toggleTts();
          }}
        >
          Speak
        </button>
        <button className="btn btn-volt" disabled={busy} onClick={submit}>
          Send
        </button>
      </div>
    </div>
  );
}
