"use client";

import { PAGE_I18N_STATIC } from "./logic.js";

/* ---------------- whole-page translation ----------------
   Walks the rendered DOM and swaps text nodes / placeholder / aria-label
   values in place. The hand-authored PAGE_I18N_STATIC dictionary applies
   instantly and offline; the AI batch call (via /api/translate-page)
   covers the long tail.

   Two properties make this cover the WHOLE site, not just what existed at
   first paint:
   - The walk is incremental and re-runs on every translate call, so
     content that mounted late (live-data blocks, conditional sections)
     is picked up the next time a language is applied.
   - The AI cache is keyed by source string (per language), not by node
     position, so cached translations survive DOM changes and re-walks.

   React note: nodes we translate belong to static JSX text, which React
   never rewrites (its vdom diff sees no change), so translations stick.
   Genuinely dynamic text lives inside .i18n-skip containers where React
   frequently rewrites node values — translating those would be undone on
   the next data tick, so they're excluded, exactly like the original. */

const I18N_SKIP_SELECTOR = ".i18n-skip, script, style, select, option, [aria-hidden='true']";

/* Every node's ENGLISH original, captured the first time the walker sees
   it. React only ever writes English source text into the DOM, so a node
   first seen mid-session (even while the page shows French) still holds
   its English original — it mounted after the French pass and was never
   translated. */
const knownTexts = new Map<Text, string>();
const knownAttrs = new Map<Element, Map<string, string>>();

/** language → (trimmed English original → translation) */
const translationCache: Record<string, Record<string, string>> = {};
let pageTranslateBusy = false;

function isI18nSkipped(el: Element | null): boolean {
  return !!(el && el.closest && el.closest(I18N_SKIP_SELECTOR));
}

function walkRoot(root: Element) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
      return isI18nSkipped((node as Text).parentElement) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    },
  });
  let n: Node | null;
  while ((n = walker.nextNode())) {
    const t = n as Text;
    if (!knownTexts.has(t)) knownTexts.set(t, t.nodeValue!);
  }

  for (const attr of ["placeholder", "aria-label"]) {
    const els = root.hasAttribute(attr)
      ? [root, ...Array.from(root.querySelectorAll("[" + attr + "]"))]
      : Array.from(root.querySelectorAll("[" + attr + "]"));
    for (const el of els) {
      if (isI18nSkipped(el)) continue;
      const value = el.getAttribute(attr);
      if (!value || !value.trim()) continue;
      let attrs = knownAttrs.get(el);
      if (!attrs) {
        attrs = new Map();
        knownAttrs.set(el, attrs);
      }
      if (!attrs.has(attr)) attrs.set(attr, value);
    }
  }
}

/** (Re-)scan the page: register new nodes, forget removed ones. Cheap
    enough to run on every language switch. */
export function collectI18nItems() {
  for (const node of Array.from(knownTexts.keys())) {
    if (!node.isConnected) knownTexts.delete(node);
  }
  for (const el of Array.from(knownAttrs.keys())) {
    if (!el.isConnected) knownAttrs.delete(el);
  }
  const roots = [
    document.querySelector(".skip-link"),
    document.getElementById("main"),
    document.querySelector(".footer-wrap"),
  ].filter(Boolean) as Element[];
  roots.forEach(walkRoot);
}

/** Apply everything we know for `language`; returns the originals we have
    no translation for yet (left as English in the DOM meanwhile). */
function applyLanguage(language: string): string[] {
  const dict: Record<string, string> = {
    ...((PAGE_I18N_STATIC as Record<string, Record<string, string>>)[language] || {}),
    ...(translationCache[language] || {}),
  };
  const missing = new Set<string>();

  knownTexts.forEach((original, node) => {
    if (!node.isConnected) return;
    const translated = dict[original.trim()];
    if (translated) node.nodeValue = translated;
    else {
      node.nodeValue = original;
      missing.add(original.trim());
    }
  });
  knownAttrs.forEach((attrs, el) => {
    if (!el.isConnected) return;
    attrs.forEach((original, attr) => {
      const translated = dict[original.trim()];
      if (translated) el.setAttribute(attr, translated);
      else {
        el.setAttribute(attr, original);
        missing.add(original.trim());
      }
    });
  });
  return Array.from(missing);
}

function restorePageToEnglish() {
  knownTexts.forEach((original, node) => {
    if (node.isConnected) node.nodeValue = original;
  });
  knownAttrs.forEach((attrs, el) => {
    if (!el.isConnected) return;
    attrs.forEach((original, attr) => el.setAttribute(attr, original));
  });
}

/** Server cap on strings per translate call (mirrors the route's zod max). */
const MAX_BATCH = 400;

/* The language currently applied, tracked at module scope so the mutation
   observer below (content that mounts *after* a language was chosen — a
   fetched card list, a new chat message, a newly opened modal) knows what
   to translate new content into without the caller passing it around. */
let currentLanguage = "English";

let observer: MutationObserver | null = null;
let observedRoot: Element | null = null;
const OBSERVE_OPTS: MutationObserverInit = { childList: true, subtree: true, characterData: true };

/** Runs a DOM-writing fn with the mutation observer paused, so our own
    translation writes don't retrigger it (an infinite translate loop). */
function withObserverPaused(fn: () => void) {
  if (!observer || !observedRoot) {
    fn();
    return;
  }
  observer.disconnect();
  fn();
  observer.observe(observedRoot, OBSERVE_OPTS);
}

/** Applies the cached dictionary immediately, then fills in anything still
    missing via the AI batch endpoint. Shared by translatePage() (explicit
    language switch) and the mutation observer (content that mounted late). */
async function syncLanguage(language: string, setStatus: (s: string) => void) {
  let missing: string[] = [];
  withObserverPaused(() => {
    missing = applyLanguage(language);
  });
  if (!missing.length || pageTranslateBusy) return;

  pageTranslateBusy = true;
  setStatus("Translating page…");

  const batch = missing.slice(0, MAX_BATCH);
  try {
    const res = await fetch("/api/translate-page", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ language, strings: batch }),
    });
    if (!res.ok) throw new Error("API error " + res.status);
    const data = await res.json();
    const translated: string[] = data.translations;
    if (!Array.isArray(translated) || translated.length !== batch.length) {
      throw new Error("Translated array length doesn't match source");
    }
    const cache = (translationCache[language] ??= {});
    batch.forEach((original, i) => {
      if (typeof translated[i] === "string" && translated[i]) cache[original] = translated[i];
    });
    withObserverPaused(() => applyLanguage(language));
    setStatus("");
  } catch {
    setStatus("Showing the guaranteed translations for now — the rest of the page couldn't reach the AI translator.");
  } finally {
    pageTranslateBusy = false;
  }
}

export async function translatePage(language: string, setStatus: (s: string) => void) {
  currentLanguage = language;
  collectI18nItems();

  if (language === "English") {
    withObserverPaused(restorePageToEnglish);
    return;
  }

  await syncLanguage(language, setStatus);
}

/** Call once (e.g. on app mount) so content that renders after a language
    was already chosen — live-fetched cards, new chat/incident/advisory
    entries, modals — gets covered too, not just what existed at the last
    explicit language switch. No-ops in English and does nothing until a
    non-English language has actually been chosen. */
export function watchForNewContent(setStatus: (s: string) => void) {
  if (observer || typeof MutationObserver === "undefined") return;
  const root = document.getElementById("main");
  if (!root) return;
  observedRoot = root;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  observer = new MutationObserver(() => {
    if (currentLanguage === "English") return;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      collectI18nItems();
      syncLanguage(currentLanguage, setStatus);
    }, 350);
  });
  observer.observe(root, OBSERVE_OPTS);
}
