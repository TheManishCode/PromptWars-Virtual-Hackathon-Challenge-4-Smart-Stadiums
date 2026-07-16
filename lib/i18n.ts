"use client";

// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { PAGE_I18N_STATIC } from "./logic.js";

/* ---------------- whole-page translation ----------------
   Ported from the original: walks the rendered DOM once, then swaps text
   nodes / placeholder / aria-label values in place. The hand-authored
   PAGE_I18N_STATIC dictionary applies instantly and offline; the AI batch
   call (now via /api/translate-page) covers the long tail, cached per
   language for the session.

   The same .i18n-skip exclusions apply as before (chat windows, dynamic
   render targets, selects, aria-hidden decorations, the About panel).
   React note: the swapped nodes belong to static sections whose JSX text
   never changes, so React never writes over the translations — dynamic
   content lives inside .i18n-skip containers, exactly like the original. */

const I18N_SKIP_SELECTOR = ".i18n-skip, script, style, select, option, [aria-hidden='true']";

interface TextItem {
  node: Text;
  original: string;
}
interface AttrItem {
  el: Element;
  attr: string;
  original: string;
}

let i18nTextItems: TextItem[] = [];
let i18nAttrItems: AttrItem[] = [];
const pageTranslationCache: Record<string, string[]> = {};
let pageTranslateBusy = false;

function isI18nSkipped(el: Element | null): boolean {
  return !!(el && el.closest && el.closest(I18N_SKIP_SELECTOR));
}

function collectI18nTextNodes(root: Node, out: TextItem[]) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
      return isI18nSkipped((node as Text).parentElement) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    },
  });
  let n: Node | null;
  while ((n = walker.nextNode())) out.push({ node: n as Text, original: n.nodeValue! });
}

function collectI18nAttrs(root: Element, attr: string, out: AttrItem[]) {
  const els = root.querySelectorAll("[" + attr + "]");
  const all = root.hasAttribute(attr) ? [root, ...Array.from(els)] : Array.from(els);
  all.forEach((el) => {
    if (isI18nSkipped(el)) return;
    const value = el.getAttribute(attr);
    if (value && value.trim()) out.push({ el, attr, original: value });
  });
}

/** Run once after the static page exists (AppShell mount). */
export function collectI18nItems() {
  i18nTextItems = [];
  i18nAttrItems = [];
  const roots = [
    document.querySelector(".skip-link"),
    document.getElementById("main"),
    document.querySelector(".footer-wrap"),
  ].filter(Boolean) as Element[];
  roots.forEach((root) => {
    collectI18nTextNodes(root, i18nTextItems);
    collectI18nAttrs(root, "placeholder", i18nAttrItems);
    collectI18nAttrs(root, "aria-label", i18nAttrItems);
  });
}

function applyStaticTranslations(language: string) {
  const dict: Record<string, string> =
    (PAGE_I18N_STATIC as Record<string, Record<string, string>>)[language] || {};
  const textLeft: TextItem[] = [];
  const attrLeft: AttrItem[] = [];
  i18nTextItems.forEach((item) => {
    const translated = dict[item.original.trim()];
    if (translated) item.node.nodeValue = translated;
    else textLeft.push(item);
  });
  i18nAttrItems.forEach((item) => {
    const translated = dict[item.original.trim()];
    if (translated) item.el.setAttribute(item.attr, translated);
    else attrLeft.push(item);
  });
  return { textLeft, attrLeft };
}

function applyRemainingTranslation(
  remaining: { textLeft: TextItem[]; attrLeft: AttrItem[] },
  translated: string[]
) {
  const textCount = remaining.textLeft.length;
  remaining.textLeft.forEach((item, i) => {
    item.node.nodeValue = typeof translated[i] === "string" && translated[i] ? translated[i] : item.original;
  });
  remaining.attrLeft.forEach((item, i) => {
    const value = translated[textCount + i];
    item.el.setAttribute(item.attr, typeof value === "string" && value ? value : item.original);
  });
}

function restorePageToEnglish() {
  i18nTextItems.forEach((item) => {
    item.node.nodeValue = item.original;
  });
  i18nAttrItems.forEach((item) => {
    item.el.setAttribute(item.attr, item.original);
  });
}

export async function translatePage(language: string, setStatus: (s: string) => void) {
  if (language === "English") {
    restorePageToEnglish();
    return;
  }

  // Guaranteed, offline, instant — works even if the API below is unreachable.
  const remaining = applyStaticTranslations(language);

  if (pageTranslationCache[language]) {
    applyRemainingTranslation(remaining, pageTranslationCache[language]);
    return;
  }
  if (pageTranslateBusy) return;
  if (!remaining.textLeft.length && !remaining.attrLeft.length) return;

  pageTranslateBusy = true;
  setStatus("Translating page…");

  const originals = remaining.textLeft.map((i) => i.original).concat(remaining.attrLeft.map((i) => i.original));

  try {
    const res = await fetch("/api/translate-page", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ language, strings: originals }),
    });
    if (!res.ok) throw new Error("API error " + res.status);
    const data = await res.json();
    const translated: string[] = data.translations;
    if (!Array.isArray(translated) || translated.length !== originals.length) {
      throw new Error("Translated array length doesn't match source");
    }
    pageTranslationCache[language] = translated;
    applyRemainingTranslation(remaining, translated);
    setStatus("");
  } catch {
    setStatus("Showing the guaranteed translations for now — the rest of the page couldn't reach the AI translator.");
  } finally {
    pageTranslateBusy = false;
  }
}
