// Everything below the hero: reveals, counters, the road, the TV, the photo
// wall, the viewer and the lighting-gel picker.

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

// ---------- reveal on scroll ----------
document.documentElement.classList.add("js-reveal");
const countUp = (el) => {
  const to = Number(el.dataset.count);
  const suffix = el.querySelector("small")?.outerHTML ?? "";
  if (reduce) { el.innerHTML = to + suffix; return; }
  const t0 = performance.now();
  const tick = (now) => {
    const k = Math.min(1, (now - t0) / 1200);
    el.innerHTML = Math.round(to * (1 - Math.pow(1 - k, 3))) + suffix;
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};
const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    e.target.classList.add("in");
    $$("[data-count]", e.target).forEach(countUp);
    io.unobserve(e.target);
  }
}, { rootMargin: "0px 0px -12% 0px", threshold: 0.12 });
$$("[data-reveal]").forEach((el) => io.observe(el));
// A fast fling can skip the observer; reveal anything already above the fold.
addEventListener("scroll", () => {
  for (const el of $$("[data-reveal]:not(.in)")) {
    if (el.getBoundingClientRect().top < innerHeight * 0.9) { el.classList.add("in"); $$("[data-count]", el).forEach(countUp); io.unobserve(el); }
  }
}, { passive: true });

// ---------- the road fills in as you scroll ----------
const road = $(".road");
if (road) {
  const update = () => {
    const r = road.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (innerHeight * 0.75 - r.top) / r.height));
    road.style.setProperty("--p", p.toFixed(3));
  };
  addEventListener("scroll", update, { passive: true });
  update();
}

// ---------- lighting gel ----------
const gels = $$(".gel button");
const setGel = (name, save) => {
  document.documentElement.dataset.theme = name;
  gels.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.gel === name)));
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.content = getComputedStyle(document.body).backgroundColor;
  if (save) store.set("jb-gel", name);
};
setGel(document.documentElement.dataset.theme || "masala", false);
gels.forEach((b) => b.addEventListener("click", () => setGel(b.dataset.gel, true)));

// ---------- viewer (photos, awards, YouTube) ----------
const box = $("#lightbox");
const body = $("#lb-body");
const cap = $("#lb-cap");
let group = [];
let at = 0;
const showImage = () => {
  const el = group[at];
  body.innerHTML = "";
  const img = new Image();
  img.src = el.dataset.view;
  img.alt = el.dataset.caption || "";
  body.append(img);
  cap.textContent = `${el.dataset.caption || ""}  (${at + 1}/${group.length})`;
};
const openViewer = (el) => {
  group = $$(`[data-group="${el.dataset.group}"]`).filter((x) => !x.closest("li")?.hidden);
  at = Math.max(0, group.indexOf(el));
  box.classList.remove("video");
  showImage();
  box.showModal();
};
const openVideo = (id, title) => {
  box.classList.add("video");
  body.innerHTML = "";
  const f = document.createElement("iframe");
  f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0`;
  f.title = title;
  f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
  f.allowFullscreen = true;
  body.append(f);
  cap.textContent = title;
  box.showModal();
};
document.addEventListener("click", (e) => {
  const view = e.target.closest("[data-view]");
  if (view) { openViewer(view); return; }
  const yt = e.target.closest("[data-youtube]");
  if (yt) openVideo(yt.dataset.youtube, yt.dataset.title);
});
box.addEventListener("click", (e) => {
  if (e.target === box || e.target.closest("[data-close]")) box.close();
  const step = e.target.closest("[data-step]");
  if (step && group.length) { at = (at + Number(step.dataset.step) + group.length) % group.length; showImage(); }
});
box.addEventListener("keydown", (e) => {
  if (box.classList.contains("video") || !group.length) return;
  if (e.key === "ArrowRight") { at = (at + 1) % group.length; showImage(); }
  if (e.key === "ArrowLeft") { at = (at - 1 + group.length) % group.length; showImage(); }
});
box.addEventListener("close", () => { body.innerHTML = ""; }); // stops the video

// ---------- photo wall filters ----------
const tabs = $$(".tabs button");
tabs.forEach((t) => t.addEventListener("click", () => {
  tabs.forEach((x) => x.setAttribute("aria-pressed", String(x === t)));
  const ch = t.dataset.chapter;
  $$(".wall li").forEach((li) => { li.hidden = ch !== "all" && li.dataset.chapter !== ch; });
}));

// ---------- showreel TV ----------
const video = $("#tv-video");
if (video) {
  const clips = JSON.parse($("#tv-clips").textContent);
  const label = $("#tv-label");
  const stat = $(".tv-static");
  let ch = 0;
  let started = false;
  const load = (i, play) => {
    ch = (i + clips.length) % clips.length;
    const c = clips[ch];
    stat.classList.add("on");
    video.innerHTML = `<source src="${c.base}.webm" type="video/webm"><source src="${c.base}.mp4" type="video/mp4">`;
    video.poster = `${c.base}.jpg`;
    label.textContent = `CH ${ch + 1} · ${c.label}`;
    video.load();
    if (play) video.play().catch(() => {});
    setTimeout(() => stat.classList.remove("on"), 260);
  };
  video.addEventListener("ended", () => load(ch + 1, true));
  $("#tv-knob").addEventListener("click", () => load(ch + 1, true));
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !started) { started = true; load(0, !reduce); }
    else if (e.isIntersecting && !reduce) video.play().catch(() => {});
    else video.pause();
  }, { threshold: 0.35 }).observe(video);
}

// ---------- swipe decks (mobile): highlight the centred card, show progress ----------
for (const deck of $$("[data-swipe]")) {
  const items = [...deck.children];
  const count = document.createElement("p");
  count.className = "swipe-count";
  count.setAttribute("aria-hidden", "true");
  count.innerHTML = `<span>1 / ${items.length}</span><i></i><b>swipe →</b>`;
  deck.after(count);
  const mark = (i) => {
    items.forEach((li, k) => li.classList.toggle("cur", k === i));
    count.querySelector("span").textContent = `${i + 1} / ${items.length}`;
    count.querySelector("i").style.setProperty("--p", `${((i + 1) / items.length) * 100}%`);
  };
  mark(0);
  let raf = 0;
  deck.addEventListener("scroll", () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const mid = deck.getBoundingClientRect().left + deck.clientWidth / 2;
      let best = 0;
      let bestD = Infinity;
      items.forEach((li, k) => {
        const r = li.getBoundingClientRect();
        const d = Math.abs(r.left + r.width / 2 - mid);
        if (d < bestD) { bestD = d; best = k; }
      });
      mark(best);
    });
  }, { passive: true });
}

// ---------- meme stickers: tap for a different face ----------
const faces = ["calm", "laugh", "shock"];
for (const h of $$(".meme-head")) {
  h.addEventListener("click", () => {
    const next = faces[(faces.indexOf(h.dataset.face) + 1) % faces.length];
    h.dataset.face = next;
    h.querySelector("img").src = `/media/head-${next}.webp`;
    h.classList.remove("wiggle");
    void h.offsetWidth;
    h.classList.add("wiggle");
  });
}
