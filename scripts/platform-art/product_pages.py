"""Writes the systems' pages in the form the founder chose for each (2026-12-21, "make the same graphics as them and the
same length ... Do not reinvent the wheel"): /poneglyph, /argo and /hermes whole, and the two drawings /hubris uses (its
words are in scripts/pages-home.mjs). Our own words, our own drawings (drawings.py) and glass (glass.py). Run from the
repo root: python3 scripts/platform-art/product_pages.py, then node scripts/build-pages.mjs."""
import re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import drawings as D

src = Path('platform.html').read_text()
head = src[:src.index('</head>')]
nav = src[src.index('<body'):src.index('<main')]
foot = src[src.index('<!-- build:foot -->'):]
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


write('poneglyph', "Poneglyph is Hubricon's model of your business: the customers, items, orders, prices, payments, suppliers and bills in your own files, joined into one model that everything Hubris builds stands on.", f'''<main class="x-light sys pp">
<nav class="sys-sub" aria-label="Poneglyph"><a href="#overview">Overview</a><a href="#holds">What it holds</a><a href="#reads">How it reads</a><a href="#builds">What builds on it</a></nav>

<section class="pp-hero" id="top" aria-labelledby="pp-h">
  {D.hero()}
  <div class="pp-hero-t">
    <h1 id="pp-h">Poneglyph</h1>
    <p>The one model of your business that everything Hubris builds stands on.</p>
    <a class="pp-down" href="#overview" aria-label="Read on"><svg viewBox="0 0 40 24" aria-hidden="true"><path d="M1 1h7v7H1zM9 9h7v7H9zM17 16h7v7h-7zM25 9h7v7h-7zM33 1h7v7h-7z" fill="currentColor"/></svg></a>
  </div>
</section>

<section class="pp-in pp-sheet pp-state" aria-label="What Poneglyph is">
  <p class="pp-h2"><em>Poneglyph</em> joins the customers, items, orders, prices and bills in your own files into one model of how your business runs.</p>
</section>

<section class="pp-in" id="overview" aria-labelledby="overview-h">
  <div class="pp-panel pp-panel-head"><p class="pp-eye">Overview</p><h2 id="overview-h" class="pp-h2">Your business, <em>as one model.</em></h2>{D.floor()}</div>
</section>

<section class="pp-in" id="holds" aria-labelledby="holds-h">
  {head_sheet("holds", "What it holds", "Model every part of <em>how you run.</em>")}
  {cards([
    ("The things in your business.", "Customers, items, orders and their lines, prices, payments, suppliers, supplier bills, quotes and jobs. Each kind says what it means.", None),
    ("How they connect.", "A customer places orders, an order holds lines, a line names an item at a price, a supplier bill names what it cost you.", None),
    ("What you decide on it.", "An agreed price, a quote, a job. Each is checked against your own names before it is kept, and logged with the day.", None),
    ("What stays yours.", "The model is read from your files and stays your business&#39;s. No other business ever sees it.", "/your-data")], 2)}
  <div class="pp-panel">{D.holds()}</div>
</section>

<section class="pp-in" id="reads" aria-labelledby="reads-h">
  {head_sheet("reads", "How it reads", "<em>Every number traced</em> to its line.")}
  {cards([
    ("From the files you already keep.", "Exports, spreadsheets and the reports your systems already make. Nothing to switch off.", "/how-it-works"),
    ("One customer, one time.", "The same name spelled two ways becomes one customer. A close call is yours to settle.", None),
    ("Back to the row.", "A figure points back to the rows of your own file behind it. Send the next file and it is read again.", None)], 3)}
  <div class="pp-panel">{D.reads()}</div>
</section>

<section class="pp-in" id="builds" aria-labelledby="builds-h">
  {head_sheet("builds", "What builds on it", "Everything Hubris builds <em>stands on it.</em>")}
  {cards([
    ("Hubris builds on it.", "What you said was missing, and what it found that you didn&#39;t name, is built on your model and not on a template.", "/hubris"),
    ("Hermes reads it.", "Connect the AI you already use and ask about your business in your own words. It reads your model, and only yours.", "/hermes"),
    ("Argo guards it.", "Before a change to the shared parts goes out, the lists built on it are run again and set beside what they showed before.", "/argo"),
    ("You decide on it.", "Nothing is sent and nothing in your books is changed by it. What it shows you is yours to act on.", "/how-it-works")], 2)}
  <div class="pp-panel">{D.builds()}</div>
</section>

{close("poneglyph")}</main>

''')

# ------------------------------------------------------------------------------------------------------ Argo
def icon(d):
    return f'<svg viewBox="0 0 40 40" aria-hidden="true"><path d="{d}" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>'


CAN = [
    ("M8 11h24v16H8zM16 32h8M20 27v5M15 19l4 3 6-6", "Keep every list you kept working when the parts under it change", "/hubris", "Hubris"),
    ("M20 7l11 4v9c0 7-5 11-11 13-6-2-11-6-11-13v-9zM17 15v9M23 15v9", "Hold a change that would move your numbers until someone has looked", "/poneglyph", "Poneglyph"),
    ("M9 31h7v-7h7v-7h8M26 12l5 5-5 5", "Get each change in three steps: tested, previewed, released", "/how-it-works", "How it works"),
    ("M20 8v4M9 22h4M27 22h4M12 14l3 3M28 14l-3 3M8 30h24M13 30a7 7 0 0 1 14 0", "Have your own lists checked on your own files each morning", None, "Being built"),
]
FITS = [("Hubris, the engine", "/hubris"), ("Poneglyph, the model", "/poneglyph"), ("Hermes, the connector", "/hermes"), ("How it works", "/how-it-works"), ("Your data", "/your-data"), ("Who we serve", "/who-we-serve")]
TILES = [("shop", "Customers gone quiet"), ("sheets", "Late invoices"), ("notes", "Slow payers"), ("coins", "Prices left behind"), ("truck", "Supplier rises"), ("rack", "Items running low"), ("gear", "Margins that fell"), ("crates", "Items never bought")]

write('argo', "Argo is how a change to Hubricon reaches your business: the lists Hubris can build are run again on invented businesses before a change goes out, and a change that would move a number is held until it is checked.", f'''<main class="x-light sys pa">
<nav class="sys-sub" aria-label="Argo"><a href="#can">What it does</a><a href="#why">Why it matters</a><a href="#fits">Where it fits</a><a href="#runs">What runs again</a></nav>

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
  <h2 id="pa-can-h">Argo lets you:</h2>
  <ul>{''.join(f"""
    <li>{icon(d)}<p>{t}</p>{f'<a href="{h}">{l}</a>' if h else f'<span>{l}</span>'}</li>""" for d, t, h, l in CAN)}
  </ul>
</section>

<section class="pa-big pa-in" id="why" aria-labelledby="pa-big-h">
  <h2 id="pa-big-h">A change you didn&#39;t ask for should never break what you kept</h2>
  <div class="pa-big-g">
    <img src="/assets/platform/argo-plates.jpg" alt="" width="1120" height="1380" loading="lazy" decoding="async">
    <div>
      <div><h3>Run again before it goes out.</h3><p>Before a change to the shared parts goes out, the lists are run again exactly as they were kept, on invented businesses in different trades, and set beside what they showed before.</p></div>
      <div><h3>Held when anything moves.</h3><p>A list the change would break, or whose numbers would move, stops the change. It goes out only once someone has looked at what moved and said it was meant.</p></div>
      <div><h3>Three steps, in order.</h3><p>A change is proven on invented businesses first, then looked at on a preview, then released.</p></div>
    </div>
  </div>
</section>

<section class="pa-say pa-in" aria-label="What Argo is for">
  <p>If a change would move your numbers, it waits.</p>
  <a class="btn" href="/how-it-works">See how it works {ARROW}</a>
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


def row(id_, h2, paras, art):
    return f'''  <div class="ph-row"><h2 id="{id_}">{h2}</h2><div>{''.join(f'<p>{p}</p>' for p in paras)}<div class="ph-art">{art}</div></div></div>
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
{row("link", "A link that is yours alone", ["You make it in your settings and paste it into your assistant. It reads your business and no other.", "Making a new link turns the old one off."], D.link())}{row("answers", "It reads what Hubris knows", ["Your model, your lists and what each shows on your latest files.", "It answers from your own files, the same numbers you see when you sign in."], D.answers())}{row("drafts", "It keeps what you say yes to", ["When you agree, it can keep a list on your Today or take one off.", "It can write a draft inside Hubricon: a note to a customer, a price change, an order to a supplier."], D.drafts())}</section>

<section class="ph-quote" aria-label="What it does not do">
  <div><p>It sends nothing. A draft stays a draft until you send it yourself.</p><span>What it cannot do yet, it writes down in your words for our team, and nothing else leaves. <a href="/your-data">Your data</a></span></div>
</section>

{close("hermes")}</main>

''')

# ------------------------------------------------------------------------------------------------------ Hubris's drawings
out = Path(__file__).parent / 'drawn'
out.mkdir(exist_ok=True)
(out / 'hubris-engine.svg').write_text(D.engine())
(out / 'hubris-layers.svg').write_text(D.layers())
