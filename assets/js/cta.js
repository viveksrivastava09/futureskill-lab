/* ==========================================================================
   FutureSkill Lab: phone action bar
   "Book a free call" and "Email" at the bottom of a phone screen. It appears once
   the visitor has scrolled past the first screen and steps aside for the contact
   section and the footer, which have the same links. Hidden on wider screens (CSS).
   ========================================================================== */
(function () {
  "use strict";
  var bar = document.getElementById("ctaBar");
  if (!bar || !("IntersectionObserver" in window)) return;
  var mail = document.getElementById("ctaMail");
  if (mail && mail.getAttribute("data-u")) mail.href = "mailto:" + mail.getAttribute("data-u") + "@" + mail.getAttribute("data-d");
  bar.hidden = false;

  var seen = [];
  function update() { bar.classList.toggle("show", !seen.length && window.scrollY > window.innerHeight * 0.7); }
  var obs = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      var k = seen.indexOf(en.target);
      if (en.isIntersecting && k === -1) seen.push(en.target);
      if (!en.isIntersecting && k !== -1) seen.splice(k, 1);
    });
    update();
  });
  Array.prototype.forEach.call(document.querySelectorAll("#contact, .pp-contact, .site-footer"), function (el) { obs.observe(el); });
  window.addEventListener("scroll", update, { passive: true });
  update();
})();
