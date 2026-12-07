/**
 * The demo's script: what Hagen says at each screen of hubricon.com/demo (docs/manual/DEMO.md). The presenter
 * window shows the line for the screen on the shared window. These words are Hagen's to rewrite: change the
 * words between the quotes and keep the {braces}, which the demo fills in from what he typed and from the file.
 * Where a line has a second version ("missing"), that one is said when the figure the first needs is not there.
 *
 *   {first} {business}               the prospect, as booked or as typed in the presenter
 *   {tool} {toolCost} {hours} {who}  what they said in discovery: "Fresho", "$499", "three hours", "Maria"
 *   {foundation}                     what the Foundation replaces a month: "about $1,800"
 *   {attack} {defense}               the yearly ranges on the stack: "$24,300 to $54,000 a year"
 *   {worth}                          the whole stack, a year: "$45,900 to $83,400 a year"
 *   {times}                          how many times the price the low end of {worth} is: "3"
 *   {source}                         whose figures: "the file you sent", or "the sample, an invented distributor"
 *   {waiting}                        what a week of waiting costs in orders: "$1,620"
 *   {fee} {days} {lastDay}           "$1,000", "30", "75" (data/offer.json)
 */
export const SCRIPT = {
  open: "I'll ask a few questions, show you what Hubris finds, and at the end you tell me yes or no. Either answer is fine. Fair?",
  // discovery: the presenter shows the next question nobody has typed an answer to (lib/demo.js DISCOVERY)
  listenDone: "Anything else I should know before I show you what we'd build?",
  foundation: {
    say: "First, the Foundation. Your customers reorder from their phone in two taps, so nobody types an order again. You pay {toolCost} for {tool} and {who} spends {hours} a day on orders. That's {foundation} a month this replaces.",
    missing: "First, the Foundation. Your customers reorder from their phone in two taps, so nobody types an order again.",
  },
  attack: {
    say: "Second, attack. Hubris learns how often each account orders, flags the one that's slipping, and goes after the ones that went quiet. In {source}: {attack}.",
    missing: "Second, attack. Hubris learns how often each account orders, flags the one that's slipping, and goes after the ones that went quiet.",
  },
  defense: {
    say: "Third, defense. Prices left behind, and customers paying late. In {source}: {defense}.",
    missing: "Third, defense. Prices left behind, and customers paying late.",
  },
  proof: "Every move Hubris makes is sealed before it goes out, then graded on your own invoices. You can check every one yourself.",
  ai: "And if you or your team use AI, plug it in. It can build anything you want on top of this.",
  price: {
    say: "Add it up: {worth}, and that's an estimate from {source}. It's {fee} a month.",
    missing: "It's {fee} a month.",
  },
  guarantee: "And here's the part I like best. If our first {days} days don't make you {fee}, you get your {fee} back. Automatically. You don't have to ask. Leave any time, and take everything with you.",
  waiting: {
    say: "Each week these accounts stay quiet, about {waiting} in orders doesn't come back.",
    missing: "Every week an account stays quiet, its orders don't come back.",
  },
  setup: "Let's set it up now. It takes about two minutes, on this call. The first {fee} is charged today, and if our first {days} days don't prove {fee} on your own numbers, it comes back to you automatically.",
};
