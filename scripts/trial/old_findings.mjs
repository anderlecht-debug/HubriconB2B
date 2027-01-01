// What no screen and no answer of the connector may say (docs/build/GAPS.md), read by old_offer.test.mjs and the walk in scripts/verify/journeys_six_a.mjs.
/** What an analysis of their files would find, off every screen since 2026-12-31 (docs/build/GAPS.md): about a customer, a payment, a price or a slip, never about their own work. */
export const FOUND = [
  /gone quiet|(?:went|going|biggest) quiet|\bquiet (?:for|since|account|customer)|stopped (?:buying|ordering)|hasn't ordered|haven't ordered|\bback (?:in|after) \d+ days|days past (?:their )?usual|expected (?:again|about|around|by)|next (?:one|order) is due|on their usual|no steady pace|usual gap|usually orders? every/i,
  /past due|overdue|behind on pay|days late|who owes|\bowes you|pays? late|past (?:its|their) due/i,
  /(?:cost|price|they|it)s? (?:went|gone|is|are) up\b|raised (?:your|their|its|the) (?:cost|price)|dearer|cost up|went up more|prices? behind/i,
  /looks? wrong|look(?:s)? off|worth a look|billed twice|sent twice|never came|never arrived/i,
  /at stake|\btrend|next 4 weeks|try a change|what if\b|call and ask|watches for/i,
  /print (?:a |the )?statement|their statement|write (?:them )?a quote/i,
];
