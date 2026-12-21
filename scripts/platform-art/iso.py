"""The line drawings on the system pages: a business drawn in isometric line, one small object for each kind of thing the
model holds. Ink lines on white faces, the one blue kept for what is being pointed at. product_pages.py lays them out."""
import math

C, S = math.cos(math.pi / 6), math.sin(math.pi / 6)
INK, BLUE, TINT = "#1e1f2b", "#2c63e8", "#dfe8fd"
TOP, LEFT, RIGHT, DARK = "#ffffff", "#f1f4fc", "#dde4f4", "#2b2d3a"
MONO = 'font-family="Geist Mono, ui-monospace, monospace"'


class Iso:
    """One drawing. Units are world units; (ox, oy) is where the world's origin lands and k how many pixels a unit is."""

    def __init__(self, w, h, ox=0, oy=0, k=20):
        self.w, self.h, self.ox, self.oy, self.k, self.out, self.sw = w, h, ox, oy, k, [], 0.9

    def p(self, x, y, z=0):
        return self.ox + (x - y) * C * self.k, self.oy + (x + y) * S * self.k - z * self.k

    def add(self, s):
        self.out.append(s)

    def poly(self, pts, fill="none", stroke=INK, sw=None, extra=""):
        self.add(f'<path d="M{"L".join(f"{a:.1f} {b:.1f}" for a, b in pts)}Z" fill="{fill}" stroke="{stroke}" stroke-width="{sw or self.sw}" stroke-linejoin="round"{extra}/>')

    def line(self, pts, stroke=INK, sw=None, extra=""):
        self.add(f'<path d="M{"L".join(f"{a:.1f} {b:.1f}" for a, b in pts)}" fill="none" stroke="{stroke}" stroke-width="{sw or self.sw}" stroke-linejoin="round" stroke-linecap="round"{extra}/>')

    def svg(self, label, cls="pp-art", defs=""):
        return f'<svg class="{cls}" viewBox="0 0 {self.w} {self.h}" role="img" aria-label="{label}">{"<defs>" + defs + "</defs>" if defs else ""}{"".join(self.out)}</svg>'

    # solids -------------------------------------------------------------------------------------------------------
    def box(self, x, y, z, w, d, h, top=TOP, left=LEFT, right=RIGHT):
        p = self.p
        self.poly([p(x, y + d, z), p(x + w, y + d, z), p(x + w, y + d, z + h), p(x, y + d, z + h)], left)
        self.poly([p(x + w, y, z), p(x + w, y + d, z), p(x + w, y + d, z + h), p(x + w, y, z + h)], right)
        self.poly([p(x, y, z + h), p(x + w, y, z + h), p(x + w, y + d, z + h), p(x, y + d, z + h)], top)

    def on_left(self, x, y, z, w, h, fill="none", stroke=INK):  # a panel drawn on the face that looks down-left
        p = self.p
        self.poly([p(x, y, z), p(x + w, y, z), p(x + w, y, z + h), p(x, y, z + h)], fill, stroke, self.sw * 0.8)

    def on_right(self, x, y, z, d, h, fill="none", stroke=INK):  # and on the one that looks down-right
        p = self.p
        self.poly([p(x, y, z), p(x, y + d, z), p(x, y + d, z + h), p(x, y, z + h)], fill, stroke, self.sw * 0.8)

    def ell(self, x, y, z, r, fill="none", stroke=INK, sw=None, extra=""):
        cx, cy = self.p(x, y, z)
        self.add(f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{r * 1.2247 * self.k:.1f}" ry="{r * 0.7071 * self.k:.1f}" fill="{fill}" stroke="{stroke}" stroke-width="{sw or self.sw}"{extra}/>')

    def cyl(self, x, y, z, r, h, top=TOP, side=LEFT):
        (cx, cy), (_, cy2) = self.p(x, y, z), self.p(x, y, z + h)
        rx, ry = r * 1.2247 * self.k, r * 0.7071 * self.k
        self.add(f'<path d="M{cx - rx:.1f} {cy2:.1f}V{cy:.1f}A{rx:.1f} {ry:.1f} 0 0 0 {cx + rx:.1f} {cy:.1f}V{cy2:.1f}" fill="{side}" stroke="{INK}" stroke-width="{self.sw}"/>')
        self.ell(x, y, z + h, r, top)

    def gable(self, x, y, z, w, d, h, rise):  # a building with a ridge along x
        p = self.p
        self.poly([p(x + w, y, z), p(x + w, y + d, z), p(x + w, y + d, z + h), p(x + w, y + d / 2, z + h + rise), p(x + w, y, z + h)], RIGHT)
        self.poly([p(x, y + d, z), p(x + w, y + d, z), p(x + w, y + d, z + h), p(x, y + d, z + h)], LEFT)
        self.poly([p(x, y, z + h), p(x + w, y, z + h), p(x + w, y + d / 2, z + h + rise), p(x, y + d / 2, z + h + rise)], TOP)
        self.poly([p(x - .08, y + d + .12, z + h - .08), p(x + w + .08, y + d + .12, z + h - .08), p(x + w + .08, y + d / 2, z + h + rise), p(x - .08, y + d / 2, z + h + rise)], TOP)
        for i in range(1, 7):
            t = x + w * i / 7
            self.line([p(t, y + d + .12, z + h - .08), p(t, y + d / 2, z + h + rise)], sw=self.sw * .5)

    def saw(self, x, y, z, w, d, h, n=3):  # a works with a sawtooth roof
        p = self.p
        s = w / n
        prof = [p(x, y + d, z), p(x + w, y + d, z)]
        for i in reversed(range(n)):
            prof += [p(x + (i + 1) * s, y + d, z + h), p(x + i * s, y + d, z + h + s * .55)]
        self.poly([p(x + w, y, z), p(x + w, y + d, z), p(x + w, y + d, z + h), p(x + w, y, z + h)], RIGHT)
        for i in range(n):
            a = x + i * s
            self.poly([p(a, y, z + h + s * .55), p(a, y + d, z + h + s * .55), p(a + s, y + d, z + h), p(a + s, y, z + h)], TOP)
            if i:
                self.poly([p(a, y, z + h), p(a, y + d, z + h), p(a, y + d, z + h + s * .55), p(a, y, z + h + s * .55)], TINT)
        self.poly(prof, LEFT)

    # the things of a business, each about two units square, centred on (x, y) -----------------------------------------
    def plant(self, x, y):
        for i in range(3):
            self.cyl(x - 1.5 + i * .62, y - 1.25, 0, .17, 3.3 - i * .35)
            self.cyl(x - 1.5 + i * .62, y - 1.25, 2.95 - i * .35, .17, .35, DARK, DARK)
        self.saw(x - 1.8, y - .9, 0, 3.3, 1.9, 1.25)
        for i in range(4):
            self.on_left(x - 1.55 + i * .78, y + 1.0, .5, .5, .42, TINT)
        self.on_right(x + 1.5, y - .35, 0, .8, .85, TOP)
        self.box(x + 1.75, y + .55, 0, .5, .5, .5); self.box(x + 1.8, y - .75, 0, .42, .42, .42)

    def depot(self, x, y):
        self.gable(x - 1.4, y - 1.1, 0, 2.6, 2.1, 1.1, .7)
        self.on_right(x + 1.2, y - .55, 0, 1.0, .85, TOP)
        for i in range(1, 4):
            self.line([self.p(x + 1.2, y - .55, i * .21), self.p(x + 1.2, y + .45, i * .21)], sw=.5)
        self.box(x + 1.45, y + .5, 0, .45, .45, .45)

    def shop(self, x, y):
        self.box(x - .95, y - .85, 0, 1.8, 1.6, 1.35)
        self.on_left(x - .75, y + .75, .15, .85, .62, TINT); self.on_left(x + .28, y + .75, 0, .4, .8, TOP)
        p, n = self.p, 6
        for i in range(n):
            a, b = x - 1.02 + i * 1.95 / n, x - 1.02 + (i + 1) * 1.95 / n
            self.poly([p(a, y + .75, 1.22), p(b, y + .75, 1.22), p(b, y + 1.15, .9), p(a, y + 1.15, .9)], DARK if i % 2 else TOP, sw=.7)

    def crates(self, x, y):
        for a, b, c in ((-.85, -.75, 0), (.05, -.75, 0), (-.85, .15, 0), (.05, .15, 0), (-.4, -.35, .8)):
            self.box(x + a, y + b, c, .8, .8, .8)
            self.line([self.p(x + a + .4, y + b, c + .8), self.p(x + a + .4, y + b + .8, c + .8), self.p(x + a + .4, y + b + .8, c + .5)], sw=.7)

    def sheet(self, x, y, h=1.7, w=1.25, mark=False):
        self.box(x - w / 2, y - .06, 0, w, .12, h, TOP, TOP, RIGHT)
        for i in range(4):
            a = x - w / 2 + .18
            self.line([self.p(a, y + .06, h - .35 - i * .3), self.p(a + (w - .36) * (1 if i % 3 else .55), y + .06, h - .35 - i * .3)], BLUE if mark and i == 0 else INK, .9)

    def sheets(self, x, y):
        self.sheet(x - .1, y - .5); self.sheet(x + .15, y); self.sheet(x + .4, y + .5, mark=True)

    def coins(self, x, y):
        for a, b, n in ((-.45, -.35, 5), (.45, -.25, 3), (-.05, .5, 2)):
            for i in range(n):
                self.cyl(x + a, y + b, i * .2, .42, .2)
            self.ell(x + a, y + b, n * .2, .27, sw=.6)

    def notes(self, x, y):
        for i in range(4):
            self.box(x - .8, y - .5, i * .19, 1.6, 1.0, .19)
        self.box(x - .2, y - .5, 0, .4, 1.0, .765, DARK, DARK, DARK)

    def truck(self, x, y):
        for a in (-1.1, .2, .95):
            self.cyl_side(x + a, y + .62, .24, .24)
        self.box(x - 1.45, y - .6, .28, 2.0, 1.2, 1.25)
        self.box(x + .62, y - .55, .28, .75, 1.1, .85)
        self.on_right(x + 1.37, y - .42, .62, .84, .38, DARK); self.on_left(x + .8, y + .55, .62, .36, .34, TINT)
        for a in (-1.0, .95):
            self.cyl_side(x + a, y + .62, .24, .24)

    def cyl_side(self, x, y, z, r):  # a wheel on the face that looks down-left
        pts = [self.p(x + r * math.cos(i / 20 * 2 * math.pi), y, z + r * math.sin(i / 20 * 2 * math.pi)) for i in range(20)]
        self.poly(pts, DARK)
        self.poly([self.p(x + r * .4 * math.cos(i / 12 * 2 * math.pi), y, z + r * .4 * math.sin(i / 12 * 2 * math.pi)) for i in range(12)], TOP, sw=.6)

    def drums(self, x, y):
        for a, b in ((-.5, -.5), (.5, -.35), (-.1, .5)):
            self.cyl(x + a, y + b, 0, .42, 1.15); self.ell(x + a, y + b, 1.15, .3, sw=.6)
            cx, cy = self.p(x + a, y + b, .6); rx, ry = .42 * 1.2247 * self.k, .42 * .7071 * self.k
            self.add(f'<path d="M{cx - rx:.1f} {cy:.1f}A{rx:.1f} {ry:.1f} 0 0 0 {cx + rx:.1f} {cy:.1f}" fill="none" stroke="{INK}" stroke-width=".7"/>')

    def rack(self, x, y):
        for lv in range(3):
            z = .1 + lv * .75
            self.box(x - 1.2, y - .4, z, 2.4, .8, .07)
            for i in range(3):
                if (i + lv) % 4 != 3:
                    self.box(x - 1.08 + i * .78, y - .3, z + .07, .58, .6, .46)
        for a in (-1.2, 1.2):
            self.line([self.p(x + a, y + .4, 0), self.p(x + a, y + .4, 2.35)], sw=1.3)
        self.line([self.p(x + 1.2, y - .4, 0), self.p(x + 1.2, y - .4, 2.35)], sw=1.3)

    def gear(self, x, y, r=.95, h=.35, teeth=10):
        ring = []
        for i in range(teeth):
            for t, q in ((0, .8), (.18, 1), (.5, 1), (.68, .8)):
                a = (i + t) / teeth * 2 * math.pi
                ring.append((x + r * q * math.cos(a), y + r * q * math.sin(a)))
        for i, a in enumerate(ring):
            b = ring[(i + 1) % len(ring)]
            nx, ny = b[1] - a[1], a[0] - b[0]
            if nx + ny > 0:
                self.poly([self.p(*a), self.p(*b), self.p(*b, h), self.p(*a, h)], RIGHT if nx > ny else LEFT, sw=.7)
        self.poly([self.p(*a, h) for a in ring], TOP)
        self.ell(x, y, h, r * .36, TINT)

    def chip(self, x, y):  # one piece of what Hubris built, standing on the model
        for i in range(4):
            self.box(x - .5, y - .5, i * .2, 1, 1, .13)
        self.line([self.p(x - .25, y + .02, .73), self.p(x - .05, y + .25, .73), self.p(x + .28, y - .25, .73)], BLUE, 1.6)

    # floor and labels -----------------------------------------------------------------------------------------------
    def disc(self, x, y, r=1.55, on=False):
        self.ell(x, y, 0, r, TINT if on else TOP, BLUE if on else INK, 1.3 if on else .8)

    def wire(self, pts, on=False, extra=""):
        self.line([self.p(*q) for q in pts], BLUE if on else INK, 1.3 if on else .8, extra)

    def slab(self, x, y, z, w, d, h, tone="#f7f9ff"):
        self.box(x, y, z, w, d, h, tone, LEFT, RIGHT)

    def pill(self, cx, cy, text, fill=BLUE, colour="#fff", size=13, stroke="none"):
        w = len(text) * size * .62 + 22
        self.add(f'<rect x="{cx - w / 2:.1f}" y="{cy - size:.1f}" width="{w:.1f}" height="{size * 2:.1f}" rx="{size:.1f}" fill="{fill}" stroke="{stroke}"/>'
                 f'<text x="{cx:.1f}" y="{cy + size * .36:.1f}" text-anchor="middle" font-size="{size}" fill="{colour}">{text}</text>')

    def tag(self, cx, cy, text, w=None, h=34, size=14):
        w = w or len(text) * size * .62 + 34
        self.add(f'<rect x="{cx - w / 2:.1f}" y="{cy - h / 2:.1f}" width="{w:.1f}" height="{h}" fill="#fff" stroke="{INK}" stroke-width=".9"/>'
                 f'<text x="{cx:.1f}" y="{cy + size * .36:.1f}" text-anchor="middle" font-size="{size}" {MONO} fill="{INK}">{text}</text>')

    def record(self, x, y, title, rows, kind=None, w=250):
        """One thing in the model and what is known of it: the names of its properties, never an invented value."""
        h = 50 + len(rows) * 28
        self.add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="#fff" stroke="{INK}" stroke-width=".9"/>'
                 f'<text x="{x + 16}" y="{y + 27}" font-size="15" {MONO} fill="{INK}">{title}</text>')
        if kind:
            self.pill(x + w - 16 - (len(kind) * 11 * .62 + 22) / 2, y + 22, kind, size=11)
        for i, (a, b) in enumerate(rows):
            yy = y + 48 + i * 28
            self.add(f'<path d="M{x + 16} {yy - 6}H{x + w - 16}" stroke="#c9cfe0" stroke-width=".8"/><text x="{x + 16}" y="{yy + 13}" font-size="13" {MONO} fill="{INK}">{a}</text>'
                     f'<circle cx="{x + w * .45:.0f}" cy="{yy + 9}" r="3.4" fill="{BLUE}"/><text x="{x + w * .45 + 11:.0f}" y="{yy + 13}" font-size="13" {MONO} fill="{INK}">{b}</text>')
