"""Build the project pages, sitemap and 404 page from assets/js/data.js.

Run from anywhere, with any Python 3 (no packages needed):

    python tools/build_pages.py

It writes:
  projects/<slug>/index.html   one page per project in data.js
  sitemap.xml                  home page plus every project page
  404.html                     "page not found", with links back in
and refreshes the project link list in the footer of index.html.

Run it again after you edit a project in data.js, then commit everything.
"""
import datetime
import html
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE_URL = "https://www.futureskilllab.ca/"
ASSET_V = "8"  # keep in step with the ?v= number in index.html

# Same order as the homepage project grid (main.js PROJECT_FIRST, then the rest).
ORDER_FIRST = ["sof", "watershed", "iris", "bbhub", "forecast", "cost"]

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

# Homepage demos that show the method a project used. Every demo runs on
# synthetic data, and the page says so next to the link.
DEMOS = {
    "forecast": ("#forests", "Disturbance detective",
                 "Sort synthetic satellite records into bark beetle, fire and harvest with time-series k-nearest-neighbour classification, the method family behind this project's early-warning model."),
    "watershed": ("#watersheds", "Canopy change explorer",
                  "Play a synthetic watershed from 1986 to 2025, see where canopy cover changed and build a ranked field watch list."),
    "cost": ("#agriculture", "Spray decision calculator",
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


def card(p, href):
    """Same markup as the homepage cards (main.js projectCard), as a link."""
    return (
        '<a class="project" href="%s" data-id="%s">' % (esc(href), esc(p["id"])) +
        '<span class="pcover" aria-hidden="true" data-cover="%s"><span class="pcover-tag">Illustration</span></span>' % esc(p["id"]) +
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
  <link href="https://fonts.googleapis.com/css2?family=Archivo:wght@600;700;800&family=Source+Sans+3:ital,wght@0,400;0,600;0,700;1,400&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="{base}assets/css/style.css?v={v}">"""


def header(base, booking):
    book = ('<a class="btn btn-small" href="%s" target="_blank" rel="noopener">Book a free call</a>' % esc(booking)
            if booking else '<a class="btn btn-small" href="%s#contact">Book a free call</a>' % base)
    return """  <a class="skip" href="#main">Skip to content</a>
  <header class="site-header is-scrolled" id="top">
    <nav class="nav container" aria-label="Main">
      <a class="brand" href="{base}" aria-label="FutureSkill Lab home">
        <img src="{base}assets/img/logo.svg" alt="" width="34" height="34">
        <span>FutureSkill<b>Lab</b></span>
      </a>
      <button class="nav-toggle" id="navToggle" aria-expanded="false" aria-controls="navLinks">
        <span class="sr-only">Menu</span><i></i><i></i><i></i>
      </button>
      <ul class="nav-links" id="navLinks">
        <li><a href="{base}#services">Services</a></li>
        <li><a href="{base}#tools">Tools</a></li>
        <li><a class="is-active" href="{base}#projects">Projects</a></li>
        <li><a href="{base}#engage">Ways to work</a></li>
        <li><a href="{base}#about">About</a></li>
        <li><a href="{base}#research">Research</a></li>
        <li>{book}</li>
      </ul>
    </nav>
  </header>
""".format(base=base, book=book)


def project_links(projects, prefix):
    items = "".join('<li><a href="%sprojects/%s/">%s</a></li>' % (prefix, esc(p["slug"]), esc(p["title"])) for p in projects)
    return ('<nav class="container foot-projects" aria-label="All projects"><h2>Projects</h2><ul>%s</ul></nav>' % items)


def footer(base, projects):
    return """  <footer class="site-footer">
    {links}
    <div class="container footer-inner">
      <a class="brand" href="{base}"><img src="{base}assets/img/logo.svg" alt="" width="28" height="28"><span>FutureSkill<b>Lab</b></span></a>
      <p>Spatial intelligence for forests, watersheds and agriculture.</p>
      <p class="small">© <span id="year">{year}</span> FutureSkill Lab Ltd. · British Columbia, Canada</p>
    </div>
  </footer>
""".format(base=base, links=project_links(projects, base), year=datetime.date.today().year)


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
                {"@type": "ListItem", "position": 2, "name": title, "item": url}]},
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

    toc = [("challenge", "The challenge"),
           ("work", "What I'm delivering" if current else "What I did"),
           ("outcome", "Outcome so far" if current else "Outcome"),
           ("methods", "Tools and methods")]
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
  <meta property="og:image" content="{site}assets/img/og-image.png">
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
          <ol><li><a href="{base}">Home</a></li><li><a href="{base}#projects">Projects</a></li><li><span aria-current="page">{title_h}</span></li></ol>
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
            <div class="pp-cover" data-cover="{pid}" aria-hidden="true"><span class="pcover-tag">Illustration</span></div>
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
        <a class="pp-toc-back" href="{base}#projects">← All projects</a>
      </nav>
      <article class="pp-article">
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
        </section>
        <section class="pp-sec" id="methods" aria-labelledby="methods-h">
          <h2 id="methods-h">Tools and methods</h2>
          <div class="tools">{tools}</div>
        </section>{sec_papers}{sec_demo}
        <p class="pp-note">This page describes Dr. Vivek Srivastava's role in the project. Work done in university or government positions was delivered by those organizations and is listed here as experience. Some client names are withheld. The cover image is an illustration, not project data.</p>
      </article>
    </div>

    <nav class="container pp-prevnext" aria-label="More projects">
      {prev}{next}
    </nav>

    <section class="section section-alt pp-related" aria-labelledby="related-h">
      <div class="container">
        <h2 id="related-h">Related projects</h2>
        <div class="projects-grid">{related}</div>
        <p class="pp-all"><a class="btn btn-ghost" href="{base}#projects">See all projects</a></p>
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
        book_btn=book_btn, pid=esc(pid), mval=esc(p["metric"]["value"]), mlabel=esc(p["metric"]["label"]),
        facts=facts_html, toc=toc_html, challenge=rich(p["challenge"]),
        work_h=esc(dict(toc)["work"]), steps=steps, outcome_h=esc(dict(toc)["outcome"]), outcomes=outcomes,
        tools=tools, sec_papers=sec_papers, sec_demo=sec_demo,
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


def sitemap(projects):
    today = datetime.date.today().isoformat()
    urls = [SITE_URL] + [SITE_URL + "projects/%s/" % p["slug"] for p in projects]
    body = "".join("  <url><loc>%s</loc><lastmod>%s</lastmod></url>\n" % (u, today) for u in urls)
    return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n%s</urlset>\n' % body


def write(path, text):
    full = os.path.join(ROOT, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def refresh_index_footer(projects):
    path = os.path.join(ROOT, "index.html")
    with open(path, "rb") as f:
        raw = f.read().decode("utf-8")
    nl = "\r\n" if "\r\n" in raw else "\n"
    a, b = "<!-- build:project-links -->", "<!-- /build:project-links -->"
    if a not in raw or b not in raw:
        sys.exit("index.html is missing the build:project-links markers")
    s, e = raw.index(a) + len(a), raw.index(b)
    new = raw[:s] + nl + "    " + project_links(projects, "") + nl + "    " + raw[e:]
    with open(path, "wb") as f:
        f.write(new.encode("utf-8"))


def main():
    global ORDERED
    site = load_site()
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
    refresh_index_footer(ORDERED)
    print("Built %d project pages, sitemap.xml and 404.html" % len(ORDERED))


ORDERED = []

if __name__ == "__main__":
    main()
