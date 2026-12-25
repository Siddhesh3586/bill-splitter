/* UNIQUE ANIMATION: Restaurant Receipt — each slip unrolls out of the
   thermal printer: scaleY from the top tear line with a stepped printer
   feed and a slight rotation settle, like paper curling flat on the table.
   Safe: no-op without GSAP / reduced-motion, never hides content in CSS,
   transform/opacity only, idempotent. */
(function () {
  "use strict";
  if (typeof window === "undefined") return;
  if (window.__uniqueAnimDone) return;
  window.__uniqueAnimDone = true;

  var gsap = window.gsap;
  if (!gsap) return; // CDN failed: page stays exactly as it was.
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var hasST = typeof window.ScrollTrigger !== "undefined";
  if (hasST) gsap.registerPlugin(window.ScrollTrigger);

  /* Printer-feed personality: stepped ease, unroll from the top edge,
     tiny rotation that settles flat. No bounce, no slide, no fade-up. */
  var CFG = { dur: 0.65, stagger: 0.09, ease: "steps(20)" };
  var FROM = { scaleY: 0.86, y: -14, rotation: -0.7, autoAlpha: 0, transformOrigin: "50% 0%" };
  var TO = {
    scaleY: 1, y: 0, rotation: 0, autoAlpha: 1,
    duration: CFG.dur, stagger: CFG.stagger, ease: CFG.ease,
    clearProps: "transform,opacity,visibility"
  };

  function visible(el) {
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  function unroll(els, delay) {
    var to = {};
    for (var k in TO) to[k] = TO[k];
    to.delay = delay || 0;
    gsap.fromTo(els, FROM, to);
  }

  function run() {
    /* Header strip feeds down like the top of the check. */
    var header = document.querySelector(".topbar");
    if (header && visible(header)) {
      gsap.from(header, {
        y: -16, autoAlpha: 0, duration: 0.45, ease: "steps(12)",
        clearProps: "transform,opacity,visibility"
      });
    }

    /* The guest check unrolls first, then its lines print in order. */
    var hero = document.querySelector(".hero");
    if (hero && visible(hero)) {
      unroll([hero], 0.05);
      var bits = [].slice.call(
        hero.querySelectorAll(".kicker, h1, .sub, .presets")
      ).filter(visible);
      if (bits.length) {
        gsap.from(bits, {
          y: -9, autoAlpha: 0, duration: 0.4, stagger: 0.11,
          ease: "steps(8)", delay: 0.3,
          clearProps: "transform,opacity,visibility"
        });
      }
    }

    /* Tickets, slips and how-it-works receipts unroll as they enter view. */
    var slips = [].slice.call(
      document.querySelectorAll(".stat, .card, .how-grid > div, footer")
    ).filter(function (el) {
      return visible(el) && !el.closest("[hidden], .modal, dialog");
    });
    if (hasST && slips.length) {
      gsap.set(slips, FROM);
      window.ScrollTrigger.batch(slips, {
        start: "top 94%",
        once: true,
        onEnter: function (batch) {
          var to = {};
          for (var k in TO) to[k] = TO[k];
          to.overwrite = true;
          gsap.to(batch, to);
        }
      });
      /* Safety net: nothing may stay invisible. */
      setTimeout(function () {
        slips.forEach(function (el) {
          if (gsap.getProperty(el, "opacity") === 0) {
            gsap.set(el, { clearProps: "transform,opacity,visibility" });
          }
        });
      }, 3500);
    } else if (slips.length) {
      unroll(slips, 0.25);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run);
  } else {
    run();
  }
})();
