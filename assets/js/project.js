/* ==========================================================================
   FutureSkill Lab: project pages and the 404 page
   Menu, "on this page" highlighting, share and copy buttons, email link.
   No libraries. The page content itself is static HTML (tools/build_pages.py).
   ========================================================================== */
(function () {
  "use strict";
  document.documentElement.classList.remove("no-js");
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  var yearEl = $("#year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  /* ------------------------------------------------------------ folded sections: a link to something inside opens them */
  // Folded sections marked data-wide start open where there is room for them
  if (window.matchMedia("(min-width: 761px)").matches) $$("details[data-wide]").forEach(function (d) { d.open = true; });
  function unfold(id) {
    var el = /^[\w-]+$/.test(id) && document.getElementById(id), box = el && el.closest("details"), shut = false;
    for (; box; box = box.parentElement && box.parentElement.closest("details")) if (!box.open) { box.open = true; shut = true; }
    if (shut) el.scrollIntoView();
  }
  document.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest('a[href^="#"]'); if (a) unfold(a.getAttribute("href").slice(1)); });
  window.addEventListener("hashchange", function () { unfold(location.hash.slice(1)); });
  if (location.hash) unfold(location.hash.slice(1));

  /* ------------------------------------------------------------ menu */
  var header = $(".site-header"), navToggle = $("#navToggle"), navLinks = $("#navLinks");
  function setMenu(open) {
    navToggle.setAttribute("aria-expanded", String(open));
    navLinks.classList.toggle("is-open", open);
    header.classList.toggle("menu-open", open);
  }
  if (navToggle && navLinks) {
    navToggle.addEventListener("click", function () { setMenu(navToggle.getAttribute("aria-expanded") !== "true"); });
    $$("a", navLinks).forEach(function (a) { a.addEventListener("click", function () { setMenu(false); }); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && navLinks.classList.contains("is-open")) { setMenu(false); navToggle.focus(); }
    });
  }

  /* ------------------------------------------------------------ copy helpers */
  function copyText(text, btn, doneLabel) {
    var label = btn.getAttribute("data-label") || btn.textContent;
    btn.setAttribute("data-label", label);
    function done(ok) {
      btn.textContent = ok ? doneLabel : "Copy failed";
      setTimeout(function () { btn.textContent = label; }, 1800);
    }
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      done(ok);
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
    else fallback();
  }

  $$("[data-copy]").forEach(function (b) {
    b.addEventListener("click", function () { copyText(b.getAttribute("data-copy"), b, "Citation copied"); });
  });

  var share = $("#shareBtn");
  if (share) {
    share.addEventListener("click", function () {
      var canonical = $('link[rel="canonical"]');
      var url = canonical ? canonical.href : location.href;
      var title = ($("h1") || {}).textContent || document.title;
      if (navigator.share) {
        navigator.share({ title: title, url: url }).catch(function () {});
      } else {
        copyText(url, share, "Link copied");
      }
    });
  }

  /* ------------------------------------------------------------ email */
  var mail = $("#ppEmail");
  if (mail && mail.getAttribute("data-u") && mail.getAttribute("data-d")) {
    var addr = mail.getAttribute("data-u") + "@" + mail.getAttribute("data-d");
    var h1 = $("h1");
    mail.href = "mailto:" + addr + "?subject=" + encodeURIComponent("Enquiry: " + (h1 ? h1.textContent : "a project like yours"));
    mail.textContent = "Email " + addr;
  }

  /* ------------------------------------------------------------ on this page */
  var tocLinks = $$(".pp-toc a[href^='#']");
  if (tocLinks.length && "IntersectionObserver" in window) {
    var byId = {};
    tocLinks.forEach(function (a) { byId[a.getAttribute("href").slice(1)] = a; });
    var visible = {};
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { visible[en.target.id] = en.isIntersecting; });
      var first = null;
      tocLinks.forEach(function (a) { var id = a.getAttribute("href").slice(1); if (!first && visible[id]) first = id; });
      if (!first) return;
      tocLinks.forEach(function (a) {
        var on = a.getAttribute("href").slice(1) === first;
        a.classList.toggle("is-on", on);
        if (on) a.setAttribute("aria-current", "location"); else a.removeAttribute("aria-current");
      });
    }, { rootMargin: "-80px 0px -45% 0px" });
    Object.keys(byId).forEach(function (id) { var s = document.getElementById(id); if (s) obs.observe(s); });
  }
})();
