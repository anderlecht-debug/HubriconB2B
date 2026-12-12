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
 *   {fee}                            "$1,000" (data/offer.json)
 */
export const SCRIPT = {
  open: "I'll ask a few questions, then show you what Hubris builds for you, and at the end you tell me yes or no. Either answer is fine. Fair?",
  // discovery: the presenter shows the next question nobody has typed an answer to (lib/demo.js DISCOVERY)
  listenDone: "Anything else I should know before I show you what we'd build?",
  foundation: {
    say: "First, your ordering page, already built with your name on it. Your customers open it and tap Repeat last order, and {who} can stop typing orders. And see the box above the button: it offers each customer what places like theirs buy and they don't.",
    missing: "First, your ordering page, already built with your name on it. Your customers open it and tap Repeat last order, and nobody types an order again. And see the box above the button: it offers each customer what places like theirs buy and they don't.",
  },
  // the prospect types; Hagen pastes what they typed in the Meet's chat into the box on the shared window
  live: "Now you try. Type an order in the chat, the way your customers text you, as messy as you like. Watch it come out typed and priced, with the reply written for you.",
  attack: {
    say: "Second, the accounts that are slipping. In {source}, {account} has gone quiet. Hubris has already written the note, in your name, so they hear from you before they're gone.",
    missing: "Second, the accounts that are slipping. Hubris spots the one going quiet and writes the note, in your name, so they hear from you before they're gone.",
  },
  defense: {
    say: "Third, the money that's already yours. {priced} is still on last year's prices, and {late} pays late. Both notes are written, and they go out inside the rules you set.",
    missing: "Third, the money that's already yours. Old prices brought up to date, and late invoices chased, politely. Hubris writes every note, inside the rules you set.",
  },
  proof: "Every note and new price is written down before it goes out, with what it should earn. Then it's checked on your own invoices for the 30 days after. You can check every one yourself.",
  ai: "And if you or your team use AI, ask Claude or ChatGPT about your accounts. It answers from your own invoices.",
  morning: {
    say: "Before I show you how, {first}, here's where you end up: a morning like this one. Orders came in overnight and nobody typed them. {account} heard from you. You check one screen with your coffee, and Hubris did the rest.",
    missing: "Before I show you how, here's where you end up: a morning like this one. Orders came in overnight and nobody typed them. The quiet accounts heard from you. You check one screen with your coffee, and Hubris did the rest.",
  },
  price: "All of it is {fee} a month.",
  guarantee: "And here's the part I like best. Your first {fee} starts it. After that, you only pay in a month we've made you {fee}, on your own invoices. A month we don't, you don't pay. Leave any time, and take everything with you.",
  waiting: {
    say: "Every week without Hubricon, {who} will spend {hours} a day typing orders, and the accounts going quiet stay quiet.",
    missing: "Every week without Hubricon, the accounts going quiet stay quiet.",
  },
  setup: "Let's set it up now. It takes about two minutes, on this call. {fee} today starts it. After that, you're only charged for a month Hubris has made you {fee}.",
};
