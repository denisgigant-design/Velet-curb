/* Velvet Curb Valet: scroll-scrubbed film, station rail and interactive sections.
   Requires GSAP, ScrollTrigger and Lenis (loaded in index.html). */

(function () {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isMobile = window.matchMedia("(max-width: 768px)").matches;

  const video = document.getElementById("film");
  const scrub = document.getElementById("scrub");
  const bar = document.getElementById("progress-bar");
  const where = document.querySelector(".where");
  const titles = Array.from(document.querySelectorAll(".title"));
  const railLinks = Array.from(document.querySelectorAll(".rail a"));
  const stationNames = ["Arrival", "Inspection", "Service", "Booking"];

  gsap.registerPlugin(ScrollTrigger);

  /* Smooth scroll, with anchors handled through Lenis */
  let lenis = null;
  if (!reduceMotion && window.Lenis) {
    lenis = new Lenis({ lerp: 0.09, smoothWheel: true });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener("click", (e) => {
      const id = a.getAttribute("href");
      const target = id === "#" ? document.body : document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      if (lenis) lenis.scrollTo(target, { offset: 0, duration: 1.2 });
      else target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
    });
  });

  /* Desktop gets the horizontal video; mobile gets the cropped one */
  const wanted = isMobile ? "mobile.mp4" : "desktop.mp4";
  const source = video.querySelector("source");
  if (source.getAttribute("src") !== wanted) {
    source.setAttribute("src", wanted);
    video.load();
  }

  /* Scroll-scrubbed video, forward and backward */
  function setupScrub() {
    const duration = video.duration;
    if (!duration || !isFinite(duration)) return;

    gsap.to(video, {
      currentTime: duration,
      ease: "none",
      scrollTrigger: {
        trigger: scrub,
        start: "top top",
        end: "bottom bottom",
        scrub: reduceMotion ? true : 0.6,
      },
    });

    ScrollTrigger.create({
      trigger: scrub,
      start: "top top",
      end: "bottom bottom",
      onUpdate(self) {
        const p = self.progress;
        bar.style.width = (p * 100).toFixed(2) + "%";

        titles.forEach((t) => {
          const start = parseFloat(t.dataset.start);
          const end = parseFloat(t.dataset.end);
          const on = p >= start && (p < end || (end >= 1 && p <= 1));
          t.classList.toggle("is-active", on);
        });

        const station = Math.min(3, Math.floor(p * 4));
        railLinks.forEach((a, i) => a.classList.toggle("on", i === station));
        if (where) where.textContent = "Where we are: " + stationNames[station];
      },
    });
  }

  if (video.readyState >= 1) setupScrub();
  else video.addEventListener("loadedmetadata", setupScrub, { once: true });

  /* Station 1: ticket stub, drag to tear */
  const stub = document.getElementById("stub");
  const ticket = document.getElementById("ticket");
  if (stub && ticket) {
    let dragging = false;
    let startX = 0;
    let offset = 0;
    let torn = false;

    const maxDrag = () => ticket.clientWidth - stub.offsetWidth - 8;

    const set = (px) => {
      offset = Math.max(0, Math.min(maxDrag(), px));
      stub.style.setProperty("--tear", offset + "px");
      stub.setAttribute("aria-valuenow", Math.round((offset / maxDrag()) * 100));
    };

    const tear = () => {
      torn = true;
      stub.classList.add("torn");
      stub.setAttribute("aria-label", "Ticket torn. Keys secured, bay 3, ready in 12 minutes.");
      const hint = ticket.parentElement.querySelector(".hint");
      if (hint) hint.textContent = "Torn. Keep this stub. Ready in 12 minutes.";
    };

    const release = () => {
      if (!dragging) return;
      dragging = false;
      stub.classList.remove("is-dragging");
      if (offset >= maxDrag() * 0.6) tear();
      else set(0);
    };

    stub.addEventListener("pointerdown", (e) => {
      if (torn) return;
      dragging = true;
      startX = e.clientX - offset;
      stub.classList.add("is-dragging");
      stub.setPointerCapture(e.pointerId);
    });
    stub.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      set(e.clientX - startX);
    });
    stub.addEventListener("pointerup", release);
    stub.addEventListener("pointercancel", release);
    stub.addEventListener("keydown", (e) => {
      if (torn) return;
      if (e.key === "ArrowRight") set(offset + 20);
      if (e.key === "ArrowLeft") set(offset - 20);
      if (e.key === "Enter" || e.key === " ") tear();
      if (offset >= maxDrag() * 0.6) tear();
    });
    set(0);
  }

  /* Station 2: before and after slider */
  const compare = document.getElementById("compare");
  const handle = document.getElementById("compare-handle");
  if (compare && handle) {
    let split = 50;
    let dragging = false;

    const apply = (v) => {
      split = Math.max(0, Math.min(100, v));
      compare.style.setProperty("--split", split + "%");
      handle.setAttribute("aria-valuenow", Math.round(split));
    };
    const fromX = (clientX) => {
      const r = compare.getBoundingClientRect();
      apply(((clientX - r.left) / r.width) * 100);
    };

    compare.addEventListener("pointerdown", (e) => {
      dragging = true;
      compare.setPointerCapture(e.pointerId);
      fromX(e.clientX);
    });
    compare.addEventListener("pointermove", (e) => { if (dragging) fromX(e.clientX); });
    compare.addEventListener("pointerup", () => { dragging = false; });
    compare.addEventListener("pointercancel", () => { dragging = false; });

    handle.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") apply(split + 4);
      if (e.key === "ArrowLeft") apply(split - 4);
    });
    apply(50);
  }

  /* Station 3: counters count up once, when the section comes into view */
  const stats = document.querySelector(".stats");
  if (stats) {
    const run = () => {
      stats.querySelectorAll(".num").forEach((el) => {
        const to = parseFloat(el.dataset.to);
        const obj = { v: 0 };
        gsap.to(obj, {
          v: to,
          duration: reduceMotion ? 0 : 1.8,
          ease: "power3.out",
          onUpdate() { el.textContent = Math.round(obj.v).toLocaleString(); },
        });
      });
    };
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((entries) => {
        if (entries.some((en) => en.isIntersecting)) {
          run();
          io.disconnect();
        }
      }, { threshold: 0.4 });
      io.observe(stats);
    } else {
      run();
    }
  }

  /* Station 4: package picker and reserve */
  const packages = Array.from(document.querySelectorAll(".pkg"));
  const chosen = document.getElementById("chosen");
  const reserveBtn = document.getElementById("reserve-open");
  const form = document.getElementById("book-form");

  packages.forEach((btn) => {
    btn.addEventListener("click", () => {
      packages.forEach((b) => b.setAttribute("aria-pressed", "false"));
      btn.setAttribute("aria-pressed", "true");
      if (chosen) chosen.textContent = btn.dataset.pkg;
    });
  });

  if (reserveBtn && form) {
    reserveBtn.addEventListener("click", () => {
      form.hidden = false;
      form.querySelector("input").focus();
      reserveBtn.setAttribute("aria-expanded", "true");
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      form.querySelectorAll("label, button").forEach((el) => (el.hidden = true));
      form.querySelector(".book-done").hidden = false;
    });
  }
})();
