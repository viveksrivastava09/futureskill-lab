"""Build the project pages, sitemap and 404 page from assets/js/data.js.

Run from anywhere, with any Python 3 (no packages needed):

    python tools/build_pages.py

It writes:
  projects/<slug>/index.html   one page per project in data.js
  sitemap.xml                  home page plus every project page
  404.html                     "page not found", with links back in
  data/index.html              the open data catalogue (list in tools/open_data.py)
and refreshes the parts of index.html between its build markers: the featured project and
project list, the footer project links and the phone action bar.
Every link in the data catalogue is checked first; add --no-link-check to skip that.

Run it again after you edit a project in data.js, then commit everything.
"""
import datetime
import html
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import open_data  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE_URL = "https://www.futureskilllab.ca/"
ASSET_V = "26"  # keep in step with the ?v= number in index.html
# Says what the firm does, under the name in every header and footer. Keep in step with index.html.
BRAND_TAG = "Forest, watershed and farm analytics"

# Same order as the homepage project grid (main.js PROJECT_FIRST, then the rest).
ORDER_FIRST = ["sof", "mpbecon", "watershed", "iris", "bbhub", "cost"]

# Papers in data.js that belong to a project. Only pairings stated in the
# project record itself are listed here. Keys are DOIs, or a title start for
# a paper still in review.
PAPERS = {
    "cost": ["10.1139/cjps-2025-0020"],
    "cropsdm": ["10.1093/jee/toaf071", "10.1016/j.cropro.2024.107042",
                "10.1016/j.ecochg.2024.100084", "title:Integrating thermal tolerance"],
    "dodm": ["10.1016/j.ecolmodel.2024.110737", "10.1016/j.ecolmodel.2023.110409"],
    "biosafe": ["10.1038/s41598-019-57020-7", "10.1007/s10530-020-02372-9",
                "10.3390/insects11080479", "10.3390/f12010103"],
}

# Grants in data.js (matched by title) that funded a project.
GRANTS = {
    "iris": ["Forecasting prairie crop pest impacts; IRIS"],
    "cropsdm": ["High-priority invasive species range expansion"],
    "dodm": ["Mountain pine beetle boreal invasion potential"],
    "forecast": ["Bark beetle, fire, drought and defoliator synergies", "Western balsam bark beetle dynamics"],
    "biosafe": ["Computer-assisted risk models for forest invaders"],
}

# Demos that show the method a project used: the sector demos on /demos/ and the
# climate model on the home page (#lab). Every demo runs on synthetic data, and
# the page says so next to the link.
DEMOS = {
    "forecast": ("demos/#forests", "Disturbance detective",
                 "Sort synthetic satellite records into bark beetle, fire and harvest with time-series k-nearest-neighbour classification, the method family behind this project's early-warning model."),
    "watershed": ("demos/#watersheds", "Canopy change explorer",
                  "Play a synthetic watershed from 1986 to 2025, see where canopy cover changed and build a ranked field watch list."),
    "cost": ("demos/#agriculture", "Spray decision calculator",
             "Work through an economic injury level and action threshold with example values: the kind of threshold this project reviewed."),
    "cropsdm": ("#lab", "Climate range-shift model",
                "Warm a synthetic landscape and watch a species' suitable range move north and uphill: the logic behind species distribution models."),
    "dodm": ("#lab", "Climate range-shift model",
             "Warm a synthetic landscape and watch a species' suitable range move north and uphill: the starting point that dynamic outbreak models build on."),
    "holobiont": ("#lab", "Climate range-shift model",
                  "Warm a synthetic landscape and watch a cold-adapted forest beetle's suitable range move north and uphill."),
    "biosafe": ("#lab", "Climate range-shift model",
                "Warm a synthetic landscape and watch a species' suitable range move north and uphill: the logic behind invasion risk maps."),
}

# Figures shown on a project page. Published ones are CC BY 4.0 figures from
# open-access papers (resized only) and link to the paper; work-in-progress
# ones are the author's own and link to the full-size image. "note" is trusted
# HTML written here, not data from data.js.
CCBY = '<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>'


def doi_link(doi):
    return '<a href="https://doi.org/%s" target="_blank" rel="noopener">doi.org/%s</a>' % (doi, doi)


FIG_PESTCOST = {
    "src": "assets/media/figs/srivastava2025-prairie-pest-impact.jpg", "w": 780, "h": 818,
    "href": "https://doi.org/10.1139/cjps-2025-0020", "kind": "Published",
    "alt": "Bar charts of impact scores for 20 Prairie insect pests from 2015 to 2024, for Alberta, Manitoba, Saskatchewan and all three provinces; flea beetles, grasshoppers, cutworms and lygus bugs score highest overall",
    "title": "Which insect pests cost Prairie farmers most",
    "text": "Each pest's impact score in an average year, from the Western Committee on Crop Pests reports for 2015 to 2024, for Alberta, Manitoba and Saskatchewan and for all three together. Flea beetles, grasshoppers, cutworms and lygus bugs lead.",
    "note": "Srivastava, Wist &amp; Cárcamo (2025), <i>Canadian Journal of Plant Science</i> · " + doi_link("10.1139/cjps-2025-0020") + " · Figure 1, " + CCBY,
}
FIG_CANOLA = {
    "src": "assets/media/figs/wertman2025-canola-pests.jpg", "w": 736, "h": 537,
    "href": "https://doi.org/10.1093/jee/toaf071", "kind": "Published",
    "alt": "Maps of North America showing current and 2041-2070 habitat suitability for the cabbage stem flea beetle and the pollen beetle, with close-ups of the Prairies and northern Plains",
    "title": "Risk maps for two canola pests",
    "text": "Ensemble species distribution models map where the cabbage stem flea beetle and the pollen beetle could establish under today's climate (1981-2010) and in 2041-2070 under a high-emissions scenario (SSP3-7.0). For both, habitat in northern North America becomes more suitable over time.",
    "note": "Wertman, Srivastava &amp; Wist (2025), <i>Journal of Economic Entomology</i> · " + doi_link("10.1093/jee/toaf071") + " · Graphical abstract, " + CCBY,
}
FIG_PEAAPHID = {
    "src": "assets/media/figs/hartl2024-pea-aphid-global.jpg", "w": 1100, "h": 707,
    "href": "https://doi.org/10.1016/j.ecochg.2024.100084", "kind": "Published",
    "alt": "World map of modelled habitat suitability for the pea aphid under current climate, with close-ups of North America and the Eastern Hemisphere; red marks the most suitable areas",
    "title": "Pea aphid habitat, worldwide",
    "text": "Modelled habitat suitability for the pea aphid under current climate. Red marks the areas most suitable for establishment, blue the least. The study then projects how suitability changes under three climate scenarios.",
    "note": "Hartl, Srivastava, Prager &amp; Wist (2024), <i>Climate Change Ecology</i> · " + doi_link("10.1016/j.ecochg.2024.100084") + " · Figure 2, " + CCBY,
}
FIG_AGM = {
    "src": "assets/media/figs/srivastava2020-asian-gypsy-moth-canada.jpg", "w": 758, "h": 486,
    "href": "https://doi.org/10.1038/s41598-019-57020-7", "kind": "Published",
    "alt": "Four maps comparing GARP and MaxEnt suitability for the Asian gypsy moth in British Columbia and in the Maritime provinces, classed from very low to high",
    "title": "Asian gypsy moth risk in Canada, two ways",
    "text": "Two modelling methods, GARP and MaxEnt, map where the Asian gypsy moth could establish in British Columbia (top) and the Maritime provinces (bottom). Showing both side by side makes clear where the methods agree and where the risk call depends on the model.",
    "note": "Srivastava, Griess &amp; Keena (2020), <i>Scientific Reports</i> · " + doi_link("10.1038/s41598-019-57020-7") + " · Figure 2, " + CCBY,
}
FIG_NICHE = {
    "src": "assets/media/figs/srivastava2020-forest-invaders-niche.jpg", "w": 771, "h": 578,
    "href": "https://doi.org/10.3390/insects11080479", "kind": "Published",
    "alt": "Four world maps of occurrence records for Sirex woodwasp, sudden oak death, Asian longhorned beetle and Dutch elm disease, with native ranges circled in green",
    "title": "Four forest invaders, at home and abroad",
    "text": "Records of Sirex woodwasp, Asian longhorned beetle, sudden oak death and Dutch elm disease, with native ranges circled in green. The study compared the climate each species occupies at home with the climate where it has invaded.",
    "note": "Srivastava, Liang, Keena, Roe, Hamelin &amp; Griess (2020), <i>Insects</i> · " + doi_link("10.3390/insects11080479") + " · Figure 1, " + CCBY,
}
FIG_MPB = {
    "src": "assets/media/figs/mpb-holobiont-range-change-2071-2100.jpg", "w": 1400, "h": 950,
    "href": "assets/media/figs/mpb-holobiont-range-change-2071-2100.jpg", "kind": "Work in progress",
    "alt": "Two maps of North America comparing today with 2071-2100 under SSP2-4.5 and SSP5-8.5: mountain pine beetle habitat expands in the Yukon and Northwest Territories and contracts in the US Rockies and western Alberta, with blue lines marking the fungal cold limit and yellow lines the heat limit",
    "title": "Where mountain pine beetle outbreaks may go by 2100",
    "text": "Colours show the change in habitat suitable for outbreak populations of the beetle between today (1991-2020) and 2071-2100, under a middle (SSP2-4.5, left) and a high (SSP5-8.5, right) emissions scenario. Red is expansion, mostly in the Yukon and Northwest Territories; green is contraction, mainly in the US Rockies and western Alberta; dark grey is no change. Blue lines enclose areas with at least 7 winter days below -20°C, beyond the cold tolerance of _Ophiostoma montium_; yellow lines enclose areas with at least 5 growing-season days above 32°C, beyond the heat tolerance of _Grosmannia clavigera_. Where the beetle's habitat persists inside a fungal limit, outbreaks may be held back by the missing partner.",
    "note": "Not yet peer reviewed. Figure 3 of Srivastava, Sambaraju &amp; Carroll, manuscript in preparation (University of British Columbia and the Canadian Forest Service).",
}
FIG_WATERSHED = {
    "src": "assets/media/figs/watershed-edge-cut-2026.jpg", "w": 1440, "h": 552,
    "narrow": ("assets/media/figs/watershed-edge-cut-2026-tall.jpg", 768, 912),
    "href": "assets/media/figs/watershed-edge-cut-2026.jpg", "kind": "Work in progress",
    "alt": "Line chart of one forest stand's Landsat NDVI and NBR from 1984 to 2026: values rise and hold steady, then fall sharply in 2026. Beside it, two Sentinel-2 images from 16 October 2026 show cleared ground inside the stand outline",
    "title": "A 2026 cut, caught by satellite",
    "text": "One forest stand on land next to the watershed. Its Landsat record shows four decades of regrowth and stable canopy. Then, in 2026, the normalized burn ratio (NBR) falls from 0.78 to 0.31 and NDVI from 0.87 to 0.51. Sentinel-2 images from October show the cleared ground. The portal keeps this record for every stand in and around the watershed.",
    "note": "Landsat data courtesy of the U.S. Geological Survey. Contains modified Copernicus Sentinel data 2026.",
}
FIG_IRIS = {
    "src": "assets/media/figs/iris-prairie-suitability-2050s.jpg", "w": 1200, "h": 900,
    "href": "assets/media/figs/iris-prairie-suitability-2050s.jpg", "kind": "Preliminary",
    "alt": "Dot chart of the percentage of the Prairie agricultural zone climatically suitable for 13 crop pests and 9 groups of beneficial insects, for 1970-2000 and for the 2050s under SSP2-4.5",
    "title": "Prairie insects in the 2050s: preliminary models",
    "text": "The share of the Prairie agricultural zone with a suitable climate for 13 crop pests and 9 groups of beneficial insects: today (1970-2000, grey dots) and in the 2050s under a middle emissions scenario (SSP2-4.5). Two cereal aphids and the tarnished plant bug gain ground, and the striped flea beetle loses some. Starred taxa are low confidence.",
    "note": "Preliminary results, December 2026. Each model is reviewed species by species in 2027. Not an official Government of Canada product.",
}
FIGURES = {
    "cost": [FIG_PESTCOST],
    "cropsdm": [FIG_CANOLA, FIG_PEAAPHID],
    "biosafe": [FIG_AGM, FIG_NICHE],
    "holobiont": [FIG_MPB],
    "watershed": [FIG_WATERSHED],
    "iris": [FIG_IRIS],
}

SECTOR_NAMES = {"forests": "Forests", "agriculture": "Agriculture", "watersheds": "Watersheds", "research": "Research"}


# --------------------------------------------------------------------------
# A small reader for the JavaScript object literal in data.js (unquoted keys,
# comments, trailing commas). Enough for that file; not a general JS parser.
class JSReader:
    def __init__(self, text):
        self.t = text
        self.i = 0

    def ws(self):
        t = self.t
        while self.i < len(t):
            c = t[self.i]
            if c in " \t\r\n":
                self.i += 1
            elif t.startswith("//", self.i):
                j = t.find("\n", self.i)
                self.i = len(t) if j < 0 else j + 1
            elif t.startswith("/*", self.i):
                j = t.find("*/", self.i + 2)
                if j < 0:
                    raise ValueError("unclosed comment")
                self.i = j + 2
            else:
                break

    def value(self):
        self.ws()
        c = self.t[self.i]
        if c == "{":
            return self.obj()
        if c == "[":
            return self.arr()
        if c in "\"'":
            return self.string()
        m = re.compile(r"-?\d+(\.\d+)?([eE][+-]?\d+)?").match(self.t, self.i)
        if m:
            self.i = m.end()
            return float(m.group()) if (m.group(1) or m.group(2)) else int(m.group())
        m = re.compile(r"[A-Za-z_$][\w$]*").match(self.t, self.i)
        if m:
            self.i = m.end()
            word = m.group()
            if word in ("true", "false", "null"):
                return {"true": True, "false": False, "null": None}[word]
        raise ValueError("unexpected input at %d: %r" % (self.i, self.t[self.i:self.i + 40]))

    def string(self):
        q = self.t[self.i]
        self.i += 1
        out = []
        while True:
            c = self.t[self.i]
            if c == "\\":
                n = self.t[self.i + 1]
                if n == "u":
                    out.append(chr(int(self.t[self.i + 2:self.i + 6], 16)))
                    self.i += 6
                    continue
                out.append({"n": "\n", "t": "\t", "r": "\r"}.get(n, n))
                self.i += 2
                continue
            if c == q:
                self.i += 1
                return "".join(out)
            out.append(c)
            self.i += 1

    def key(self):
        self.ws()
        if self.t[self.i] in "\"'":
            return self.string()
        m = re.compile(r"[A-Za-z_$][\w$]*").match(self.t, self.i)
        if not m:
            raise ValueError("bad key at %d" % self.i)
        self.i = m.end()
        return m.group()

    def obj(self):
        self.i += 1
        d = {}
        while True:
            self.ws()
            if self.t[self.i] == "}":
                self.i += 1
                return d
            k = self.key()
            self.ws()
            assert self.t[self.i] == ":", "expected : after %s" % k
            self.i += 1
            d[k] = self.value()
            self.ws()
            if self.t[self.i] == ",":
                self.i += 1

    def arr(self):
        self.i += 1
        a = []
        while True:
            self.ws()
            if self.t[self.i] == "]":
                self.i += 1
                return a
            a.append(self.value())
            self.ws()
            if self.t[self.i] == ",":
                self.i += 1


def load_site():
    with open(os.path.join(ROOT, "assets", "js", "data.js"), encoding="utf-8") as f:
        text = f.read()
    start = text.index("window.SITE")
    r = JSReader(text)
    r.i = text.index("{", start)
    return r.value()


# --------------------------------------------------------------------------
def esc(s):
    return html.escape(str(s), quote=True)


def rich(s):
    """Escape, then turn _Genus species_ into italics, as main.js does."""
    return re.sub(r"_([^_<>]+)_", r"<i>\1</i>", esc(s))


def plain(s):
    return str(s).replace("_", "")


def end_stop(s):
    s = s.rstrip()
    return s if s[-1:] in ".?!" else s + "."


def citation(p):
    s = "%s (%s). %s %s." % (p["authors"], p["year"], end_stop(plain(p["title"])), p["venue"])
    if p.get("doi"):
        s += " https://doi.org/" + p["doi"]
    return s


def author_tag(p):
    note = p.get("note", "")
    if "shared first" in note:
        return "Shared first author"
    if p["authors"].startswith("Srivastava, V."):
        return "First author"
    return ""


def find_papers(site, pid):
    out = []
    for key in PAPERS.get(pid, []):
        for p in site["publications"]:
            if key.startswith("title:"):
                if p["title"].startswith(key[6:]):
                    out.append(p)
            elif p.get("doi") == key:
                out.append(p)
    want = len(PAPERS.get(pid, []))
    if len(out) != want:
        sys.exit("Paper list for %s matched %d of %d entries in data.js" % (pid, len(out), want))
    return out


def find_grants(site, pid):
    out = [g for t in GRANTS.get(pid, []) for g in site["grants"] if g["title"] == t]
    if len(out) != len(GRANTS.get(pid, [])):
        sys.exit("Grant list for %s did not match data.js" % pid)
    return out


def money(n):
    return "CAD ${:,}".format(n)


def ordered(projects):
    first = [p for i in ORDER_FIRST for p in projects if p["id"] == i]
    return first + [p for p in projects if p["id"] not in ORDER_FIRST]


def describe(p):
    d = plain(p["summary"])
    extra = " Role: " + plain(p["role"]).replace(" · ", ", ") + "."
    if len(d) + len(extra) <= 160:
        d += extra
    return d


def badge(p):
    if p["status"] == "current":
        return '<span class="badge current"><span class="live-dot"></span>Current</span>'
    return '<span class="badge completed">Completed</span>'


# Projects whose cover is an illustrative photo (assets/media/cine/covers/<id>-800.jpg and
# -1600.jpg). Keep in step with the `photos` list in assets/js/covers.js, which places the
# photo and writes its credit.
PHOTO_COVERS = {"iris", "sof", "mpbecon", "watershed", "bbhub", "forecast", "cost", "cropsdm", "dodm", "oldgrowth", "biosafe"}


def cover_html(p, base, cls, tag):
    """A project's cover: its `image` (a crop of a real study figure) if it has
    one, otherwise a slot that covers.js fills with the illustrative photo or,
    failing that, the drawing."""
    if p.get("image"):
        return ('<%s class="%s" aria-hidden="true"><img src="%s%s" alt="" loading="lazy">'
                '<span class="pcover-tag">Study figure</span></%s>' % (tag, cls, base, esc(p["image"]), tag))
    label = "Illustrative photo" if p["id"] in PHOTO_COVERS else "Illustration"
    return ('<%s class="%s" aria-hidden="true" data-cover="%s"><span class="pcover-tag">%s</span></%s>'
            % (tag, cls, esc(p["id"]), label, tag))


def card(p, href, base="../../"):
    """Same markup as the homepage cards (main.js projectCard), as a link."""
    return (
        '<a class="project" href="%s" data-id="%s">' % (esc(href), esc(p["id"])) +
        cover_html(p, base, "pcover", "span") +
        '<span class="project-top">%s<span class="years">%s</span></span>' % (badge(p), esc(p["years"])) +
        '<span class="ptitle">%s</span>' % esc(p["title"]) +
        '<span class="summary">%s</span>' % rich(p["summary"]) +
        '<span class="metric"><b>%s</b><span>%s</span></span>' % (esc(p["metric"]["value"]), esc(p["metric"]["label"])) +
        '<span class="more">Read the full project <span aria-hidden="true">→</span></span>' +
        "</a>"
    )


ICONS = """  <link rel="icon" href="{base}assets/img/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="{base}assets/img/logo-mark.png" type="image/png" sizes="400x400">
  <link rel="apple-touch-icon" href="{base}assets/img/logo-mark.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Archivo:wght@600&family=Source+Sans+3:ital,wght@0,400;0,600;0,700;1,400&family=Source+Serif+4:opsz,wght@8..60,500..700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="{base}assets/css/style.css?v={v}">"""


def header(base, booking, active="projects"):
    """`active` names the menu item to mark: "projects" on a project page, or "<item>-page"
    (services, projects, tools, research, data) on the page that item opens, which also gets
    aria-current. Anything else marks nothing."""
    book = ('<a class="btn btn-small" href="%s" target="_blank" rel="noopener">Book a free call</a>' % esc(booking)
            if booking else '<a class="btn btn-small" href="%s#contact">Book a free call</a>' % base)

    def mark(item):
        if active == item + "-page":
            return ' class="is-active" aria-current="page"'
        return ' class="is-active"' if active == item else ""
    return """  <a class="skip" href="#main">Skip to content</a>
  <header class="site-header is-scrolled" id="top">
    <nav class="nav container" aria-label="Main">
      <a class="brand" href="{base}" aria-label="FutureSkill Lab, {tag_l}, home">
        <img src="{base}assets/img/logo.svg" alt="" width="34" height="34">
        <span class="brand-txt"><span class="brand-name">FutureSkill<b>Lab</b></span><span class="brand-tag">{tag}</span></span>
      </a>
      <button class="nav-toggle" id="navToggle" aria-expanded="false" aria-controls="navLinks">
        <span class="sr-only">Menu</span><i></i><i></i><i></i>
      </button>
      <ul class="nav-links" id="navLinks">
        <li><a{svc_cls} href="{base}services/">Services</a></li>
        <li><a{tools_cls} href="{base}demos/">Tools</a></li>
        <li><a{proj_cls} href="{base}projects/">Projects</a></li>
        <li><a href="{base}#engage">Ways to work</a></li>
        <li><a href="{base}#about">About</a></li>
        <li><a{research_cls} href="{base}research/">Research</a></li>
        <li><a{data_cls} href="{base}data/">Open data</a></li>
        <li>{book}</li>
      </ul>
    </nav>
  </header>
""".format(base=base, book=book, svc_cls=mark("services"), tools_cls=mark("tools"), proj_cls=mark("projects"),
           research_cls=mark("research"), data_cls=mark("data"), tag=BRAND_TAG, tag_l=BRAND_TAG.lower())


def project_links(projects, prefix):
    items = "".join('<li><a href="%sprojects/%s/">%s</a></li>' % (prefix, esc(p["slug"]), esc(p["title"])) for p in projects)
    return ('<nav class="container foot-projects" aria-label="All projects"><h2>Projects</h2><ul>%s</ul></nav>' % items)


def cta_bar(base):
    """Two buttons fixed to the bottom of a phone screen once the visitor scrolls (assets/js/cta.js).
    The email address stays split in two so it can't be harvested from the page source."""
    c = CONTACT
    booking = str(c.get("bookingUrl", ""))
    book = ('href="%s" target="_blank" rel="noopener"' % esc(booking)) if booking.startswith("https://") else 'href="%s#contact"' % base
    return ('  <div class="cta-bar" id="ctaBar" hidden>'
            '<a class="btn" %s>Book a free call</a>'
            '<a class="btn btn-ghost" id="ctaMail" href="%s#contact" data-u="%s" data-d="%s">Email</a></div>'
            % (book, base, esc(c["emailUser"]), esc(c["emailDomain"])))


def footer(base, projects):
    return """  <footer class="site-footer">
    {links}
    <div class="container footer-inner">
      <a class="brand" href="{base}"><img src="{base}assets/img/logo.svg" alt="" width="28" height="28"><span class="brand-txt"><span class="brand-name">FutureSkill<b>Lab</b></span><span class="brand-tag">{tag}</span></span></a>
      <p>Geospatial consulting for forests, watersheds and agriculture: risk models, monitoring portals and field tools.</p>
      <p class="small"><a href="{base}services/">Services</a> · <a href="{base}digital-forestry/">Digital forestry</a> · <a href="{base}digital-twin/">Forest risk twin</a> · <a href="{base}data/">Open data catalogue</a> · © <span id="year">{year}</span> FutureSkill Lab Ltd. · British Columbia, Canada · Visits counted by <a href="https://www.goatcounter.com/">GoatCounter</a>, no cookies</p>
    </div>
  </footer>
{cta}
  <script src="{base}assets/js/cta.js?v={v}" defer></script>
  <script data-goatcounter="https://futureskilllab.goatcounter.com/count" async src="https://gc.zgo.at/count.v4.js" crossorigin="anonymous" integrity="sha384-nRw6qfbWyJha9LhsOtSb2YJDyZdKvvCFh0fJYlkquSFjUxp9FVNugbfy8q1jdxI+"></script>
""".format(base=base, links=project_links(projects, base), year=datetime.date.today().year, tag=BRAND_TAG,
           cta=cta_bar(base), v=ASSET_V)


def page(site, p, prev_p, next_p, related):
    pid = p["id"]
    base = "../../"
    url = SITE_URL + "projects/" + p["slug"] + "/"
    title = plain(p["title"])
    desc = describe(p)
    contact = site["contact"]
    booking = contact.get("bookingUrl", "") if str(contact.get("bookingUrl", "")).startswith("https://") else ""
    papers = find_papers(site, pid)
    grants = find_grants(site, pid)
    demo = DEMOS.get(pid)
    current = p["status"] == "current"

    ld = {
        "@context": "https://schema.org",
        "@graph": [
            {"@type": "BreadcrumbList", "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "FutureSkill Lab", "item": SITE_URL},
                {"@type": "ListItem", "position": 2, "name": "Projects", "item": SITE_URL + "projects/"},
                {"@type": "ListItem", "position": 3, "name": title, "item": url}]},
            {"@type": "WebPage", "@id": url, "url": url, "name": title, "description": desc,
             "inLanguage": "en-CA",
             "isPartOf": {"@type": "WebSite", "name": "FutureSkill Lab", "url": SITE_URL},
             "author": {"@type": "Person", "name": "Vivek Srivastava", "honorificSuffix": "PhD", "url": SITE_URL},
             "keywords": ", ".join(p["tools"])},
        ],
    }
    if papers:
        ld["@graph"][1]["citation"] = [
            dict({"@type": "ScholarlyArticle", "name": plain(x["title"]), "datePublished": str(x["year"])},
                 **({"sameAs": "https://doi.org/" + x["doi"]} if x.get("doi") else {}))
            for x in papers if x.get("doi")]
    ld_json = json.dumps(ld, ensure_ascii=False, indent=2).replace("</", "<\\/")

    sectors = "".join('<span class="pp-sector">%s</span>' % esc(SECTOR_NAMES.get(s, s)) for s in p["sectors"])

    facts = [("Role", esc(p["role"])), ("Working with", esc(p["with"])), ("When", esc(p["years"])),
             ("Status", "Under way" if current else "Completed")]
    if grants:
        facts.append(("Research funding",
                      "".join('<span class="pp-grant"><b>%s</b> %s, %s</span>' % (money(g["amount"]), esc(g["funder"]), esc(g["years"])) for g in grants) +
                      '<small>Secured as principal or co-investigator.</small>'))
    facts_html = "".join("<dt>%s</dt><dd>%s</dd>" % f for f in facts)

    if not p.get("takeaway"):
        sys.exit("Project %s has no takeaway in data.js" % pid)
    nums = p.get("numbers", [])
    nums_html = ('<dl class="pp-nums">%s</dl>' % "".join(
        '<div><dt>%s</dt><dd>%s</dd></div>' % (esc(n["label"]), esc(n["value"])) for n in nums)) if nums else ""

    toc = [("result", "In short"),
           ("challenge", "The challenge"),
           ("work", "What I'm delivering" if current else "What I did"),
           ("outcome", "Outcome so far" if current else "Outcome"),
           ("methods", "Tools and methods")]
    figs = FIGURES.get(pid, [])
    if figs:
        toc.insert(4, ("figures", "Figures"))
    if papers:
        toc.append(("papers", "Published papers" if all(isinstance(x["year"], int) for x in papers) else "Papers"))
    if demo:
        toc.append(("demo", "Try the method"))
    toc_html = "".join('<li><a href="#%s">%s</a></li>' % (a, esc(b)) for a, b in toc)

    steps = "".join("<li>%s</li>" % rich(x) for x in p["did"])
    outcomes = "".join("<li>%s</li>" % rich(x) for x in p["outcome"])
    tools = "".join("<span>%s</span>" % esc(t) for t in p["tools"])

    sec_papers = ""
    if papers:
        items = []
        for x in papers:
            tag = author_tag(x)
            link = ('<a href="https://doi.org/%s" target="_blank" rel="noopener">doi.org/%s</a>' % (esc(x["doi"]), esc(x["doi"]))
                    if x.get("doi") else '<span class="pp-review">Manuscript in review</span>')
            items.append(
                '<li class="pp-paper"><span class="pp-paper-year">%s</span><div>' % esc(x["year"]) +
                '<p class="pp-paper-title">%s</p>' % rich(x["title"]) +
                '<p class="pp-paper-meta">%s · <i>%s</i>%s</p>' % (esc(x["authors"]), esc(x["venue"]), (" · " + esc(x["note"])) if x.get("note") else "") +
                '<p class="pp-paper-links">%s%s<button type="button" class="copy-btn" data-copy="%s">Copy citation</button></p>' % (
                    link, ('<span class="pub-tag">%s</span>' % tag) if tag else "", esc(citation(x))) +
                "</div></li>")
        sec_papers = """
        <section class="pp-sec" id="papers" aria-labelledby="papers-h">
          <h2 id="papers-h">%s</h2>
          <ol class="pp-papers">%s</ol>
        </section>""" % (esc(dict(toc)["papers"]), "".join(items))

    sec_figs = ""
    if figs:
        items = []
        for f in figs:
            external = f["href"].startswith("https://")
            href = f["href"] if external else base + f["href"]
            img = '<img src="%s%s" alt="%s" width="%d" height="%d" loading="lazy">' % (
                base, esc(f["src"]), esc(f["alt"]), f["w"], f["h"])
            if f.get("narrow"):
                src2, w2, h2 = f["narrow"]
                img = ('<picture><source media="(max-width: 640px)" srcset="%s%s" width="%d" height="%d">%s</picture>'
                       % (base, esc(src2), w2, h2, img))
            items.append(
                '<figure class="pp-fig">'
                '<a class="pp-fig-img" href="%s" target="_blank" rel="noopener">%s</a>'
                '<figcaption><span class="pp-fig-kind">%s</span><b>%s</b><p>%s</p><p class="pp-fig-note">%s</p></figcaption>'
                '</figure>' % (esc(href), img, esc(f["kind"]), esc(f["title"]), rich(f["text"]), f["note"]))
        lead = ("Figures from the published papers, reproduced under their CC BY 4.0 licence. Each image opens the paper."
                if all(f["kind"] == "Published" for f in figs) else
                "From work still under way. Select the image to open it at full size.")
        sec_figs = """
        <section class="pp-sec" id="figures" aria-labelledby="figures-h">
          <h2 id="figures-h">Figures</h2>
          <p class="pp-figs-lead">%s</p>
          %s
        </section>""" % (esc(lead), "".join(items))

    sec_demo = ""
    if demo:
        href, name, text = demo
        sec_demo = """
        <section class="pp-sec" id="demo" aria-labelledby="demo-h">
          <h2 id="demo-h">Try the method</h2>
          <a class="pp-demo" href="{base}{href}">
            <span class="pp-demo-k">Interactive demo</span>
            <b>{name} <span aria-hidden="true">→</span></b>
            <span>{text}</span>
            <small>Runs on synthetic data in your browser. It shows the method, not results from this project.</small>
          </a>
        </section>""".format(base=base, href=href, name=esc(name), text=esc(text))

    def pn(q, label, cls):
        if not q:
            return "<span></span>"
        return '<a class="pp-pn %s" href="../%s/"><small>%s</small><b>%s</b></a>' % (cls, esc(q["slug"]), label, esc(q["title"]))

    related_html = "".join(card(q, "../%s/" % q["slug"]) for q in related)

    email_attrs = 'data-u="%s" data-d="%s"' % (esc(contact["emailUser"]), esc(contact["emailDomain"]))
    book_btn = ('<a class="btn" href="%s" target="_blank" rel="noopener">Book a free 30-min call</a>' % esc(booking)
                if booking else '<a class="btn" href="%s#contact">Book a free 30-min call</a>' % base)

    return """<!DOCTYPE html>
<html lang="en-CA" class="no-js">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title} | FutureSkill Lab</title>
  <meta name="description" content="{desc}">
  <meta name="author" content="Dr. Vivek Srivastava">
  <meta name="theme-color" content="#f6f4ee">
  <link rel="canonical" href="{url}">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="FutureSkill Lab">
  <meta property="og:url" content="{url}">
  <meta property="og:title" content="{title}">
  <meta property="og:description" content="{desc}">
  <meta property="og:image" content="{site}assets/img/og-image.png?v=2">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
{icons}
  <script type="application/ld+json">
{ld}
  </script>
</head>
<body class="pp">
{header}
  <main id="main">
    <section class="pp-hero">
      <div class="container">
        <nav class="crumbs" aria-label="Breadcrumb">
          <ol><li><a href="{base}">Home</a></li><li><a href="{base}projects/">Projects</a></li><li><span aria-current="page">{title_h}</span></li></ol>
        </nav>
        <div class="pp-hero-grid">
          <div class="pp-intro">
            <div class="pp-tags">{badge}<span class="years">{years}</span>{sectors}</div>
            <h1>{title_h}</h1>
            <p class="lead">{summary}</p>
            <div class="pp-cta">
              {book_btn}
              <button type="button" class="btn btn-ghost" id="shareBtn">Share this project</button>
            </div>
          </div>
          <aside class="pp-card" aria-label="Project at a glance">
            {cover}
            <div class="pp-metric"><b>{mval}</b><span>{mlabel}</span></div>
            <dl class="pp-facts">{facts}</dl>
          </aside>
        </div>
      </div>
    </section>

    <div class="container pp-layout">
      <nav class="pp-toc" aria-label="On this page">
        <p>On this page</p>
        <ol>{toc}</ol>
        <a class="pp-toc-back" href="{base}projects/">← All projects</a>
      </nav>
      <article class="pp-article">
        <section class="pp-sec pp-result" id="result" aria-labelledby="result-h">
          <h2 id="result-h">In short</h2>
          <p class="pp-take">{takeaway}</p>{nums}
        </section>
        <section class="pp-sec" id="challenge" aria-labelledby="challenge-h">
          <h2 id="challenge-h">The challenge</h2>
          <p class="pp-challenge">{challenge}</p>
        </section>
        <section class="pp-sec" id="work" aria-labelledby="work-h">
          <h2 id="work-h">{work_h}</h2>
          <ol class="pp-steps">{steps}</ol>
        </section>
        <section class="pp-sec" id="outcome" aria-labelledby="outcome-h">
          <h2 id="outcome-h">{outcome_h}</h2>
          <ul class="pp-outcomes">{outcomes}</ul>
        </section>{sec_figs}
        <section class="pp-sec" id="methods" aria-labelledby="methods-h">
          <h2 id="methods-h">Tools and methods</h2>
          <div class="tools">{tools}</div>
        </section>{sec_papers}{sec_demo}
        <p class="pp-note">This page describes Dr. Vivek Srivastava's role in the project. Work done in university or government positions was delivered by those organizations and is listed here as experience. {cover_note}</p>
      </article>
    </div>

    <nav class="container pp-prevnext" aria-label="More projects">
      {prev}{next}
    </nav>

    <section class="section section-alt pp-related" aria-labelledby="related-h">
      <div class="container">
        <h2 id="related-h">Related projects</h2>
        <div class="projects-grid">{related}</div>
        <p class="pp-all"><a class="btn btn-ghost" href="{base}projects/">See all projects</a></p>
      </div>
    </section>

    <section class="pp-contact" aria-labelledby="contact-h">
      <div class="container pp-contact-inner">
        <div>
          <h2 id="contact-h">Working on something similar?</h2>
          <p>Tell me what you need to decide or build. The first call is free, and you get a straight answer on whether I can help.</p>
        </div>
        <div class="pp-contact-cta">
          {book_btn}
          <a class="btn btn-ghost" id="ppEmail" href="{base}#contact" {email_attrs}>Email me</a>
        </div>
      </div>
    </section>
  </main>

{footer}
  <script src="{base}assets/js/covers.js?v={v}"></script>
  <script src="{base}assets/js/project.js?v={v}"></script>
</body>
</html>
""".format(
        title=esc(title), title_h=rich(p["title"]), desc=esc(desc), url=esc(url), site=SITE_URL,
        icons=ICONS.format(base=base, v=ASSET_V), ld=ld_json, header=header(base, booking), base=base,
        badge=badge(p), years=esc(p["years"]), sectors=sectors, summary=rich(p["summary"]),
        book_btn=book_btn, pid=esc(pid), cover=cover_html(p, base, "pp-cover", "div"),
        cover_note=("The cover image is a crop of a figure from this project's work." if p.get("image")
                    else "The cover photo is illustrative and is not from the project." if p["id"] in PHOTO_COVERS
                    else "The cover image is an illustration, not project data."),
        mval=esc(p["metric"]["value"]), mlabel=esc(p["metric"]["label"]),
        facts=facts_html, toc=toc_html, challenge=rich(p["challenge"]),
        takeaway=rich(p["takeaway"]), nums=nums_html,
        work_h=esc(dict(toc)["work"]), steps=steps, outcome_h=esc(dict(toc)["outcome"]), outcomes=outcomes,
        tools=tools, sec_papers=sec_papers, sec_demo=sec_demo, sec_figs=sec_figs,
        prev=pn(prev_p, "← Previous project", "prev"), next=pn(next_p, "Next project →", "next"),
        related=related_html, email_attrs=email_attrs, footer=footer(base, ORDERED), v=ASSET_V)


def related_for(p, projects):
    """Up to three other projects, most shared sectors first, then homepage order."""
    main_sectors = [s for s in p["sectors"] if s != "research"] or p["sectors"]
    scored = []
    for k, q in enumerate(projects):
        if q["id"] == p["id"]:
            continue
        shared = len(set(q["sectors"]) & set(p["sectors"]))
        primary = 1 if set(q["sectors"]) & set(main_sectors) else 0
        if shared:
            scored.append((-primary, -shared, k, q))
    scored.sort(key=lambda x: x[:3])
    return [x[3] for x in scored[:3]]


def not_found(site):
    base = "/"
    booking = site["contact"].get("bookingUrl", "")
    return """<!DOCTYPE html>
<html lang="en-CA" class="no-js">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Page not found | FutureSkill Lab</title>
  <meta name="robots" content="noindex">
  <meta name="theme-color" content="#f6f4ee">
{icons}
</head>
<body class="pp">
{header}
  <main id="main" class="container pp-404">
    <p class="kicker">Error 404</p>
    <h1>That page isn't here</h1>
    <p class="lead">The link may be old or mistyped. Everything on the site is one click away from here.</p>
    <p class="pp-cta"><a class="btn" href="/">Go to the home page</a> <a class="btn btn-ghost" href="/#tools">Try the tools</a></p>
  </main>
{footer}
  <script src="/assets/js/project.js?v={v}"></script>
</body>
</html>
""".format(icons=ICONS.format(base=base, v=ASSET_V), header=header(base, booking if booking.startswith("https://") else ""),
           footer=footer(base, ORDERED), v=ASSET_V)


def data_page(site):
    base = "../"
    url = SITE_URL + "data/"
    booking = site["contact"].get("bookingUrl", "")
    booking = booking if booking.startswith("https://") else ""
    n = len(open_data.DATASETS)
    title = "Open data for forests, watersheds and crops in Canada"
    desc = ("A checked list of %d free public datasets for Canadian forests, watersheds and agriculture: forest inventory, "
            "wildfire, hydrology, crop inventory, soils, drought, climate and satellite imagery, with links to the official sources." % n)
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE_URL},
            {"@type": "ListItem", "position": 2, "name": "Open data", "item": url}]},
        {"@type": "CollectionPage", "name": title, "url": url, "description": desc, "inLanguage": "en-CA",
         "publisher": {"@type": "Organization", "name": "FutureSkill Lab Ltd.", "url": SITE_URL}}]}
    ld_json = json.dumps(ld, ensure_ascii=False, indent=2).replace("</", "<\\/")
    return """<!DOCTYPE html>
<html lang="en-CA" class="no-js">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title} | FutureSkill Lab</title>
  <meta name="description" content="{desc}">
  <meta name="author" content="Dr. Vivek Srivastava">
  <meta name="theme-color" content="#f6f4ee">
  <link rel="canonical" href="{url}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="FutureSkill Lab">
  <meta property="og:url" content="{url}">
  <meta property="og:title" content="{title}">
  <meta property="og:description" content="{desc}">
  <meta property="og:image" content="{site}assets/img/og-image.png?v=2">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
{icons}
  <script type="application/ld+json">
{ld}
  </script>
</head>
<body class="pp">
{header}
  <main id="main">
    <section class="pp-hero dc-hero">
      <div class="container">
        <nav class="crumbs" aria-label="Breadcrumb">
          <ol><li><a href="{base}">Home</a></li><li><span aria-current="page">Open data</span></li></ol>
        </nav>
        <p class="kicker">Free resource</p>
        <h1>{title}</h1>
        <p class="lead">{n} free public datasets I use for forest health, watershed and crop work, with what each one holds, its formats and its licence. Every link goes to the official source, so you always download the current version.</p>
        <div class="dc-tools">
          <div class="dc-filters" role="group" aria-label="Show datasets for">{filters}</div>
          <label class="sr-only" for="dcSearch">Search datasets</label>
          <input class="dc-search" id="dcSearch" type="search" placeholder="Search, for example soil, fire or LiDAR" autocomplete="off">
        </div>
        <p class="dc-count" id="dcCount" aria-live="polite">Showing all {n} datasets</p>
      </div>
    </section>

    <div class="container dc-body">
{body}
      <p class="dc-empty" id="dcEmpty" hidden>No dataset matches that search. Try a broader word, or browse the {more}.</p>
      <div class="dc-note">
        <p><b>Before you use a dataset,</b> read its licence and metadata on the source page. Most are under an open government licence that asks you to credit the source. FutureSkill Lab does not host, change or endorse these data, and the publishers do not endorse this site.</p>
        <p>Links last checked {checked}. Looking for something else? Search the {more}.</p>
        <p>Need help turning these data into a map, model or dashboard for your forest, watershed or farm? <a href="{base}#contact">Get in touch</a>.</p>
      </div>
    </div>

    <section class="pp-contact" aria-labelledby="contact-h">
      <div class="container pp-contact-inner">
        <div>
          <h2 id="contact-h">Have the data, but not the time?</h2>
          <p>I combine public and in-house data into risk maps, data hubs and decision tools. The first call is free.</p>
        </div>
        <div class="pp-contact-cta">
          {book_btn}
        </div>
      </div>
    </section>
  </main>

{footer}
  <script src="{base}assets/js/project.js?v={v}"></script>
  <script src="{base}assets/js/catalogue.js?v={v}"></script>
</body>
</html>
""".format(title=esc(title), desc=esc(desc), url=esc(url), site=SITE_URL, icons=ICONS.format(base=base, v=ASSET_V), ld=ld_json,
           header=header(base, booking, active="data-page"), base=base, n=n, filters=open_data.filters_html(),
           body=open_data.body_html(), more=open_data.more_html(), checked=open_data.CHECKED,
           book_btn=('<a class="btn" href="%s" target="_blank" rel="noopener">Book a free 30-min call</a>' % esc(booking)
                     if booking else '<a class="btn" href="%s#contact">Book a free 30-min call</a>' % base),
           footer=footer(base, ORDERED), v=ASSET_V)


def read_fragment(name):
    """Body HTML kept in tools/pages/<name>, without its leading <!-- note -->."""
    with open(os.path.join(ROOT, "tools", "pages", name), encoding="utf-8") as f:
        text = f.read()
    if text.startswith("<!--"):
        text = text[text.index("-->") + 3:].lstrip("\n")
    return text.rstrip("\n")


def section_page(site, slug, crumb, active, title, desc, kicker, lead, body, contact_h, contact_p, scripts, ld_type="CollectionPage", hero=None, og="og-image.png?v=2"):
    """A page one folder down with the shared header, hero, contact strip and footer.
    `hero` replaces the standard hero with ready HTML; the page then supplies its own h1."""
    base = "../"
    url = SITE_URL + slug
    booking = site["contact"].get("bookingUrl", "")
    booking = booking if booking.startswith("https://") else ""
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE_URL},
            {"@type": "ListItem", "position": 2, "name": crumb, "item": url}]},
        {"@type": ld_type, "name": title, "url": url, "description": desc, "inLanguage": "en-CA",
         "publisher": {"@type": "Organization", "name": "FutureSkill Lab Ltd.", "url": SITE_URL}}]}
    ld_json = json.dumps(ld, ensure_ascii=False, indent=2).replace("</", "<\\/")
    book_btn = ('<a class="btn" href="%s" target="_blank" rel="noopener">Book a free 30-min call</a>' % esc(booking)
                if booking else '<a class="btn" href="%s#contact">Book a free 30-min call</a>' % base)
    script_tags = "\n".join('  <script src="%sassets/js/%s?v=%s"></script>' % (base, s, ASSET_V) for s in scripts)
    if hero is None:
        hero = """    <section class="pp-hero">
      <div class="container">
        <nav class="crumbs" aria-label="Breadcrumb">
          <ol><li><a href="{base}">Home</a></li><li><span aria-current="page">{crumb}</span></li></ol>
        </nav>
        <p class="kicker">{kicker}</p>
        <h1>{title}</h1>
        <p class="lead">{lead}</p>
      </div>
    </section>""".format(base=base, crumb=esc(crumb), kicker=esc(kicker), title=esc(title), lead=lead)
    return """<!DOCTYPE html>
<html lang="en-CA" class="no-js">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title} | FutureSkill Lab</title>
  <meta name="description" content="{desc}">
  <meta name="author" content="Dr. Vivek Srivastava">
  <meta name="theme-color" content="#f6f4ee">
  <link rel="canonical" href="{url}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="FutureSkill Lab">
  <meta property="og:url" content="{url}">
  <meta property="og:title" content="{title}">
  <meta property="og:description" content="{desc}">
  <meta property="og:image" content="{site}assets/img/{og}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
{icons}
  <script type="application/ld+json">
{ld}
  </script>
</head>
<body class="pp">
{header}
  <main id="main">
{hero}

{body}

    <section class="pp-contact" aria-labelledby="contact-h">
      <div class="container pp-contact-inner">
        <div>
          <h2 id="contact-h">{contact_h}</h2>
          <p>{contact_p}</p>
        </div>
        <div class="pp-contact-cta">
          {book_btn}
        </div>
      </div>
    </section>
  </main>

{footer}
{scripts}
</body>
</html>
""".format(title=esc(title), desc=esc(desc), url=esc(url), site=SITE_URL, icons=ICONS.format(base=base, v=ASSET_V), ld=ld_json,
           header=header(base, booking, active=active), base=base, hero=hero, og=og, body=body,
           contact_h=esc(contact_h), contact_p=esc(contact_p), book_btn=book_btn, footer=footer(base, ORDERED), scripts=script_tags)


def projects_page(site):
    """All projects, current then completed, as the same cards the home page shows."""
    groups = [("current", "Current"), ("completed", "Completed")]
    parts = []
    for status, name in groups:
        ps = [p for p in ORDERED if p["status"] == status]
        if not ps:
            continue
        parts.append('        <h2 id="pj-%s-h">%s <span class="pj-n">%d %s</span></h2>\n'
                     '        <div class="projects-grid">%s</div>'
                     % (status, name, len(ps), "project" if len(ps) == 1 else "projects",
                        "".join(card(p, p["slug"] + "/", base="../") for p in ps)))
    body = ('    <section class="section section-alt pj-list" aria-label="All projects">\n      <div class="container">\n'
            + "\n".join(parts) + "\n      </div>\n    </section>")
    n = len(ORDERED)
    return section_page(
        site, "projects/", "Projects", "projects-page", "Projects: current and completed",
        "All %d projects by FutureSkill Lab and Dr. Vivek Srivastava: forest health platforms, watershed monitoring, "
        "crop pest risk, outbreak models and invasion risk maps, current and completed." % n,
        "Selected work",
        "Open any project for the full story: the challenge, what was done, the results and any published papers. "
        "Work done in university or government positions was delivered by those organizations and is listed as experience.",
        body, "Have a project like these?",
        "Tell me what decision you're trying to make, and I'll say how I'd approach it. The first call is free.",
        ["covers.js", "project.js"])


def demos_page(site):
    body = ('    <section class="section agri" id="tools" aria-labelledby="tools-h">\n'
            '      <h2 class="sr-only" id="tools-h">Tools by sector</h2>\n'
            '      <div class="container">\n' + read_fragment("demos.html") + "\n      </div>\n    </section>")
    return section_page(
        site, "demos/", "Tools", "tools-page", "Decision tools for forests, watersheds and farms",
        "Working demos for forests, watersheds and farms: a satellite disturbance classifier, a watershed canopy-change "
        "explorer, a spray decision calculator, a field-report risk map and a degree-day forecast, on synthetic data.",
        "Try the tools",
        "Pick your sector. Each one has working demos of the kind of tool I build for clients, running on synthetic data right "
        "in your browser. They are simplified on purpose: client tools run on real data, with many more inputs, and are "
        "calibrated and tested before anyone relies on them.",
        body, "Want a tool like this on your own data?",
        "I build portals, dashboards, field apps and calculators on real data, and hand them over with training. The first call is free.",
        ["main.js", "agri.js", "tools.js"], ld_type="WebPage")


def research_page(site):
    pubs = site.get("publications", [])
    published = sum(1 for p in pubs if isinstance(p.get("year"), int))
    body = ('    <section class="section" id="research" aria-labelledby="research-h">\n'
            '      <h2 class="sr-only" id="research-h">Funding, publications and figures</h2>\n'
            '      <div class="container">\n' + read_fragment("research.html") + "\n      </div>\n    </section>\n\n"
            '    <section class="section section-alt career-sec" id="career" aria-labelledby="career-h">\n'
            '      <h2 class="sr-only" id="career-h">Career path, teaching and partners</h2>\n'
            + read_fragment("career.html") + "\n    </section>")
    return section_page(
        site, "research/", "Research", "research-page", "Research, funding and publications",
        "Research by Dr. Vivek Srivastava on forest and crop pests, invasions and spatial methods: %d peer-reviewed papers, "
        "competitive research funding, figures from published studies, career path and partners." % published,
        "Evidence behind the work",
        "Peer-reviewed methods, used in operational tools. About CAD $870,000 in competitive funding across six grants as "
        "principal or co-investigator.",
        body, "Need this kind of evidence behind a decision?",
        "I turn published methods into risk maps, forecasts and tools your team can use. The first call is free.",
        ["data.js", "main.js"])


DF_SOURCE = ("https://www.canada.ca/en/natural-resources-canada/news/2026/10/"
             "canada-to-invest-in-cutting-edge-technology-to-modernize-canadian-forest-sector.html")
DF_PROJECTS = ["sof", "mpbecon", "bbhub", "watershed", "dodm", "forecast"]
DF_LAYERS = [
    ("Forest inventory", 'Provincial inventory, airborne LiDAR and satellite forest attributes, checked against ground plots. Many inputs are free: see the <a href="{base}data/">open data catalogue</a>.'),
    ("Growth and yield", "Stand growth projections under each harvest, planting and silviculture plan, using the growth and yield models your province already relies on."),
    ("Disturbance", "Wildfire, bark beetle and defoliator outbreaks, from 40 years of Landsat and Sentinel-2 records and outbreak models."),
    ("Climate", "Future climate scenarios that shift growth, fire weather and where pests can establish."),
    ("Carbon", "Forest carbon stocks and change for each plan, for reporting and carbon project feasibility."),
    ("Decision portal", "A web portal, dashboards and plain-language reports, updated as new data come in."),
]
DF_QUESTIONS = [
    "What will this unit's timber supply look like in 20, 50 and 80 years under each harvest plan?",
    "Which reforestation plan recovers volume and carbon fastest after a wildfire?",
    "Where should fuel treatments go first to protect communities and drinking water?",
    "Is treating a bark beetle outbreak worth the cost, and where?",
    "How do pests, fire and a changing climate change the answer?",
]
DF_STEPS = [
    ("Free 30-minute call.", "We agree on the area, the decisions the twin should inform and the data you already hold."),
    ("Pilot.", "A working twin for one management unit, watershed or tenure, with two or three plans compared side by side."),
    ("Scale up.", "Extend it to a region or province, and connect it to your inventory and monitoring updates."),
    ("Handover.", "Documented, reproducible workflows and training, so your team can run new scenarios on its own."),
]


def risk_page(site):
    """The 3D fire, beetle and cost demo. The HTML is tools/pages/digital-twin.html; the model is
    assets/js/risk-model.js, checked against tools/risk_ref.py; layers come from tools/twin_lidar.py."""
    part = read_fragment("digital-twin.html")
    cut = part.index('    <section class="section rt-bill"')
    return section_page(
        site, "digital-twin/", "Forest risk twin", "digital", "Forest digital twin: bark beetle, wildfire and the cost of waiting",
        "A 3D forest from real LiDAR in British Columbia. Play 20 years of bark beetle, start a wildfire and compare the cost of "
        "no action with early control and fuel breaks. With method and sources.",
        "", "", part[cut:], "Which decision would you test first?",
        "Tell me the area, the threat and the budget question. I will say what data you already have and whether a twin is worth building. "
        "The first call is free.",
        ["project.js", "risk-model.js", "risk-view.js", "risk-twin.js"], ld_type="WebPage", hero=part[:cut].rstrip("\n"), og="og-twin.jpg")


def digital_page(site):
    base = "../"
    url = SITE_URL + "digital-forestry/"
    booking = site["contact"].get("bookingUrl", "")
    booking = booking if booking.startswith("https://") else ""
    title = "Digital forest twins for provinces, regions and forest managers"
    h1 = "Test forest plans in a model before you try them on the ground"
    desc = ("Test harvest, reforestation, wildfire and pest plans in a model first. Digital forest twins with inventory, "
            "growth and yield, disturbance and carbon, built in British Columbia.")
    byid = {p["id"]: p for p in site["projects"]}
    missing = [i for i in DF_PROJECTS if i not in byid]
    if missing:
        sys.exit("digital_page: unknown project ids %s" % missing)
    cards = "".join(card(byid[i], "%sprojects/%s/" % (base, byid[i]["slug"]), base) for i in DF_PROJECTS)
    layers = "".join('<li><b>%s</b><span>%s</span></li>' % (esc(n), t.format(base=base)) for n, t in DF_LAYERS)
    questions = "".join("<li>%s</li>" % esc(q) for q in DF_QUESTIONS)
    steps = "".join("<li><b>%s</b> %s</li>" % (esc(a), esc(b)) for a, b in DF_STEPS)
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE_URL},
            {"@type": "ListItem", "position": 2, "name": "Digital forestry", "item": url}]},
        {"@type": "Service", "name": "Digital forest twins", "url": url, "description": desc,
         "serviceType": "Digital forest twin, growth and yield and forest scenario modelling",
         "areaServed": {"@type": "Country", "name": "Canada"},
         "provider": {"@type": "Organization", "name": "FutureSkill Lab Ltd.", "url": SITE_URL}}]}
    ld_json = json.dumps(ld, ensure_ascii=False, indent=2).replace("</", "<\\/")
    book_btn = ('<a class="btn" href="%s" target="_blank" rel="noopener">Book a free 30-min call</a>' % esc(booking)
                if booking else '<a class="btn" href="%s#contact">Book a free 30-min call</a>' % base)
    return """<!DOCTYPE html>
<html lang="en-CA" class="no-js">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title} | FutureSkill Lab</title>
  <meta name="description" content="{desc}">
  <meta name="author" content="Dr. Vivek Srivastava">
  <meta name="theme-color" content="#f6f4ee">
  <link rel="canonical" href="{url}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="FutureSkill Lab">
  <meta property="og:url" content="{url}">
  <meta property="og:title" content="{title}">
  <meta property="og:description" content="{desc}">
  <meta property="og:image" content="{site}assets/img/og-image.png?v=2">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
{icons}
  <script type="application/ld+json">
{ld}
  </script>
</head>
<body class="pp">
{header}
  <main id="main">
    <section class="pp-hero">
      <div class="container">
        <nav class="crumbs" aria-label="Breadcrumb">
          <ol><li><a href="{base}">Home</a></li><li><span aria-current="page">Digital forestry</span></li></ol>
        </nav>
        <div class="pp-hero-grid">
          <div class="pp-intro">
            <p class="kicker">Digital forestry</p>
            <h1>{h1}</h1>
            <p class="lead">A digital forest twin is a working model of a forest: what grows where, how it will grow, and what harvest, fire and pests will do to it. I build them for a management unit, watershed, tenure or whole region, so foresters and decision makers can compare plans before acting.</p>
            <div class="pp-cta">
              {book_btn}
              <a class="btn btn-ghost" href="{base}digital-twin/">Open the 3D risk twin</a>
            </div>
          </div>
          <figure class="pp-card df-fig">
            <img src="{base}assets/media/sector-forests.jpg" alt="Sentinel-2 shortwave infrared image of burned forest, shown in pink, next to unburned green forest" width="960" height="540">
            <figcaption>One layer of a twin: burned forest a year after the 2017 Elephant Hill wildfire near Loon Lake, BC, from Sentinel-2 shortwave infrared. Contains modified Copernicus Sentinel data 2018.</figcaption>
          </figure>
        </div>
      </div>
    </section>

    <div class="container df-body">
      <section class="pp-sec df-why" aria-labelledby="why-h">
        <div>
          <h2 id="why-h">Canada is investing in digital forestry</h2>
          <p>In October 2026, Natural Resources Canada announced federal support for the New Brunswick Strategic Innovation Centre in Digital Forestry, and presented it as a model for other regions.</p>
          <p>Other provinces, regions and forest managers do not need a new centre to start. A twin for one management unit or watershed can be built from public inventory, satellite and climate data, then grown as it proves useful.</p>
          <p class="df-source">Source: <a href="{source}" target="_blank" rel="noopener">Natural Resources Canada news release</a>, October 14, 2026. FutureSkill Lab is not part of that centre.</p>
        </div>
        <dl class="df-facts">
          <div><dt>Federal investment</dt><dd>Up to $50 million, conditional on project approval and final due diligence</dd></div>
          <div><dt>Total value</dt><dd>About $86 million</dd></div>
          <div><dt>Led by</dt><dd>Northern Hardwoods Research Institute, with ResearchNB</dd></div>
          <div><dt>Announced</dt><dd>October 14, 2026, Fredericton</dd></div>
        </dl>
      </section>

      <section class="pp-sec twin" id="twin" aria-labelledby="twin-h">
        <div class="twin-intro">
          <h2 id="twin-h">Try a small twin</h2>
          <p>A synthetic 26,940 ha management unit, run forward 100 years under two plans. Both plans face the same fires and the same beetle outbreak, so the differences you see come from the plans. For wildfire, beetles and costs over 20 years in 3D, open the <a href="{base}digital-twin/">forest risk twin</a>.</p>
          <p>This is a deliberately small version. A twin built for a real forest is a much larger system, run on inventory plots, provincial growth and yield models, calibrated fire and insect models and the full set of management rules.</p>
        </div>
        <div class="tool-card twin-card">
          <div class="tool-head"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 3 8l9 5 9-5-9-5Z"/><path d="m3 13 9 5 9-5"/></svg><b>Forest twin: compare two plans</b><span class="mono">Synthetic data, illustrative parameters</span></div>
          <div class="tool-body">
            <div class="twin-controls">
          <fieldset class="twin-box">
            <legend>Plan A</legend>
            <label class="ctl"><span class="ctl-l">Rotation age</span><select id="twARot"><option value="60">60 years</option><option value="80" selected>80 years</option><option value="100">100 years</option><option value="120">120 years</option></select></label>
            <label class="ctl"><span class="ctl-l">After harvest</span><select id="twARegen"><option value="plant" selected>Plant within a year</option><option value="natural">Natural regeneration, about 6 years</option></select></label>
            <label class="twin-check"><input type="checkbox" id="twASalv"> Salvage beetle-killed pine</label>
          </fieldset>
          <fieldset class="twin-box">
            <legend>Plan B</legend>
            <label class="ctl"><span class="ctl-l">Rotation age</span><select id="twBRot"><option value="60">60 years</option><option value="80" selected>80 years</option><option value="100">100 years</option><option value="120">120 years</option></select></label>
            <label class="ctl"><span class="ctl-l">After harvest</span><select id="twBRegen"><option value="plant" selected>Plant within a year</option><option value="natural">Natural regeneration, about 6 years</option></select></label>
            <label class="twin-check"><input type="checkbox" id="twBSalv" checked> Salvage beetle-killed pine</label>
          </fieldset>
          <fieldset class="twin-box">
            <legend>Same for both plans</legend>
            <label class="ctl"><span class="ctl-l">Wildfire</span><select id="twFire"><option value="0">No fire</option><option value="300" selected>Fire cycle of 300 years</option><option value="150">Fire cycle of 150 years</option><option value="75">Fire cycle of 75 years</option></select></label>
            <label class="twin-check"><input type="checkbox" id="twBeetle" checked> Mountain pine beetle outbreak in years 10 to 19</label>
          </fieldset>
            </div>
            <div class="twin-main">
              <div class="twin-viewer">
                <div class="twin-bar">
                  <div class="seg-row small" id="twShow" role="radiogroup" aria-label="Plan shown"><button type="button" class="seg-btn is-on" data-v="A" role="radio" aria-checked="true">Plan A</button><button type="button" class="seg-btn" data-v="B" role="radio" aria-checked="false">Plan B</button></div>
                  <div class="seg-row small" id="twView" role="radiogroup" aria-label="View"><button type="button" class="seg-btn is-on" data-v="3d" role="radio" aria-checked="true">3D</button><button type="button" class="seg-btn" data-v="map" role="radio" aria-checked="false">Map</button></div>
                </div>
                <div class="twin-canvas" id="twWrap"><canvas id="twCanvas" tabindex="0" aria-label="Forest twin view of 1,440 cells of 20 ha. Use the arrow keys to move between stands; the description below the legend updates." aria-describedby="twRead"></canvas></div>
                <div class="twin-time">
                  <button type="button" class="btn btn-small" id="twPlay" aria-pressed="false">Play 100 years</button>
                  <label class="sr-only" for="twYear">Year</label>
                  <input type="range" id="twYear" min="0" max="100" step="1" value="15">
                  <output id="twYearOut" for="twYear">Year 15</output>
                </div>
                <div class="twin-legend" id="twLegend"></div>
                <p class="twin-read" id="twRead" aria-live="polite"></p>
              </div>
              <div class="twin-side">
                <table class="twin-stats">
                  <caption class="sr-only">Results after 100 years</caption>
                  <thead><tr><th scope="col"><span class="sr-only">Measure</span></th><th scope="col">Plan A</th><th scope="col">Plan B</th></tr></thead>
                  <tbody>
                    <tr><th scope="row">Timber harvested over 100 years, million m³</th><td id="twSAtot"></td><td id="twSBtot"></td></tr>
                    <tr><th scope="row">Average harvest in years 91-100, thousand m³ a year</th><td id="twSAlast"></td><td id="twSBlast"></td></tr>
                    <tr><th scope="row">Growing stock in year 100, million m³</th><td id="twSAstock"></td><td id="twSBstock"></td></tr>
                    <tr><th scope="row">Carbon in trees above ground in year 100, million tonnes</th><td id="twSAcarbon"></td><td id="twSBcarbon"></td></tr>
                    <tr><th scope="row">Area burned over 100 years, ha</th><td id="twSAburn"></td><td id="twSBburn"></td></tr>
                    <tr><th scope="row">Pine killed by beetle, ha</th><td id="twSAbeetle"></td><td id="twSBbeetle"></td></tr>
                  </tbody>
                </table>
                <p class="twin-sum" id="twSum" aria-live="polite"></p>
              </div>
            </div>
            <div class="twin-charts">
              <div class="twin-key"><span class="lg-item"><i class="tw-key-a"></i>Plan A</span><span class="lg-item"><i class="tw-key-b"></i>Plan B</span></div>
              <figure class="mini-chart"><figcaption>Growing stock by year, million m³</figcaption><div class="fig tw-fig" id="twStock"></div></figure>
              <figure class="mini-chart"><figcaption>Average annual harvest by decade, thousand m³</figcaption><div class="fig tw-fig" id="twHarv"></div></figure>
            </div>
            <details class="table-view" id="twTable">
              <summary>View the results as a table</summary>
              <div class="table-wrap"><table>
                <thead><tr><th scope="col">Years</th><th scope="col" class="num">Harvest A, thousand m³ a year</th><th scope="col" class="num">Harvest B, thousand m³ a year</th><th scope="col" class="num">Growing stock A at end, million m³</th><th scope="col" class="num">Growing stock B at end, million m³</th><th scope="col" class="num">Burned, ha</th><th scope="col" class="num">Beetle-killed A, ha</th><th scope="col" class="num">Beetle-killed B, ha</th></tr></thead>
                <tbody></tbody>
              </table></div>
            </details>
            <details class="twin-method">
              <summary>How the model works</summary>
              <ul>
                <li><b>Landscape.</b> 1,440 cells of 20 ha: 1,347 forest stands (26,940 ha) plus a lake and a creek. Stand ages, species and site quality are synthetic.</li>
                <li><b>Growth and yield.</b> Chapman-Richards yield curves, volume = A(1 &minus; e<sup>&minus;0.028&thinsp;t</sup>)<sup>3.2</sup> m³/ha at age t, with A = 260, 380 and 480 m³/ha on poor, medium and good sites. Mean annual increment peaks at 72 years.</li>
                <li><b>Harvest.</b> Area control: each year a plan harvests the forest area divided by its rotation age (17 stands a year at an 80-year rotation), oldest stands first, and only stands at or past rotation age. When too few stands are old enough, the harvest falls.</li>
                <li><b>Regeneration.</b> Planted stands start growing after 1 year, natural regeneration after about 6. Salvaged stands follow the plan, like harvested stands. Burned stands, and beetle-killed stands left unsalvaged, regenerate naturally.</li>
                <li><b>Wildfire.</b> Stand-replacing fires that spread in patches. The area burned each year is drawn at random so that, on average, an area equal to the whole unit burns once per fire cycle (the fire cycle of Van Wagner 1978, <i>Canadian Journal of Forest Research</i>).</li>
                <li><b>Mountain pine beetle.</b> In years 10 to 19, each pine stand aged 60 or more has a 12% chance a year of being killed.</li>
                <li><b>Salvage.</b> Beetle-killed stands can be harvested within 5 years of death, recovering 70% of their volume. Salvage counts toward the year's harvest area.</li>
                <li><b>Carbon.</b> Tree volume &times; 0.4 t/m³ wood density &times; 1.3 for branches and foliage &times; 0.5 carbon fraction. Illustrative factors.</li>
                <li><b>Same disturbance for both plans.</b> Fires and the outbreak come from fixed random numbers, so both plans burn in the same places and years. Only the plans differ.</li>
              </ul>
            </details>
            <p class="twin-note">Synthetic landscape and illustrative parameters. This shows how a twin compares plans. It is not a provincial yield table, a timber supply review or a forecast.</p>
          </div>
        </div>
      </section>

      <section class="pp-sec" aria-labelledby="layers-h">
        <h2 id="layers-h">What goes into a twin</h2>
        <ul class="df-layers">{layers}</ul>
      </section>

      <div class="df-two">
      <section class="pp-sec" aria-labelledby="q-h">
        <h2 id="q-h">Questions you can test first</h2>
        <ul class="pp-outcomes">{questions}</ul>
      </section>

      <section class="pp-sec" aria-labelledby="steps-h">
        <h2 id="steps-h">How it starts</h2>
        <ol class="pp-steps">{steps}</ol>
      </section>
      </div>

      <section class="pp-sec" aria-labelledby="who-h">
        <h2 id="who-h">Who it is for</h2>
        <p>Provincial and territorial forest agencies, regional districts and municipalities, First Nations and tenure holders, forest companies and research institutes. If you are applying for federal or provincial digital forestry funding, I can also help shape the technical plan and the proposal.</p>
      </section>
    </div>

    <section class="section section-alt pp-related" id="work" aria-labelledby="work-h">
      <div class="container">
        <h2 id="work-h">Work it builds on</h2>
        <p class="df-work-lead">Parts of a twin I have already delivered: reporting platforms, data hubs, outbreak models and treatment economics.</p>
        <div class="projects-grid">{cards}</div>
        <p class="pp-note">Work done in university or government positions was delivered by those organizations and is listed as experience.</p>
      </div>
    </section>

    <section class="pp-contact" aria-labelledby="contact-h">
      <div class="container pp-contact-inner">
        <div>
          <h2 id="contact-h">Want to try a plan in a model first?</h2>
          <p>Tell me the area and the decision you are facing. The first call is free.</p>
        </div>
        <div class="pp-contact-cta">
          {book_btn}
        </div>
      </div>
    </section>
  </main>

{footer}
  <script src="{base}assets/js/covers.js?v={v}"></script>
  <script src="{base}assets/js/project.js?v={v}"></script>
  <script src="{base}assets/js/twin.js?v={v}"></script>
</body>
</html>
""".format(title=esc(title), h1=esc(h1), desc=esc(desc), url=esc(url), site=SITE_URL, icons=ICONS.format(base=base, v=ASSET_V),
           ld=ld_json, header=header(base, booking, active="digital"), base=base, book_btn=book_btn, source=esc(DF_SOURCE),
           layers=layers, questions=questions, steps=steps, cards=cards, footer=footer(base, ORDERED), v=ASSET_V)


# ------------------------------------------------------------------ SERVICE PAGES
# One page per service, so a search for the service finds a page about exactly that.
# Every claim here must already be true on the site: the offers come from the sector
# service lists on the tools page and the six services on the home page, and the
# evidence is the linked projects. "html" fields may hold links; others are escaped.
SERVICES = [
    {
        "slug": "forest-health-pest-risk",
        "crumb": "Forest health and pest risk",
        "title": "Forest health and pest risk consulting",
        "kicker": "Forests",
        "desc": "Bark beetle and defoliator risk models, outbreak early warning, disturbance and burn severity mapping, and forest health data hubs, in BC and across Canada.",
        "summary": "Bark beetle and defoliator risk, outbreak early warning, disturbance and burn severity mapping, and forest health data hubs.",
        "lead": "Where will bark beetles, defoliators and fire hit next, and what is it worth doing about it? I build the risk models, maps and data hubs that forest health teams, licensees and communities use to plan surveys, treatments and salvage. From 2022 to 2025 I built this kind of system at the BC Ministry of Forests.",
        "offers": [
            ("Outbreak early warning & risk indices", "Machine-learning risk for bark beetles and defoliators, delivered to the planners who act on it."),
            ("Disturbance & change mapping", "What changed, where and when: beetles, fire, harvest and drought, from 40 years of satellite records."),
            ("Wildfire risk & burn severity", "Fuel and fire-risk maps before the season, and burn severity (dNBR) maps after it, to plan salvage, recovery and replanting."),
            ("Climate range shifts & invasive species", "Where forest pests and invaders could establish under future climate scenarios."),
            ("Forest health data hubs & field apps", "Hubs, portals and Survey123 apps that join legacy records with new data streams."),
            ("Cumulative effects & reporting", "How beetles, fire, drought and defoliators interact, written up for provincial reporting."),
            ("LiDAR forest inventory", "Tree height, canopy cover, basal area and volume from airborne LiDAR, calibrated with ground plots."),
            ("Forest carbon & biomass", "Biomass and carbon maps from inventory plots, LiDAR and satellite data, to support carbon project baselines and monitoring. Analysis, not third-party verification."),
            ("Digital forest twins", 'Test harvest, reforestation, wildfire and pest plans in a model first. <a href="{base}digital-twin/">See the cost of waiting in 3D</a>'),
        ],
        "questions": [
            "Which stands are most likely to be attacked next, and where should surveys go first?",
            "How far could mountain pine beetle or western spruce budworm spread as the climate warms?",
            "Is treating an outbreak worth the cost, and where?",
            "What burned, how severely, and where should salvage and replanting go first?",
            "How do beetles, fire, drought and defoliators add up across a landscape?",
        ],
        "who": "Provincial and territorial forest health programs, forest licensees, community forests and woodlot owners, First Nations forestry organizations, regional districts and research programs.",
        "tools": ["R", "Python", "Machine learning", "k-nearest neighbours", "Ensemble SDMs", "BioSIM", "ClimateNA", "Landsat", "Sentinel-2", "Google Earth Engine", "ArcGIS Pro", "ArcGIS Hub", "Survey123"],
        "demo": ("demos/#forests", "Disturbance detective", "Sort synthetic satellite records into bark beetle, fire and harvest, the way an early-warning model does."),
        "projects": ["forecast", "bbhub", "mpbecon", "dodm", "holobiont", "sof"],
    },
    {
        "slug": "watershed-forest-monitoring",
        "crumb": "Watershed monitoring",
        "title": "Watershed forest health and source water monitoring",
        "kicker": "Watersheds",
        "desc": "Canopy change back to 1986, forest health hotspots, field watch lists and portals for drinking-water suppliers and regional districts in BC and Canada.",
        "summary": "Canopy change back to 1986, forest health hotspots, field watch lists and portals for drinking-water suppliers.",
        "lead": "The forests that protect a drinking-water supply face insect outbreaks, drought, fire and disease. I turn satellite records, aerial photos and survey data into maps and watch lists that show watershed staff where forest health is changing and where to look next, in a portal they can use without GIS software.",
        "offers": [
            ("Canopy & forest health monitoring", "Annual satellite indices and change maps, back to 1986."),
            ("Disturbance risk to source water", 'Fire, drought and insect risk mapped against intakes, reservoirs and streams. <a href="{base}digital-twin/">See fire and beetle in 3D</a>'),
            ("Hotspots & field watch lists", "Canopy loss and crown browning ranked by terrain and distance to water, so crews go where it matters."),
            ("Forest health portals for water managers", "Decades of records in one portal that staff use without GIS software."),
            ("Urban & community tree canopy", "Canopy cover and change from LiDAR and high-resolution imagery, by neighbourhood, to track urban forest targets."),
            ("Species-at-risk habitat", "Habitat suitability models and maps for species at risk, for environmental assessments and recovery planning."),
            ("Invasive plant early detection", "Risk maps that tell field crews where to survey first, along roads, streams and shorelines, before new invaders spread."),
            ("Repeatable annual updates", "Tested Python pipelines and manuals, so your team can run the update every year."),
            ("Reporting for boards & the public", "Plain-language summaries, story maps and briefings."),
        ],
        "questions": [
            "Where has canopy cover changed in our watershed since the 1980s?",
            "Which stands are browning now, and which of those are close to water or on steep ground?",
            "Where would a wildfire or insect outbreak put the water supply most at risk?",
            "Can our own staff repeat the update every year?",
        ],
        "who": "Regional districts and municipalities that run drinking-water supply areas, water boards and utilities, and the agencies and consultants that support them.",
        "tools": ["Python", "Google Earth Engine", "Landsat", "Sentinel-2", "NDVI, EVI, NBR", "Colour-infrared orthophotos", "ArcGIS Pro", "ArcGIS Online", "Dashboards"],
        "demo": ("demos/#watersheds", "Canopy change explorer", "Play a synthetic watershed from 1986 to 2025, see where canopy cover changed and build a ranked field watch list."),
        "projects": ["watershed", "bbhub", "sof"],
    },
    {
        "slug": "crop-pest-risk",
        "crumb": "Crop pest risk",
        "title": "Crop pest risk mapping and farm decision tools",
        "kicker": "Agriculture",
        "desc": "Crop pest range forecasts, economic thresholds, spray decision tools, scouting apps and crop health maps for grower groups and agronomists across Canada.",
        "summary": "Crop pest range forecasts, economic thresholds, spray decision tools, scouting apps and crop health maps.",
        "lead": "Which pests could reach your growing region, when to scout, and when a spray pays for itself. I build pest risk maps, threshold calculators and field reporting apps for grower commissions, agronomists and governments, drawing on research with Agriculture and Agri-Food Canada and Prairie crop commissions.",
        "offers": [
            ("Pest risk & range-expansion forecasts", "Which pests could reach your growing region, and when, under today's and future climates."),
            ("Thresholds & spray decision tools", "Economic thresholds built into tools agronomists use at the field edge."),
            ("Field scouting apps & live dashboards", "Bilingual Survey123 apps with privacy built in, feeding maps that update as reports arrive."),
            ("Drone crop health analysis", "Multispectral drone imagery turned into crop vigour and stress maps (NDVI, NDRE), from your own drone or a certified operator's flights."),
            ("Precision-ag management zones", "In-field zones from multi-year satellite vegetation, yield and soil data, ready for variable-rate plans with your agronomist."),
            ("Crop & climate risk mapping", "Where heat, drought and pest pressure are building across your acres, for growers, insurers and lenders."),
            ("Beneficial insect & biocontrol mapping", "Where natural enemies already keep pests in check, and where habitat is worth protecting."),
            ("Economic impact & research ROI", "What pests cost, and where research and extension dollars return the most."),
            ("Evidence for regulatory reviews", "Spatial evidence on pest pressure and alternatives, prepared for regulators and decision-makers."),
        ],
        "questions": [
            "Could a new pest establish in our growing region, and under which climate scenarios?",
            "When will a pest reach the stage worth scouting for this season?",
            "At this pest count, crop price and spray cost, does spraying pay?",
            "What do insect pests cost our sector, and where does research return the most?",
        ],
        "who": "Grower commissions and research funders, agronomists and crop advisers, provincial agriculture ministries, and insurers and lenders who need field-level risk.",
        "tools": ["R", "Ensemble SDMs", "ClimateNA", "Degree-day models", "Survey123", "ArcGIS Online", "Dashboards", "Sentinel-2", "Drone multispectral"],
        "demo": ("demos/#agriculture", "Spray, scouting and timing", "A spray decision calculator, a field-report risk map and a degree-day pest timing forecast, on synthetic data."),
        "projects": ["iris", "cost", "cropsdm"],
    },
    {
        "slug": "species-distribution-modelling",
        "crumb": "Species distribution modelling",
        "title": "Species distribution modelling and invasion risk maps",
        "kicker": "Modelling",
        "desc": "Ensemble species distribution models for forest and crop pests, invasive species and species at risk, under future climate scenarios, with uncertainty mapped.",
        "summary": "Ensemble models for pests, invaders and species at risk, under future climate scenarios, with uncertainty mapped.",
        "lead": "Species distribution models show where a species can live and how climate change will move that range. I build ensemble models for pests, invaders and species at risk, test them on independent data, map the uncertainty and explain the results in plain language. This has been the core of my research since my master's work at the Indian Institute of Remote Sensing.",
        "offers": [
            ("Ensemble models", "GLM, GAM, MARS, boosted regression trees, random forest and MaxEnt, combined and checked on validation data."),
            ("Climate range shifts", "Suitable range today and for 2011-2040, 2041-2070 and 2071-2100, under middle and high emissions scenarios."),
            ("Invasion risk maps", "Where an invader could arrive, establish and spread, including spread along road networks."),
            ("Niche shift tests", "Whether an invader's climate niche shifts between its native and invaded ranges, which decides how far a model can be trusted."),
            ("Physiological limits", "Heat and cold tolerance, and the limits of partner species, added to correlative models."),
            ("Dynamic outbreak models", "Where outbreaks will be, year by year, and not only where a species could live."),
            ("Species-at-risk habitat", "Habitat suitability models and maps for environmental assessments and recovery planning."),
            ("Uncertainty you can see", "Where models and scenarios agree, and where they don't, mapped alongside the result."),
        ],
        "questions": [
            "Where could this species establish in Canada, now and later this century?",
            "Which areas should surveillance target first?",
            "How much do the models agree, and how confident should we be?",
            "Does adding physiology or host limits change the answer?",
        ],
        "who": "Plant protection agencies and regulators, invasive species councils, forest and agriculture ministries, environmental consultancies that need models for assessments, and research teams that need a modelling partner on a grant.",
        "tools": ["R", "biomod2", "MaxEnt", "Random forest", "Boosted regression trees", "BioSIM", "ClimateNA", "CMIP climate ensembles"],
        "demo": ("#lab", "Climate range-shift model", "Warm a synthetic landscape and watch a species' suitable range move north and uphill: the logic behind species distribution models."),
        "projects": ["biosafe", "cropsdm", "holobiont", "dodm", "iris"],
        "extra": 'All published papers are listed on the <a href="{base}research/">research page</a>.',
    },
    {
        "slug": "remote-sensing",
        "crumb": "Remote sensing",
        "title": "Remote sensing and satellite change detection",
        "kicker": "Earth observation",
        "desc": "Landsat, Sentinel-2, LiDAR and drone data turned into canopy change, burn severity, forest inventory and crop health maps, with tested pipelines.",
        "summary": "Landsat, Sentinel-2, LiDAR and drone data turned into canopy change, burn severity, inventory and crop health maps.",
        "lead": "Forty years of free satellite records can show what changed, where and when. I turn Landsat, Sentinel-2, LiDAR and drone data into monitoring products: canopy change, burn severity, forest structure and crop health, built as tested pipelines your team can rerun every year.",
        "offers": [
            ("Satellite time series", "Vegetation and burn indices (NDVI, EVI, NBR) from Landsat and Sentinel-2 in Google Earth Engine, back to the 1980s."),
            ("Disturbance & change mapping", "What changed, where and when: beetles, fire, harvest and drought."),
            ("Burn severity", "dNBR maps after a fire, to plan salvage, recovery and replanting."),
            ("Crown browning hotspots", "Stressed and dying trees picked out in colour-infrared aerial photos."),
            ("LiDAR forest inventory", "Tree height, canopy cover, basal area and volume from airborne LiDAR, calibrated with ground plots."),
            ("Urban & community tree canopy", "Canopy cover and change from LiDAR and high-resolution imagery, by neighbourhood."),
            ("Drone crop health analysis", "Multispectral drone imagery turned into crop vigour and stress maps (NDVI, NDRE)."),
            ("Repeatable pipelines", "Tested Python code and manuals, so the update runs every year without starting over."),
        ],
        "questions": [
            "What changed in this forest or watershed, and when?",
            "How severely did this fire burn, and where is recovery slow?",
            "Can LiDAR give us canopy height and volume, calibrated with our ground plots?",
            "Can the update run every year without a consultant?",
        ],
        "who": "Forest and watershed managers, municipalities tracking urban canopy targets, growers and agronomists using drone or satellite data, and agencies that need a monitoring product rather than a one-off map.",
        "tools": ["Google Earth Engine", "Python", "GDAL", "Landsat", "Sentinel-2", "Airborne LiDAR", "Drone multispectral", "ArcGIS Pro"],
        "demo": ("demos/#watersheds", "Canopy change explorer", "Play a synthetic watershed from 1986 to 2025, see where canopy cover changed and build a ranked field watch list."),
        "projects": ["watershed", "sof", "dodm"],
        "extra": 'See a real example: <a href="{base}projects/drinking-water-watershed-forest-health-hub/#figures">one forest stand followed by satellite</a> from 1984 to the summer it was cut.',
    },
    {
        "slug": "gis-data-hubs-portals",
        "crumb": "Data hubs and portals",
        "title": "GIS data hubs, portals, dashboards and field apps",
        "kicker": "Platforms",
        "desc": "ArcGIS Hub sites, dashboards, web portals and bilingual Survey123 field apps, plus data architecture and feasibility studies for public-sector data platforms.",
        "summary": "Data hubs, dashboards, web portals and bilingual field apps, plus data architecture and feasibility studies.",
        "lead": "Good analysis only helps if the right person can find it. I design and build data hubs, portals, dashboards and field apps that join old records with new data, and I help public agencies decide what platform to build, where it runs and who owns each step.",
        "offers": [
            ("Data hubs", "ArcGIS Hub sites that join legacy records with new data streams and remote sensing products."),
            ("Portals & dashboards", "Experience Builder, Dashboards and static web portals that people use without GIS training."),
            ("Field apps", "Bilingual Survey123 apps with privacy by design: GPS sharing is optional, and public maps group reports into hexagons."),
            ("Automated pipelines", "Python pipelines that refresh the data, with checks at every step."),
            ("Data architecture & feasibility", "Options analysis, target architecture, big-data assessments and roadmaps: what to build, where it runs, who owns each step and what it will cost."),
            ("Handover & training", "Manuals, workshops and a refresh process your team owns."),
        ],
        "questions": [
            "Our data sit with different teams in different systems. What should we build, and where should it run?",
            "How do field reports from phones reach a live map?",
            "Can staff use it without GIS software?",
            "Who keeps it running after the project ends?",
        ],
        "who": "Ministries and agencies building reporting or monitoring platforms, regional districts and water suppliers, grower groups running field reporting programs, and research projects that need a public-facing hub.",
        "tools": ["ArcGIS Online", "ArcGIS Hub", "Experience Builder", "Dashboards", "Survey123", "Python", "GDAL", "Data architecture", "Web development"],
        "demo": ("demos/", "Decision tools", "Five working demos of the kind of tool I build, running on synthetic data in your browser."),
        "projects": ["bbhub", "sof", "watershed", "iris", "oldgrowth"],
    },
]
# Picture at the top of each service page and on the services list: file, width, height, alt, caption.
SERVICE_PICS = {
    "forest-health-pest-risk": ("cine/covers/mpbecon-1600.jpg", 1600, 800, "Lodgepole pine forest with many red and grey trees killed by mountain pine beetle",
        'Mountain pine beetle red attack, Interior BC. Photo: <a href="https://commons.wikimedia.org/wiki/File:Mountain_Pine_Beetle_attacked_forest_(28371273132).jpg" target="_blank" rel="noopener">Matthew Brown, UBC Micrometeorology</a>, <a href="https://creativecommons.org/licenses/by/2.0/" target="_blank" rel="noopener">CC BY 2.0</a>. Illustrative.'),
    "watershed-forest-monitoring": ("sector-watersheds.jpg", 960, 540, "Satellite view of a long, dark reservoir surrounded by green forest",
        "Sooke Lake Reservoir, Greater Victoria's main drinking-water supply, from Sentinel-2, July 2024. Contains modified Copernicus Sentinel data 2024."),
    "crop-pest-risk": ("cine/covers/iris-1600.jpg", 1600, 800, "A grasshopper on a green leaf",
        'Red-legged grasshopper. Photo: <a href="https://commons.wikimedia.org/wiki/File:Grasshoppers_and_Mormon_Crickets_in_Western_States_(20120106-OC-AMW-0710).jpg" target="_blank" rel="noopener">USDA</a>, public domain. Illustrative.'),
    "species-distribution-modelling": ("cine/svc-sdm.jpg", 960, 420, "An emerald ash borer, an invasive beetle, photographed against black",
        'Emerald ash borer, an invasive forest beetle. Photo: <a href="https://commons.wikimedia.org/wiki/File:Agrilus_planipennis_-_Emerald_Ash_Borer_(14413937741).jpg" target="_blank" rel="noopener">Benjamin Smith</a>, <a href="https://creativecommons.org/licenses/by/2.0/" target="_blank" rel="noopener">CC BY 2.0</a>. Cropped.'),
    "remote-sensing": ("sector-forests.jpg", 960, 540, "Satellite image in shortwave infrared: burned forest in pink next to unburned green forest",
        "Burned forest a year after the 2017 Elephant Hill wildfire near Loon Lake, BC. Shortwave infrared from Sentinel-2. Contains modified Copernicus Sentinel data 2018."),
    "gis-data-hubs-portals": ("cine/svc-data.jpg", 960, 420, "Satellite view of British Columbia with wildfire smoke spreading east across the mountains",
        'Wildfire smoke over British Columbia, 27 July 2017. Image: Jeff Schmaltz, <a href="https://commons.wikimedia.org/wiki/File:Smoke_and_fires_in_British_Columbia_(MODIS_2017-07-27).jpg" target="_blank" rel="noopener">NASA MODIS Land Rapid Response Team</a>, public domain. Cropped.'),
}
SERVICE_STEPS = [
    ("Free 30-minute call.", "We agree on the decision the work has to support, the area and the data you already hold."),
    ("Scope.", "A short written plan with deliverables, timeline and price, before any work starts."),
    ("Model and build.", "Reproducible Python and R pipelines, validated and documented, then the maps, portal or tool."),
    ("Hand over.", "Training, manuals and a refresh process your team owns."),
]


def service_page(site, s):
    base = "../../"
    url = SITE_URL + "services/%s/" % s["slug"]
    booking = site["contact"].get("bookingUrl", "")
    booking = booking if booking.startswith("https://") else ""
    byid = {p["id"]: p for p in site["projects"]}
    missing = [i for i in s["projects"] if i not in byid]
    if missing:
        sys.exit("service_page %s: unknown project ids %s" % (s["slug"], missing))
    for field in ("title", "desc", "lead", "summary", "who"):
        if "–" in s[field] or "—" in s[field]:
            sys.exit("service_page %s: dash in %s" % (s["slug"], field))
    if len(s["desc"]) > 160:
        sys.exit("service_page %s: description is %d characters (keep to 160)" % (s["slug"], len(s["desc"])))
    cards = "".join(card(byid[i], "%sprojects/%s/" % (base, byid[i]["slug"]), base) for i in s["projects"])
    offers = "".join('<li><b>%s</b><span>%s</span></li>' % (esc(n), t.format(base=base) if "<a " in t else esc(t)) for n, t in s["offers"])
    questions = "".join("<li>%s</li>" % esc(q) for q in s["questions"])
    steps = "".join("<li><b>%s</b> %s</li>" % (esc(a), esc(b)) for a, b in SERVICE_STEPS)
    tools = "".join("<span>%s</span>" % esc(t) for t in s["tools"])
    dhref, dname, dtext = s["demo"]
    pic = SERVICE_PICS[s["slug"]]
    extra = ('\n        <p class="svc-extra">%s</p>' % s["extra"].format(base=base)) if s.get("extra") else ""
    others = "".join('<li><a href="%sservices/%s/">%s</a></li>' % (base, o["slug"], esc(o["title"])) for o in SERVICES if o is not s)
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE_URL},
            {"@type": "ListItem", "position": 2, "name": "Services", "item": SITE_URL + "services/"},
            {"@type": "ListItem", "position": 3, "name": s["crumb"], "item": url}]},
        {"@type": "Service", "name": s["title"], "url": url, "description": s["desc"], "serviceType": s["title"],
         "areaServed": [{"@type": "AdministrativeArea", "name": "British Columbia"}, {"@type": "Country", "name": "Canada"}],
         "provider": {"@type": "ProfessionalService", "name": "FutureSkill Lab Ltd.", "url": SITE_URL}}]}
    ld_json = json.dumps(ld, ensure_ascii=False, indent=2).replace("</", "<\\/")
    book_btn = ('<a class="btn" href="%s" target="_blank" rel="noopener">Book a free 30-min call</a>' % esc(booking)
                if booking else '<a class="btn" href="%s#contact">Book a free 30-min call</a>' % base)
    return """<!DOCTYPE html>
<html lang="en-CA" class="no-js">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title} | FutureSkill Lab</title>
  <meta name="description" content="{desc}">
  <meta name="author" content="Dr. Vivek Srivastava">
  <meta name="theme-color" content="#f6f4ee">
  <link rel="canonical" href="{url}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="FutureSkill Lab">
  <meta property="og:url" content="{url}">
  <meta property="og:title" content="{title}">
  <meta property="og:description" content="{desc}">
  <meta property="og:image" content="{site}assets/img/og-image.png?v=2">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
{icons}
  <script type="application/ld+json">
{ld}
  </script>
</head>
<body class="pp">
{header}
  <main id="main">
    <section class="pp-hero">
      <div class="container">
        <nav class="crumbs" aria-label="Breadcrumb">
          <ol><li><a href="{base}">Home</a></li><li><a href="{base}services/">Services</a></li><li><span aria-current="page">{crumb}</span></li></ol>
        </nav>
        <div class="pp-hero-grid svc-hero">
          <div class="pp-intro">
            <p class="kicker">{kicker}</p>
            <h1>{title}</h1>
            <p class="lead">{lead}</p>
            <div class="pp-cta">
              {book_btn}
              <a class="btn btn-ghost" href="#work">See the work</a>
            </div>
          </div>
          <figure class="svc-pic">
            <img src="{base}assets/media/{pic}" alt="{pic_alt}" width="{pic_w}" height="{pic_h}">
            <figcaption>{pic_cap}</figcaption>
          </figure>
        </div>
      </div>
    </section>

    <div class="container df-body">
      <section class="pp-sec" aria-labelledby="offer-h">
        <h2 id="offer-h">What you can get</h2>
        <ul class="df-layers">{offers}</ul>
      </section>

      <div class="df-two">
      <section class="pp-sec" aria-labelledby="q-h">
        <h2 id="q-h">Questions it answers</h2>
        <ul class="pp-outcomes">{questions}</ul>
      </section>

      <section class="pp-sec" aria-labelledby="steps-h">
        <h2 id="steps-h">How a project runs</h2>
        <ol class="pp-steps">{steps}</ol>
      </section>
      </div>

      <section class="pp-sec" aria-labelledby="who-h">
        <h2 id="who-h">Who it is for</h2>
        <p>{who}</p>
      </section>

      <section class="pp-sec" aria-labelledby="tools-h">
        <h2 id="tools-h">Methods and tools</h2>
        <div class="tools">{tools}</div>{extra}
      </section>

      <section class="pp-sec" aria-labelledby="demo-h">
        <h2 id="demo-h">Try the method</h2>
        <a class="pp-demo" href="{base}{dhref}">
          <span class="pp-demo-k">Interactive demo</span>
          <b>{dname} <span aria-hidden="true">→</span></b>
          <span>{dtext}</span>
          <small>Runs on synthetic data in your browser. It shows the method, not results from a client project.</small>
        </a>
      </section>
    </div>

    <section class="section section-alt pp-related" id="work" aria-labelledby="work-h">
      <div class="container">
        <h2 id="work-h">Work behind this service</h2>
        <div class="projects-grid">{cards}</div>
        <p class="pp-note">Work done in university or government positions was delivered by those organizations and is listed as experience.</p>
      </div>
    </section>

    <nav class="container svc-others" aria-labelledby="others-h">
      <h2 id="others-h">Other services</h2>
      <ul>{others}<li><a href="{base}digital-forestry/">Digital forest twins</a></li></ul>
    </nav>

    <section class="pp-contact" aria-labelledby="contact-h">
      <div class="container pp-contact-inner">
        <div>
          <h2 id="contact-h">Have a question like these?</h2>
          <p>Tell me what you need to decide and what data you have. The first call is free, and you get a straight answer on whether I can help.</p>
        </div>
        <div class="pp-contact-cta">
          {book_btn}
        </div>
      </div>
    </section>
  </main>

{footer}
  <script src="{base}assets/js/covers.js?v={v}"></script>
  <script src="{base}assets/js/project.js?v={v}"></script>
</body>
</html>
""".format(title=esc(s["title"]), desc=esc(s["desc"]), url=esc(url), site=SITE_URL, icons=ICONS.format(base=base, v=ASSET_V),
           ld=ld_json, header=header(base, booking, active="services"), base=base, crumb=esc(s["crumb"]), kicker=esc(s["kicker"]),
           lead=esc(s["lead"]), book_btn=book_btn, offers=offers, questions=questions, steps=steps, who=esc(s["who"]), tools=tools,
           extra=extra, dhref=dhref, dname=esc(dname), dtext=esc(dtext), cards=cards, others=others,
           footer=footer(base, ORDERED), v=ASSET_V, pic=pic[0], pic_w=pic[1], pic_h=pic[2], pic_alt=esc(pic[3]), pic_cap=pic[4])


def services_index(site):
    def pic(slug):
        f, w, h = SERVICE_PICS[slug][:3]
        return '<img src="../assets/media/%s" alt="" width="%d" height="%d" loading="lazy">' % (f.replace("-1600.jpg", "-800.jpg"), w, h)
    items = "".join(
        '<li><a href="%s/">%s<b>%s</b><span>%s</span><i>Read more <span aria-hidden="true">→</span></i></a></li>'
        % (esc(s["slug"]), pic(s["slug"]), esc(s["title"]), esc(s["summary"])) for s in SERVICES)
    items += ('<li class="svc-wide"><a href="../digital-forestry/"><b>Digital forest twins</b><span>Test harvest, reforestation, wildfire and pest '
              'plans in a model first, with growth and yield, disturbance and carbon.</span><i>Read more <span aria-hidden="true">→</span></i></a></li>')
    body = ('    <section class="section" aria-labelledby="svc-h">\n      <div class="container">\n'
            '        <h2 class="sr-only" id="svc-h">All services</h2>\n'
            '        <ul class="svc-list">%s</ul>\n'
            '        <p class="svc-ways">Every service can start small, with a rapid risk assessment or a pilot, or grow into a full platform. '
            'See <a href="../#engage">ways to work together</a>.</p>\n'
            '      </div>\n    </section>' % items)
    return section_page(
        site, "services/", "Services", "services-page", "Geospatial consulting services for forests, watersheds and farms",
        "Forest health and pest risk, watershed monitoring, crop pest risk, species distribution modelling, remote sensing, "
        "GIS data hubs and digital forest twins.",
        "Services",
        "FutureSkill Lab is a geospatial consulting firm in British Columbia. Pick the problem closest to yours: each page says "
        "what you can get, the questions it answers and the work behind it.",
        body, "Not sure which one fits?",
        "Describe the decision you're facing. The first call is free, and you get a straight answer on whether I can help.",
        ["main.js"], ld_type="CollectionPage")


def sitemap(projects):
    today = datetime.date.today().isoformat()
    urls = ([SITE_URL, SITE_URL + "services/"] + [SITE_URL + "services/%s/" % s["slug"] for s in SERVICES]
            + [SITE_URL + "demos/", SITE_URL + "projects/", SITE_URL + "research/", SITE_URL + "digital-forestry/", SITE_URL + "digital-twin/", SITE_URL + "data/"]
            + [SITE_URL + "projects/%s/" % p["slug"] for p in projects])
    body = "".join("  <url><loc>%s</loc><lastmod>%s</lastmod></url>\n" % (u, today) for u in urls)
    return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n%s</urlset>\n' % body


def write(path, text):
    full = os.path.join(ROOT, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


# ------------------------------------------------------------------ HOME PAGE WORK SECTION
# The home page leads with one project told through its own data, then a list of the others
# in ORDER_FIRST. Both are written into index.html as plain HTML, so search engines and AI
# assistants that don't run JavaScript can read them.
HOME_CASE = "watershed"
# Landsat normalized burn ratio (NBR), one value per summer, for the stand in FIG_WATERSHED.
# Same record as the figure on the project page, rounded to two decimals.
STAND_FROM = 1984
STAND_NBR = [.61, .61, .62, .64, .67, .66, .70, .70, .72, .73, .74, .75, .74, .74, .76, .76, .77, .78, .78, .77, .78, .79,
             .79, .78, .78, .79, .79, .79, .74, .73, .77, .74, .75, .77, .76, .76, .77, .78, .77, .77, .77, .78, .31]


def stand_chart(w, h, cls, every):
    """The stand's record as an SVG, drawn at the width it is shown at so its labels stay readable."""
    n = len(STAND_NBR)
    l, r, t, b = 34, 16, 34, 28
    lo, hi = .2, .9

    def x(i):
        return l + (w - l - r) * i / (n - 1.0)

    def y(v):
        return t + (h - t - b) * (hi - v) / (hi - lo)
    pts = ["%.1f %.1f" % (x(i), y(v)) for i, v in enumerate(STAND_NBR)]
    out = ['<svg class="stand %s" viewBox="0 0 %d %d" data-from="%d" data-v="%s" data-g="%s" aria-hidden="true">' % (
        cls, w, h, STAND_FROM, ",".join("%.2f" % v for v in STAND_NBR), ",".join(str(k) for k in (l, r, t, b, lo, hi)))]
    for v in (.3, .5, .7, .9):
        out.append('<line class="st-grid" x1="%d" x2="%d" y1="%.1f" y2="%.1f"/><text class="st-ax" x="%d" y="%.1f">%.1f</text>'
                   % (l, w - r, y(v), y(v), l - 8, y(v) + 4, v))
    for yr in range(1990, 2021, every):
        out.append('<text class="st-ax st-yr" x="%.1f" y="%d">%d</text>' % (x(yr - STAND_FROM), h - 6, yr))
    out.append('<path class="st-ln" pathLength="1" d="M%s"/>' % " L".join(pts[:-1]))
    out.append('<path class="st-drop" pathLength="1" d="M%s L%s"/>' % (pts[-2], pts[-1]))
    lx, ly = pts[-1].split()
    px, py = pts[-2].split()
    out.append('<circle class="st-end" cx="%s" cy="%s" r="5"/>' % (lx, ly))
    out.append('<text class="st-lab" x="%.1f" y="%.1f">0.78 in 2025</text>' % (float(px) + 6, float(py) - 14))
    out.append('<text class="st-lab st-cut" x="%.1f" y="%.1f">Cut in 2026: 0.31</text>' % (float(lx) - 14, float(ly) + 5))
    out.append('<g class="st-hover" hidden><line y1="%d" y2="%d"/><circle r="4.5"/></g></svg>' % (t, h - b))
    return "".join(out)


def home_work(site):
    byid = {p["id"]: p for p in site["projects"]}
    c = byid[HOME_CASE]
    href = "projects/%s/" % esc(c["slug"])
    first, last = STAND_NBR[-2], STAND_NBR[-1]
    alt = ("Line chart of one forest stand's satellite record from %d to 2026. The index climbs from %.2f to about %.2f over four "
           "decades, then falls to %.2f in 2026, when the stand was cut." % (STAND_FROM, STAND_NBR[0], first, last))
    case = (
        '<article class="case">'
        '<figure class="case-fig reveal">'
        '<figcaption><b>One forest stand, %d summers of satellite data</b><span class="case-read" id="standRead" aria-live="off"></span></figcaption>'
        '<div class="case-plot" role="img" aria-label="%s">%s%s'
        '<div class="case-chip"><img src="assets/media/figs/watershed-stand-2026.jpg" alt="" width="341" height="339" loading="lazy"></div></div>'
        '<p class="case-note">Normalized burn ratio from Landsat, one value each summer. It falls when canopy is lost. The image shows the stand, outlined in '
        'yellow, on 16 October 2026; it is on land next to the watershed. Landsat data courtesy of the U.S. Geological Survey. Contains modified Copernicus Sentinel data 2026.</p>'
        '</figure>'
        '<div class="case-txt">'
        '<p class="case-top">%s<span class="years">%s</span></p>'
        '<h3><a href="%s">%s</a></h3>'
        '<p>%s</p>'
        '<p>The portal keeps a record like this one for every stand in and around the watershed, so a cut, a fire or a slow decline shows up in the next annual update.</p>'
        '<p class="case-with"><b>Working with</b> %s</p>'
        '<p><a class="btn" href="%s">Read the full project</a></p>'
        '</div></article>'
        % (len(STAND_NBR), esc(alt), stand_chart(700, 400, "st-wide", 10), stand_chart(340, 300, "st-narrow", 10),
           badge(c), esc(c["years"]), href, esc(c["title"]), rich(c["takeaway"]), esc(c["with"]), href))
    rows = []
    for i in ORDER_FIRST:
        if i == HOME_CASE:
            continue
        p = byid[i]
        rows.append(
            '<li><a class="wk" href="projects/%s/">'
            '<img src="assets/media/cine/covers/%s-800.jpg" alt="" width="800" height="400" loading="lazy">'
            '<span class="wk-body"><b>%s</b><span class="wk-take">%s</span></span>'
            '<span class="wk-meta">%s<span>%s</span><span class="wk-with">%s</span></span>'
            '</a></li>' % (esc(p["slug"]), esc(i), esc(p["title"]), rich(p["takeaway"]), badge(p), esc(p["years"]), esc(p["with"])))
    return (case + '\n        <ul class="work-list">' + "".join(rows) + "</ul>\n"
            '        <p class="work-foot"><a class="btn btn-ghost" href="projects/">See all %d projects</a>'
            '<span>Photos in this list are illustrative, not from the projects.</span></p>' % len(site["projects"]))


def refresh_index(site, projects):
    """Write the generated parts of index.html between their build markers."""
    path = os.path.join(ROOT, "index.html")
    with open(path, "rb") as f:
        raw = f.read().decode("utf-8")
    nl = "\r\n" if "\r\n" in raw else "\n"
    for name, part in (("work", home_work(site)), ("project-links", project_links(projects, "")), ("cta", cta_bar("").strip())):
        a, b = "<!-- build:%s -->" % name, "<!-- /build:%s -->" % name
        if a not in raw or b not in raw:
            sys.exit("index.html is missing the build:%s markers" % name)
        s, e = raw.index(a) + len(a), raw.index(b)
        raw = raw[:s] + nl + "    " + part.replace("\n", nl) + nl + "    " + raw[e:]
    with open(path, "wb") as f:
        f.write(raw.encode("utf-8"))


def main():
    global ORDERED, CONTACT
    site = load_site()
    CONTACT = site["contact"]
    projects = site["projects"]
    ids = [p["id"] for p in projects]
    slugs = [p.get("slug") for p in projects]
    if None in slugs or len(set(slugs)) != len(slugs) or len(set(ids)) != len(ids):
        sys.exit("Every project needs its own id and slug in data.js")
    for s in slugs:
        if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", s):
            sys.exit("Slug must be lowercase words joined by hyphens: %s" % s)
    ORDERED = ordered(projects)

    # Remove pages for projects that no longer exist
    pdir = os.path.join(ROOT, "projects")
    if os.path.isdir(pdir):
        for name in os.listdir(pdir):
            if name not in slugs and os.path.isfile(os.path.join(pdir, name, "index.html")):
                os.remove(os.path.join(pdir, name, "index.html"))
                os.rmdir(os.path.join(pdir, name))

    for k, p in enumerate(ORDERED):
        prev_p = ORDERED[k - 1] if k > 0 else None
        next_p = ORDERED[k + 1] if k < len(ORDERED) - 1 else None
        write("projects/%s/index.html" % p["slug"], page(site, p, prev_p, next_p, related_for(p, ORDERED)))
    write("sitemap.xml", sitemap(ORDERED))
    write("404.html", not_found(site))
    if "--no-link-check" not in sys.argv:
        bad = open_data.check_links()
        if bad:
            sys.exit("Data catalogue links that did not answer:\n" + "\n".join("  %s  (%s)" % b for b in bad))
    write("data/index.html", data_page(site))
    write("digital-forestry/index.html", digital_page(site))
    write("digital-twin/index.html", risk_page(site))
    write("projects/index.html", projects_page(site))
    write("demos/index.html", demos_page(site))
    write("research/index.html", research_page(site))
    write("services/index.html", services_index(site))
    for s in SERVICES:
        write("services/%s/index.html" % s["slug"], service_page(site, s))
    refresh_index(site, ORDERED)
    print("Built %d project pages, the projects list, the services pages (%d), the tools, research, digital forestry and forest risk twin pages, the data catalogue (%d datasets), sitemap.xml and 404.html" % (len(ORDERED), len(SERVICES) + 1, len(open_data.DATASETS)))


ORDERED = []
CONTACT = {}

if __name__ == "__main__":
    main()
