import { database } from "./db";

export async function loadFanAdvisories(zoneId: string, language: string): Promise<string[]> {
  const rows = await database()<{ translations: Record<string, unknown> }[]>`
    select translations from advisories
     where active = true and zone_id in ('all', ${zoneId})
     order by created_at desc limit 3
  `;
  return rows.flatMap((row) => {
    const localized = row.translations?.[language];
    const english = row.translations?.English;
    const value = typeof localized === "string" ? localized : typeof english === "string" ? english : null;
    return value ? [value.slice(0, 300)] : [];
  });
}
