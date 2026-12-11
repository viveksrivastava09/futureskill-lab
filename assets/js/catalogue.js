/* ==========================================================================
   FutureSkill Lab: open data catalogue filters
   Sector buttons and a text search. Without JavaScript every dataset shows.
   ========================================================================== */
(function () {
  "use strict";
  var buttons = Array.prototype.slice.call(document.querySelectorAll(".dc-filters button"));
  var groups = Array.prototype.slice.call(document.querySelectorAll(".dc-group"));
  var search = document.getElementById("dcSearch");
  var count = document.getElementById("dcCount");
  var empty = document.getElementById("dcEmpty");
  if (!buttons.length || !search) return;
  var total = document.querySelectorAll(".dc-item").length;
  var filter = "all";

  function apply() {
    var words = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    var shown = 0;
    groups.forEach(function (g) {
      var inGroup = filter === "all" || g.getAttribute("data-group") === filter;
      var n = 0;
      Array.prototype.forEach.call(g.querySelectorAll(".dc-item"), function (it) {
        var text = it.getAttribute("data-text");
        var ok = inGroup && words.every(function (w) { return text.indexOf(w) !== -1; });
        it.hidden = !ok;
        if (ok) n++;
      });
      g.hidden = n === 0;
      shown += n;
    });
    count.textContent = shown === total ? "Showing all " + total + " datasets" : "Showing " + shown + " of " + total + " datasets";
    empty.hidden = shown !== 0;
  }

  buttons.forEach(function (b) {
    b.addEventListener("click", function () {
      filter = b.getAttribute("data-filter");
      buttons.forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      apply();
    });
  });
  search.addEventListener("input", apply);
  function fromHash() {
    var hash = (location.hash || "").slice(1);
    var start = buttons.filter(function (b) { return b.getAttribute("data-filter") === hash; })[0];
    if (!start) return;
    search.value = "";
    start.click();
  }
  window.addEventListener("hashchange", fromHash);
  fromHash();
})();
