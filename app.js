/* Velvet Curb Valet: scroll-scrubbed film, stage titles, corner interactives and service picker.
   Requires GSAP, ScrollTrigger and Lenis (loaded in index.html). */

(function () {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isMobile = window.matchMedia("(max-width: 768px)").matches;

  const video = document.getElementById("film");
  const scrub = document.getElementById("scrub");
  const bar = document.getElementById("progress-bar");
  const titles = Array.from(document.querySelectorAll(".title"));
  const dots = Array.from(document.querySelectorAll(".rail .dot"));
  const widgets = Array.from(document.querySelectorAll(".widget"));
  const stationIds = ["s1", "s2", "s3", "s4"];

  gsap.registerPlugin(ScrollTrigger);

  /* Smooth scroll */
  let lenis = null;
  if (!reduceMotion && window.Lenis) {
    lenis = new Lenis({ lerp: 0.09, smoothWheel: true });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  function goTo(target, offset) {
    const y = typeof target === "number" ? target : target.getBoundingClientRect().top + window.scrollY;
    if (lenis) lenis.scrollTo(y + (offset || 0), { duration: 1.2 });
    else window.scrollTo({ top: y + (offset || 0), behavior: reduceMotion ? "auto" : "smooth" });
  }

  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener("click", (e) => {
      const el = document.querySelector(a.getAttribute("href"));
      if (!el) return;
      e.preventDefault();
      goTo(el);
    });
  });

  /* Desktop gets the horizontal video; mobile gets the cropped one */
  const source = video.querySelector("source");
  const wanted = isMobile ? "mobile.mp4" : "desktop.mp4";
  if (source.getAttribute("src") !== wanted) {
    source.setAttribute("src", wanted);
    video.load();
  }

  /* Scroll range helpers, for the stage toggles */
  function progressToScroll(p) {
    const top = scrub.getBoundingClientRect().top + window.scrollY;
    const range = scrub.offsetHeight - window.innerHeight;
    return top + p * range;
  }

  /* State read by the meters */
  let polish = "normal";
  let emptied = false;
  let lastP = -1;

  /* Corner meters */
  const foamFill = document.getElementById("foam-fill");
  const foamVal = document.getElementById("foam-val");
  const foamNote = document.getElementById("foam-note");
  const binFill = document.getElementById("bin-fill");
  const binVal = document.getElementById("bin-val");
  const binNote = document.getElementById("bin-note");
  const glossFill = document.getElementById("gloss-fill");

  function setMeter(fill, valEl, pct) {
    const v = Math.round(pct);
    fill.style.width = v + "%";
    if (valEl) valEl.textContent = v;
  }
  function flash(el) {
    el.classList.remove("flash");
    void el.offsetWidth;
    el.classList.add("flash");
  }
  function pulse(el) {
    el.classList.remove("pulse");
    void el.offsetWidth;
    el.classList.add("pulse");
  }

  /* Scrubbed video, forward and backward, plus stage sync */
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

        const station = Math.min(3, Math.floor(p * 4));
        const lp = Math.min(1, Math.max(0, p * 4 - station));

        titles.forEach((t) => {
          const s = parseFloat(t.dataset.start);
          const e = parseFloat(t.dataset.end);
          t.classList.toggle("is-active", p >= s && (p < e || (e >= 1 && p <= 1)));
        });
        dots.forEach((d, i) => d.classList.toggle("on", i === station));
        widgets.forEach((w) => w.classList.toggle("on", Number(w.dataset.w) === station));

        if (p !== lastP) {
          // Foam: fills through stage 2
          const foam = station > 1 ? 100 : station < 1 ? 0 : lp * 100;
          setMeter(foamFill, foamVal, foam);
          if (foamNote) foamNote.textContent = Math.round(foam) + "%";

          // Bin: fills through stage 3, unless just emptied
          if (!emptied) {
            const bin = station > 2 ? 100 : station < 2 ? 0 : lp * 100;
            setMeter(binFill, binVal, bin);
            if (binNote) binNote.textContent = Math.round(bin) + "%";
          }

          // Gloss: climbs through stage 4 to the chosen polish level
          const target = polish === "three" ? 100 : 60;
          const gloss = station < 3 ? 0 : station > 3 ? target : lp * target;
          glossFill.style.width = Math.round(gloss) + "%";
          lastP = p;
        }
      },
    });
  }

  if (video.readyState >= 1) setupScrub();
  else video.addEventListener("loadedmetadata", setupScrub, { once: true });

  /* Stage toggles */
  function stationStartScroll(i) {
    return progressToScroll(i / 4 + 0.01);
  }

  const prevBtn = document.getElementById("prev");
  const nextBtn = document.getElementById("next");
  const openBtn = document.getElementById("open-stage");

  function activeStation() {
    const top = scrub.getBoundingClientRect().top + window.scrollY;
    const range = scrub.offsetHeight - window.innerHeight;
    const p = Math.max(0, Math.min(1, (window.scrollY - top) / Math.max(1, range)));
    return Math.min(3, Math.floor(p * 4));
  }

  if (prevBtn) prevBtn.addEventListener("click", () => {
    pulse(prevBtn);
    goTo(stationStartScroll(Math.max(0, activeStation() - 1)));
  });
  if (nextBtn) nextBtn.addEventListener("click", () => {
    pulse(nextBtn);
    goTo(stationStartScroll(Math.min(3, activeStation() + 1)));
  });
  if (openBtn) openBtn.addEventListener("click", () => {
    pulse(openBtn);
    goTo(document.getElementById(stationIds[activeStation()]));
  });

  /* Corner ticket: drag the stub to tear */
  const stub = document.getElementById("stub");
  const ticketHint = document.getElementById("ticket-hint");
  if (stub) {
    let dragging = false;
    let startX = 0;
    let offset = 0;
    let torn = false;
    const ticketEl = document.getElementById("ticket");
    const maxDrag = () => ticketEl.clientWidth - stub.offsetWidth - 4;

    const set = (px) => {
      offset = Math.max(0, Math.min(maxDrag(), px));
      stub.style.setProperty("--tear", offset + "px");
      stub.setAttribute("aria-valuenow", Math.round((offset / maxDrag()) * 100));
    };
    const tear = () => {
      torn = true;
      stub.classList.add("torn");
      if (ticketHint) ticketHint.textContent = "Torn. Keep this stub. Ready in 12 min.";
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
    stub.addEventListener("pointermove", (e) => { if (dragging) set(e.clientX - startX); });
    stub.addEventListener("pointerup", release);
    stub.addEventListener("pointercancel", release);
    stub.addEventListener("keydown", (e) => {
      if (torn) return;
      if (e.key === "ArrowRight") set(offset + 16);
      if (e.key === "ArrowLeft") set(offset - 16);
      if (e.key === "Enter" || e.key === " ") tear();
      if (offset >= maxDrag() * 0.6) tear();
    });
    set(0);
  }

  /* Corner bin: empty it with a flash */
  const binEmpty = document.getElementById("bin-empty");
  const binLink = document.querySelector("[data-empty-link]");
  function emptyBin() {
    emptied = true;
    setMeter(binFill, binVal, 0);
    if (binNote) binNote.textContent = "0%";
    flash(binFill);
  }
  if (binEmpty) binEmpty.addEventListener("click", () => {
    pulse(binEmpty);
    emptyBin();
  });
  if (binLink) binLink.addEventListener("click", () => {
    pulse(binLink);
    emptyBin();
  });

  /* Foam: pulse the meter on demand */
  const foamPulse = document.querySelector("[data-pulse]");
  if (foamPulse) foamPulse.addEventListener("click", () => {
    pulse(foamPulse);
    flash(foamFill);
  });

  /* Corner polish toggle and station 4 options stay in sync */
  const cornerPolish = Array.from(document.querySelectorAll("[data-polish]"));
  function setPolish(mode) {
    polish = mode;
    cornerPolish.forEach((b) => b.classList.toggle("on", b.dataset.polish === mode));
    lastP = -1; // re-run the gloss target on the next frame
    flash(glossFill);
  }
  cornerPolish.forEach((b) => b.addEventListener("click", () => {
    pulse(b);
    setPolish(b.dataset.polish);
    syncPolishOptions();
  }));

  /* Before / after slider */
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

  /* Services: single-choice groups and a running total */
  const totalEl = document.getElementById("total-amount");
  const totalBox = document.getElementById("total");
  const reserveBtn = document.getElementById("reserve");
  const form = document.getElementById("book-form");

  const opts = Array.from(document.querySelectorAll(".opt"));

  function groupOf(btn) {
    return btn.closest("[data-group]").dataset.group;
  }
  function syncPolishOptions() {
    document.querySelectorAll('.options[data-group="polish"] .opt').forEach((o) => {
      const mode = o.dataset.id === "polish-3" ? "three" : "normal";
      o.classList.toggle("on", mode === polish);
    });
  }

  function refreshTotal() {
    let sum = 0;
    let onRequest = false;
    opts.forEach((o) => {
      if (!o.classList.contains("on")) return;
      const price = Number(o.dataset.price);
      if (price > 0) sum += price;
      else onRequest = true;
    });
    const text = "€" + sum.toLocaleString("en-IE") + (onRequest ? " + on request" : "");
    if (totalEl.textContent !== text) {
      totalEl.textContent = text;
      flash(totalEl);
    }
  }

  opts.forEach((btn) => {
    btn.addEventListener("click", () => {
      const group = groupOf(btn);
      const id = btn.dataset.id;

      if (group === "extras" && id.startsWith("headlight")) {
        // Headlight options are one or the other
        document.querySelectorAll('.opt[data-id^="headlight"]').forEach((o) => {
          if (o !== btn) o.classList.remove("on");
        });
        btn.classList.toggle("on");
      } else if (group === "extras") {
        btn.classList.toggle("on");
      } else {
        // Valet and polish groups are single choice
        btn.closest(".options").querySelectorAll(".opt").forEach((o) => o.classList.remove("on"));
        btn.classList.add("on");
      }

      pulse(btn);

      if (group === "polish") setPolish(id === "polish-3" ? "three" : "normal");
      syncPolishOptions();
      refreshTotal();
    });
  });

  // Start with the default valet and normal polish selected
  const defaultValet = document.querySelector('.options[data-group="valet"] .opt[data-id="full"]');
  if (defaultValet) defaultValet.classList.add("on");
  syncPolishOptions();
  refreshTotal();

  /* Reserve: open the booking form beneath the sections */
  if (reserveBtn && form) {
    reserveBtn.addEventListener("click", () => {
      pulse(reserveBtn);
      form.hidden = false;
      goTo(form, -120);
      form.querySelector("input").focus({ preventScroll: true });
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      form.querySelectorAll("label, button").forEach((el) => (el.hidden = true));
      form.querySelector(".book-done").hidden = false;
    });
  }
})();
