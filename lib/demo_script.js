/**
 * The demo's script: what the presenter says at each screen of hubricon.com/demo (docs/manual/DEMO.md). Anyone who runs
 * the demo reads it: Hagen, or a closer on the team, for a lead that booked on the site or one a caller booked. The
 * presenter window shows the line for the screen on the shared window. These words are Hagen's to rewrite: change the
 * words between the quotes and keep the {braces}, which the demo fills in from what was typed and from the file. Where a
 * line has a second version ("missing"), that one is said when something the first needs is not there.
 *
 * The order is the door-to-door takeover pitch, done online (the founder, 2026-12-18): ask what they have today, show
 * where it leaves money on the table, say why ours is different, why they can trust it, the terms as the reason to start
 * now, then set it up on the call. The owners are older and wary of AI, so every line is in plain everyday words: no tech
 * talk, and the problem comes before the product (docs/foundation/PROBLEMS.md). The numbers said aloud are sourced in
 * the training manual, section 3 (project files, manuals/hubricon-training-manual.md).
 *
 *   {first} {business}               the prospect, as booked or as typed in the presenter
 *   {tool} {toolCost}                what they run on, as they said it in discovery: "QuickBooks", "$90"
 *   {gap}                            what they still do by hand, as they said it (or as they wrote it when they booked)
 *   {worry}                          what they said worries them about AI
 *   {account}                        the account that's slipping, in the file: "Acme Foods"
 *   {priced} {late}                  the account on last year's prices, and the one paying late
 *   {source}                         whose file: "the file you sent", or "the sample, an invented distributor"
 *   {fee} {days} {lastDay}           "$1,000", "30", "75" (data/offer.json)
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
  fde: "So who keeps watch? The biggest companies get an engineer sent in to work inside the business and build what it needs. That's called a forward-deployed engineer, an FDE. A business your size could never pay for one. Ours is AI, so you can. It's called Hubris. It reads your invoices and works around how you already run things.",
  defense: {
    say: "Here's the first place money slips. In September the Dallas Fed asked Texas businesses: they expect their costs to go up 4.6% over the next twelve months, and their own prices only 3.5%. That gap comes out of your pocket. In {source}, {priced} is still on last year's prices, and {late} pays late. Hubris found both and wrote both notes, and you see them before they go.",
    missing: "Here's the first place money slips. In September the Dallas Fed asked Texas businesses: they expect their costs to go up 4.6% over the next twelve months, and their own prices only 3.5%. That gap comes out of your pocket. Hubris finds the prices that haven't kept up and the invoices paying late, and writes the notes, and you see them before they go.",
  },
  attack: {
    say: "Second: orders. The Dallas Fed says new orders at Texas factories turned down in November. When orders slow, a regular customer who quietly stops buying hurts more. In {source}, {account} has gone quiet. Hubris caught it from the invoices and already wrote the note, in your name.",
    missing: "Second: orders. The Dallas Fed says new orders at Texas factories turned down in November. When orders slow, a regular customer who quietly stops buying hurts more. Hubris spots the one going quiet and writes the note, in your name, so they hear from you before they're gone.",
  },
  ai: {
    say: "Third: the work nobody has time for. You told me: \"{gap}.\" Hubris turns that into a list, ready your first morning, from your own invoices. You keep the ones you want with a tap. You never have to touch AI yourself. And if something else comes up, just say it in your own words. That's the creative freedom: what gets built is up to you.",
    missing: "Third: the work nobody has time for. Whatever you do by hand today, Hubris turns into a list, ready your first morning, from your own invoices. You keep the ones you want with a tap. You never have to touch AI yourself. And if something else comes up, just say it in your own words. That's the creative freedom: what gets built is up to you.",
  },
  proof: "Fourth, and this matters if you've been burned before: you don't have to take our word for anything. Before a note goes out, we write down what it should bring in. Then we count it on your own invoices for the 30 days after. That's how every month is decided.",
  trust: {
    say: "You told me: \"{worry}.\" Good. You should ask. Most owners don't trust AI to work on its own, and neither do we. So it never does. Nothing goes out in your name without showing on your screen first. You set the rules: anything outside them waits for your yes, and anything inside them waits a day, so you can stop it. Every note shows what it saw in your invoices, so you can check it. Your information is never sold, never used to train AI, and never used to help anybody else. And you always have a person: our team runs your calls and answers when you write.",
    missing: "Let me say what most owners are thinking. Most don't trust AI to work on its own, and neither do we. So it never does. Nothing goes out in your name without showing on your screen first. You set the rules: anything outside them waits for your yes, and anything inside them waits a day, so you can stop it. Every note shows what it saw in your invoices, so you can check it. Your information is never sold, never used to train AI, and never used to help anybody else. And you always have a person: our team runs your calls and answers when you write.",
  },
  morning: {
    say: "So here's what you're buying, {first}: a morning like this one. {account} heard from you. {priced}'s next invoice has this year's prices. You check one screen with your coffee, and Hubris did the rest.",
    missing: "So here's what you're buying: a morning like this one. The quiet customers heard from you, and your prices caught up with your costs. You check one screen with your coffee, and Hubris did the rest.",
  },
  price: "All of it is {fee} a month.",
  // the incentive is the terms (Hagen, 2026-12-18: "Our terms are the incentive"); nothing else is promised
  guarantee: "And here's why this is an easy yes. Your first {fee} starts it. After that, you only pay in a month we've brought you {fee} in sales or savings, counted on your own numbers. We keep working for you no matter what, and a month that falls short, you don't pay for. No contract. Cancel online any time, and take everything with you.",
  setup: "Let's set it up now, on this call. It takes about two minutes. Your first {fee} today starts it, and after that you only pay in a month we've brought you {fee} in sales or savings. Then you send your invoice export, and Hubris starts reading.",
};

/**
 * What skeptics say at each screen, and the answer, word for word from the training manual's objection bank (section 5),
 * so any closer on the team answers the same way. Each answer is short; then go back to the screen. The presenter window
 * shows them under the line to say. Fill-ins as SCRIPT's.
 */
export const HEARD = {
  open: [
    ["How long is this?", "About twenty minutes. At the end you tell me yes or no, and either one is fine."],
    ["Is this a robot?", "No, I'm a real person. The engineer we give our customers is AI. I'm not."],
  ],
  listen: [
    ["We already have software.", "Makes sense. What does it still leave you doing by hand? That's what we take on. We work alongside what you've got, with nothing to switch off."],
    ["Our system does everything.", "Good, then your invoices are already in one place, which is all we need to start. What do you still keep in a spreadsheet, or in your head?"],
  ],
  takeover: [
    ["We tried software before. It was a nightmare.", "I hear that a lot. Most of that pain is the setup, typing everything into a new system. We don't ask you to retype anything or switch anything off. We read the exports you already have."],
    ["Our records are a mess.", "That's normal. Today Hubris reads exports and spreadsheets, and a photo of a report or a bank statement. Stacks of paper, we will, but not yet. What do you keep your invoices in?"],
    ["I don't have time to set it up.", "You don't set it up. You send an export of your invoices, and Hubris does the reading."],
  ],
  fde: [
    ["Never heard of you.", "The biggest companies get engineers sent in to build what they need. We give distributors and manufacturers one too, except ours is AI, so a business your size can have one."],
    ["Who else uses it?", "You'd be among the first. That's why the terms are written the way they are: after the first month, you only pay for a month that's been proven on your own numbers."],
    ["We're too small.", "That's who this is for. An engineer used to be something only the biggest companies could pay for. An AI one means a business your size can have one."],
  ],
  defense: [
    ["We raise prices when our suppliers do.", "Most do, when the letter comes. It's the quiet ones that slip: freight creeping up, a rebate that changed, one customer still on an old price. Those are what Hubris keeps watch on."],
    ["We're doing fine.", "Glad to hear it. Even businesses doing well leave money somewhere, like a supplier's increase nobody caught, or a slow payer."],
  ],
  attack: [
    ["We know all our customers.", "Then you'd notice fast when one goes quiet. Would you notice the one buying a little less each month, or the price that hasn't moved in two years?"],
    ["Those orders would have come anyway.", "Agreed, a lot of them would. So about one in four of the customers we'd write to get nothing from us for a month, and you only pay for what beats them."],
    ["Business is slow. We're cutting back.", "That's exactly when it matters. When orders slow down, a customer who quietly stops buying, or one who pays late, costs you more. Those are the first things we look for in your invoices."],
  ],
  ai: [
    ["We don't use AI.", "You don't have to. It works with no AI on your side at all. You send us an export of your invoices, Hubris does the reading, and you get answers in plain words."],
  ],
  proof: [
    ["Who decides what counts?", "Your own numbers decide it. Every note is written down with what we expect from it before it goes out, and it can't be changed after. Then it's checked on your own invoices, bills and bank statement."],
    ["Do hours saved count?", "No. Only sales and savings that show up in your numbers count: a customer won back, a higher price actually paid, a supplier's increase caught, a tool you stopped paying for, a slow payer paying sooner."],
  ],
  trust: [
    ["AI makes stuff up.", "You're right not to trust it blind. So nothing goes out in your name without showing on your screen first, and every note shows what it saw in your invoices, so you can check it."],
    ["Will it email my customers?", "Only inside the rules you set. It writes the note and shows you first. Anything outside your rules waits for your yes, and anything inside them waits a day, so you can stop it."],
    ["Is my information safe?", "It's locked up, and only ever read inside your own account. It's never sold, never used to train AI, and never used to help anybody else. You can take all of it with you, free, any day, and have it deleted when you ask."],
    ["Will it replace my people?", "No. It keeps watch where nobody has time to. Your people decide what to do about it."],
    ["I'd rather deal with a person.", "You will. Our team runs your calls and answers when you write. The engineer that does the work is AI."],
  ],
  price: [
    ["That's too much.", "I hear that, costs are up everywhere. That's where this pays for itself: a supplier's increase that slipped through, or a price of yours that hasn't moved since your costs went up. Both count. And after the first month, a month that doesn't bring that in isn't charged."],
    ["So you take a cut?", "No. A charged month is a flat fee, never a percentage of your sales."],
  ],
  guarantee: [
    ["Do I get the first one back?", "No. The first payment is what starts it, and it's kept. After that, a month that doesn't bring you {fee} in sales or savings is never charged, and you don't have to ask."],
    ["What's the catch?", "The catch is on us. After the first month, we only get paid for a month that's proven on your own numbers. If it isn't proven within {lastDay} days of its start, that month is never charged. We keep working either way."],
    ["Is there a contract?", "Month to month. You cancel online any time, and that stops every charge after it."],
  ],
  setup: [
    ["Let me think about it.", "Sure. What's the part you're weighing?"],
    ["I need to ask my partner.", "Of course. Who else should be on the call? Let's find a time that works for both of you."],
  ],
};
