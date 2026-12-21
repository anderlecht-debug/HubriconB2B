/**
 * The demo's script: what the presenter says at each screen of hubricon.com/demo (docs/manual/DEMO.md). Anyone who runs
 * the demo reads it: Hagen, or a closer on the team, for a lead that booked on the site or one a caller booked. The
 * presenter window shows the line for the screen on the shared window. These words are Hagen's to rewrite: change the
 * words between the quotes and keep the {braces}, which the demo fills in from what was typed and from the file. Where a
 * line has a second version ("missing"), that one is said when something the first needs is not there.
 *
 * The order is the door-to-door takeover pitch, done online (the founder, 2026-12-18): ask what they have today and the
 * gaps it leaves, show what Hubris checks once it reads their records and one gap of theirs built their way, say what an
 * engineer is, why they can trust it, the terms as the reason to start now, then set it up on the call. The screens are
 * their own workspace, never a sample company's. The owners are older and wary of AI, so every line is in plain everyday words: no tech
 * talk, and the problem comes before the product (docs/foundation/PROBLEMS.md).
 * Nothing in it is about one state: the team sells nationwide (the founder, 2026-12-18).
 *
 *   {first} {business}               the prospect, as booked or as typed in the presenter
 *   {tool} {toolCost}                what they run on, as they said it in discovery: "QuickBooks", "$90"
 *   {gap}                            what they still do by hand, as they said it (or as they wrote it when they booked)
 *   {worry}                          what they said worries them about AI
 *   {account}                        the account that's slipping, in the file they sent; none without their file
 *   {priced} {late}                  the account on last year's prices, and the one paying late, in the file they sent
 *   {source}                         "the file you sent", when they sent one
 *   {low} {high}                     the yearly range the file they sent was read at, as its own estimate
 */
export const SCRIPT = {
  open: {
    say: "Thanks for making the time, {first}. You mentioned \"{gap}.\" We'll come back to that. Here's how this goes: I ask what you run on today, I show you where money usually slips through in a business like yours, and what we'd do about it. You don't switch anything off. At the end you tell me yes or no, and either answer is fine. Fair?",
    missing: "Thanks for making the time. Here's how this goes: I ask what you run on today, I show you where money usually slips through in a business like yours, and what we'd do about it. You don't switch anything off. At the end you tell me yes or no, and either answer is fine. Fair?",
  },
  // discovery: the presenter shows the next question nobody has typed an answer to (lib/demo.js DISCOVERY)
  listenDone: "Anything else it leaves you doing by hand before I show you what we'd do?",
  takeover: {
    say: "So you run on {tool}. Keep it. I'm not here to take anything out. {tool} keeps your books and sends your invoices. What it doesn't do is keep watch: whose prices are behind your costs, which customer has gone quiet, who's paying late. You told me: \"{gap}.\" That's the work we take off your plate.",
    missing: "Keep what you run on. I'm not here to take anything out. Your system keeps your books and sends your invoices. What it doesn't do is keep watch: whose prices are behind your costs, which customer has gone quiet, who's paying late. That's the work we take off your plate.",
  },
  // the black box, opened (the founder, 2026-12-20): their business as Hubris sees it; everything is built on it; they
  // say what they want instead of picking from a menu; and every business Hubris reads makes it better for the next
  map: {
    say: "This is what's under everything we do. In {source}, Hubris found {customers} customers, {items} items and {orders} orders, and it lays them out the way you really work: who buys what, at what price, and when they pay. Everything we build for you is built on this map. You don't pick from a menu of features. You tell us what you want, in your own words, and it gets built around how you run. And every business Hubris reads makes it better at reading the next one, so you start where the businesses before you left off.",
    missing: "This is what's under everything we do. Once you send your invoices, Hubris lays it all out the way you really work: your customers, what they buy, at what price, and when they pay, all connected. Everything we build for you is built on this map. You don't pick from a menu of features. You tell us what you want, in your own words, and it gets built around how you run. And every business Hubris reads makes it better at reading the next one, so you start where the businesses before you left off.",
  },
  fde: "So who does all that? The biggest companies get an engineer sent in to work inside the business and build what it needs. That's called a forward-deployed engineer, an FDE. A business your size could never pay for one. Ours is AI, so you can. It's called Hubris. It reads your invoices and works around how you already run things.",
  checks: {
    say: "Here's where money usually slips in a business like yours. First, prices: your costs went up this year, and when a customer's price doesn't go up with them, that gap comes out of your pocket. Second, orders: a regular customer who quietly stops buying. Third, the invoices that pay late. In {source}, {priced} is still on last year's prices and {account} has gone quiet. Hubris found both and put them on a list for you, in time to do something about it.",
    missing: "Here's where money usually slips in a business like yours. First, prices: your costs went up this year, and when a customer's price doesn't go up with them, that gap comes out of your pocket. Second, orders: a regular customer who quietly stops buying. Third, the invoices that pay late. Once you send your invoices, Hubris checks all three and puts what it finds on a list for you.",
  },
  built: {
    say: "Then there's the work nobody has time for. You told me: \"{gap}.\" Hubris turns that into a list, ready your first morning, from your own invoices. You keep the ones you want with a tap. You never have to touch AI yourself. And if something else comes up, just say it in your own words. What gets built is up to you.",
    missing: "Then there's the work nobody has time for. Whatever you do by hand today, Hubris turns into a list, ready your first morning, from your own invoices. You keep the ones you want with a tap. You never have to touch AI yourself. And if something else comes up, just say it in your own words. What gets built is up to you.",
  },
  trust: {
    say: "You told me: \"{worry}.\" Good. You should ask. Most owners don't trust AI to work on its own, and neither do we. So it never does. What it finds comes to you as a list, and you decide what's kept and what's done. It doesn't write to your customers on its own. Every row shows what it saw in your invoices, so you can check it. Your information is never sold, and no other business ever sees it. And you always have a person: our team runs your calls and answers when you write.",
    missing: "Let me say what most owners are thinking. Most don't trust AI to work on its own, and neither do we. So it never does. What it finds comes to you as a list, and you decide what's kept and what's done. It doesn't write to your customers on its own. Every row shows what it saw in your invoices, so you can check it. Your information is never sold, and no other business ever sees it. And you always have a person: our team runs your calls and answers when you write.",
  },
  // the incentive is the terms (Hagen, 2026-12-18: "Our terms are the incentive"); nothing else is promised
  worth: { say: "So here's what you get. Everything you run, mapped and connected. An engineer inside it, keeping watch every day and building whatever you ask for, in your own words. Lists every morning, in time to act. And your results, counted on your own numbers. In {source}, Hubris found {low} to {high} a year, as an estimate from your own file. That's what this is up against.", missing: "So here's what you get. Everything you run, mapped and connected. An engineer inside it, keeping watch every day and building whatever you ask for, in your own words. Lists every morning, in time to act. And your results, counted on your own numbers. Once you send your invoices, this fills with what your own file says it's worth." },
  setup: "(Say the price here, out loud, for the first time, then stop talking.) No contract. Month to month, and you cancel online any time. Let's set it up now, on this call. It takes about two minutes. The payment page shows it before you pay. Then you send your invoice export, and Hubris starts reading.",
};

/**
 * What skeptics say at each screen, and the answer, word for word from the training manual's objection bank (section 5),
 * so any closer on the team answers the same way. Each answer is short; then go back to the screen. The presenter window
 * shows them under the line to say. Fill-ins as SCRIPT's.
 */
export const HEARD = {
  open: [
    ["How long is this?", "About twenty minutes. At the end you tell me yes or no, and either one is fine."],
    ["What does it cost?", "I'll show you exactly at the end, and I think you'll like how it works. First let's see what it finds in your business, so you can judge it against that."],
    ["Is this a robot?", "No, I'm a real person. The engineer we give our customers is AI. I'm not."],
  ],
  listen: [
    ["We already have software.", "Makes sense. What does it still leave you doing by hand? That's what we take on. We work alongside what you've got, with nothing to switch off."],
    ["Just tell me the price.", "I will, at the end, once you've seen what it does for you. A number means nothing until you know what it's against."],
    ["Our system does everything.", "Good, then your invoices are already in one place, which is all we need to start. What do you still keep in a spreadsheet, or in your head?"],
  ],
  takeover: [
    ["We tried software before. It was a nightmare.", "I hear that a lot. Most of that pain is the setup, typing everything into a new system. We don't ask you to retype anything or switch anything off. We read the exports you already have."],
    ["Our files are a mess.", "That's normal. Today Hubris reads exports and spreadsheets, and a photo of a report or a bank statement. Stacks of paper, we will, but not yet. What do you keep your invoices in?"],
    ["I don't have time to set it up.", "You don't set it up. You send an export of your invoices, and Hubris does the reading."],
  ],
  map: [
    ["Who sees this?", "You and our team. It's never sold, and no other business ever sees it. What Hubris learns is how files are laid out, never what's in yours."],
    ["What if my files don't line up like that?", "That's normal. If Hubris can't tell which column is which, it asks you once, and after that it knows, for you and for every business after you."],
    ["Can't I just ask ChatGPT?", "You can connect the AI you already use to this map, and it reads your business through it. What it can't do on its own is build the map from your files and keep it up to date."],
    ["So what do I pick?", "Nothing. There's no menu. You tell us what you want in your own words, and it gets built on your map."],
  ],
  fde: [
    ["Never heard of you.", "The biggest companies get engineers sent in to build what they need. We give distributors and manufacturers one too, except ours is AI, so a business your size can have one."],
    ["Who else uses it?", "You'd be among the first. That's why everything it does is checked on your own numbers. I'll show you how that works at the end."],
    ["We're too small.", "That's who this is for. An engineer used to be something only the biggest companies could pay for. An AI one means a business your size can have one."],
  ],
  checks: [
    ["We raise prices when our suppliers do.", "Most do, when the letter comes. It's the quiet ones that slip: freight creeping up, a rebate that changed, one customer still on an old price. Those are what Hubris keeps watch on."],
    ["We're doing fine.", "Glad to hear it. Even businesses doing well leave money somewhere, like a supplier's increase nobody caught, or a slow payer."],
    ["We know all our customers.", "Then you'd notice fast when one goes quiet. Would you notice the one buying a little less each month, or the price that hasn't moved in two years?"],
    ["Those orders would have come anyway.", "Agreed, a lot of them would. So about one in four of the customers we'd write to get nothing from us for a month, and only what beats them is counted."],
    ["Business is slow. We're cutting back.", "That's exactly when it matters. When orders slow down, a customer who quietly stops buying, or one who pays late, costs you more. Those are the first things we look for in your invoices."],
  ],
  built: [
    ["We don't use AI.", "You don't have to. It works with no AI on your side at all. You send us an export of your invoices, Hubris does the reading, and you get answers in plain words."],
  ],
  trust: [
    ["AI makes stuff up.", "You're right not to trust it blind. So it never acts on its own: what it finds comes to you as a list, and every row shows what it saw in your invoices, so you can check it."],
    ["Will it email my customers?", "No. It finds who needs a call or a new price and puts them on a list for you. What you do about it is up to you."],
    ["Is my information safe?", "It's locked up, and it's never sold. We use it to make Hubris better for every business, but no other business ever sees it. You can take all of it with you, free, any day, and have it deleted when you ask."],
    ["Will it replace my people?", "No. It keeps watch where nobody has time to. Your people decide what to do about it."],
    ["I'd rather deal with a person.", "You will. Our team runs your calls and answers when you write. The engineer that does the work is AI."],
  ],
  worth: [
    ["Is that number real?", "It's an estimate from your own file, and it says so. What it truly brings you is counted on your own invoices and bills, month by month, and you see every line behind it."],
    ["Who decides what counts?", "Your own numbers decide it, not us: your invoices, bills and bank statement."],
    ["Do hours saved count?", "They're real, but we don't put a number on them. What you see counted is what your own files show: less spent with a supplier, and more taken in on what a customer already buys."],
  ],
  setup: [
    ["That's too much.", "I hear that, costs are up everywhere. Set it against what your own file showed, and against one good account. That's where this pays for itself: a supplier's increase that slipped through, a price of yours that hasn't moved since your costs went up, a customer kept before they go."],
    ["Is there a contract?", "No. Month to month. You cancel online any time, and that stops every charge after it."],
    ["So you take a cut?", "No. A charged month is a flat fee, never a percentage of your sales."],
    ["Let me think about it.", "Sure. What's the part you're weighing?"],
    ["I need to ask my partner.", "Of course. Who else should be on the call? Let's find a time that works for both of you."],
  ],
};
