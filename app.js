/* Velvet Curb Valet: scroll-scrubbed film + interactive chapters.
   Requires GSAP + ScrollTrigger + Lenis (loaded in index.html). */

(function () {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isMobile = window.matchMedia("(max-width: 768px)").matches;

  const video = document.getElementById("film");
  const scrub = document.getElementById("scrub");
  const hud = document.querySelector(".hud");
  const bar = document.getElementById("progress-bar");
  const chapters = Array.from(document.querySelectorAll(".chapter"));

  gsap.registerPlugin(ScrollTrigger);

  /* ---------- Smooth scroll ---------- */
  if (!reduceMotion && window.Lenis) {
    const lenis = new Lenis({ lerp: 0.09, smoothWheel: true });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  /* ---------- Right video for the screen ---------- */
  const wanted = isMobile ? "mobile.mp4" : "desktop.mp4";
  const source = video.querySelector("source");
  if (source.getAttribute("src") !== wanted) {
    source.setAttribute("src", wanted);
    video.load();
  }

  /* ---------- Scroll-scrubbed video (forward and backward) ---------- */
  function setupScrub() {
    const duration = video.duration;
    if (!duration || !isFinite(duration)) return;

    // Scroll progress drives the video time directly, smoothed by scrub lag.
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

    // Chapter timing, HUD and progress bar all key off the same progress.
    ScrollTrigger.create({
      trigger: scrub,
      start: "top top",
      end: "bottom bottom",
      onUpdate(self) {
        const p = self.progress;
        bar.style.width = (p * 100).toFixed(2) + "%";
        hud.classList.toggle("is-on", p > 0.02 && p < 0.98);

        chapters.forEach((ch) => {
          const start = parseFloat(ch.dataset.start);
          const end = parseFloat(ch.dataset.end);
          const active = p >= start && (p < end || (end >= 1 && p <= 1));
          if (active && !ch.classList.contains("is-active")) {
            ch.classList.add("is-active");
            onChapterEnter(ch);
          } else if (!active && ch.classList.contains("is-active")) {
            ch.classList.remove("is-active");
          }
        });
      },
    });
  }

  if (video.readyState >= 1) setupScrub();
  else video.addEventListener("loadedmetadata", setupScrub, { once: true });

  /* ---------- Chapter entrances ---------- */
  function onChapterEnter(ch) {
    if (ch.classList.contains("ch-service")) animateCounters(ch);
  }

  function animateCounters(ch) {
    ch.querySelectorAll(".num").forEach((el) => {
      const to = parseFloat(el.dataset.to);
      const obj = { v: 0 };
      gsap.to(obj, {
        v: to,
        duration: reduceMotion ? 0 : 1.6,
        ease: "power3.out",
        onUpdate() {
          el.textContent = Math.round(obj.v).toLocaleString();
        },
      });
    });
  }

  /* ---------- Chapter 1: handoff ping ---------- */
  const pingBtn = document.querySelector("[data-ping]");
  const pingOut = document.querySelector(".ping-out");
  if (pingBtn) {
    pingBtn.addEventListener("click", () => {
      pingOut.hidden = false;
      gsap.fromTo(pingOut, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.5 });
    });
  }

  /* ---------- Chapter 2: draggable ticket ---------- */
  const ticket = document.getElementById("ticket");
  if (ticket) {
    let dragging = false;
    let startX = 0;
    let value = 0;
    const width = () => ticket.clientWidth;

    const render = (v) => {
      value = Math.max(0, Math.min(100, v));
      ticket.style.setProperty("--peel", (-value / 100) * width() * 0.35 + "px");
      ticket.style.setProperty("--peel-w", value + "%");
      ticket.setAttribute("aria-valuenow", Math.round(value));
    };

    const settle = () => {
      const target = value > 60 ? 100 : 0;
      gsap.to({ v: value }, {
        v: target,
        duration: reduceMotion ? 0 : 0.45,
        ease: "power3.out",
        onUpdate() { render(this.targets()[0].v); },
      });
    };

    ticket.addEventListener("pointerdown", (e) => {
      dragging = true;
      startX = e.clientX;
      ticket.setPointerCapture(e.pointerId);
    });
    ticket.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      render((dx / width()) * 140);
    });
    ticket.addEventListener("pointerup", () => { dragging = false; settle(); });
    ticket.addEventListener("pointercancel", () => { dragging = false; settle(); });
    ticket.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") { render(value + 10); }
      if (e.key === "ArrowLeft") { render(value - 10); }
    });
    render(0);
  }

  /* ---------- Chapter 3: before / after slider ---------- */
  const compare = document.getElementById("compare");
  const handle = document.getElementById("compare-handle");
  if (compare && handle) {
    let split = 50;
    const apply = (v) => {
      split = Math.max(0, Math.min(100, v));
      compare.style.setProperty("--split", split + "%");
      handle.setAttribute("aria-valuenow", Math.round(split));
    };
    const fromX = (clientX) => {
      const r = compare.getBoundingClientRect();
      apply(((clientX - r.left) / r.width) * 100);
    };
    let active = false;
    compare.addEventListener("pointerdown", (e) => {
      active = true;
      compare.setPointerCapture(e.pointerId);
      fromX(e.clientX);
    });
    compare.addEventListener("pointermove", (e) => { if (active) fromX(e.clientX); });
    compare.addEventListener("pointerup", () => { active = false; });
    compare.addEventListener("pointercancel", () => { active = false; });
    handle.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") apply(split + 5);
      if (e.key === "ArrowLeft") apply(split - 5);
    });
    apply(50);
  }

  /* ---------- Chapter 5: tilt cards ---------- */
  document.querySelectorAll("[data-tilt]").forEach((card) => {
    const reset = () => { card.style.transform = ""; };
    card.addEventListener("pointermove", (e) => {
      if (reduceMotion) return;
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = `rotateX(${(-y * 10).toFixed(2)}deg) rotateY(${(x * 12).toFixed(2)}deg) translateZ(0)`;
    });
    card.addEventListener("pointerleave", reset);
    card.addEventListener("pointerup", reset);
  });

  /* ---------- Chapter 6: magnetic button + morphing form ---------- */
  const openBtn = document.getElementById("book-open");
  const form = document.getElementById("book-form");
  if (openBtn && form) {
    if (!reduceMotion) {
      openBtn.addEventListener("pointermove", (e) => {
        const r = openBtn.getBoundingClientRect();
        const x = (e.clientX - (r.left + r.width / 2)) * 0.25;
        const y = (e.clientY - (r.top + r.height / 2)) * 0.25;
        openBtn.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      });
      openBtn.addEventListener("pointerleave", () => { openBtn.style.transform = ""; });
    }

    openBtn.addEventListener("click", () => {
      openBtn.hidden = true;
      form.hidden = false;
      if (!reduceMotion) {
        gsap.fromTo(form, { opacity: 0, scale: 0.94, y: 10 }, { opacity: 1, scale: 1, y: 0, duration: 0.5, ease: "power3.out" });
      }
      form.querySelector("input").focus();
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      form.querySelectorAll("label, select, button").forEach((el) => (el.hidden = true));
      form.querySelector(".book-done").hidden = false;
    });
  }
})();
