// The three sentence checks every client-facing word is held to: the site's pages
// (scripts/says-what-it-is.test.mjs) and what the MCP connector says (lib/mcp/honesty.test.mjs).
// The founder, 2026-11-29: each thing says what it is, never what it isn't, and never claims
// more than it is.

// Sentences whose job is to announce an absence. Not caught, on purpose: what we promise and do not
// promise ("We do not promise a result"), whose data advises whom ("informs no other client"), and
// the rules a dollar is counted by ("nothing found but not yet measured counts"), and the motto
// "Bold enough to say it first" (docs/history/SPEC.md section 10.2), which is about sealing a call
// before it is proven, not about what Hubricon lacks.
export const ABSENCE = /\bno (?:paying |real )?(?:clients?|customers)\b|\bnot a client\b|\bnone (?:is|are) (?:a )?client\b|\bnot a result\b|\bno (?:measured|published|client) results?\b|\bzero (?:paying )?(?:clients|customers|published results)\b|\bhubricon is new\b|\bnew[.,:] no\b|(?<!\bto )\b(?:we )?says? (?:that|it|so) first\b|\bsaid first\b|\bnone will appear\b|\bwho else uses (?:this|it)\b|\bnobody yet\b|\b(?:clients|customers|results) yet\b|\bno (?:testimonials?|logos?)\b|\bwhy are there no\b|\b(?:isn't|is not|not) true yet\b|\bwhat is not true\b|\bnot real orders\b|\bnothing has been sealed on hubricon\b|\bcannot (?:prove )?yet\b|data-proof-pending/i;

// Claims of clients, results or proof the site does not have.
export const CLAIM = /\btrusted by\b|\bas seen (?:in|on)\b|\bour (?:clients|customers)\b|\b\d[\d,]*\+? (?:happy |paying |active |satisfied )?clients\b|\bclients (?:say|love|saw|see|got|gained|made|saved|earned)\b|\b(?:proven|real|guaranteed|our) results\b|\bresults (?:speak|guaranteed)\b|\bproven (?:method|track record|to (?:work|save|earn|grow))\b|\bpaid on proof\b/i;

// Claims about what no one else does or has (red team N8, 29 Nov 2026): a claim about every report,
// tool or firm on sale needs a search behind it, and the site says what it does instead.
export const OTHERS = /\bno report (?:anyone sells|shows you|will say)\b|\banyone sells\b|\bnobody (?:tracks|writes|sees|sells|else|around you|can locate|asks)\b|\bno one (?:else|tracks|sells|writes)\b|\bno (?:other )?tool (?:does|shows|tracks)\b|\bnone of them (?:decides|is graded|is the result)\b|\balmost (?:nobody|none of it)\b/i;
