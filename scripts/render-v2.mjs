// Renders the v2 content sections from the classic site's content file, so both
// sites stay in sync. Run from the repo root after editing src/content/site.ts:
//
//   node --experimental-strip-types scripts/render-v2.mjs
//
// It rewrites the block between the content markers in v2/index.html.
// Photos and showreel clips are served by the classic site (no duplicate copies).
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as c from "../src/content/site.ts";

const CLASSIC = "https://jayesh-website.vercel.app";
const here = (p) => fileURLToPath(new URL(p, import.meta.url));

const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
const asset = (src) => (src.startsWith("http") ? src : CLASSIC + src);
const wa = (text) => `https://wa.me/${c.contact.whatsapp}?text=${encodeURIComponent(text)}`;
// Deterministic tilt so the layout doesn't jump between builds.
const tilt = (i, max = 3) => (((i * 37) % 7) - 3) * (max / 3);

// Hand-drawn squiggle used as a divider; it draws itself when scrolled into view.
const squiggle = () => `
    <div class="squiggle" aria-hidden="true" data-reveal>
      <svg viewBox="0 0 1200 60" preserveAspectRatio="none"><path pathLength="1" d="M0 30 C 50 0, 100 60, 150 30 S 250 0, 300 30 S 400 60, 450 30 S 550 0, 600 30 S 700 60, 750 30 S 850 0, 900 30 S 1000 60, 1050 30 S 1150 0, 1200 30" /></svg>
    </div>`;

const tape = (items, cls) => {
  const row = items.map((t) => `<span>${esc(t)}</span><i>✦</i>`).join("");
  return `<div class="tape ${cls}" aria-hidden="true"><div class="tape-track">${row}${row}</div></div>`;
};

const clipFiles = ["ja-ident", "juth-field", "sa-skydive", "ad-fire", "story-office", "sculptor-class", "sa-bridge"];
const v1 = c.timeline.tracks.find((t) => t.name === "V1").clips.map((cl) => cl[2]);
const showreel = clipFiles.map((f, i) => ({ label: v1[i] ?? f, base: `${CLASSIC}/monitor/clips/${f}` }));

const html = `
    <!-- Funky divider: two warning tapes crossing -->
    <div class="tapes alt">
      ${tape(c.formats, "tape-a")}
      ${tape(c.workedWith.map((n) => `Worked with ${n}`), "tape-b")}
    </div>

    <section class="numbers alt" aria-label="In numbers">
      ${c.stats
        .map(
          (s, i) => `<div class="num" data-reveal style="--r:${tilt(i, 2)}deg">
        <b ${s.count ? `data-count="${s.count}"` : ""}>${s.count ? "0" : esc(s.value)}${s.suffix ? `<small>${esc(s.suffix)}</small>` : ""}</b>
        <span>${esc(s.label)}</span>
      </div>`,
        )
        .join("\n      ")}
    </section>

    <section class="about alt" id="about" aria-labelledby="about-title">
      <div class="about-copy" data-reveal>
        <p class="kicker">Meet the director</p>
        <h2 id="about-title">${esc(c.about.heading)}</h2>
        ${c.about.body.map((p) => `<p>${esc(p)}</p>`).join("\n        ")}
      </div>
      <div class="credits" data-reveal>
        <p class="credits-head">Credits roll <span aria-hidden="true">▼</span></p>
        <div class="credits-window" tabindex="0" aria-label="Credits, scrolling. Hover or focus to pause.">
          <ul class="credits-roll">
            ${c.about.credits
              .map((cr) => `<li><b>${esc(cr.title)}</b><span>${esc(cr.note)}</span>${cr.year ? `<em>${esc(cr.year)}</em>` : ""}</li>`)
              .join("\n            ")}
          </ul>
        </div>
      </div>
    </section>
${squiggle()}
    <section class="services alt" id="work" aria-labelledby="services-title">
      <p class="kicker">Services</p>
      <h2 id="services-title">Kya kya karte hain <span>Jayesh Bhai?</span></h2>
      <ul class="tickets">
        ${c.services
          .map(
            (s, i) => `<li class="ticket" data-reveal style="--r:${tilt(i)}deg; --d:${i * 60}ms">
          <span class="ticket-no">No. ${String(i + 1).padStart(2, "0")}</span>
          <h3>${esc(s.title)}</h3>
          <p>${esc(s.body)}</p>
          <ul class="chips">${s.tags.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
        </li>`,
          )
          .join("\n        ")}
      </ul>
    </section>

    <section class="showreel" aria-labelledby="reel-title">
      <div class="showreel-copy" data-reveal>
        <p class="kicker">Showreel · Channel JA</p>
        <h2 id="reel-title">Showreel <span>chalu hai!</span></h2>
        <p>Bits from ad films, story films, an AI short and a South Africa travel shoot. Press the knob to change the channel.</p>
      </div>
      <div class="tv" data-reveal>
        <div class="tv-screen">
          <video id="tv-video" muted playsinline preload="none" poster="${showreel[0].base}.jpg"></video>
          <div class="tv-static" aria-hidden="true"></div>
          <p class="tv-label" id="tv-label">CH 1 · ${esc(showreel[0].label)}</p>
        </div>
        <div class="tv-side">
          <button type="button" class="tv-knob" id="tv-knob" aria-label="Next channel"></button>
          <span class="tv-grill" aria-hidden="true"></span>
        </div>
        <script type="application/json" id="tv-clips">${JSON.stringify(showreel)}</script>
      </div>
    </section>

    <section class="films" id="films" aria-labelledby="films-title">
      <p class="kicker">Films &amp; work</p>
      <h2 id="films-title">Picture abhi <span>baaki hai</span></h2>
      <ul class="reel">
        ${c.projects
          .map(
            (p, i) => `<li data-reveal style="--d:${i * 70}ms">
          <button type="button" class="film" data-youtube="${esc(p.youtube)}" data-title="${esc(p.title)}">
            <span class="film-img"><img src="/films/${esc(p.youtube)}.webp" alt="" loading="lazy" width="640" height="360" /><span class="play" aria-hidden="true">▶</span><span class="len">${esc(p.length)}</span></span>
            <b>${esc(p.title)}</b>
            <span class="film-meta">${esc(p.year)} · ${esc(p.role)}</span>
            <span class="film-desc">${esc(p.description)}</span>
            <span class="chips">${p.tags.map((t) => `<i>${esc(t)}</i>`).join("")}</span>
          </button>
        </li>`,
          )
          .join("\n        ")}
      </ul>
      <p class="films-more"><a class="btn" href="${esc(c.contact.youtube)}" target="_blank" rel="noopener">More on YouTube ↗</a> <a class="btn" href="${esc(c.contact.portfolio)}" target="_blank" rel="noopener">Full portfolio (Drive) ↗</a></p>
    </section>

    <section class="awards alt" id="awards" aria-labelledby="awards-title">
      <p class="kicker">Awards, selections &amp; press</p>
      <h2 id="awards-title">Trophy wala <span>shelf</span></h2>
      <ul class="shelf">
        ${c.recognition
          .map(
            (r, i) => `<li data-reveal style="--r:${tilt(i, 2.5)}deg; --d:${i * 60}ms">
          <button type="button" class="award" data-view="${esc(asset(r.src))}" data-caption="${esc(`${r.title} · ${r.detail}`)}" data-group="awards">
            <span class="award-kind">${esc(r.kind)}</span>
            <img src="${esc(asset(r.src))}" alt="" loading="lazy" width="${r.w}" height="${r.h}" />
            <b>${esc(r.title)}</b>
            <span>${esc(r.detail)}</span>
          </button>
        </li>`,
          )
          .join("\n        ")}
      </ul>
    </section>
${squiggle()}
    <section class="journey" id="journey" aria-labelledby="journey-title">
      <p class="kicker">Journey</p>
      <h2 id="journey-title">Stage se <span>screen tak</span></h2>
      <ol class="road">
        ${c.journey
          .map(
            (j) => `<li data-reveal>
          <span class="road-when">${esc(j.period)}</span>
          <h3>${esc(j.title)}</h3>
          <p>${esc(j.body)}</p>
        </li>`,
          )
          .join("\n        ")}
      </ol>
    </section>

    <section class="gallery" id="gallery" aria-labelledby="gallery-title">
      <p class="kicker">Behind the scenes</p>
      <h2 id="gallery-title">Set ki <span>yaadein</span></h2>
      <div class="tabs" role="toolbar" aria-label="Filter photos">
        ${c.galleryChapters
          .map((g, i) => `<button type="button" data-chapter="${g.id}" aria-pressed="${i === 0}">${esc(g.label)} <small>${g.id === "all" ? c.gallery.length : c.gallery.filter((x) => x.chapter === g.id).length}</small></button>`)
          .join("\n        ")}
      </div>
      <ul class="wall">
        ${c.gallery
          .map(
            (g, i) => `<li data-chapter="${g.chapter}" style="--r:${tilt(i, 4)}deg">
          <button type="button" class="polaroid" data-view="${esc(asset(g.src))}" data-caption="${esc(g.caption)}" data-group="gallery">
            <img src="${esc(asset(g.src))}" alt="${esc(g.caption)}" loading="lazy" width="${g.w}" height="${g.h}" />
            <span>${esc(g.caption)}</span>
          </button>
        </li>`,
          )
          .join("\n        ")}
      </ul>
    </section>

    <section class="kit sunny" aria-labelledby="kit-title">
      <div data-reveal>
        <p class="kicker">Tools</p>
        <h2 id="kit-title">Edit suite ke <span>hathiyaar</span></h2>
        <p>The tools he cuts, grades, animates and mixes with.</p>
      </div>
      <ul class="faders">
        ${c.tools
          .map(
            (t) => `<li data-reveal style="--level:${t.level}%; --mark-bg:${esc(t.bg)}; --mark-fg:${esc(t.color)}">
          <span class="fader"><i></i></span>
          <b class="mark">${esc(t.mark)}</b>
          <span class="fader-name">${esc(t.name)}</span>
          <span class="fader-note">${esc(t.note)} · ${t.level}%</span>
        </li>`,
          )
          .join("\n        ")}
      </ul>
    </section>

    <section class="process alt" aria-labelledby="process-title">
      <p class="kicker">How it works</p>
      <h2 id="process-title">Film kaise <span>banegi?</span></h2>
      <div class="process-grid">
        <ol class="shots">
          ${c.steps
            .map((s, i) => `<li data-reveal style="--d:${i * 120}ms"><span class="shot-no">Shot ${i + 1}</span><b>${esc(s.title)}</b><span>${esc(s.body)}</span></li>`)
            .join("\n          ")}
        </ol>
        <div class="clipboard" data-reveal>
          <p class="clip-head">Send him</p>
          <ul>
            ${c.whatToSend.map((w) => `<li><b>${esc(w.title)}</b><span>${esc(w.body)}</span></li>`).join("\n            ")}
          </ul>
        </div>
      </div>
    </section>

    <section class="faq" aria-labelledby="faq-title">
      <p class="kicker">FAQ</p>
      <h2 id="faq-title">Sawaal? <span>Jawaab!</span></h2>
      <div class="qa">
        ${c.faq.map((f) => `<details data-reveal><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("\n        ")}
      </div>
    </section>

    <section class="motto" aria-label="Motto">
      <blockquote data-reveal>
        <p><mark>${esc(c.quote.text)}</mark></p>
        <footer>${esc(c.quote.by)}</footer>
      </blockquote>
    </section>

    <section class="contact alt" id="contact" aria-labelledby="contact-title">
      <svg class="spin-badge" viewBox="0 0 200 200" aria-hidden="true">
        <defs><path id="ring" d="M100,100 m-78,0 a78,78 0 1,1 156,0 a78,78 0 1,1 -156,0" /></defs>
        <text><textPath href="#ring">BOOK JAYESH BHAI ✦ ROLL CAMERA ✦ BOOK JAYESH BHAI ✦ ROLL CAMERA ✦</textPath></text>
        <text x="100" y="114" text-anchor="middle" class="spin-mid">🎬</text>
      </svg>
      <h2 id="contact-title">Lights. Camera. <span>Aapka brief!</span></h2>
      <p>Ad film, corporate film, short film or reels. Tell Jayesh Bhai what you need and he'll come back with a plan and a clear quote.</p>
      <div class="cta">
        <a class="btn primary" href="${wa("Hi Jayesh Bhai, I want to book a shoot.")}" target="_blank" rel="noopener">WhatsApp ${esc(c.contact.phone)}</a>
        <a class="btn" href="tel:${esc(c.contact.phone.replace(/\s/g, ""))}">Call</a>
        <a class="btn" href="mailto:${esc(c.contact.email)}">${esc(c.contact.email)}</a>
        <a class="btn" href="${esc(c.contact.hireForm)}" target="_blank" rel="noopener">Project form ↗</a>
        <a class="btn" href="https://www.instagram.com/${esc(c.contact.instagram)}/" target="_blank" rel="noopener">Instagram</a>
        <a class="btn" href="${esc(c.contact.youtube)}" target="_blank" rel="noopener">YouTube</a>
      </div>
    </section>
`;

const file = here("../v2/index.html");
const page = readFileSync(file, "utf8");
const START = /<!-- content:start[^>]*-->/;
const END = "<!-- content:end -->";
const a = page.search(START);
const b = page.indexOf(END);
if (a < 0 || b < 0) throw new Error("content markers not found in v2/index.html");
const startTag = page.slice(a).match(START)[0];
writeFileSync(file, page.slice(0, a) + startTag + "\n" + html + "    " + page.slice(b));
console.log("v2/index.html: rendered", c.services.length, "services,", c.projects.length, "films,", c.gallery.length, "photos,", c.recognition.length, "awards");
