/* Velvet Curb Valet: scroll-scrubbed film + interactive chapters.
   Requires GSAP, ScrollTrigger and Lenis (loaded in index.html). */

(function () {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isMobile = window.matchMedia("(max-width: 768px)").matches;

  const video = document.getElementById("film");
  const scrub = document.getElementById("scrub");
  const bar = document.getElementById("progress-bar");
  const chapters = Array.from(document.querySelectorAll(".chapter"));
  const dots = Array.from(document.querySelectorAll(".dots span"));

  gsap.registerPlugin(ScrollTrigger);

  /* ---------- Smooth scroll ---------- */
  if (!reduceMotion && window.Lenis) {
    const lenis = new Lenis({ lerp: 0.09, smoothWheel: true });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  /* ---------- Desktop gets the horizontal video; mobile gets the cropped one ---------- */
  const wanted = isMobile ? "mobile.mp4" : "desktop.mp4";
  const source = video.querySelector("source");
  if (source.getAttribute("src") !== wanted) {
    source.setAttribute("src", wanted);
    video.load();
  }

  /* ---------- Scroll-scrubbed video, forward and backward ---------- */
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

        let activeIndex = -1;
        chapters.forEach((ch, i) => {
          const start = parseFloat(ch.dataset.start);
          const end = parseFloat(ch.dataset.end);
          const active = p >= start && (p < end || (end >= 1 && p <= 1));
          if (active) activeIndex = i;
          if (active && !ch.classList.contains("is-active")) {
            ch.classList.add("is-active");
            onChapterEnter(ch);
          } else if (!active && ch.classList.contains("is-active")) {
            ch.classList.remove("is-active");
          }
        });
        dots.forEach((d, i) => d.classList.toggle("on", i === activeIndex));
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
        duration: reduceMotion ? 0 : 1.4,
        ease: "power3.out",
        onUpdate() {
          el.textContent = Math.round(obj.v).toLocaleString();
        },
      });
    });
  }

  /* ---------- Chapter 1: handoff reveal ---------- */
  const pingBtn = document.querySelector("[data-ping]");
  const pingOut = document.querySelector(".ping-out");
  if (pingBtn) {
    pingBtn.addEventListener("click", () => {
      pingOut.hidden = false;
      gsap.fromTo(pingOut, { opacity: 0 }, { opacity: 1, duration: 0.4 });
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
      ticket.style.setProperty("--peel", (-value / 100) * width() * 0.3 + "px");
      ticket.style.setProperty("--peel-w", value + "%");
      ticket.setAttribute("aria-valuenow", Math.round(value));
    };

    const settle = () => {
      const target = value > 60 ? 100 : 0;
      const obj = { v: value };
      gsap.to(obj, {
        v: target,
        duration: reduceMotion ? 0 : 0.4,
        ease: "power3.out",
        onUpdate() { render(obj.v); },
      });
    };

    ticket.addEventListener("pointerdown", (e) => {
      dragging = true;
      startX = e.clientX - (value / 100) * width();
      ticket.setPointerCapture(e.pointerId);
    });
    ticket.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      render(((e.clientX - startX) / width()) * 100);
    });
    ticket.addEventListener("pointerup", () => { dragging = false; settle(); });
    ticket.addEventListener("pointercancel", () => { dragging = false; settle(); });
    ticket.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") render(value + 10);
      if (e.key === "ArrowLeft") render(value - 10);
    });
    render(0);
  }

  /* ---------- Chapter 3: before / after ---------- */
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

  /* ---------- Chapter 5: gentle tilt on packages ---------- */
  document.querySelectorAll("[data-tilt]").forEach((card) => {
    const reset = () => { card.style.transform = ""; };
    card.addEventListener("pointermove", (e) => {
      if (reduceMotion) return;
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = `rotateX(${(-y * 8).toFixed(2)}deg) rotateY(${(x * 10).toFixed(2)}deg)`;
    });
    card.addEventListener("pointerleave", reset);
    card.addEventListener("pointerup", reset);
  });

  /* ---------- Chapter 6: booking form ---------- */
  const openBtn = document.getElementById("book-open");
  const form = document.getElementById("book-form");
  if (openBtn && form) {
    openBtn.addEventListener("click", () => {
      openBtn.hidden = true;
      form.hidden = false;
      form.querySelector("input").focus();
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      form.querySelectorAll("label, select, button").forEach((el) => (el.hidden = true));
      form.querySelector(".book-done").hidden = false;
    });
  }
})();
