/* Team -> home stadium NAME lookup. Unavoidable static fact: football-data.org's
   /matches response never includes a venue field on its free tier, so there is
   no live source for "which stadium does this team play at." Keyed by team
   abbreviation (TLA) as returned by football-data.org. Everything beyond the
   name — coordinates, capacity, city, country — comes live from the Zyla
   World Soccer Stadiums API (see lib/stadiumGeo.ts), not hardcoded here. */

export const STADIUM_NAME_BY_TLA: Record<string, string> = {
  ARS: "Emirates Stadium",
  AVL: "Villa Park",
  BOU: "Vitality Stadium",
  BRE: "Gtech Community Stadium",
  BHA: "Amex Stadium",
  BUR: "Turf Moor",
  CHE: "Stamford Bridge",
  CRY: "Selhurst Park",
  EVE: "Everton Stadium",
  FUL: "Craven Cottage",
  LEE: "Elland Road",
  LIV: "Anfield",
  MCI: "Etihad Stadium",
  MUN: "Old Trafford",
  NEW: "St James' Park",
  NFO: "The City Ground",
  SUN: "Stadium of Light",
  TOT: "Tottenham Hotspur Stadium",
  WHU: "London Stadium",
  WOL: "Molineux Stadium",
  COV: "Coventry Building Society Arena",
  HUL: "MKM Stadium",
  IPS: "Portman Road",
  MID: "Riverside Stadium",
  WBA: "The Hawthorns",
};

export function stadiumNameForTeam(team: { tla: string | null }): string | null {
  return (team.tla && STADIUM_NAME_BY_TLA[team.tla]) || null;
}
