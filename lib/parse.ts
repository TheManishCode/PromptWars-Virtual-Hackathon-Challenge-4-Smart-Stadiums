/* Tolerant strict-JSON extraction, ported verbatim: strips accidental
   code fences, then parses. */

export function parseStrictJSON(raw: string): unknown {
  const t = String(raw).trim();
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) throw new Error("No JSON object in response");
  return JSON.parse(t.slice(start, end + 1));
}

export function parseStrictJSONArray(raw: string): unknown {
  const t = String(raw).trim();
  const start = t.indexOf("[");
  const end = t.lastIndexOf("]");
  if (start === -1 || end === -1 || end <= start) throw new Error("No JSON array in response");
  return JSON.parse(t.slice(start, end + 1));
}
