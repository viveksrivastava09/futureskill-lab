/* ==========================================================================
   FutureSkill Lab: project cover art
   A small illustration per project, drawn in the site's palette. These are
   illustrations, not project outputs, and every cover says so.
   Used by main.js (homepage cards) and project.js (project pages).
   ========================================================================== */
(function () {
  "use strict";
  var C = { mint: "#2f6b4f", sky: "#2f6f93", amber: "#a85a12", line: "rgba(29,38,34,.2)", dim: "rgba(29,38,34,.09)" };
  function rng(seedStr) {
    var s = 0;
    for (var i = 0; i < seedStr.length; i++) s = (s * 31 + seedStr.charCodeAt(i)) >>> 0;
    return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function f1(n) { return Math.round(n * 10) / 10; }
  function blob(cx, cy, r, wob, R, pts) {
    pts = pts || 9;
    var p = [];
    for (var i = 0; i < pts; i++) { var a = i / pts * Math.PI * 2, rr = r * (1 - wob / 2 + wob * R()); p.push([cx + Math.cos(a) * rr * 1.6, cy + Math.sin(a) * rr]); }
    var d = "";
    for (var j = 0; j < pts; j++) {
      var a0 = p[j], a1 = p[(j + 1) % pts], m = [(a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2];
      d += (j ? " Q" : "M" + f1((p[pts - 1][0] + a0[0]) / 2) + " " + f1((p[pts - 1][1] + a0[1]) / 2) + " Q") + f1(a0[0]) + " " + f1(a0[1]) + " " + f1(m[0]) + " " + f1(m[1]);
    }
    return d + "Z";
  }
  function contours(R, n) {
    var s = "";
    for (var i = 0; i < n; i++) {
      var y = 20 + i * (100 / n) + R() * 10, d = "M-10 " + f1(y);
      for (var x = 0; x <= 340; x += 40) d += " Q" + f1(x + 20) + " " + f1(y + (R() - .5) * 26) + " " + f1(x + 40) + " " + f1(y + (R() - .5) * 10);
      s += '<path d="' + d + '" fill="none" stroke="' + C.dim + '" stroke-width="1"/>';
    }
    return s;
  }
  var art = {
    iris: function (R) { // hexagon risk map
      var s = "", r = 11, w = r * Math.sqrt(3);
      for (var row = 0; row < 8; row++) for (var col = 0; col < 18; col++) {
        var x = 18 + col * w + (row % 2 ? w / 2 : 0), y = 10 + row * r * 1.5;
        var v = Math.max(0, Math.min(1, (x / 320) * .9 + (R() - .5) * .7));
        var hex = "";
        for (var k = 0; k < 6; k++) { var a = Math.PI / 180 * (60 * k - 30); hex += (k ? "L" : "M") + f1(x + r * .92 * Math.cos(a)) + " " + f1(y + r * .92 * Math.sin(a)); }
        s += '<path d="' + hex + 'Z" fill="' + (v > .66 ? C.amber : C.mint) + '" fill-opacity="' + f1(.12 + v * .55) + '"/>';
      }
      return s;
    },
    sof: function (R) { // five-step data architecture
      var s = contours(R, 4), x0 = 22, bw = 46, gap = 14;
      for (var i = 0; i < 5; i++) {
        var x = x0 + i * (bw + gap);
        s += '<rect x="' + x + '" y="44" width="' + bw + '" height="40" rx="8" fill="rgba(47,107,79,' + (.06 + i * .04) + ')" stroke="' + (i === 4 ? C.amber : C.mint) + '" stroke-opacity=".7"/>';
        s += '<path d="M' + (x + 10) + ' 58h' + (bw - 20) + 'M' + (x + 10) + ' 66h' + (bw - 26) + 'M' + (x + 10) + ' 74h' + (bw - 32) + '" stroke="' + C.line + '" stroke-width="3" stroke-linecap="round"/>';
        if (i < 4) s += '<path d="M' + (x + bw + 3) + ' 64h' + (gap - 6) + '" stroke="' + C.mint + '" stroke-width="1.5" marker-end="url(#ah)"/>';
      }
      return '<defs><marker id="ah" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L6 3L0 6z" fill="' + C.mint + '"/></marker></defs>' + s;
    },
    mpbecon: function (R) { // pine stands, some attacked and some treated, beside a cost and benefit pair of bars
      var s = contours(R, 3);
      for (var row = 0; row < 5; row++) for (var col = 0; col < 9; col++) {
        var x = 26 + col * 20 + (row % 2 ? 10 : 0), y = 24 + row * 20, v = R();
        var hit = v < .2, treated = !hit && v < .3;
        s += '<circle cx="' + x + '" cy="' + y + '" r="7" fill="' + (hit ? C.amber : C.mint) + '" fill-opacity="' + f1(hit ? .75 : .18 + R() * .22) + '"/>';
        if (treated) s += '<circle cx="' + x + '" cy="' + y + '" r="9.5" fill="none" stroke="' + C.sky + '" stroke-width="1.5" stroke-opacity=".8"/>';
      }
      s += '<path d="M226 110h84" stroke="' + C.line + '"/>';
      s += '<rect x="238" y="58" width="24" height="52" rx="4" fill="' + C.amber + '" fill-opacity=".75"/>';
      s += '<rect x="272" y="30" width="24" height="80" rx="4" fill="' + C.mint + '" fill-opacity=".55"/>';
      return s;
    },
    watershed: function (R) { // canopy change grid with a river and reservoir
      var s = "";
      for (var y = 0; y < 128; y += 12) for (var x = 0; x < 320; x += 12) {
        var loss = R() < .1;
        s += '<rect x="' + (x + 1) + '" y="' + (y + 1) + '" width="10" height="10" rx="2" fill="' + (loss ? C.amber : C.mint) + '" fill-opacity="' + f1(loss ? .55 : .1 + R() * .3) + '"/>';
      }
      s += '<path d="M-5 96 Q60 70 110 80 T210 58 T330 40" fill="none" stroke="' + C.sky + '" stroke-width="4" stroke-linecap="round" stroke-opacity=".85"/>';
      s += '<ellipse cx="236" cy="56" rx="26" ry="11" fill="' + C.sky + '" fill-opacity=".55"/>';
      return s;
    },
    holobiont: function (R) { // beetle range and fungal range overlapping
      return contours(R, 5) +
        '<path d="' + blob(130, 64, 34, .5, R) + '" fill="' + C.mint + '" fill-opacity=".22" stroke="' + C.mint + '" stroke-opacity=".8"/>' +
        '<path d="' + blob(190, 62, 30, .5, R) + '" fill="' + C.sky + '" fill-opacity=".2" stroke="' + C.sky + '" stroke-opacity=".8"/>';
    },
    bbhub: function (R) { // a portal: map panel and dashboard
      var s = '<rect x="16" y="12" width="288" height="104" rx="8" fill="#ffffff" stroke="' + C.line + '"/>' +
        '<path d="M16 26h288" stroke="' + C.line + '"/><circle cx="26" cy="19" r="2.5" fill="' + C.line + '"/><circle cx="35" cy="19" r="2.5" fill="' + C.line + '"/>' +
        '<rect x="24" y="34" width="176" height="74" rx="5" fill="rgba(47,107,79,.06)"/>';
      for (var i = 0; i < 6; i++) s += '<path d="' + blob(40 + R() * 140, 48 + R() * 46, 5 + R() * 9, .6, R, 7) + '" fill="' + C.amber + '" fill-opacity="' + f1(.3 + R() * .45) + '"/>';
      for (var b = 0; b < 4; b++) { var bw = 28 + R() * 62; s += '<rect x="210" y="' + (38 + b * 17) + '" width="' + f1(bw) + '" height="9" rx="3" fill="' + C.mint + '" fill-opacity=".6"/>'; }
      return s;
    },
    forecast: function (R) { // satellite time series with a drop
      var s = '<path d="M20 108h290" stroke="' + C.line + '"/><path d="M178 16v92" stroke="' + C.amber + '" stroke-dasharray="4 4"/>';
      for (var k = 0; k < 5; k++) {
        var d = "", base = 40 + k * 3;
        for (var x = 20; x <= 310; x += 10) { var y = x < 178 ? base + (R() - .5) * 8 : base + 42 - Math.min(30, (x - 178) * .18) + (R() - .5) * 8; d += (x === 20 ? "M" : "L") + x + " " + f1(y); }
        s += '<path d="' + d + '" fill="none" stroke="' + (k === 0 ? "#1d2622" : C.sky) + '" stroke-opacity="' + (k === 0 ? .9 : .45) + '" stroke-width="' + (k === 0 ? 2 : 1.2) + '"/>';
      }
      return s;
    },
    cost: function (R) { // bar chart of pest costs
      var s = '<path d="M20 110h290" stroke="' + C.line + '"/>', n = 11;
      for (var i = 0; i < n; i++) {
        var hgt = 16 + (n - i) * 7 + R() * 10, x = 26 + i * 26;
        s += '<rect x="' + x + '" y="' + f1(110 - hgt) + '" width="17" height="' + f1(hgt) + '" rx="3" fill="' + (i < 2 ? C.amber : C.mint) + '" fill-opacity="' + (i < 2 ? .85 : .45) + '"/>';
      }
      return s;
    },
    cropsdm: function (R) { // range expanding across a region
      var s = contours(R, 4);
      for (var k = 4; k >= 1; k--) s += '<path d="' + blob(90, 70, 10 + k * 13, .25, R) + '" fill="none" stroke="' + (k === 4 ? C.amber : C.mint) + '" stroke-opacity="' + f1(.25 + (4 - k) * .2) + '" stroke-dasharray="' + (k === 4 ? "5 4" : "0") + '"/>';
      for (var i = 0; i < 26; i++) s += '<circle cx="' + f1(40 + R() * 150) + '" cy="' + f1(30 + R() * 80) + '" r="2" fill="#1d2622" fill-opacity=".55"/>';
      return s;
    },
    dodm: function (R) { // outbreak footprints shifting year by year
      var s = contours(R, 4);
      for (var y = 0; y < 6; y++) s += '<path d="' + blob(70 + y * 36, 66 + (R() - .5) * 20, 14 + R() * 8, .55, R) + '" fill="' + C.amber + '" fill-opacity="' + f1(.1 + y * .12) + '" stroke="' + C.amber + '" stroke-opacity="' + f1(.2 + y * .13) + '"/>';
      return s;
    },
    oldgrowth: function (R) { // a mesh of reconciled polygons
      var pts = [], cols = 12, rows = 6, s = "";
      for (var r = 0; r <= rows; r++) for (var c = 0; c <= cols; c++) pts.push([c * 28 - 8 + (R() - .5) * 16, r * 22 - 2 + (R() - .5) * 12]);
      for (var r2 = 0; r2 < rows; r2++) for (var c2 = 0; c2 < cols; c2++) {
        var a = pts[r2 * (cols + 1) + c2], b = pts[r2 * (cols + 1) + c2 + 1], d = pts[(r2 + 1) * (cols + 1) + c2 + 1], e = pts[(r2 + 1) * (cols + 1) + c2];
        var on = R() < .28;
        s += '<path d="M' + f1(a[0]) + " " + f1(a[1]) + "L" + f1(b[0]) + " " + f1(b[1]) + "L" + f1(d[0]) + " " + f1(d[1]) + "L" + f1(e[0]) + " " + f1(e[1]) + 'Z" fill="' + (on ? C.mint : "none") + '" fill-opacity="' + (on ? f1(.2 + R() * .35) : 0) + '" stroke="' + C.line + '"/>';
      }
      return s;
    },
    biosafe: function (R) { // a globe with invasion risk points
      var s = '<ellipse cx="160" cy="64" rx="120" ry="52" fill="rgba(47,111,147,.06)" stroke="' + C.line + '"/>';
      for (var i = 1; i < 4; i++) s += '<ellipse cx="160" cy="64" rx="' + (120 - i * 30) + '" ry="52" fill="none" stroke="' + C.line + '"/>';
      for (var j = -2; j <= 2; j++) s += '<path d="M' + f1(160 - 120 * Math.sqrt(1 - Math.pow(j * 20 / 52, 2))) + " " + (64 + j * 20) + "H" + f1(160 + 120 * Math.sqrt(1 - Math.pow(j * 20 / 52, 2))) + '" stroke="' + C.line + '"/>';
      for (var k = 0; k < 30; k++) {
        var a = R() * Math.PI * 2, rr = Math.sqrt(R()) * .9;
        s += '<circle cx="' + f1(160 + Math.cos(a) * 120 * rr) + '" cy="' + f1(64 + Math.sin(a) * 52 * rr) + '" r="' + f1(1.5 + R() * 2.5) + '" fill="' + (R() < .3 ? C.amber : C.mint) + '" fill-opacity=".8"/>';
      }
      return s;
    }
  };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  // The SVG drawing for a project id, or "" if there is none.
  function svg(id) {
    var draw = art[id];
    if (!draw) return "";
    return '<svg viewBox="0 0 320 128" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">' + draw(rng(id)) + "</svg>";
  }
  // Illustrative photos (Wikimedia Commons, free licences). They show the kind of
  // place or pest a project deals with, never the project's own site or data.
  // Files: assets/media/cine/covers/<id>-800.jpg and -1600.jpg.
  var C = "https://commons.wikimedia.org/wiki/File:";
  var L = {
    by2: ["https://creativecommons.org/licenses/by/2.0/", "CC BY 2.0"],
    by4: ["https://creativecommons.org/licenses/by/4.0/", "CC BY 4.0"],
    bysa2: ["https://creativecommons.org/licenses/by-sa/2.0/", "CC BY-SA 2.0"],
    bysa4: ["https://creativecommons.org/licenses/by-sa/4.0/", "CC BY-SA 4.0"],
    cc0: [null, "CC0"], pd: [null, "public domain"]
  };
  var photos = {
    iris: ["Red-legged grasshopper on a crop plant", "USDA", C + "Grasshoppers_and_Mormon_Crickets_in_Western_States_(20120106-OC-AMW-0710).jpg", "pd"],
    sof: ["Morning cloud over a forested valley, North Vancouver, BC", "David Zhang", C + "Morning_Clouds_Over_North_Van_Mountain_Valley_(1).jpg", "bysa2"],
    mpbecon: ["Mountain pine beetle red attack, Interior BC", "Matthew Brown, UBC Micrometeorology", C + "Mountain_Pine_Beetle_attacked_forest_(28371273132).jpg", "by2"],
    watershed: ["Shields Lake near Sooke, BC", "Jacob Aulenback", C + "Shields_Lake.jpg", "bysa4"],
    bbhub: ["Insect galleries under pine bark", "Tomchenko Olha", C + "%D0%A1%D1%82%D0%BE%D0%B2%D0%B1%D1%83%D1%80%D0%BE%D0%B2%D1%96_%D1%88%D0%BA%D1%96%D0%B4%D0%BD%D0%B8%D0%BA%D0%B8_%D1%81%D0%BE%D1%81%D0%BD%D0%B8.jpg", "by4"],
    forecast: ["Western spruce budworm defoliation, Washington, 1989", "USDA Forest Service", C + "1989._Western_spruce_budworm_defoliation._Yakima_Indian_Reservation,_Washington._(35965536130).jpg", "pd"],
    cost: ["Wheat near Saskatoon, Saskatchewan", "Ryan Hodnett", C + "Common_wheat_(Triticum_aestivum)_-_Saskatoon.jpg", "bysa4"],
    cropsdm: ["Canola field under a storm sky", "Nas2", C + "Canola_field.jpg", "cc0"],
    dodm: ["Spruce beetle tree mortality, Wallowa-Whitman National Forest, Oregon, 1989", "USDA Forest Service", C + "1989._Tree_mortality_caused_by_spruce_beetle._Wallowa-Whitman_National_Forest,_Oregon._(36225506531).jpg", "pd"],
    oldgrowth: ["Cathedral Grove, MacMillan Provincial Park, BC", "Giorgio Galeotti", C + "Cathedral_Grove_-_MacMillan_Provincial_Park,_Regional_District_of_Nanaimo,_British_Columbia,_Canada_-_July_1990_02.jpg", "bysa4"],
    biosafe: ["Asian longhorned beetle", "Pudding4brains", C + "Anoplophora_glabripennis_Enschede2008_b652.jpg", "cc0"]
  };
  // Folder of the photos, worked out from this script's own address so it
  // works from the home page, from project pages and from a local file.
  var here = document.currentScript && document.currentScript.src;
  var dir = here ? here.replace(/js\/covers\.js.*$/, "media/cine/covers/") : "assets/media/cine/covers/";

  function photoImg(id, sizes) {
    return '<img src="' + dir + id + '-800.jpg" srcset="' + dir + id + "-800.jpg 800w, " + dir + id + '-1600.jpg 1600w" sizes="' + sizes + '" alt="" loading="lazy" decoding="async">';
  }
  function credit(id) {
    var f = photos[id], lic = L[f[3]];
    return esc(f[0]) + ', <a href="' + f[2] + '" target="_blank" rel="noopener">' + esc(f[1]) + "</a>, " +
      (lic[0] ? '<a href="' + lic[0] + '" target="_blank" rel="noopener">' + lic[1] + "</a>" : lic[1]);
  }

  // A card cover. A project with an `image` field in data.js shows that picture
  // (a crop of a real study figure); otherwise the illustrative photo, then the drawing.
  function cover(p) {
    if (p.image) return '<span class="pcover" aria-hidden="true"><img src="' + esc(p.image) + '" alt="" loading="lazy"><span class="pcover-tag">Study figure</span></span>';
    if (photos[p.id]) return '<span class="pcover pcover-photo" aria-hidden="true">' + photoImg(p.id, "(max-width: 640px) 100vw, 400px") + '<span class="pcover-tag">Illustrative photo</span></span>';
    var s = svg(p.id);
    if (!s) return "";
    return '<span class="pcover" aria-hidden="true">' + s + '<span class="pcover-tag">Illustration</span></span>';
  }
  window.FSLCovers = { svg: svg, cover: cover };

  // Project pages: fill every [data-cover="id"] placeholder. The page's own
  // cover gets a credit line under it; related-project cards are links, so
  // their credits go in one line under the card grid instead.
  var slots = document.querySelectorAll("[data-cover]");
  var cardIds = [];
  for (var i = 0; i < slots.length; i++) {
    var id = slots[i].getAttribute("data-cover");
    if (photos[id]) {
      var own = slots[i].classList.contains("pp-cover");
      slots[i].classList.add(own ? "pp-cover-photo" : "pcover-photo");
      slots[i].insertAdjacentHTML("afterbegin", photoImg(id, own ? "(max-width: 900px) 100vw, 420px" : "(max-width: 640px) 100vw, 400px"));
      var tag = slots[i].querySelector(".pcover-tag");
      if (tag) tag.textContent = "Illustrative photo";
      if (own) slots[i].insertAdjacentHTML("afterend", '<p class="pp-cover-credit">Illustrative photo: ' + credit(id) + ".</p>");
      else if (cardIds.indexOf(id) === -1) cardIds.push(id);
      continue;
    }
    var s = svg(id);
    if (s) slots[i].insertAdjacentHTML("afterbegin", s);
  }
  // One credit line under the last card grid (related projects, or the full projects list)
  var grids = document.querySelectorAll(".pp-related .projects-grid, .pj-list .projects-grid");
  var grid = cardIds.length && grids.length && grids[grids.length - 1];
  if (grid) grid.insertAdjacentHTML("afterend", '<p class="pp-related-credit">Card photos are illustrative: ' + cardIds.map(credit).join("; ") + ".</p>");
})();
