/* camshepherd.com: progressive "discography" loader
 * - Reads /data/papers.json
 * - Renders era headers + paper cards in small batches as you scroll (IntersectionObserver)
 * - Swaps the page colour theme to match whichever university period is on screen
 * - Opens PDFs in an in-page reader (new tab on phones) or downloads them
 * No dependencies, no build step.
 */
(() => {
  "use strict";

  const BATCH = 3;              // items rendered per scroll trigger
  const BATCH_DELAY = 260;      // ms; long enough for the loader animation to register
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isSmall = () => matchMedia("(max-width: 760px)").matches || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

  const $ = (s, el = document) => el.querySelector(s);
  const root = document.documentElement;
  const body = document.body;
  const disco = $("#discography");
  const loader = $("#loader");

  const DEFAULT_THEME = { bg: "#0d0a0b", bgDeep: "#050304", accent: "#ff5a4a", ink: "#f5ede6" };

  $("#year").textContent = new Date().getFullYear();

  /* ---------- Hero name: split into letters for the staggered rise ---------- */
  let n = 0;
  document.querySelectorAll("[data-split]").forEach((line) => {
    const text = line.textContent;
    line.textContent = "";
    for (const c of text) {
      const s = document.createElement("span");
      s.className = "ch";
      s.style.setProperty("--i", n++);
      s.textContent = c;
      s.setAttribute("aria-hidden", "true");
      line.appendChild(s);
    }
  });

  /* ---------- Theme switching ---------- */
  function applyTheme(t, eraId) {
    body.style.setProperty("--bg", t.bg);
    body.style.setProperty("--bg-deep", t.bgDeep);
    body.style.setProperty("--accent", t.accent);
    body.style.setProperty("--ink", t.ink);
    body.dataset.era = eraId || "none";
    $('meta[name="theme-color"]').setAttribute("content", t.bgDeep);
    document.querySelectorAll(".eras-nav a").forEach((a) =>
      a.classList.toggle("is-active", a.dataset.goto === eraId));
  }

  /* ---------- Scroll progress + ghost-year parallax ---------- */
  let ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const max = root.scrollHeight - innerHeight;
      $(".progress span").style.setProperty("--p", max > 0 ? (scrollY / max).toFixed(4) : 0);
      if (!reduceMotion) {
        document.querySelectorAll(".era__ghost").forEach((g) => {
          const r = g.parentElement.getBoundingClientRect();
          g.style.setProperty("--shift", (r.top * -0.25).toFixed(1));
        });
      }
      // hero is on screen → neutral theme
      if (scrollY < innerHeight * 0.55) applyTheme(DEFAULT_THEME, null);
      ticking = false;
    });
  }
  addEventListener("scroll", onScroll, { passive: true });

  /* ---------- Observers ---------- */
  const revealObs = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("is-in"); revealObs.unobserve(e.target); }
    });
  }, { rootMargin: "0px 0px -8% 0px" });

  let eraIndex = {};
  const eraObs = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting && scrollY >= innerHeight * 0.55) {
        const id = e.target.dataset.era;
        applyTheme(eraIndex[id].theme, id);
      }
    });
  }, { rootMargin: "-45% 0px -45% 0px" }); // fires when the era crosses the middle of the screen

  /* ---------- Rendering ---------- */
  const tplEra = $("#tpl-era");
  const tplCard = $("#tpl-card");
  const sections = {};

  function renderEra(era) {
    const node = tplEra.content.firstElementChild.cloneNode(true);
    node.id = `era-${era.id}`;
    node.dataset.era = era.id;
    const ys = era.years.match(/\d{4}/g) || [];
    $(".era__ghost", node).textContent = ys.length > 1 ? `’${ys[0].slice(2)}–’${ys[ys.length - 1].slice(2)}` : ys[0] || "";
    $(".era__order", node).textContent = `Period ${era.order} · ${era.years}`;
    $(".era__inst", node).textContent = era.institution;
    $(".era__degree", node).textContent = era.degree;
    $(".era__blurb", node).textContent = era.blurb;
    if (era.aside) {
      const aside = document.createElement("p");
      aside.className = "era__aside";
      aside.textContent = era.aside;
      if (era.asideIcon) aside.dataset.icon = era.asideIcon;
      if (era.asideImage) {
        const wrap = document.createElement("figure");
        wrap.className = "era__aside era__aside--media";
        const art = document.createElement("img");
        art.src = era.asideImage.src; art.alt = era.asideImage.alt || ""; art.loading = "lazy";
        const body = document.createElement("div");
        aside.className = ""; body.appendChild(aside);
        if (era.asideImage.caption) { const c = document.createElement("figcaption"); c.textContent = era.asideImage.caption; body.appendChild(c); }
        if (era.asideAudio) body.appendChild(makePlayer(era.asideAudio));
        if (era.asideIcon) wrap.dataset.icon = era.asideIcon;
        wrap.append(art, body);
        $(".era__head", node).appendChild(wrap);
      } else {
        $(".era__head", node).appendChild(aside);
      }
    }
    const fig = $(".era__photo", node);
    if (era.photo) {
      node.classList.add("era--photo");
      if (era.photo.orientation === "portrait") node.classList.add("era--portrait");
      if (era.photo.pending) {
        fig.classList.add("is-pending");
        fig.innerHTML = `<div class="pending"><img src="/assets/img/emblem.svg" alt=""><span>Photo pending</span></div>`;
      } else {
        fig.innerHTML = `<img loading="lazy" decoding="async" src="${era.photo.src}" alt="">`;
        fig.querySelector("img").alt = era.photo.alt || "";
      }
      if (era.photo.caption) { const c = document.createElement("figcaption"); c.textContent = era.photo.caption; fig.appendChild(c); }
    } else fig.remove();
    disco.appendChild(node);
    sections[era.id] = node;
    eraObs.observe(node);
    return node;
  }

  /* Small custom audio player (one track at a time) */
  let currentAudio = null;
  function fmt(t) { if (!isFinite(t)) return "0:00"; const m = Math.floor(t / 60), s = Math.floor(t % 60); return `${m}:${String(s).padStart(2, "0")}`; }
  function makePlayer(track) {
    const el = document.createElement("div");
    el.className = "player";
    el.innerHTML = `
      <button class="player__btn" type="button" aria-label="Play ${track.title}"><span class="player__icon" aria-hidden="true"></span></button>
      <div class="player__meta">
        <p class="player__title"></p>
        <div class="player__bar" role="slider" tabindex="0" aria-label="Seek" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span></span></div>
        <p class="player__time"><span class="cur">0:00</span> / <span class="dur"></span></p>
      </div>
      <a class="player__dl" download aria-label="Download ${track.title}">↓</a>`;
    el.querySelector(".player__title").innerHTML = `<b></b> <em></em>`;
    el.querySelector(".player__title b").textContent = track.title;
    el.querySelector(".player__title em").textContent = track.subtitle || "";
    el.querySelector(".dur").textContent = track.duration || "";
    el.querySelector(".player__dl").href = track.src;
    const audio = new Audio();
    audio.preload = "none";
    audio.src = track.src;
    const btn = el.querySelector(".player__btn"), bar = el.querySelector(".player__bar"), fill = bar.querySelector("span");
    btn.addEventListener("click", () => {
      if (audio.paused) {
        if (currentAudio && currentAudio !== audio) currentAudio.pause();
        currentAudio = audio; audio.play();
      } else audio.pause();
    });
    audio.addEventListener("play", () => { el.classList.add("is-playing"); btn.setAttribute("aria-label", `Pause ${track.title}`); });
    audio.addEventListener("pause", () => { el.classList.remove("is-playing"); btn.setAttribute("aria-label", `Play ${track.title}`); });
    audio.addEventListener("loadedmetadata", () => { el.querySelector(".dur").textContent = fmt(audio.duration); });
    audio.addEventListener("timeupdate", () => {
      const p = audio.duration ? audio.currentTime / audio.duration : 0;
      fill.style.transform = `scaleX(${p})`;
      bar.setAttribute("aria-valuenow", Math.round(p * 100));
      el.querySelector(".cur").textContent = fmt(audio.currentTime);
    });
    const seek = (ratio) => { if (audio.duration) audio.currentTime = Math.max(0, Math.min(1, ratio)) * audio.duration; };
    bar.addEventListener("click", (e) => { const r = bar.getBoundingClientRect(); if (audio.paused && !audio.duration) { audio.addEventListener("loadedmetadata", () => seek((e.clientX - r.left) / r.width), { once: true }); btn.click(); } else seek((e.clientX - r.left) / r.width); });
    bar.addEventListener("keydown", (e) => { if (e.key === "ArrowRight") audio.currentTime += 5; if (e.key === "ArrowLeft") audio.currentTime -= 5; });
    return el;
  }

  function renderCard(p, delayIdx) {
    const era = eraIndex[p.era];
    const node = tplCard.content.firstElementChild.cloneNode(true);
    const pdf = `/papers/${p.id}.pdf`;
    if (p.featured) node.classList.add("card--featured");
    node.style.setProperty("--d", `${delayIdx * 90}ms`);

    const img = $(".cover img", node);
    img.src = `/covers/${p.id}.webp`;
    img.alt = `Front cover of “${p.title}”`;
    $(".cover", node).setAttribute("aria-label", `Read “${p.title}”`);
    $(".cover__year", node).textContent = p.year;

    $(".card__kicker", node).textContent = `${p.kind} · ${p.date} · ${p.pages} pages`;
    $(".card__title", node).textContent = p.title;
    $(".card__module", node).textContent = p.module;
    $(".card__summary", node).textContent = p.summary;
    const note = $(".card__note", node);
    if (p.note) note.textContent = p.note; else note.remove();
    const tags = $(".card__tags", node);
    (p.tags || []).forEach((t) => { const li = document.createElement("li"); li.textContent = t; tags.appendChild(li); });

    const read = $(".btn--read", node);
    read.href = pdf;
    const dl = $(".btn--dl", node);
    dl.href = pdf;
    dl.setAttribute("download", `Cameron Shepherd - ${p.title.replace(/[^\w\s\-–()]/g, "")}.pdf`);
    dl.textContent = `Download PDF · ${p.size}`;

    const open = (ev) => { if (!isSmall()) { ev.preventDefault(); openViewer(p, pdf); } else if (ev.currentTarget.tagName === "BUTTON") { window.open(pdf, "_blank", "noopener"); } };
    read.addEventListener("click", open);
    $(".cover", node).addEventListener("click", open);

    if (!reduceMotion) attachTilt($(".cover", node));

    $(".era__grid", sections[era.id]).appendChild(node);
    revealObs.observe(node);
  }

  function renderSubhead(info, eraId) {
    const node = document.createElement("header");
    node.className = "era__sub";
    node.innerHTML = `<p class="era__order">Also from this period</p><h3></h3><p></p>`;
    node.querySelector("h3").textContent = info.title;
    node.querySelector("p:last-child").textContent = info.text;
    $(".era__grid", sections[eraId]).appendChild(node);
    revealObs.observe(node);
  }

  function renderGame(g, delayIdx) {
    const node = $("#tpl-game").content.firstElementChild.cloneNode(true);
    if (g.featured) node.classList.add("card--featured", "game--featured");
    if (g.lost) node.classList.add("game--lost");
    node.style.setProperty("--d", `${delayIdx * 90}ms`);

    const media = $(".game__media", node);
    if (g.image) {
      media.innerHTML = `<img loading="lazy" decoding="async" src="${g.image}" alt="">`;
    } else {
      media.classList.add("is-pending");
      media.innerHTML = `<div class="pending"><img src="/assets/img/emblem.svg" alt=""><span>Image pending</span></div>`;
    }
    const status = $(".game__status", node);
    status.textContent = g.status || "";
    if (g.play) status.classList.add("is-live");

    $(".card__kicker", node).textContent = [g.kind, g.when, g.context].filter(Boolean).join(" · ");
    $(".card__title", node).textContent = g.title;
    $(".card__summary", node).textContent = g.summary;
    const credit = $(".game__credit", node);
    if (g.credit) credit.textContent = g.credit; else credit.remove();
    const tags = $(".card__tags", node);
    (g.tags || []).forEach((t) => { const li = document.createElement("li"); li.textContent = t; tags.appendChild(li); });

    const actions = $(".card__actions", node);
    if (g.play) {
      const a = document.createElement("a");
      a.className = "btn"; a.href = g.play; a.textContent = "Play in browser ▶";
      actions.appendChild(a);
    }
    (g.downloads || []).forEach((d) => {
      const a = document.createElement("a");
      a.className = "btn btn--ghost"; a.href = d.href; a.setAttribute("download", "");
      a.textContent = `${d.label} ↓ ${d.size || ""}`.trim();
      actions.appendChild(a);
    });
    if (!actions.children.length) actions.remove();
    if (g.source && g.source.length) {
      const src = document.createElement("p");
      src.className = "game__source";
      const gh = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>';
      src.innerHTML = gh + (g.source.length > 1 ? "<span>Source on GitHub:</span>" : "");
      g.source.forEach((l, i) => {
        const a = document.createElement("a");
        a.href = l.href; a.target = "_blank"; a.rel = "noopener";
        a.textContent = `${l.label} ↗`;
        if (i) src.appendChild(document.createTextNode(" · "));
        src.appendChild(a);
      });
      node.querySelector(".card__body").appendChild(src);
    }
    if (g.downloads && g.downloads.length) {
      const hint = document.createElement("p");
      hint.className = "game__hint";
      hint.textContent = "Desktop builds are unsigned. On a Mac, right-click the app and choose Open the first time; on Linux, make the .x86_64 file executable (chmod +x).";
      node.querySelector(".card__body").appendChild(hint);
    }

    $(".era__grid", sections[g.era]).appendChild(node);
    revealObs.observe(node);
  }

  function attachTilt(el) {
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      el.style.setProperty("--ry", `${(x * 14).toFixed(2)}deg`);
      el.style.setProperty("--rx", `${(-y * 14).toFixed(2)}deg`);
    });
    el.addEventListener("pointerleave", () => { el.style.setProperty("--ry", "0deg"); el.style.setProperty("--rx", "0deg"); });
  }

  /* ---------- Queue + infinite scroll ---------- */
  let queue = [];
  let busy = false;

  function renderNext(count = BATCH) {
    let cards = 0;
    while (queue.length && cards < count) {
      const item = queue.shift();
      if (item.type === "era") renderEra(item.era);
      else if (item.type === "subhead") renderSubhead(item.info, item.era);
      else if (item.type === "game") renderGame(item.game, cards++);
      else renderCard(item.paper, cards++);
    }
    if (!queue.length) { loader.classList.add("is-done"); loadObs.disconnect(); }
    onScroll();
  }

  function sentinelNear() {
    return loader.getBoundingClientRect().top < innerHeight + 700;
  }

  function pump() {
    if (busy || !queue.length) return;
    busy = true;
    setTimeout(() => {
      renderNext();
      busy = false;
      // keep filling if the screen still isn't full
      requestAnimationFrame(() => { if (sentinelNear()) pump(); });
    }, BATCH_DELAY);
  }
  const loadObs = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) pump(); }, { rootMargin: "0px 0px 700px 0px" });

  /* Era nav: render everything up to the chosen era, then scroll to it */
  document.querySelectorAll("[data-goto]").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault();
    const id = a.dataset.goto;
    while (!sections[id] && queue.length) renderNext(1);
    // also render that era's cards so the jump lands on content
    while (queue.length && queue[0].type !== "era") renderNext(1);
    requestAnimationFrame(() => sections[id]?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" }));
  }));

  /* ---------- PDF reader ---------- */
  const viewer = $("#viewer");
  const frame = $("#viewer-frame");
  function openViewer(p, pdf) {
    $("#viewer-title").textContent = `${p.title} (${p.year})`;
    $("#viewer-newtab").href = pdf;
    const dl = $("#viewer-download");
    dl.href = pdf;
    dl.setAttribute("download", `Cameron Shepherd - ${p.title.replace(/[^\w\s\-–()]/g, "")}.pdf`);
    frame.src = `${pdf}#view=FitH`;
    viewer.showModal();
  }
  function closeViewer() { viewer.close(); }
  viewer.addEventListener("close", () => { frame.src = "about:blank"; });
  $("#viewer-close").addEventListener("click", closeViewer);
  viewer.addEventListener("click", (e) => { if (e.target === viewer) closeViewer(); });

  /* ---------- Boot ---------- */
  fetch("/data/papers.json", { cache: "no-cache" })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((data) => {
      data.eras.forEach((e) => (eraIndex[e.id] = e));
      data.eras.forEach((era) => {
        queue.push({ type: "era", era });
        data.papers.filter((p) => p.era === era.id).forEach((paper) => queue.push({ type: "paper", paper }));
        const games = (data.games || []).filter((g) => g.era === era.id);
        if (games.length) {
          const info = (data.gamesIntro || {})[era.id] || { title: "Games", text: "" };
          queue.push({ type: "subhead", info, era: era.id });
          games.forEach((game) => queue.push({ type: "game", game }));
        }
      });

      // hero stats
      const years = data.papers.map((p) => p.year);
      $("#stats").innerHTML =
        `<div class="stat"><b>${data.papers.length}</b><span>Papers</span></div>` +
        `<div class="stat"><b>${(data.games || []).length}</b><span>Games</span></div>` +
        `<div class="stat"><b>${data.eras.length}</b><span>Universities</span></div>` +
        `<div class="stat"><b>${Math.min(...years)}–${String(Math.max(...years)).slice(2)}</b><span>Years</span></div>`;

      loadObs.observe(loader);
    })
    .catch((err) => {
      console.error(err);
      loader.querySelector("span").textContent = "Couldn't load the writings. If you opened index.html directly, run a local server (see README).";
      loader.querySelector("img").style.animation = "none";
    });
})();
