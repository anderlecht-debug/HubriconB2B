/**
 * The demo's script: what the presenter says at each screen of hubricon.com/demo (docs/manual/DEMO.md). Anyone who runs
 * the demo reads it: Hagen, or a closer on the team, for a lead that booked on the site or one a caller booked. The
 * presenter window shows the line for the screen on the shared window. These words are Hagen's to rewrite: change the
 * words between the quotes and keep the {braces}, which the demo fills in from what was typed and from the file. Where a
 * line has a second version ("missing"), that one is said when something the first needs is not there.
 *
 * The order is the door-to-door takeover pitch, done online (the founder, 2026-12-18): ask what they have today and the
 * gaps it leaves; then the value in three acts (Hagen, 2026-12-21): their business mapped into the ontology, and one
 * customer opened; what they asked for, built on that map, by our engineers or by the AI app they already use; and why
 * every business makes Hubris better. Then what an engineer is, why they can trust it, what they get, and set it up on
 * the call. No dollar finding and no leak list anywhere: that was the old offer (Hagen, 2026-12-21). The screens are
 * their own workspace, never a sample company's. The owners are older and wary of AI, so every line is in plain everyday
 * words: no tech talk, and the problem comes before the product (docs/foundation/PROBLEMS.md).
 * Nothing in it is about one state: the team sells nationwide (the founder, 2026-12-18).
 *
 *   {first} {business}               the prospect, as booked or as typed in the presenter
 *   {tool} {toolCost}                what they run on, as they said it in discovery: "QuickBooks", "$90"
 *   {gap}                            what they still do by hand, as they said it (or as they wrote it when they booked)
 *   {wish}                           what they said they'd have it do if it were built just for them
 *   {worry}                          what they said worries them about AI
 *   {source}                         "the file you sent", when they sent one
 *   {customers} {items} {orders}     the map's counts, from the file they sent
 */
export const SCRIPT = {
  open: {
    say: "Thanks for making the time, {first}. You mentioned \"{gap}.\" We'll come back to that. Here's how this goes: I ask what you run on today. Then I show you your business the way Hubris sees it, what gets built on it for you, and why it gets better every month. You don't switch anything off. At the end you tell me yes or no, and either answer is fine. Fair?",
    missing: "Thanks for making the time. Here's how this goes: I ask what you run on today. Then I show you your business the way Hubris sees it, what gets built on it for you, and why it gets better every month. You don't switch anything off. At the end you tell me yes or no, and either answer is fine. Fair?",
  },
  // discovery: the presenter shows the next question nobody has typed an answer to (lib/demo.js DISCOVERY)
  listenDone: "Anything else it leaves you doing by hand before I show you your business?",
  takeover: {
    say: "So you run on {tool}. Keep it. I'm not here to take anything out. {tool} keeps your books and sends your invoices. What it can't do is show you your whole business in one place, or build what you need around the way you work. You told me: \"{gap}.\" That's where we come in.",
    missing: "Keep what you run on. I'm not here to take anything out. Your system keeps your books and sends your invoices. What it can't do is show you your whole business in one place, or build what you need around the way you work. That's where we come in.",
  },
  // act one, the black box opened (the founder, 2026-12-20): their business as Hubris sees it, then one customer opened
  map: {
    say: "This is what's under everything we do. In {source}, Hubris found {customers} customers, {items} items and {orders} orders, and it lays them out the way you really work: who buys what, at what price, from which supplier, and when they pay. Every kind of thing in your business, and every link between them, kept up with every file you send.",
    missing: "This is what's under everything we do. Once you send your invoices, Hubris lays your business out the way you really work: your customers, what they buy, at what price, from which supplier, and when they pay. Every kind of thing in your business, and every link between them, kept up with every file you send.",
  },
  object: "Let's open one. This is a customer, the way Hubris keeps it: what it knows about them, everything they're linked to, their orders, prices, payments and quotes, and what you can do right here. Every value points back to the line in your file it came from, so you can check it. Everything we build for you is built from pieces like this.",
  // act two: they say it, and it's built on their map, by our engineers or through the AI app they already use
  built: {
    say: "Now the part that's yours. You told me: \"{gap}.\" You don't pick from a menu. You say it, and it's built on your map. Our engineers build it with you, or you ask the AI app you already use, and it reads your map. Anything new later, same thing: say it, and it's built. No add-ons.",
    missing: "Now the part that's yours. You don't pick from a menu. Whatever you do by hand today, you say it, and it's built on your map. Our engineers build it with you, or you ask the AI app you already use, and it reads your map. Anything new later, same thing: say it, and it's built. No add-ons.",
  },
  // act three: every business makes it better ("how our alpha helps them with their alpha")
  better: "And here's why it gets better every month. Every business Hubris reads teaches it. How a system lays out its files: asked once, then known for everyone after. How something gets built: built once, then ready for the next owner who asks. What it never shares is what's in your files. So you start where the businesses before you left off, and what you teach it helps the ones after you.",
  fde: "So who does all that? The biggest companies get an engineer sent in to work inside the business and build what it needs. That's called a forward-deployed engineer, an FDE. A business your size could never pay for one. Ours is AI, so you can. It's called Hubris. It ties into what you already run on and builds around how you work.",
  trust: {
    say: "You told me: \"{worry}.\" Good. You should ask. Most owners don't trust AI to work on its own, and neither do we. So it never does. What it builds comes to you to keep or take out, and you decide what's done. It doesn't write to your customers on its own. Every value points back to your own files, so you can check it. Your information is never sold, and no other business ever sees it. And you always have a person: our team runs your calls and answers when you write.",
    missing: "Let me say what most owners are thinking. Most don't trust AI to work on its own, and neither do we. So it never does. What it builds comes to you to keep or take out, and you decide what's done. It doesn't write to your customers on its own. Every value points back to your own files, so you can check it. Your information is never sold, and no other business ever sees it. And you always have a person: our team runs your calls and answers when you write.",
  },
  // what you get, one thing a screen, stacked (Hagen, 2026-12-21: "our options for the demo aren't options. They're just
  // what they're going to get no matter what"): one line for each of lib/demo.js GETS, in its order
  gets: [
    "So here's everything you get. These aren't options to pick from. You get all of it, from day one. First, your business, mapped. Every customer, item, order and price, connected the way you really work, and kept up with every file you send.",
    "Second, an engineer inside your business. Hubris works in it every day, and our team is behind it. It learns how you run and fits itself to you.",
    { say: "Third, whatever you ask for, built. You told me: \"{gap}.\" That gets built on your map. And anything new later, same thing, with no add-ons.", missing: "Third, whatever you ask for, built on your map, in your own words. And anything new later, same thing, with no add-ons." },
    "Fourth, the AI app you already use, connected to your map, if you want it. Ask it about your business in plain words, and it asks you before anything changes. Or never touch AI yourself at all.",
    "Fifth, it gets better every month. Every business Hubris reads makes it better, and you get every improvement.",
    { say: "And your data stays yours. Never sold, and you take it with you any day. So that's all of it. You said if it were built just for you, it would \"{wish}.\" That's what this is. And there's no contract.", missing: "And your data stays yours. Never sold, and you take it with you any day. So that's all of it: your business mapped, an engineer inside it, whatever you ask for built, your own AI connected, and better every month. And there's no contract." },
  ],
  setup: "(Say the price here, out loud, for the first time, then stop talking.) No contract. Month to month, and you cancel online any time. Let's set it up now, on this call. It takes about two minutes. The payment page shows it before you pay. Then you send your invoice export, and Hubris starts mapping your business.",
};

/**
 * What skeptics say at each screen, and the answer, word for word from the training manual's objection bank (section 5),
 * so any closer on the team answers the same way. Each answer is short; then go back to the screen. The presenter window
 * shows them under the line to say. Fill-ins as SCRIPT's.
 */
export const HEARD = {
  open: [
    ["How long is this?", "About twenty minutes. At the end you tell me yes or no, and either one is fine."],
    ["What does it cost?", "I'll tell you exactly at the end. First let's see your business mapped, and what gets built on it for you, so you can judge it against that."],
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
    ["Our files are a mess.", "Most are. That's the work Hubris does: it reads the exports as they are and lines them up. You don't clean anything first."],
  ],
  object: [
    ["Where does that come from?", "Your own files. Every value points back to the line it came from, so you can check it."],
    ["Can I change what it says?", "Anything your files can't say, like what kind of business a customer is, you set yourself, once."],
  ],
  fde: [
    ["Never heard of you.", "The biggest companies get engineers sent in to build what they need. We give distributors and manufacturers one too, except ours is AI, so a business your size can have one."],
    ["Who else uses it?", "You'd be among the first. That's why there's no contract: you stay because it's worth it, month by month."],
    ["We're too small.", "That's who this is for. An engineer used to be something only the biggest companies could pay for. An AI one means a business your size can have one."],
  ],
  built: [
    ["So what do I pick?", "Nothing. There's no menu. You tell us what you want in your own words, and it gets built on your map."],
    ["We don't use AI.", "You don't have to. It works with no AI on your side at all. You say what you want, our engineers build it, and you see it on your screen."],
    ["Can't I just ask ChatGPT?", "You can connect the AI you already use to your map, and it reads your business through it. What it can't do on its own is build the map from your files and keep it up to date."],
    ["What if I need something else later?", "Say it. It's built on the same map. No add-ons, no new system."],
  ],
  better: [
    ["So my data helps my competitors?", "No. What Hubris learns is how files are laid out and how things get built, never what's in yours. No other business ever sees your customers, prices or numbers."],
    ["Do you sell my data?", "Never. We use it to make Hubris better for every business, and that's all."],
    ["What do I get from the others?", "Every improvement. Hubris reads your files with fewer questions, and what's been built for other owners is ready to build for you."],
  ],
  trust: [
    ["AI makes stuff up.", "You're right not to trust it blind. So it never acts on its own: what it builds comes to you to keep, and every value points back to the line in your files it came from, so you can check it."],
    ["Will it email my customers?", "Not on its own. It can draft a note, and nothing goes until you tap it."],
    ["Is my information safe?", "It's locked up, and it's never sold. We use it to make Hubris better for every business, but no other business ever sees it. You can take all of it with you, free, any day, and have it deleted when you ask."],
    ["Will it replace my people?", "No. It builds the tools your people wish they had. They decide what to do with them."],
    ["I'd rather deal with a person.", "You will. Our team runs your calls and answers when you write. The engineer that does the work is AI."],
  ],
  gets: [
    ["What does it cost?", "I'll tell you in a second. First: is there anything here you wouldn't use?"],
    ["What's the catch?", "No catch. No contract, no add-ons. You stay because it's worth it."],
  ],
  setup: [
    ["That's too much.", "I hear that. Set it against what you'd pay an engineer, or a consultant, to build even one of these around your business and keep it running. And there's no contract: if it isn't worth it, you cancel online."],
    ["Is there a contract?", "No. Month to month. You cancel online any time, and that stops every charge after it."],
    ["So you take a cut?", "No. A charged month is a flat fee, never a percentage of your sales."],
    ["Let me think about it.", "Sure. What's the part you're weighing?"],
    ["I need to ask my partner.", "Of course. Who else should be on the call? Let's find a time that works for both of you."],
  ],
};
