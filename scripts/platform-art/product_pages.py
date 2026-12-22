"""Writes the systems' pages in the form the founder chose for each (2026-12-21, "make the same graphics as them and the
same length ... Do not reinvent the wheel"): /poneglyph, /argo and /hermes whole, and the two drawings /hubris uses (its
words are in scripts/pages-home.mjs). Our own words, our own drawings (drawings.py) and glass (glass.py). Run from the
repo root: python3 scripts/platform-art/product_pages.py, then node scripts/build-pages.mjs."""
import json, re, subprocess, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import drawings as D

src = Path('platform.html').read_text()
head = src[:src.index('</head>')]
nav = src[src.index('<body'):src.index('<main')]
foot = src[src.index('<!-- build:foot -->'):]
LIVE = lambda k: (Path(__file__).parent / f'drawn/live-{k}.html').read_text()  # the working pieces (live.mjs)
ARROW = '<span class="arrow" aria-hidden="true">→</span>'


def write(slug, desc, body):
    h = head
    for pat in (r'(<meta name="description" content=")[^"]*"', r'(property="og:description" content=")[^"]*"', r'(name="twitter:description" content=")[^"]*"'):
        h = re.sub(pat, lambda m: m.group(1) + desc + '"', h)
    h = h.replace('https://www.hubricon.com/platform', 'https://www.hubricon.com/' + slug)
    Path(slug + '.html').write_text(h + '</head>\n' + nav + body + foot)


def close(k):
    return f'''<div class="x-page"><section class="x-close" id="close" aria-label="Next step">
  <a class="x-block x-block-go" href="/book" data-cta="close-{k}"><span class="x-block-t">Book a demo</span><span class="x-block-l" data-fill="value">x</span><span class="x-block-a" aria-hidden="true">→</span></a>
  <a class="x-block" href="/book" data-cta="build-{k}"><span class="x-block-t">Start building</span><span class="x-block-l">Building starts on the call: say what&#39;s missing, send the export your books already make, and Hubris gets to work.</span><span class="x-block-a" aria-hidden="true">→</span></a>
</section></div>
'''


# ------------------------------------------------------------------------------------------------------ Poneglyph
def head_sheet(id_, eye, h2):
    return f'<div class="pp-sheet"><p class="pp-eye">{eye}</p><h2 id="{id_}-h" class="pp-h2">{h2}</h2></div>'


def cards(items, cols):
    return f'<div class="pp-cards pp-c{cols}">' + ''.join(
        f'<div class="pp-card"><h3>{t}</h3><p>{d}</p>' + (f'<a href="{h}">Read more</a>' if h else '') + '</div>' for t, d, h in items) + '</div>'


write('poneglyph', "Poneglyph is the map of your business Hubris builds on: the customers, items, orders, prices, payments, suppliers and bills in your own files, joined into one map of how your business runs.", f'''<main class="x-light sys pp">
<nav class="sys-sub" aria-label="Poneglyph"><a href="#open">Open it</a><a href="#overview">Overview</a><a href="#holds">What it holds</a><a href="#reads">How it reads</a><a href="#builds">What stands on it</a></nav>

<section class="pp-hero" id="top" aria-labelledby="pp-h">
  {D.hero()}
  <div class="pp-hero-t">
    <h1 id="pp-h">Poneglyph</h1>
    <p>The map of your whole business, read from your own files.</p>
    <a class="pp-down" href="#overview" aria-label="Read on"><svg viewBox="0 0 40 24" aria-hidden="true"><path d="M1 1h7v7H1zM9 9h7v7H9zM17 16h7v7h-7zM25 9h7v7h-7zM33 1h7v7h-7z" fill="currentColor"/></svg></a>
  </div>
</section>

<section class="pp-in pp-sheet pp-state" aria-label="What Poneglyph is">
  <p class="pp-h2"><em>Poneglyph</em> joins the customers, items, orders, prices and bills in your own files into one map of how your business runs. Hubris builds your software on it.</p>
</section>

<section class="pp-in lv-in" id="open" aria-label="Open the map">{LIVE("explore")}</section>

<section class="pp-in" id="overview" aria-labelledby="overview-h">
  <div class="pp-panel pp-panel-head"><p class="pp-eye">Overview</p><h2 id="overview-h" class="pp-h2">Your business, <em>on one map.</em></h2>{D.floor()}</div>
</section>

<section class="pp-in" id="holds" aria-labelledby="holds-h">
  {head_sheet("holds", "What it holds", "Map every part of <em>how you run.</em>")}
  {cards([
    ("The things in your business.", "Customers, items, orders and their lines, prices, payments, suppliers, supplier bills, quotes and jobs. Each kind says what it means.", None),
    ("How they connect.", "A customer places orders, an order holds lines, a line names an item at a price, a supplier bill names what it cost you.", None),
    ("What you decide on it.", "An agreed price, a quote, a job. Each is checked against your own names before it is kept, and logged with the day. Try a price or a cost change first and see what it would do.", None),
    ("What stays yours.", "The map is read from your files and stays your business&#39;s. No other business ever sees it.", "/your-data")], 2)}
  <div class="pp-panel">{D.holds()}</div>
</section>

<section class="pp-in" id="reads" aria-labelledby="reads-h">
  {head_sheet("reads", "How it reads", "<em>Traced back</em> to your own lines.")}
  {cards([
    ("From the files you already keep.", "Exports, spreadsheets and the reports your systems already make. Nothing to switch off.", "/how-it-works"),
    ("One customer, one time.", "The same name spelled two ways becomes one customer. A close call is yours to settle.", None),
    ("Back to the row.", "Each customer, item and order shows the latest lines of your own file it rests on. Send the next file and it is read again.", None)], 3)}
  <div class="pp-panel">{D.reads()}</div>
</section>

<section class="pp-in" id="builds" aria-labelledby="builds-h">
  {head_sheet("builds", "What stands on it", "Your business, open to <em>you and your AI.</em>")}
  {cards([
    ("Hubris builds on it.", "The lists, quotes and reports Hubris builds are read from this map. Open any customer, item or supplier and follow what touches it.", "/hubris"),
    ("Hermes reads it.", "Connect the AI you already use and ask about your business in your own words. It reads your map, and only yours.", "/hermes"),
    ("Argo guards it.", "Before a change to the shared parts goes out, a saved set of lists built on it is run again and set beside what it showed before.", "/argo"),
    ("You decide on it.", "Nothing is sent and nothing in your books is changed by it. What it shows you is yours to act on.", "/how-it-works")], 2)}
  <div class="pp-panel">{D.builds()}</div>
</section>

{close("poneglyph")}</main>

''')

# ------------------------------------------------------------------------------------------------------ Argo
def icon(d):
    return f'<svg viewBox="0 0 40 40" aria-hidden="true"><path d="{d}" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>'


CAN = [
    ("M8 11h24v16H8zM16 32h8M20 27v5M15 19l4 3 6-6", "Runs a saved set of lists again before the parts under them change", "/hubris", "Hubris"),
    ("M20 7l11 4v9c0 7-5 11-11 13-6-2-11-6-11-13v-9zM17 15v9M23 15v9", "Holds a change that would move what they show until someone has looked", "/poneglyph", "Poneglyph"),
    ("M9 31h7v-7h7v-7h8M26 12l5 5-5 5", "Takes each change out in three steps: tested, previewed, released", "/how-it-works", "How it works"),
    ("M20 8v4M9 22h4M27 22h4M12 14l3 3M28 14l-3 3M8 30h24M13 30a7 7 0 0 1 14 0", "Checks the lists you keep on your own files each morning, and can put back the one before", "/how-it-works", "Your lists"),
]
FITS = [("Hubris, the engine", "/hubris"), ("Poneglyph, the map", "/poneglyph"), ("Hermes, the connector", "/hermes"), ("How it works", "/how-it-works"), ("Your data", "/your-data"), ("Who we serve", "/who-we-serve")]
TILES = [("shop", "Customers gone quiet"), ("sheets", "Late invoices"), ("notes", "Slow payers"), ("coins", "Prices left behind"), ("truck", "Supplier rises"), ("rack", "Biggest customers"), ("gear", "Customers just opened"), ("crates", "Items never bought")]

write('argo', "Argo is how a change to Hubricon reaches your business: a saved set of lists is run again on invented businesses before a change goes out, and a change that would move what they show is held until it is checked.", f'''<main class="x-light sys pa">
<nav class="sys-sub" aria-label="Argo"><a href="#can">What it does</a><a href="#why">Why it matters</a><a href="#check">See it hold one</a><a href="#fits">Where it fits</a><a href="#runs">What runs again</a></nav>

<section class="pa-hero pa-in" id="top" aria-labelledby="pa-h">
  <div>
    <h1 id="pa-h">Argo</h1>
    <p>Every change checked before it reaches you.</p>
    <a class="btn" href="/book" data-cta="argo-hero">Book a demo {ARROW}</a>
  </div>
  <img src="/assets/platform/argo-ribbon.jpg" alt="" width="1760" height="660" decoding="async">
</section>

<section class="pa-intro pa-in" aria-label="What Argo is">
  <p>What Hubris builds for you rests on parts every business we serve shares. When those parts change, what you kept should not.</p>
  <p>Argo decides when a change to the shared parts is ready to reach you, and holds it when it is not. None goes out without a person&#39;s yes.</p>
</section>

<section class="pa-can pa-in" id="can" aria-labelledby="pa-can-h">
  <h2 id="pa-can-h">What Argo does:</h2>
  <ul>{''.join(f"""
    <li>{icon(d)}<p>{t}</p>{f'<a href="{h}">{l}</a>' if h else f'<span>{l}</span>'}</li>""" for d, t, h, l in CAN)}
  </ul>
</section>

<section class="pa-big pa-in" id="why" aria-labelledby="pa-big-h">
  <h2 id="pa-big-h">A change you didn&#39;t ask for should never break what you kept</h2>
  <div class="pa-big-g">
    <img src="/assets/platform/argo-plates.jpg" alt="" width="1120" height="1380" loading="lazy" decoding="async">
    <div>
      <div><h3>Run again before it goes out.</h3><p>Before a change to the shared parts goes out, a saved set of lists is run again exactly as it was, on invented businesses in different trades, and set beside what it showed before.</p></div>
      <div><h3>Held when anything moves.</h3><p>A list the change would break, or whose numbers would move, stops the change. It goes out only once someone has looked at what moved and said it was meant.</p></div>
      <div><h3>Three steps, in order.</h3><p>A change is proven on invented businesses first, then looked at on a preview, then released.</p></div>
    </div>
  </div>
</section>

<section class="pa-say pa-in" id="check" aria-labelledby="pa-check-h">
  <h2 id="pa-check-h">Try to break it</h2>
  <p>Two changes to one shared rule. One says the same thing a shorter way. One moves a number. Argo ran both.</p>
  {LIVE("checked")}
</section>

<section class="pa-fits pa-in" id="fits" aria-labelledby="pa-fits-h">
  <h2 id="pa-fits-h">Where Argo fits</h2>
  <ul class="sys-links">{''.join(f'<li><a href="{h}">{t} {ARROW}</a></li>' for t, h in FITS)}</ul>
</section>

<section class="pa-tiles" id="runs" aria-labelledby="pa-tiles-h">
  <h2 id="pa-tiles-h" class="pa-in">What runs again before every change</h2>
  <ul tabindex="0" aria-label="Lists that are run again">{''.join(f'<li>{D.tile(a)}<span>{t}</span></li>' for a, t in TILES)}</ul>
</section>

{close("argo")}</main>

''')

# ------------------------------------------------------------------------------------------------------ Hermes
MARK = '<svg class="ph-mark" viewBox="0 0 64 64" aria-hidden="true"><path d="M22 14a18 18 0 1 0 0 36 18 18 0 0 0 0-36zm0 7a11 11 0 1 1 0 22 11 11 0 0 1 0-22zM42 14a18 18 0 1 0 0 36 18 18 0 0 0 0-36zm0 7a11 11 0 1 1 0 22 11 11 0 0 1 0-22z" fill="currentColor" fill-rule="evenodd"/></svg>'


def row(id_, h2, paras, art, cls="ph-art"):
    return f'''  <div class="ph-row"><h2 id="{id_}">{h2}</h2><div>{''.join(f'<p>{p}</p>' for p in paras)}<div class="{cls}">{art}</div></div></div>
'''


write('hermes', "Hermes connects the AI assistant you already use to your business, with a link that is yours alone. Ask about your customers, items and orders in your own words.", f'''<main class="x-light sys ph">
<section class="ph-hero" id="top" aria-labelledby="ph-h">
  <img src="/assets/photos/warehouse.jpg" alt="" width="1400" height="900" decoding="async">
  <div class="ph-meta" aria-hidden="true"><span>The connector</span><span>Read time<br>2 minutes</span><span>For the assistant<br>you already use</span></div>
  <h1 id="ph-h">Hermes</h1>
</section>

<section class="ph-say" aria-label="What Hermes is">
  <p>Ask your business anything</p>
  <p class="ph-sub">In your own words<br><b>From the AI you already use</b></p>
  <div class="ph-cuts" aria-hidden="true"><img src="/assets/photos/manufacturing.jpg" alt="" width="1400" height="900" loading="lazy" decoding="async"><img src="/assets/photos/ask.jpg" alt="" width="1400" height="900" loading="lazy" decoding="async"><img src="/assets/photos/wholesale.jpg" alt="" width="1400" height="900" loading="lazy" decoding="async"></div>
</section>

<section class="ph-pair" aria-label="Connect it">
  <a class="ph-card" href="/book" data-cta="hermes-connect">{MARK}<span class="ph-go" aria-hidden="true">→</span><span class="ph-card-t">Connect the assistant you already use to the business you already run.</span></a>
  <img src="/assets/photos/team.jpg" alt="" width="1400" height="900" loading="lazy" decoding="async">
</section>

<section class="ph-rows" aria-label="How Hermes works">
{row("link", "A link that is yours alone", ["You make it in your settings and paste it into your assistant. It reads your business and no other.", "Making a new link turns the old one off."], D.link())}{row("answers", "It reads what Hubris knows", ["Your map, your lists and what each shows on your latest files.", "It answers from your own files, the same numbers you see when you sign in."], LIVE("answers"), "ph-live")}{row("drafts", "It keeps what you say yes to", ["When you agree, it can keep a list on your Today or take one off.", "Being built: drafts inside Hubricon. A note to a customer, a price change, an order to a supplier, each waiting for you."], D.drafts())}</section>

<section class="ph-quote" aria-label="What it does not do">
  <div><p>It sends nothing. What goes out is yours to send.</p><span>What it reads goes to the assistant you connected, and so to its maker. <a href="/your-data">Your data</a></span></div>
</section>

{close("hermes")}</main>

''')

# ------------------------------------------------------------------------------------------------------ The platform
# each system's mark, name and job come from lib/icons.js, so the site and the signed-in app never tell them apart two ways
SYSTEMS = json.loads(subprocess.run(['node', '--input-type=module', '-e', 'import { SYSTEMS, glyph } from "./lib/icons.js"; console.log(JSON.stringify(Object.entries(SYSTEMS).map(([slug, x]) => [slug, x.name, x.does, `<i class="lk-mark is-${x.look[1]}">${glyph(x.look[0])}</i>`])))'], capture_output=True, text=True, check=True).stdout)
MARK = {s: m for s, _n, _d, m in SYSTEMS}


def system(slug, name, says, para, art, wide=False):
    return f'''<section class="lk-sys{' is-wide' if wide else ''} pa-in" id="{slug}" aria-labelledby="{slug}-h">
  <div><h2 id="{slug}-h">{MARK[slug]}{name}</h2><p class="lk-says">{says}</p><p>{para}</p><a class="pu-link" href="/{slug}">Open {name} {ARROW}</a></div>
  {art}
</section>
'''


write('platform', "Hubricon&#39;s platform: Hubris builds what your software leaves out, Poneglyph is the map of your business it builds on, Argo checks every change before it reaches you, and Hermes connects your own AI.", f'''<main class="x-light">
<div class="sys lk">
<section class="lk-hero is-name pa-in" id="top" aria-labelledby="pf-h">
  <h1 id="pf-h">Platform</h1>
  <div><p>Four systems, shared by every business we serve. What they build for you is yours.</p></div>
</section>
<nav class="lk-jobs pa-in" aria-label="The four systems"><ul>{''.join(f'<li><a href="#{s}">{m}<b>{n}</b><span>{d}</span></a></li>' for s, n, d, m in SYSTEMS)}</ul></nav>
{system("hubris", "Hubris", "The engine that builds what your business is missing", "Say what is missing in your own words. Hubris builds it on your own files, and you keep what works.", LIVE("built"), True)}
{system("poneglyph", "Poneglyph", "The map of your business that Hubris builds on", "Your customers, items, orders, prices, payments, suppliers and bills, read from your own files and joined. Open any of them and follow it down to the line it came from.", '<div class="lk-art is-tint">' + D.layers() + '</div>')}
{system("argo", "Argo", "Every change checked before it reaches you", "Before a change to the shared parts goes out, a saved set of lists runs again on invented businesses. A change that would move what they show is held. Each morning Argo checks the lists you keep on your own files.", '<div class="lk-art"><img src="/assets/platform/argo-ribbon.jpg" alt="" width="1760" height="660" loading="lazy" decoding="async"></div>')}
{system("hermes", "Hermes", "The AI you already use, connected to your business", "Connect it with a link that is yours alone and ask in your own words. It reads your business and no other, and it sends nothing.", LIVE("answers"))}
</div>
{close("platform")}</main>

''')

# ------------------------------------------------------------------------------------------------------ Hubris's drawings
out = Path(__file__).parent / 'drawn'
out.mkdir(exist_ok=True)
(out / 'hubris-engine.svg').write_text(D.engine())
(out / 'hubris-layers.svg').write_text(D.layers())
