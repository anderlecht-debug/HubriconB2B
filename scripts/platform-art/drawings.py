"""The drawings on the system pages, laid out from the objects in iso.py. Every label is a kind of thing the model holds
(lib/ontology.js THINGS), a list Hubris can keep (lib/tool_recipes.js) or an action it can take (ACTIONS): no figure is
shown, because none would be true."""
import math
from iso import BLUE, INK, MONO, TINT, TOP, Iso


def grid(d, x0, y0, x1, y1, step=1, tone="#c4d2f3"):
    for i in range(int((x1 - x0) / step) + 1):
        d.line([d.p(x0 + i * step, y0), d.p(x0 + i * step, y1)], tone, .7)
    for i in range(int((y1 - y0) / step) + 1):
        d.line([d.p(x0, y0 + i * step), d.p(x1, y0 + i * step)], tone, .7)


def place(d, items):
    """items: (name, x, y, radius, on). Discs first, then the objects from the back to the front."""
    for n, x, y, r, on in items:
        d.disc(x, y, r, on)
    for n, x, y, r, on in sorted(items, key=lambda t: t[1] + t[2]):
        getattr(d, n)(x, y)


def hero():
    """Four plates, the business standing joined on the top one, and lines running in to it from both sides."""
    d = Iso(1440, 910, 720, 110, 27)
    d.add('<g mask="url(#fade)">')
    for side in (-1, 1):
        for j, (y, up, seq) in enumerate(((330, -1, (330, 110, 110, 260)), (400, 1, (370, 150, 120, 200)), (470, -1, (400, 130, 180, 160)), (540, 1, (420, 190, 120, 160)), (590, 1, (300, 110, 130, 260)))):
            x, u, pts = 720, up, [(720, y)]
            for q in seq:
                x += side * q; y += u * q * .577; u = -u; pts.append((x, y))
            d.line(pts, INK, 1, f' opacity="{.75 - .1 * j:.2f}"')
    d.add("</g>")
    for i in range(4):
        d.slab(0, 0, -6 + i * 2, 12, 12, .95, "#f3f6ff")
    top = Iso(1440, 910, 720, 110 - 27 * .95, 27)
    top.wire([(2.2, 2.2), (2.2, 9.8), (9.8, 9.8)]); top.wire([(2.2, 2.2), (9.8, 2.2), (9.8, 9.8)]); top.wire([(2.2, 6), (9.8, 6)], True); top.wire([(6, 2.2), (6, 9.8)])
    place(top, [("depot", 2.2, 2.2, 1.7, False), ("sheets", 6, 2.2, 1.15, False), ("shop", 9.8, 2.2, 1.35, False), ("crates", 2.2, 6, 1.3, True),
                ("plant", 6, 6, 2.0, True), ("coins", 9.8, 6, 1.15, True), ("drums", 2.2, 9.8, 1.25, False), ("truck", 6, 9.8, 1.6, False), ("rack", 9.8, 9.8, 1.4, False)])
    d.out += top.out
    return d.svg("Four plates, with a business standing joined on the top one", "pp-art",
                 '<radialGradient id="g" gradientUnits="userSpaceOnUse" cx="720" cy="450" r="690" gradientTransform="matrix(1 0 0 .62 0 171)"><stop offset=".45" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient><mask id="fade"><rect width="1440" height="910" fill="url(#g)"/></mask>')


def floor():
    """The whole floor of a business, running off every edge: each thing on its place, wired to what it touches."""
    d = Iso(1380, 900, 690, -70, 38)
    grid(d, -6, -6, 46, 46, 2)
    for pts, on in (([(9, 9), (9, 15), (15, 15)], False), ([(15, 9), (15, 15), (15, 21), (9, 21)], True), ([(15, 15), (21, 15), (21, 9)], False), ([(21, 15), (21, 21), (15, 21)], False),
                    ([(15, 9), (15, 3)], False), ([(9, 15), (3, 15)], False), ([(21, 15), (27, 15), (27, 9)], False), ([(9, 21), (9, 27)], False), ([(9, 9), (3, 9)], False), ([(21, 9), (21, 3)], False),
                    ([(12, 15), (12, 12), (15, 12)], True), ([(18, 21), (18, 24)], False), ([(15, 21), (15, 27), (21, 27), (21, 21)], False), ([(27, 15), (27, 27), (21, 27)], False), ([(9, 27), (15, 27)], False), ([(27, 15), (33, 15)], False), ([(3, 15), (3, 21), (9, 21)], False)):
        d.wire(pts, on)
    place(d, [("truck", 9, 9, 1.8, False), ("shop", 15, 9, 1.7, True), ("crates", 21, 9, 1.7, False), ("depot", 9, 15, 2.1, False), ("plant", 15, 15, 2.5, True), ("rack", 21, 15, 1.8, False),
              ("sheets", 9, 21, 1.6, True), ("coins", 15, 21, 1.5, True), ("gear", 21, 21, 1.6, False), ("drums", 15, 3, 1.6, False), ("notes", 21, 3, 1.5, False), ("crates", 3, 9, 1.7, False),
              ("rack", 3, 15, 1.8, False), ("shop", 27, 9, 1.7, False), ("sheets", 27, 15, 1.5, False), ("drums", 9, 27, 1.6, False), ("depot", 15, 27, 2.1, False), ("truck", 27, 21, 1.8, False), ("notes", 21, 27, 1.5, False), ("crates", 27, 27, 1.7, False), ("coins", 33, 15, 1.5, False), ("gear", 3, 21, 1.6, False),
              ("chip", 12, 12, 1.0, True), ("chip", 18, 12, 1.0, False), ("chip", 12, 18, 1.0, False), ("chip", 18, 18, 1.0, False), ("chip", 18, 24, 1.0, False), ("chip", 24, 12, 1.0, False), ("chip", 6, 12, 1.0, False), ("chip", 6, 18, 1.0, False), ("chip", 12, 6, 1.0, False), ("chip", 24, 18, 1.0, False), ("chip", 12, 24, 1.0, False)])
    return d.svg("The floor of a business in line, each thing wired to what it touches")


def holds():
    """What the model holds: the kinds along the top, the model under them, one thing on it opened up."""
    d = Iso(1380, 600, 690, 250, 31)
    for x, t in zip((155, 369, 583, 797, 1011, 1225), ("CUSTOMERS", "ORDERS", "PRICES", "SUPPLIERS", "QUOTES", "JOBS")):
        d.tag(x, 70, t, 130)
    for x, t in zip((262, 476, 690, 904, 1118), ("ITEMS", "PAYMENTS", "STOCK", "SUPPLIER BILLS", "MATERIALS")):
        d.tag(x, 124, t, 160)
    d.slab(0, 0, -2.0, 15, 15, .9); d.slab(0, 0, 0, 15, 15, .9)
    t = Iso(1380, 600, 690, 250 - 31 * .9, 31)
    t.wire([(3, 3), (3, 7.5), (7.5, 7.5)]); t.wire([(3, 3), (7.5, 3), (12, 3)]); t.wire([(7.5, 3), (7.5, 12), (12, 12)]); t.wire([(3, 7.5), (3, 12), (7.5, 12)], True); t.wire([(12, 3), (12, 12)])
    place(t, [("drums", 3, 3, 1.4, False), ("truck", 7.5, 3, 1.6, False), ("notes", 12, 3, 1.4, False), ("shop", 3, 7.5, 1.6, False), ("plant", 7.5, 7.5, 2.3, False), ("rack", 12, 7.5, 1.6, False),
              ("crates", 3, 12, 1.6, True), ("sheets", 7.5, 12, 1.5, False), ("coins", 12, 12, 1.4, False), ("chip", 5.3, 5.2, .9, False), ("chip", 9.8, 5.2, .9, False), ("chip", 5.3, 9.8, .9, False), ("chip", 9.8, 9.8, .9, False)])
    d.out += t.out
    x, y = t.p(3, 12)
    d.line([(330, 420), (x - 60, y - 8)], BLUE, 1.3)
    d.record(80, 316, "ITEM", [("Sold to", "Customers"), ("Priced in", "Prices"), ("Bought in", "Supplier bills"), ("On hand", "Stock")], "Thing")
    return d.svg("The kinds of things the model holds, and one item with what it is linked to")


def reads():
    """How it is read: three kinds of file on the left, the model in the middle, a thing with where each line came from."""
    d = Iso(1380, 650, 690, 196, 30)
    d.slab(0, 0, -4, 11, 11, .8); d.slab(0, 0, -2, 11, 11, .8); d.slab(0, 0, 0, 11, 11, .8)
    t = Iso(1380, 650, 690, 196 - 24, 30)
    for i, (y, name) in enumerate(((150, "INVOICES"), (320, "SUPPLIER BILLS"), (490, "STOCK COUNT"))):
        s = Iso(1380, 650, 190, y, 34)
        s.sheets(0, 0)
        d.out += s.out
        d.add(f'<text x="190" y="{y + 62}" text-anchor="middle" font-size="14" {MONO} fill="{INK}">{name}</text>')
        ex, ey = t.p(1.2 + i * .4, 8.2 + i * .9)
        d.add(f'<path d="M262 {y - 6}C400 {y - 6} 380 {ey:.0f} {ex:.0f} {ey:.0f}" fill="none" stroke="{BLUE if i == 0 else INK}" stroke-width="{1.4 if i == 0 else .9}"/><circle cx="{330 + i * 16}" cy="{y + (4 if i == 0 else 0) - 2 * i}" r="0" fill="{INK}"/>')
    t.wire([(2.4, 2.6), (2.4, 8.4), (5.5, 8.4)]); t.wire([(2.4, 2.6), (8.6, 2.6), (8.6, 8.4)]); t.wire([(5.5, 5.5), (5.5, 8.4), (8.6, 8.4)], True); t.wire([(5.5, 2.6), (5.5, 5.5)])
    place(t, [("truck", 2.4, 2.6, 1.5, False), ("crates", 5.5, 2.4, 1.3, False), ("coins", 8.7, 2.6, 1.2, False), ("drums", 2.4, 5.5, 1.2, False), ("shop", 5.5, 5.5, 1.6, True), ("rack", 8.7, 5.5, 1.35, False),
              ("sheets", 2.4, 8.5, 1.2, False), ("gear", 5.5, 8.6, 1.3, False), ("notes", 8.7, 8.6, 1.25, False)])
    d.out += t.out
    x, y = t.p(6.6, 4.8)
    d.add(f'<path d="M{x:.0f} {y:.0f}C{x + 120:.0f} {y - 40:.0f} 960 250 1040 250" fill="none" stroke="{BLUE}" stroke-width="1.4"/>')
    d.record(1040, 190, "CUSTOMER", [("Orders", "Invoices"), ("Pays", "Payments"), ("Buys", "Invoice lines"), ("Terms", "You set it"), ("Owes", "Open invoices")], "From", 270)
    return d.svg("Files on the left, the model in the middle, and one customer on the right with the file each line came from")


def builds():
    """What stands on it: a lattice with the model at its middle and the systems, the lists and you around it."""
    d = Iso(1380, 600, 0, 0, 9)
    cx, cy = 690, 300
    ring1 = [(cx + 200 * math.cos(a), cy + 200 * math.sin(a)) for a in [math.pi / 3 * i for i in range(6)]]
    ring2 = [(cx + 400 * math.cos(a), cy + 400 * math.sin(a)) for a in [math.pi / 3 * i for i in range(6)]]
    far = [(cx + 690 * math.cos(a), cy + 690 * math.sin(a)) for a in [math.pi / 3 * i for i in range(6)]]
    for i in range(6):
        j = (i + 1) % 6
        for a, b in ((ring1[i], ring1[j]), (ring2[i], ring2[j]), (ring1[i], ring2[j]), (ring1[j], ring2[i]), ((cx, cy), far[i])):
            d.line([a, b], INK, .7, ' opacity=".55"')
    kinds = ["shop", "crates", "sheets", "coins", "truck", "rack", "drums", "gear", "chip", "depot", "notes", "chip"]
    spots = ring1 + [((ring2[i][0] + ring1[i][0]) / 2, (ring2[i][1] + ring1[i][1]) / 2) for i in (1, 2, 4, 5)]
    for (x, y), k in zip(spots, kinds):
        if 30 < y < 570:
            d.add(f'<rect x="{x - 27:.0f}" y="{y - 27:.0f}" width="54" height="54" rx="4" fill="#fff" stroke="{INK}" stroke-width=".9"/>')
            m = Iso(0, 0, x, y + 6, 11); m.sw = .7
            getattr(m, k)(0, 0); d.out += m.out
    for x, y, t in ((cx - 400, cy, "HUBRIS"), (cx + 400, cy, "HERMES"), (cx - 570, cy - 0, "YOU"), (cx + 570, cy, "ARGO")):
        d.tag(x, y, t, 118, 44, 16)
    d.add(f'<rect x="{cx - 112}" y="{cy - 28}" width="224" height="56" fill="{INK}"/><text x="{cx}" y="{cy + 6}" text-anchor="middle" font-size="18" {MONO} fill="#fff">PONEGLYPH</text>')
    return d.svg("The model in the middle, with Hubris, Hermes, Argo and you joined to it")


# ------------------------------------------------------------------------------------------------ the Hubris diagram
def screen(d, x, y, w, h, kind):
    a = d.add
    a(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#fff" stroke="{INK}"/><path d="M{x} {y + 14}H{x + w}M{x + w - 22} {y + 7}h6M{x + w - 11} {y + 4}l6 6m0-6l-6 6" stroke="{INK}" stroke-width=".7" fill="none"/>')
    if kind == "list":
        for i in range(5):
            yy = y + 28 + i * (h - 34) / 5
            a(f'<rect x="{x + 10}" y="{yy - 5}" width="8" height="8" fill="{BLUE if i < 2 else "none"}" stroke="{INK}" stroke-width=".7"/><path d="M{x + 26} {yy}H{x + w * (.55 + .07 * (i % 3)):.0f}M{x + w - 34} {yy}h22" stroke="{INK}" stroke-width=".9"/>')
    if kind == "bars":
        for i, v in enumerate((.35, .5, .42, .66, .6, .8, .72, .92)):
            a(f'<rect x="{x + 12 + i * (w - 24) / 8:.0f}" y="{y + h - 8 - (h - 32) * v:.0f}" width="{(w - 24) / 8 - 4:.0f}" height="{(h - 32) * v:.0f}" fill="{BLUE if i == 7 else TINT}" stroke="{INK}" stroke-width=".7"/>')
    if kind == "line":
        pts = [(x + 10 + i * (w - 20) / 11, y + h - 14 - (h - 36) * v) for i, v in enumerate((.2, .3, .24, .5, .42, .6, .52, .74, .66, .84, .78, .95))]
        d.line(pts, BLUE, 1.4)
        a(f'<path d="M{x + 10} {y + h - 10}H{x + w - 10}" stroke="{INK}" stroke-width=".7"/>')
    if kind == "flow":
        for i in range(3):
            for j in range(3):
                bx, by = x + 14 + i * (w - 28) / 2.7, y + 24 + j * (h - 30) / 3
                a(f'<rect x="{bx:.0f}" y="{by:.0f}" width="24" height="13" fill="{BLUE if (i, j) == (1, 1) else "#fff"}" stroke="{INK}" stroke-width=".8"/>')
                if i < 2:
                    a(f'<path d="M{bx + 24:.0f} {by + 6.5:.0f}H{bx + (w - 28) / 2.7:.0f}" stroke="{INK}" stroke-width=".7"/>')
    if kind == "talk":
        a(f'<rect x="{x + w * .4:.0f}" y="{y + 24}" width="{w * .5:.0f}" height="18" rx="9" fill="{BLUE}"/><path d="M{x + w * .46:.0f} {y + 33}h{w * .36:.0f}" stroke="#fff" stroke-width="1.2"/>')
        for i in range(3):
            a(f'<path d="M{x + 14} {y + 56 + i * 11}h{w * (.62 - .12 * i):.0f}" stroke="{INK}" stroke-width=".9"/>')


def tray(d, cx, y, w, label, screens):
    dep = 64
    d.poly([(cx - w / 2 + 34, y - dep), (cx + w / 2 - 34, y - dep), (cx + w / 2, y), (cx - w / 2, y)], "#f6f8fe")
    for s in screens:
        screen(d, *s)
    d.add(f'<rect x="{cx - w / 2}" y="{y}" width="{w}" height="40" fill="#fff" stroke="{INK}"/><rect x="{cx - w / 2}" y="{y + 40}" width="{w}" height="15" fill="#e9edf8" stroke="{INK}"/>'
          f'<text x="{cx}" y="{y + 27}" text-anchor="middle" font-size="19" {MONO} fill="{INK}">{label}</text>')


def wires(d, xs, y0, xt, y1, dots=True):
    for i, (a, b) in enumerate(zip(xs, xt)):
        m = (y0 + y1) / 2
        d.add(f'<path d="M{a:.0f} {y0}C{a:.0f} {m:.0f} {b:.0f} {m:.0f} {b:.0f} {y1}" fill="none" stroke="{INK}" stroke-width=".9"/><circle cx="{a:.0f}" cy="{y0}" r="2.4" fill="{INK}"/>')
        if dots:
            t = .3 + .12 * (i % 4); u = 1 - t
            bx = u ** 3 * a + 3 * u * u * t * a + 3 * u * t * t * b + t ** 3 * b
            by = u ** 3 * y0 + 3 * u * u * t * m + 3 * u * t * t * m + t ** 3 * y1
            d.add(f'<circle cx="{bx:.0f}" cy="{by:.0f}" r="2.4" fill="{INK}"/>')


def spread(cx, w, n):
    return [cx - w / 2 + w * i / (n - 1) for i in range(n)]


def engine():
    """The Hubris page's picture: what you and your engineer work in, the model under it, and what feeds the model."""
    d = Iso(1380, 926, 0, 0, 20)
    d.add('<rect width="1380" height="130" fill="url(#sky)"/>')
    d.add(f'<path d="M0 55H560M820 55H1380" stroke="{INK}"/><text x="690" y="62" text-anchor="middle" font-size="20" {MONO} fill="{INK}">YOU + YOUR ENGINEER</text>')
    wires(d, spread(280, 220, 7), 296, spread(430, 120, 7), 378)
    wires(d, spread(690, 300, 11), 290, spread(690, 200, 11), 378)
    wires(d, spread(1100, 220, 7), 296, spread(950, 120, 7), 378)
    tray(d, 280, 236, 310, "LISTS YOU KEEP", [(180, 118, 120, 78, "list"), (312, 118, 120, 78, "bars"), (238, 156, 124, 80, "line")])
    tray(d, 690, 228, 370, "HUBRIS BUILDS", [(546, 100, 134, 84, "list"), (700, 100, 134, 84, "bars"), (618, 146, 146, 82, "flow")])
    tray(d, 1100, 236, 310, "ASK YOUR OWN AI", [(966, 118, 126, 84, "talk"), (1108, 118, 126, 84, "line"), (1036, 152, 130, 84, "talk")])
    for x in (590, 690, 790):
        d.pill(x, 318, "ARGO", "#fff", INK, 11, INK)
    for x in (322, 1058):
        d.add(f'<text x="{x}" y="372" text-anchor="middle" font-size="12" {MONO} fill="{INK}">READS</text>')
    # the model: a floor in perspective
    fl = lambda u, v: (690 + (u - .5) * (620 + 370 * v ** 1.0), 380 + 224 * v)
    d.poly([fl(0, 0), fl(1, 0), fl(1, 1), fl(0, 1)], "#f7f9ff")
    for i in range(1, 24):
        d.line([fl(i / 24, 0), fl(i / 24, 1)], "#d5def5", .6)
    for i in range(1, 10):
        d.line([fl(0, i / 10), fl(1, i / 10)], "#d5def5", .6)
    circ = [((.11, .17), (.30, .17), (.30, .46)), ((.30, .17), (.52, .17), (.52, .46), (.76, .46)), ((.70, .17), (.90, .17), (.90, .5)), ((.10, .5), (.30, .5), (.30, .8), (.52, .8)), ((.52, .46), (.52, .8), (.72, .8)), ((.72, .8), (.90, .8), (.90, .5)), ((.13, .8), (.30, .8))]
    for c in circ:
        d.line([fl(*q) for q in c], BLUE, 1.3)
    spots = [("depot", .11, .20, 15, "Supplier"), ("truck", .30, .20, 15, None), ("crates", .52, .20, 16, "Item"), ("sheets", .71, .20, 17, "Order"), ("coins", .90, .20, 18, None),
             ("drums", .085, .53, 17, None), ("chip", .19, .36, 15, None), ("chip", .41, .34, 15, None), ("chip", .615, .34, 15, None), ("chip", .81, .36, 15, None),
             ("rack", .30, .55, 16, "Stock"), ("plant", .52, .60, 17, None), ("shop", .74, .53, 18, "Customer"), ("notes", .915, .53, 18, None),
             ("gear", .14, .83, 19, "Job"), ("sheets", .335, .83, 17, "Quote"), ("crates", .70, .84, 18, None), ("coins", .88, .83, 18, "Payment"), ("chip", .235, .72, 16, None), ("chip", .43, .72, 16, None), ("chip", .625, .70, 16, None), ("chip", .80, .70, 16, None)]
    pills = []
    for n, u, v, k, name in spots:
        x, y = fl(u, v)
        big = n in ("plant", "depot")
        rx = (2.5 if big else 1.9 if n != "chip" else 1.05) * k * 1.05
        d.add(f'<ellipse cx="{x:.0f}" cy="{y:.0f}" rx="{rx:.0f}" ry="{rx * .5:.0f}" fill="#fff" stroke="{BLUE}" stroke-width="1.3"/>')
    for n, u, v, k, name in sorted(spots, key=lambda s: s[2]):
        x, y = fl(u, v)
        m = Iso(0, 0, x, y, k); m.sw = .8
        getattr(m, n)(0, 0); d.out += m.out
        if name:
            pills.append((x, y + k * 1.25, name))
    for x, y, name in pills:
        d.pill(x, y, name, size=11.5)
    # the layers under it
    y = 606
    for i, (l, r) in enumerate((("Things, properties, links", "Lists, answers, notes"), ("One of each, across every file", "Every action logged"))):
        for x, t in ((192, l), (692, r)):
            d.add(f'<rect x="{x}" y="{y + i * 23}" width="496" height="19" fill="#fff" stroke="{INK}" stroke-width=".9"/><text x="{x + 248}" y="{y + 13.5 + i * 23}" text-anchor="middle" font-size="11.5" fill="{INK}">{t}</text>'
                  f'<path d="M{x + 40} {y + 9.5 + i * 23}h110M{x + 346} {y + 9.5 + i * 23}h110" stroke="{BLUE}" stroke-width="1"/>')
    d.add(f'<rect x="192" y="{y + 46}" width="996" height="19" fill="#fff" stroke="{INK}" stroke-width=".9"/><text x="690" y="{y + 59.5}" text-anchor="middle" font-size="11.5" fill="{BLUE}">YOUR FILES, READ AND JOINED</text>')
    d.add(f'<rect x="582" y="586" width="216" height="36" fill="#fff" stroke="{INK}"/><text x="690" y="611" text-anchor="middle" font-size="21" {MONO} fill="{BLUE}">PONEGLYPH</text>')
    # what feeds it
    cols = [(210, "YOUR FILES", ["INVOICES", "PAYMENTS", "BILLS", "STOCK", "ORDERS", "MORE"]), (530, "WHAT IT WATCHES", ["GONE QUIET", "PAID LATE", "OLD PRICES", "COSTS UP", "RUNNING LOW", "MORE"]),
            (850, "ITS CHECKS", ["TRACED", "MATCHED", "RUN AGAIN", "HELD", "LOGGED", "MORE"]), (1170, "WHAT YOU LOG", ["QUOTES", "JOBS", "PRICES", "MATERIALS", "NOTES", "MORE"])]
    for cx, name, rows in cols:
        near = 690 + (cx - 690) * .78
        wires(d, spread(near, 150, 7), 672, spread(cx, 190, 7), 700)
        d.poly([(cx - 138, 838), (cx - 126, 700), (cx + 126, 700), (cx + 138, 838)], "#eef1f9")
        for i, r in enumerate(rows):
            x, yy = cx - 116 + (i % 2) * 118, 712 + (i // 2) * 40
            d.add(f'<rect x="{x}" y="{yy}" width="114" height="32" fill="#fff" stroke="{INK}" stroke-width=".9"/><rect x="{x + 8}" y="{yy + 11.5}" width="16" height="9" rx="4.5" fill="{BLUE}" stroke="{INK}" stroke-width=".7"/><circle cx="{x + 19}" cy="{yy + 16}" r="3" fill="#fff"/>'
                  f'<text x="{x + 30}" y="{yy + 20}" font-size="11.5" {MONO} fill="{INK}">{r}</text>')
        d.add(f'<rect x="{cx - 138}" y="838" width="276" height="14" fill="#fff" stroke="{INK}"/><text x="{cx}" y="884" text-anchor="middle" font-size="19" {MONO} fill="{INK}">{name}</text>')
    d.record(40, 436, "CUSTOMER", [("Orders", "Invoices"), ("Pays", "Payments"), ("Terms", "You set it")], "Thing", 204)
    x, y = 1128, 436
    d.add(f'<rect x="{x}" y="{y}" width="222" height="134" rx="6" fill="#fff" stroke="{INK}" stroke-width=".9"/><text x="{x + 14}" y="{y + 25}" font-size="13" fill="{INK}">Who may do what</text>')
    for i, (a, b, c) in enumerate((("You", "Decide", "Everything"), ("Hubris", "Builds", "With your yes"), ("Hermes", "Reads", "Your link"))):
        yy = y + 40 + i * 30
        d.add(f'<path d="M{x + 14} {yy}h194" stroke="#c9cfe0" stroke-width=".8"/><text x="{x + 14}" y="{yy + 19}" font-size="12" fill="{INK}">{a}</text><text x="{x + 66}" y="{yy + 19}" font-size="12" fill="{INK}">{b}</text>'
              f'<rect x="{x + 114}" y="{yy + 6}" width="94" height="19" rx="9.5" fill="{TINT}"/><text x="{x + 161}" y="{yy + 19}" text-anchor="middle" font-size="11" fill="{INK}">{c}</text>')
    return d.svg("Hubris: you and your engineer at the top, the lists you keep, what is being built and your own AI under you, the model of your business in the middle, and your files, what it watches, its checks and what you log below", "pu-art",
                 '<linearGradient id="sky" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#cfddfb"/><stop offset="1" stop-color="#fff"/></linearGradient>')


def layers():
    """The model beside its name, for the Hubris page."""
    d = Iso(680, 486, 340, 120, 24)
    for i in range(4):
        d.slab(0, 0, -5.4 + i * 1.8, 9.6, 9.6, .8)
    t = Iso(680, 486, 340, 120 - 19, 24); t.sw = .8
    t.wire([(2.1, 2.1), (2.1, 7.5), (7.5, 7.5)]); t.wire([(2.1, 2.1), (7.5, 2.1), (7.5, 7.5)], True); t.wire([(4.8, 2.1), (4.8, 7.5)])
    place(t, [("truck", 2.1, 2.1, 1.4, False), ("sheets", 4.8, 2.1, 1.1, False), ("shop", 7.5, 2.1, 1.3, True), ("crates", 2.1, 4.8, 1.2, False), ("plant", 4.8, 4.8, 1.8, False), ("coins", 7.5, 4.8, 1.1, False), ("drums", 2.1, 7.5, 1.2, False), ("gear", 4.8, 7.5, 1.2, False), ("rack", 7.5, 7.5, 1.3, True)])
    d.out += t.out
    return d.svg("The model of a business in four layers", "pu-layers")


# ------------------------------------------------------------------------------------------------ the Hermes panels
def small(d, x, y, k, w=6.4):
    """A small model of a business at a point, returned with its top so things can be joined to it."""
    b = Iso(0, 0, x, y, k)
    b.slab(0, 0, -1.6, w, w, .7); b.slab(0, 0, 0, w, w, .7)
    t = Iso(0, 0, x, y - k * .7, k); t.sw = .8
    t.wire([(1.6, 1.6), (1.6, 4.8), (4.8, 4.8)]); t.wire([(1.6, 1.6), (4.8, 1.6), (4.8, 4.8)], True)
    place(t, [("truck", 1.6, 1.6, 1.2, False), ("shop", 4.8, 1.6, 1.2, True), ("crates", 1.6, 4.8, 1.2, False), ("rack", 4.8, 4.8, 1.2, True)])
    d.out += b.out + t.out
    return t


def window(d, x, y, w, h, rows):
    d.add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="#fff" stroke="{INK}"/><path d="M{x} {y + 30}h{w}" stroke="{INK}" stroke-width=".8"/>' + ''.join(f'<circle cx="{x + 16 + i * 13}" cy="{y + 15}" r="3.5" fill="none" stroke="{INK}" stroke-width=".8"/>' for i in range(3)))
    yy = y + 46
    for mine, text in rows:
        if mine:
            tw = len(text) * 7.4 + 28
            d.add(f'<rect x="{x + w - 16 - tw:.0f}" y="{yy}" width="{tw:.0f}" height="32" rx="16" fill="{BLUE}"/><text x="{x + w - 16 - tw / 2:.0f}" y="{yy + 21}" text-anchor="middle" font-size="14" fill="#fff">{text}</text>')
            yy += 46
        else:
            d.add(f'<path d="M{x + 18} {yy + 8}h{w * .62:.0f}M{x + 18} {yy + 24}h{w * .74:.0f}M{x + 18} {yy + 40}h{w * .4:.0f}" stroke="{INK}" stroke-width="1"/>')
            yy += 58


def link():
    d = Iso(1000, 560)
    t = small(d, 700, 210, 40)
    x, y = t.p(0, 5.4, -.4)
    d.add(f'<path d="M420 300C500 300 470 {y:.0f} {x:.0f} {y:.0f}" fill="none" stroke="{BLUE}" stroke-width="1.6"/><circle cx="{x:.0f}" cy="{y:.0f}" r="4" fill="{BLUE}"/><circle cx="420" cy="300" r="4" fill="{BLUE}"/>')
    d.tag(210, 206, "YOUR ASSISTANT", 200)
    window(d, 80, 236, 340, 168, [(True, "Who stopped buying this month?"), (False, "")])
    d.pill(484, 316, "Your link", "#fff", INK, 13, INK)
    return d.svg("Your own assistant, joined to your business by one link")


def answers():
    d = Iso(1000, 560)
    t = small(d, 340, 190, 46)
    x, y = t.p(5.6, .9)
    d.add(f'<path d="M{x:.0f} {y:.0f}C{x + 90:.0f} {y - 60:.0f} 600 210 680 210" fill="none" stroke="{BLUE}" stroke-width="1.6"/>')
    d.record(680, 150, "CUSTOMER", [("Orders", "Invoices"), ("Pays", "Payments"), ("Buys", "Invoice lines"), ("Owes", "Open invoices"), ("Terms", "You set it")], "Read", 260)
    return d.svg("One customer on the model, with the file each part of the answer came from")


def drafts():
    d = Iso(1000, 560)
    for i, (n, sub) in enumerate((("NOTE", "To a customer"), ("PRICE", "A change"), ("ORDER", "To a supplier"))):
        x = 110 + i * 270
        d.add(f'<rect x="{x}" y="130" width="240" height="300" rx="6" fill="#fff" stroke="{INK}"/><text x="{x + 20}" y="166" font-size="17" {MONO} fill="{INK}">{n}</text><text x="{x + 20}" y="190" font-size="14" fill="#5a5d6b">{sub}</text>')
        for j in range(6):
            d.add(f'<path d="M{x + 20} {226 + j * 20}h{(200, 180, 192, 150, 200, 96)[j]}" stroke="{INK}" stroke-width=".9" opacity=".55"/>')
        d.pill(x + 56, 398, "Draft", TINT, INK, 13)
    d.tag(500, 78, "BEING BUILT", 160)
    return d.svg("Being built: three drafts, a note, a price change and an order, waiting for you")


def tile(name):
    """One dark tile: a thing in white line over rings, for the row on /argo."""
    d = Iso(200, 196, 100, 118, 27)
    for r in (34, 58, 82, 106, 130):
        d.add(f'<circle cx="100" cy="122" r="{r}" fill="none" stroke="#4a4e5c" stroke-width=".8"/>')
    getattr(d, name)(0, 0)
    s = d.svg("", "pa-tile-svg").replace(' role="img" aria-label=""', ' aria-hidden="true"')
    for a, b in ((INK, "#e8ebf5"), (TOP, "#0b0c10"), ("#f1f4fc", "#14161d"), ("#dde4f4", "#1d2029"), (TINT, "#1f2a4d"), ("#2b2d3a", "#8e96ad"), (BLUE, "#7aa5ff")):
        s = s.replace(f'"{a}"', f'"{b}"')
    return s
