"use client";

import { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { Reveal } from "@/components/ui/Reveal";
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
    setMessages((m) => [...m, { role: "user", text }, { role: "assistant", text: "…" }]);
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
    <Reveal className="panel">
      <span className="agent-tag">Fan Concierge Agent</span>
      <div className="fan-zone-row">
        <label htmlFor="fan-zone">I&apos;m currently near</label>
        <select
          id="fan-zone"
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
      </div>

      {adv && (
        <div className={"advisory-banner adv-" + adv.severity} aria-live="polite">
          <strong>
            {(SEV_LABELS[adv.severity] || "Notice") + " · " + adv.zoneLabel}
          </strong>
          <span>{adv.translations[language] || adv.translations.English}</span>
        </div>
      )}

      <div className="chips">
        <button className="chip" onClick={() => sendFanMessage("What is the fastest accessible route from Gate C to a wheelchair-accessible seat in Section 114?")}>
          ♿ Accessible route to my seat
        </button>
        <button className="chip" onClick={() => sendFanMessage("Where is the nearest water refill or cooling station to Gate B?")}>
          💧 Nearest water station
        </button>
        <button className="chip" onClick={() => sendFanMessage("When is the next shuttle from the stadium to downtown, and where do I board it?")}>
          🚌 Next shuttle downtown
        </button>
        <button className="chip" onClick={() => sendFanMessage("Give me one practical sustainability tip for attending today's match.")}>
          🌱 Sustainability tip
        </button>
      </div>

      <div className="chat-window i18n-skip" ref={chatRef} role="log" aria-live="polite" aria-label="Fan chat messages">
        {messages.map((m, i) => (
          <div key={i} className={"msg " + m.role}>
            {/* the welcome bubble follows the selected language, same as the
                original swapping fanWelcomeMsg's text on language change */}
            <p>{m.isWelcome ? WELCOME_I18N[language] || WELCOME_I18N.English : m.text}</p>
            {m.note && <small className="msg-note">{m.note}</small>}
          </div>
        ))}
      </div>

      <div className="chat-input-row">
        <label className="sr-only" htmlFor="fan-input">
          Ask the fan assistant
        </label>
        <textarea
          id="fan-input"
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
          className="icon-btn"
          aria-pressed={listening}
          aria-label="Voice input"
          title={speechSupported.sr ? "Voice input" : "Voice input is not supported in this browser"}
          disabled={!speechSupported.sr}
          onClick={onMicClick}
        >
          🎤
        </button>
        <button
          className="icon-btn"
          aria-pressed={tts}
          aria-label="Read replies aloud"
          title={speechSupported.tts ? "Read replies aloud" : "Text-to-speech is not supported in this browser"}
          disabled={!speechSupported.tts}
          onClick={() => {
            if (tts) window.speechSynthesis?.cancel();
            toggleTts();
          }}
        >
          🔊
        </button>
        <button className="wine-btn" style={{ padding: "13px 24px" }} disabled={busy} onClick={submit}>
          Send
        </button>
      </div>
    </Reveal>
  );
}
