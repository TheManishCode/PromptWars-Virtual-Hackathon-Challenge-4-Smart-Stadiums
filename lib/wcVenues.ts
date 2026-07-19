/* FIFA World Cup 2026 host venues — reference identity data.

   This is a CLOSED, KNOWN set of real stadiums (legitimate reference data, not
   the fake-content kind). It seeds the resolver so the well-known FIFA-branding
   divergence — FIFA calls MetLife Stadium "New York New Jersey Stadium" — is
   matched deterministically instead of hoping an external API reconciles it.

   We assert only what is accurate and stable: the common (broadcast) name, the
   host city, and the country. The FIFA-branded generic names live in `aliases`
   — aliases are ADDITIVE, so any alias that's slightly off is simply inert (it
   just never matches), and runtime auto-learning captures the exact string the
   fixture feed actually sends. Coordinates/capacity are intentionally NOT here;
   they come from OSM/Zyla/Wikidata enrichment so nothing is fabricated. */

export interface WcVenueSeed {
  canonicalName: string;
  city: string;
  countryCode: string;
  aliases: string[];
}

export const WC_2026_VENUES: WcVenueSeed[] = [
  { canonicalName: "MetLife Stadium", city: "East Rutherford", countryCode: "US",
    aliases: ["New York New Jersey Stadium", "New York/New Jersey Stadium", "NY NJ Stadium"] },
  { canonicalName: "SoFi Stadium", city: "Inglewood", countryCode: "US",
    aliases: ["Los Angeles Stadium", "LA Stadium"] },
  { canonicalName: "AT&T Stadium", city: "Arlington", countryCode: "US",
    aliases: ["Dallas Stadium", "AT and T Stadium"] },
  { canonicalName: "NRG Stadium", city: "Houston", countryCode: "US",
    aliases: ["Houston Stadium"] },
  { canonicalName: "Arrowhead Stadium", city: "Kansas City", countryCode: "US",
    aliases: ["Kansas City Stadium"] },
  { canonicalName: "Mercedes-Benz Stadium", city: "Atlanta", countryCode: "US",
    aliases: ["Atlanta Stadium"] },
  { canonicalName: "Hard Rock Stadium", city: "Miami Gardens", countryCode: "US",
    aliases: ["Miami Stadium"] },
  { canonicalName: "Lincoln Financial Field", city: "Philadelphia", countryCode: "US",
    aliases: ["Philadelphia Stadium"] },
  { canonicalName: "Gillette Stadium", city: "Foxborough", countryCode: "US",
    aliases: ["Boston Stadium"] },
  { canonicalName: "Levi's Stadium", city: "Santa Clara", countryCode: "US",
    aliases: ["San Francisco Bay Area Stadium", "SF Bay Area Stadium"] },
  { canonicalName: "Lumen Field", city: "Seattle", countryCode: "US",
    aliases: ["Seattle Stadium"] },
  { canonicalName: "Estadio Azteca", city: "Mexico City", countryCode: "MX",
    aliases: ["Estadio Ciudad de Mexico", "Mexico City Stadium"] },
  { canonicalName: "Estadio BBVA", city: "Monterrey", countryCode: "MX",
    aliases: ["Estadio Monterrey", "Monterrey Stadium"] },
  { canonicalName: "Estadio Akron", city: "Guadalajara", countryCode: "MX",
    aliases: ["Estadio Guadalajara", "Guadalajara Stadium"] },
  { canonicalName: "BC Place", city: "Vancouver", countryCode: "CA",
    aliases: ["Vancouver Stadium", "BC Place Stadium"] },
  { canonicalName: "BMO Field", city: "Toronto", countryCode: "CA",
    aliases: ["Toronto Stadium"] },
];
