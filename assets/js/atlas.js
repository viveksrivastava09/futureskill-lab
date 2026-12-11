/* =====================================================================
   FutureSkill Lab: hero satellite scene
   - drag (or arrow keys) to compare true colour with NDVI
   - scale bar sized to the image as displayed
   - NDVI readout under the mouse, from a 40 m data layer
   Scene: Sentinel-2 L2A, 19 July 2023, tile 10UEV, 10 m pixels,
   26.44 km across. NDVI = (B8 - B4) / (B8 + B4).
   Data PNG: 40 m block means, grey value q -> NDVI = q / 240 * 2 - 1
   ===================================================================== */
(function () {
  "use strict";
  var map = document.getElementById("atlasMap");
  if (!map) return;
  var handle = document.getElementById("atlasHandle");
  var read = document.getElementById("atlasRead");
  var tc = map.querySelector(".atlas-tc");
  var bar = document.getElementById("atlasBar");
  var barLabel = document.getElementById("atlasBarLabel");
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var SCENE_M = 26440, RATIO = 2000 / 1207;
  var split = 62, anim = null, touched = false;

  function setSplit(v) {
    split = Math.max(0, Math.min(100, v));
    map.style.setProperty("--split", split + "%");
    var r = Math.round(split);
    handle.setAttribute("aria-valuenow", r);
    handle.setAttribute("aria-valuetext", "True colour on the left " + r + " percent, NDVI on the right");
  }
  function stopAnim() { touched = true; if (anim) { cancelAnimationFrame(anim); anim = null; } }

  /* ---------- geometry of the cover-fitted image */
  function fit() {
    var b = map.getBoundingClientRect();
    var pos = (getComputedStyle(tc).objectPosition || "50% 50%").split(" ");
    var px = parseFloat(pos[0]) / 100, py = parseFloat(pos[1] || pos[0]) / 100;
    if (isNaN(px)) px = .5; if (isNaN(py)) py = .5;
    var w, h;
    if (b.width / b.height > RATIO) { w = b.width; h = w / RATIO; } else { h = b.height; w = h * RATIO; }
    return { b: b, w: w, h: h, ox: (b.width - w) * px, oy: (b.height - h) * py };
  }

  /* ---------- drag anywhere on the scene, or the handle */
  var dragging = false;
  function fromEvent(e) { var b = map.getBoundingClientRect(); return (e.clientX - b.left) / b.width * 100; }
  map.addEventListener("pointerdown", function (e) {
    if (e.button !== 0) return;
    // Touch and pen start only on the handle, so a finger can still scroll the page
    if (e.pointerType !== "mouse" && !(e.target.closest && e.target.closest(".atlas-handle"))) return;
    stopAnim(); dragging = true;
    try { map.setPointerCapture(e.pointerId); } catch (err) {}
    setSplit(fromEvent(e));
    map.classList.add("is-dragging");
  });
  map.addEventListener("pointermove", function (e) {
    if (dragging) { setSplit(fromEvent(e)); }
    if (e.pointerType === "mouse") readout(e);
  });
  function endDrag() { dragging = false; map.classList.remove("is-dragging"); }
  map.addEventListener("pointerup", endDrag);
  map.addEventListener("pointercancel", endDrag);
  map.addEventListener("pointerleave", function () { if (!dragging) read.hidden = true; });

  handle.addEventListener("keydown", function (e) {
    var d = { ArrowLeft: -2, ArrowDown: -2, ArrowRight: 2, ArrowUp: 2, PageDown: -10, PageUp: 10 }[e.key];
    if (e.key === "Home") { stopAnim(); setSplit(0); e.preventDefault(); return; }
    if (e.key === "End") { stopAnim(); setSplit(100); e.preventDefault(); return; }
    if (d) { stopAnim(); setSplit(split + d); e.preventDefault(); }
  });

  /* ---------- scale bar */
  function scaleBar() {
    var f = fit(), mpp = SCENE_M / f.w, best = 1;
    [1, 2, 5, 10].forEach(function (km) { if (km * 1000 / mpp <= 170) best = km; });
    bar.style.width = Math.round(best * 1000 / mpp) + "px";
    barLabel.textContent = best + " km";
  }
  scaleBar();
  window.addEventListener("resize", scaleBar);
  if (!tc.complete) tc.addEventListener("load", scaleBar);

  /* ---------- NDVI readout (mouse only; data loads on first hover) */
  var data = null, dw = 0, dh = 0, loading = false;
  function loadData() {
    loading = true;
    var img = new Image();
    img.onload = function () {
      try {
        var c = document.createElement("canvas"); dw = c.width = img.naturalWidth; dh = c.height = img.naturalHeight;
        var x = c.getContext("2d"); x.drawImage(img, 0, 0);
        data = x.getImageData(0, 0, dw, dh).data;
      } catch (err) { data = null; }
    };
    img.src = "assets/media/fraser-ndvi-data.png";
  }
  function label(v) {
    if (v <= 0) return "Water";
    if (v < 0.2) return "Bare ground, gravel bar or built-up";
    if (v < 0.45) return "Sparse or stressed vegetation";
    if (v < 0.7) return "Moderate vegetation";
    return "Dense vegetation: forest or full crop canopy";
  }
  function readout(e) {
    if (!loading) loadData();
    if (!data || dragging) { read.hidden = true; return; }
    if (e.target.closest && e.target.closest(".atlas-handle")) { read.hidden = true; return; }
    var f = fit(), x = e.clientX - f.b.left, y = e.clientY - f.b.top;
    var fx = (x - f.ox) / f.w, fy = (y - f.oy) / f.h;
    if (fx < 0 || fx >= 1 || fy < 0 || fy >= 1) { read.hidden = true; return; }
    var q = data[(Math.floor(fy * dh) * dw + Math.floor(fx * dw)) * 4];
    var v = q / 240 * 2 - 1;
    var shown = Math.round(v * 100) / 100;   // label and sign from the rounded value: never "-0.00"
    read.firstChild.textContent = "NDVI " + (shown < 0 ? "−" : "") + Math.abs(shown).toFixed(2);
    read.lastChild.textContent = label(shown);
    read.hidden = false;
    var left = x + 16, top = y + 16;
    if (left + 250 > f.b.width) left = x - 16 - read.offsetWidth;
    if (top + 60 > f.b.height) top = y - 16 - read.offsetHeight;
    read.style.transform = "translate(" + left + "px," + top + "px)";
  }

  /* ---------- opening sweep: NDVI slides in once, then rests at 62% */
  setSplit(62);
  if (!reduce) {
    var ndvi = map.querySelector(".atlas-ndvi");
    var go = function () {
      if (touched) return;
      setSplit(100);
      var t0 = null, from = 100, to = 62, dur = 1500;
      var step = function (ts) {
        if (touched) return;
        if (t0 === null) t0 = ts;
        var p = Math.min((ts - t0) / dur, 1), e = 1 - Math.pow(1 - p, 3);
        setSplit(from + (to - from) * e);
        if (p < 1) anim = requestAnimationFrame(step); else anim = null;
      };
      setTimeout(function () { if (!touched) anim = requestAnimationFrame(step); }, 350);
    };
    if (ndvi.complete && ndvi.naturalWidth) go(); else ndvi.addEventListener("load", go);
  }
})();
