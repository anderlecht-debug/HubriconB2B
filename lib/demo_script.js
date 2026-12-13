/**
 * The demo's script: what Hagen says at each screen of hubricon.com/demo (docs/manual/DEMO.md). The presenter
 * window shows the line for the screen on the shared window. These words are Hagen's to rewrite: change the
 * words between the quotes and keep the {braces}, which the demo fills in from what he typed and from the file.
 * Where a line has a second version ("missing"), that one is said when something the first needs is not there.
 *
 *   {first} {business}               the prospect, as booked or as typed in the presenter
 *   {tool} {toolCost} {hours} {who}  what they said in discovery: "Fresho", "$499", "three hours", "Maria"
 *   {account}                        the account that's slipping, in the file: "Acme Foods"
 *   {priced} {late}                  the account on last year's prices, and the one paying late
 *   {source}                         whose file: "the file you sent", or "the sample, an invented distributor"
 *   {gap}                            what they still do by hand, as they said it in discovery
 *   {fee} {days} {lastDay}           "$1,000", "30", "75" (data/offer.json)
 */
export const SCRIPT = {
  open: "One idea before anything else: no two businesses run the same way, so we don't hand you a template. I'll ask about the systems you run on, show you what an FDE is, then what we'd build around you. At the end you tell me yes or no. Either answer is fine. Fair?",
  // discovery: the presenter shows the next question nobody has typed an answer to (lib/demo.js DISCOVERY)
  listenDone: "Anything else your systems make you do by hand before I show you how we work?",
  fde: "So, what's an FDE? A forward-deployed engineer. Most software companies build one product for thousands of customers, and you fit yourself to it. An FDE works the other way round: inside one business, yours, building whatever it needs. That's what we are. Hubris, our engine, does the building.",
  template: {
    say: "HubSpot, Choco, Cin7: good software, but every customer gets the same template, and you bend the way you work to fit it. You told me what you still do by hand: \"{gap}.\" That's exactly the kind of gap we build around. You get the creative freedom to have it built your way.",
    missing: "HubSpot, Choco, Cin7: good software, but every customer gets the same template, and you bend the way you work to fit it. We do the opposite: we mold ourselves to the way you work. You get the creative freedom to have your systems built around the gaps you feel.",
  },
  foundation: {
    say: "Here's what molding to you looks like. First, your ordering page, already built with your name on it. Your customers open it and tap Repeat last order, and {who} can stop typing orders. And see the box above the button: it offers each customer what places like theirs buy and they don't.",
    missing: "Here's what molding to you looks like. First, your ordering page, already built with your name on it. Your customers open it and tap Repeat last order, and nobody types an order again. And see the box above the button: it offers each customer what places like theirs buy and they don't.",
  },
  attack: {
    say: "Second, the accounts that are slipping. In {source}, {account} has gone quiet. Hubris has already written the note, in your name, so they hear from you before they're gone.",
    missing: "Second, the accounts that are slipping. Hubris spots the one going quiet and writes the note, in your name, so they hear from you before they're gone.",
  },
  defense: {
    say: "Third, the money that's already yours. {priced} is still on last year's prices, and {late} pays late. Both notes are written, and they go out inside the rules you set.",
    missing: "Third, the money that's already yours. Old prices brought up to date, and late invoices chased, politely. Hubris writes every note, inside the rules you set.",
  },
  proof: "Every note and new price is written down before it goes out, with what it should earn. Then it's checked on your own invoices for the 30 days after. You can check every one yourself.",
  ai: "Fifth, and this is what makes us different. You don't get stuck with our template. What you just told me becomes your lists, ready the first morning on your own invoices, and you keep the ones you want with a tap. If you use Claude or ChatGPT, tell it any other gap in your own words, and Hubris builds it. That's the creative freedom: what gets built is up to you.",
  morning: {
    say: "So here's what you're buying, {first}: a morning like this one. Orders came in overnight and nobody typed them. {account} heard from you. You check one screen with your coffee, and Hubris did the rest.",
    missing: "So here's what you're buying: a morning like this one. Orders came in overnight and nobody typed them. The quiet accounts heard from you. You check one screen with your coffee, and Hubris did the rest.",
  },
  price: "All of it is {fee} a month.",
  guarantee: "And here's how you pay. Your first {fee} starts it. After that, you only pay in a month we've brought you {fee} in sales or savings. We keep working for you no matter what, and a month that falls short, you don't pay for. Leave any time, and take everything with you.",
  setup: "Let's set it up now. It takes about two minutes, on this call. Your first {fee} today starts it, and after that you only pay in a month we've brought you {fee} in sales or savings.",
};
