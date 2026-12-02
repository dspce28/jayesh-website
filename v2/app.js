// Jayesh Bhai: a cartoon face you can pull like taffy.
// The portrait is a 64×64 grid of particles. Each one springs back to its rest
// position, is smoothed against its neighbours, and is pulled toward the drag
// while you hold it. Plain WebGL; no library.

const EXPRESSIONS = { calm: "/media/calm.webp", laugh: "/media/laugh.webp", shock: "/media/shock.webp" };

const LINES = {
  light: [
    "Arre, makeup kharab ho jayega!",
    "Ye scene script mein nahi tha.",
    "Dheere! Continuity hai, bhai.",
    "Haan haan, close-up ready hai.",
    "Gaal nahi, frame pakdo!",
    "Ek aur take? Chalo, theek hai.",
    "Itna pyaar? Sirf ek retake ke liye?",
    "Aaram se, yahi chehra meri USP hai.",
    "Boom mic idhar hai, chehra nahi!",
    "Arre, lighting set ki thi maine!",
    "Rolling… sound… pull mat karo!",
    "Director ka chehra hai, rubber band nahi.",
    "Bade bade deshon mein aisi chhoti chhoti pulls hoti rehti hain, Senorita.",
    "Mogambo… thoda sa khush hua.",
  ],
  strong: [
    "CUT! CUT! Retake!",
    "Bhai, ye VFX budget mein nahi hai!",
    "Itna stretch toh timeline bhi nahi hota.",
    "Ab wide-angle lens ki zaroorat hi nahi.",
    "Anamorphic mode on ho gaya, ji.",
    "Mera chehra 16:9 se 21:9 ho gaya!",
    "Ye toh slow-motion mein bhi dard deta hai.",
    "Stunt double kahan hai?!",
    "Isko kehte hain dramatic zoom.",
    "Bas karo, poster ke liye face chahiye!",
    "Ye shot festival mein jayega, pakka.",
    "Beard is not in the edit, please.",
    "Ye face mujhe de de, Thakur!",
    "Kitne take the? …Kitne?!",
    "Pushpa, I hate retakes!",
    "Jhukega nahi saala… stretch hoga!",
  ],
  tense: [
    "Last warning. Agle take pe pack-up.",
    "Producer ko bulaun?",
    "Patience ka render fail ho raha hai…",
    "Mera BP ab colour grade ho raha hai.",
    "Ek aur pull, aur main walk-out karunga.",
    "Assistant! Meri chai lao, abhi!",
    "Jo darr gaya, samjho pack-up ho gaya.",
    "Tareekh pe tareekh… take pe take!",
  ],
  back: [
    "Okay okay. Take 2. Rolling!",
    "Chai ho gayi. Ab pyaar se, haan?",
    "Fresh face, fresh take.",
    "Makeup touch-up done. Action!",
    "Mogambo khush hua!",
    "Picture abhi baaki hai, mere dost!",
  ],
};

// Feel. Units are "face widths" and seconds.
const N = 64; // grid resolution
const STEP = 1 / 200; // fixed physics step
const K_HOME = 55; // spring back to rest
const DAMP = 3.2; // low damping = overshoot and jiggle
const K_NEIGH = 420; // neighbour smoothing (makes it rubbery)
const K_GRAB = 1400; // how hard the drag holds
const DAMP_GRAB = 30;
const SIGMA = 0.12; // size of the grabbed patch
const MAX_PULL = 0.55;

const $ = (id) => document.getElementById(id);
const stage = $("stage");
const canvas = $("face");
const still = $("still");
const bubble = $("bubble");
const steam = $("steam");
const sign = $("sign");
const hint = $("hint");
const takesEl = $("takes");
const patienceEl = $("patience");
const moodEl = $("mood");

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

let takes = Number(store.get("jb-takes", 0)) || 0;
takesEl.textContent = takes;
$("loader-take").textContent = takes + 1;

// Each kind of line is dealt from a shuffled deck, so nothing repeats until
// every line of that kind has been said, and never twice in a row.
const decks = {};
let lastLine = "";
function line(kind) {
  let deck = decks[kind];
  if (!deck || !deck.length) {
    deck = decks[kind] = [...LINES[kind]];
    for (let i = deck.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    if (deck.length > 1 && deck[deck.length - 1] === lastLine) [deck[0], deck[deck.length - 1]] = [deck[deck.length - 1], deck[0]];
  }
  lastLine = deck.pop();
  return lastLine;
}
let bubbleTimer = 0;
function say(text, ms = 1900) {
  bubble.textContent = text;
  bubble.classList.add("show");
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => bubble.classList.remove("show"), ms);
}

function countTake() {
  takes += 1;
  store.set("jb-takes", takes);
  takesEl.textContent = takes;
  takesEl.classList.remove("bump");
  void takesEl.offsetWidth;
  takesEl.classList.add("bump");
  hint.classList.add("gone");
}

// ---------- patience ----------
let patience = 0;
function moodFor(p) {
  if (p < 0.3) return "Calm";
  if (p < 0.6) return "Getting tense";
  if (p < 0.85) return "Fuming";
  return "About to call pack-up";
}
function renderPatience() {
  patienceEl.style.width = `${Math.round(patience * 100)}%`;
  moodEl.textContent = moodFor(patience);
  steam.classList.toggle("on", patience > 0.7);
}

const loaded = () => document.documentElement.classList.add("loaded");
setTimeout(loaded, 2500); // never trap anyone behind the slate

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const gl = !reduceMotion && canvas.getContext("webgl", { premultipliedAlpha: true, antialias: true, alpha: true });

if (!gl) fallback();
else start(gl);

// ---------- no WebGL / reduced motion: a still that still reacts ----------
function fallback() {
  canvas.remove();
  still.decode?.().catch(() => {}).finally(loaded);
  if (!still.decode) still.addEventListener("load", loaded, { once: true });
  let t = 0;
  stage.addEventListener("click", () => {
    countTake();
    patience = Math.min(1, patience + 0.2);
    renderPatience();
    still.src = EXPRESSIONS.laugh;
    say(line(patience > 0.6 ? "tense" : "light"));
    clearTimeout(t);
    t = setTimeout(() => (still.src = EXPRESSIONS.calm), 1200);
    if (patience >= 1) { patience = 0; setTimeout(renderPatience, 1200); }
  });
}

// ---------- WebGL ----------
function start(gl) {
  document.documentElement.classList.add("webgl");
  canvas.style.touchAction = "pan-y";

  const vs = `
    attribute vec2 aPos; attribute vec2 aUV;
    uniform vec2 uRes; varying vec2 vUV;
    void main() { vUV = aUV; gl_Position = vec4(aPos / (uRes * 0.5), 0.0, 1.0); }`;
  const fs = `
    precision mediump float;
    uniform sampler2D uA; uniform sampler2D uB; uniform float uMix; uniform float uFlush;
    varying vec2 vUV;
    void main() {
      vec4 c = mix(texture2D(uA, vUV), texture2D(uB, vUV), uMix);
      vec3 rgb = c.rgb / max(c.a, 0.0001);
      float skin = clamp(1.0 - (rgb.b - rgb.r) * 4.0, 0.0, 1.0) * smoothstep(0.12, 0.35, rgb.r);
      vec3 red = vec3(min(1.0, rgb.r * 1.05 + 0.2), rgb.g * 0.58, rgb.b * 0.52);
      rgb = mix(rgb, red, uFlush * skin * 0.85);
      gl_FragColor = vec4(rgb * c.a, c.a);
    }`;
  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  const loc = (n) => gl.getUniformLocation(prog, n);
  const uRes = loc("uRes"), uMix = loc("uMix"), uFlush = loc("uFlush");
  gl.uniform1i(loc("uA"), 0);
  gl.uniform1i(loc("uB"), 1);

  // Grid: rest positions in face widths, centred; y up.
  const count = N * N;
  const rest = new Float32Array(count * 2);
  const uv = new Float32Array(count * 2);
  const stiff = new Float32Array(count);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const k = j * N + i;
      const x = i / (N - 1) - 0.5;
      const y = 0.5 - j / (N - 1);
      rest[k * 2] = x;
      rest[k * 2 + 1] = y;
      uv[k * 2] = i / (N - 1);
      uv[k * 2 + 1] = j / (N - 1);
      // Shoulders rest on the desk, so the bottom rows barely move.
      stiff[k] = K_HOME * (1 + 8 * Math.max(0, -0.32 - y) / 0.18);
    }
  }
  const disp = new Float32Array(count * 2);
  const vel = new Float32Array(count * 2);
  const weight = new Float32Array(count);
  const pos = new Float32Array(count * 2);

  const idx = new Uint16Array((N - 1) * (N - 1) * 6);
  let p = 0;
  for (let j = 0; j < N - 1; j++) {
    for (let i = 0; i < N - 1; i++) {
      const a = j * N + i, b = a + 1, c = a + N, d = c + 1;
      idx.set([a, c, b, b, c, d], p);
      p += 6;
    }
  }
  const buf = (target, data, usage) => {
    const b = gl.createBuffer();
    gl.bindBuffer(target, b);
    gl.bufferData(target, data, usage);
    return b;
  };
  const posBuf = buf(gl.ARRAY_BUFFER, pos, gl.DYNAMIC_DRAW);
  const aPos = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
  buf(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
  const aUV = gl.getAttribLocation(prog, "aUV");
  gl.enableVertexAttribArray(aUV);
  gl.vertexAttribPointer(aUV, 2, gl.FLOAT, false, 0, 0);
  buf(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

  // ---------- textures ----------
  const tex = {};
  let alphaMap = null; // 128×128 alpha of the calm face, for hit tests
  const loadImage = (src) => new Promise((res, rej) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });
  const upload = (img) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  let ready = false;
  loadImage(EXPRESSIONS.calm)
    .then((img) => {
      tex.calm = upload(img);
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(img, 0, 0, 128, 128);
      alphaMap = g.getImageData(0, 0, 128, 128).data;
      ready = true;
      loaded();
      setTimeout(() => say("Pull my face. Dekhte hain kitna patience hai."), 900);
      // Nobody has touched him for a while: Sholay to the rescue.
      const startTakes = takes;
      setTimeout(() => {
        if (takes === startTakes && visible && state === "idle") say("Itna sannata kyun hai bhai? Kheencho na!", 2600);
      }, 14000);
      return Promise.all(["laugh", "shock"].map((k) => loadImage(EXPRESSIONS[k]).then((im) => (tex[k] = upload(im)))));
    })
    .catch(() => { canvas.remove(); document.documentElement.classList.remove("webgl"); loaded(); });

  // ---------- expression crossfade ----------
  let face = "calm", prevFace = "calm", fade = 1, faceTimer = 0;
  function setFace(name, holdMs = 0) {
    if (!tex[name]) name = "calm";
    clearTimeout(faceTimer);
    if (name !== face) { prevFace = face; face = name; fade = 0; }
    if (holdMs) faceTimer = setTimeout(() => setFace("calm"), holdMs);
  }

  // ---------- layout ----------
  // The canvas is larger than the stage; the face is sized and centred on the stage.
  let W = 0, H = 0, S = 1, cx = 0, cy = 0, dpr = 1;
  function layout() {
    const r = canvas.getBoundingClientRect();
    const st = stage.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    S = Math.min(st.width * 0.98, st.height * 0.9, 720); // leave headroom for the bubble
    cx = st.left + st.width / 2 - (r.left + W / 2);
    cy = -H / 2 + (r.bottom - st.bottom) + S / 2; // face sits on the desk
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uRes, W, H);
  }
  const ro = new ResizeObserver(layout);
  ro.observe(stage);
  ro.observe(canvas);
  layout();

  // ---------- input ----------
  let grabbing = false, pointerId = null;
  const origin = { x: 0, y: 0 };
  const drag = { x: 0, y: 0 };
  let pull = 0; // 0..1, strength of the current or last pull
  let state = "idle"; // idle | swell | gone | pop
  let stateT = 0;
  let lean = 0, leanV = 0;
  let scale = 1, yOff = 0, yOffV = 0;

  const toFace = (clientX, clientY) => {
    const r = canvas.getBoundingClientRect();
    const gx = clientX - r.left - W / 2;
    const gy = H / 2 - (clientY - r.top);
    return { x: (gx - cx) / S, y: (gy - cy) / S };
  };
  const onFace = (f) => {
    if (!alphaMap || Math.abs(f.x) > 0.5 || Math.abs(f.y) > 0.5) return false;
    const u = Math.min(127, Math.max(0, ((f.x + 0.5) * 128) | 0));
    const v = Math.min(127, Math.max(0, ((0.5 - f.y) * 128) | 0));
    return alphaMap[(v * 128 + u) * 4 + 3] > 80;
  };

  function grab(f) {
    for (let k = 0; k < count; k++) {
      const dx = rest[k * 2] - f.x, dy = rest[k * 2 + 1] - f.y;
      weight[k] = Math.exp(-(dx * dx + dy * dy) / (2 * SIGMA * SIGMA));
    }
  }

  // The head claims every touch; on the shoulders, vertical swipes still scroll.
  canvas.addEventListener("touchstart", (e) => {
    if (state !== "idle" || e.touches.length !== 1) return;
    const f = toFace(e.touches[0].clientX, e.touches[0].clientY);
    if (onFace(f) && f.y > -0.12) e.preventDefault();
  }, { passive: false });

  canvas.addEventListener("pointerdown", (e) => {
    if (!ready || state !== "idle" || grabbing) return;
    const f = toFace(e.clientX, e.clientY);
    if (!onFace(f)) return;
    grabbing = true;
    pointerId = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add("grabbing");
    origin.x = e.clientX; origin.y = e.clientY;
    drag.x = drag.y = 0;
    pull = 0;
    grab(f);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!grabbing || e.pointerId !== pointerId) return;
    let dx = (e.clientX - origin.x) / S, dy = -(e.clientY - origin.y) / S;
    const len = Math.hypot(dx, dy);
    if (len > 0) {
      const soft = MAX_PULL * Math.tanh(len / MAX_PULL); // gets harder the further you go
      dx *= soft / len; dy *= soft / len;
    }
    drag.x = dx; drag.y = dy;
    pull = Math.min(1, Math.hypot(dx, dy) / MAX_PULL);
    if (pull > 0.5 && face !== "shock") setFace("shock");
  });
  const release = (e) => {
    if (!grabbing || (e && e.pointerId !== pointerId)) return;
    grabbing = false;
    canvas.classList.remove("grabbing");
    react(pull);
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("lostpointercapture", release);

  // Arrow keys each yank a different part.
  const KEYS = {
    ArrowLeft: { at: [-0.16, 0.12], kick: [-2.6, 0] },
    ArrowRight: { at: [0.16, 0.12], kick: [2.6, 0] },
    ArrowUp: { at: [0, 0.36], kick: [0, 2.8] },
    ArrowDown: { at: [0, -0.06], kick: [0, -2.4] },
  };
  canvas.addEventListener("keydown", (e) => {
    const k = KEYS[e.key];
    if (!k || !ready || state !== "idle") return;
    e.preventDefault();
    grab({ x: k.at[0], y: k.at[1] });
    for (let i = 0; i < count; i++) {
      vel[i * 2] += k.kick[0] * weight[i];
      vel[i * 2 + 1] += k.kick[1] * weight[i];
    }
    react(0.45);
  });

  function react(s) {
    if (s < 0.02) { setFace("laugh", 900); return; } // a tap is a tickle
    countTake();
    patience = Math.min(1, patience + 0.07 + 0.14 * s);
    renderPatience();
    if (patience >= 1) { burst(); return; }
    if (patience > 0.65) { setFace("shock", 1600); say(line("tense")); }
    else if (s > 0.5) { setFace("shock", 700); setTimeout(() => state === "idle" && setFace("laugh", 1500), 700); say(line("strong")); }
    else { setFace("laugh", 1700); say(line("light")); }
  }

  // ---------- the blow-up ----------
  function burst() {
    state = "swell"; stateT = 0;
    setFace("shock");
    say("BAS! PACK-UP!", 1200);
  }
  function explode() {
    state = "gone"; stateT = 0;
    steam.classList.remove("on");
    const r = stage.getBoundingClientRect();
    const fx = r.width / 2, top = r.height - S * 0.55;
    const bits = ["CUT!", "CUT!", "RETAKE", "TAKE 2", "", "", "", "", "", ""];
    for (let i = 0; i < 18; i++) {
      const el = document.createElement("span");
      const word = bits[i % bits.length];
      el.className = word ? "confetti" : "confetti chip";
      el.textContent = word;
      el.style.left = `${fx}px`;
      el.style.top = `${top}px`;
      stage.appendChild(el);
      const a = Math.random() * Math.PI * 2, d = 120 + Math.random() * Math.min(r.width, 420) * 0.6;
      el.animate(
        [
          { transform: "translate(-50%,-50%) scale(0.4) rotate(0)", opacity: 1 },
          { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d * 0.7 + 160}px)) scale(1.1) rotate(${(Math.random() - 0.5) * 720}deg)`, opacity: 0 },
        ],
        { duration: 1100 + Math.random() * 500, easing: "cubic-bezier(.2,.7,.4,1)" },
      ).onfinish = () => el.remove();
    }
    sign.classList.remove("hide");
    sign.classList.add("show");
    let n = 3;
    const cd = $("countdown");
    cd.textContent = n;
    const tick = setInterval(() => {
      n -= 1;
      if (n > 0) { cd.textContent = n; return; }
      clearInterval(tick);
      sign.classList.replace("show", "hide");
      patience = 0;
      renderPatience();
      state = "pop"; stateT = 0;
      scale = 1; yOff = -1.05; yOffV = 0;
      disp.fill(0); vel.fill(0);
      setFace("laugh", 1800);
      setTimeout(() => say(line("back")), 350);
    }, 1000);
  }

  sign.addEventListener("animationend", () => sign.classList.remove("hide"));

  // ---------- simulation ----------
  function step(dt) {
    for (let k = 0; k < count; k++) {
      const i = k % N, j = (k / N) | 0;
      const x2 = k * 2, y2 = x2 + 1;
      let sx = 0, sy = 0, n = 0;
      if (i > 0) { sx += disp[x2 - 2]; sy += disp[y2 - 2]; n++; }
      if (i < N - 1) { sx += disp[x2 + 2]; sy += disp[y2 + 2]; n++; }
      if (j > 0) { sx += disp[x2 - 2 * N]; sy += disp[y2 - 2 * N]; n++; }
      if (j < N - 1) { sx += disp[x2 + 2 * N]; sy += disp[y2 + 2 * N]; n++; }
      const lx = sx / n - disp[x2], ly = sy / n - disp[y2];
      let ax = -stiff[k] * disp[x2] - DAMP * vel[x2] + K_NEIGH * lx;
      let ay = -stiff[k] * disp[y2] - DAMP * vel[y2] + K_NEIGH * ly;
      if (grabbing) {
        const w = weight[k];
        ax += w * (K_GRAB * (drag.x - disp[x2]) - DAMP_GRAB * vel[x2]);
        ay += w * (K_GRAB * (drag.y - disp[y2]) - DAMP_GRAB * vel[y2]);
      }
      vel[x2] += ax * dt; vel[y2] += ay * dt;
    }
    for (let k = 0; k < count * 2; k++) disp[k] += vel[k] * dt;

    // The whole head leans into the pull and wobbles back.
    const leanTarget = grabbing ? Math.max(-0.22, Math.min(0.22, -drag.x * 0.45)) : 0;
    leanV += (90 * (leanTarget - lean) - 7 * leanV) * dt;
    lean += leanV * dt;

    if (state === "pop") {
      yOffV += (-120 * yOff - 9 * yOffV) * dt;
      yOff += yOffV * dt;
    }
    if (!grabbing && state === "idle") patience = Math.max(0, patience - 0.035 * dt);
  }

  // ---------- frame ----------
  let last = performance.now(), acc = 0, visible = true, uiT = 0;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(stage);

  function draw(now) {
    requestAnimationFrame(draw);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!ready || !visible || document.hidden) return;

    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    stateT += dt;
    fade = Math.min(1, fade + dt / 0.12);

    let shakeX = 0;
    if (state === "swell") {
      const t = Math.min(1, stateT / 0.85);
      scale = 1 + 0.32 * t * t;
      shakeX = (Math.random() - 0.5) * 0.02 * t;
      if (t >= 1) explode();
    } else if (state === "pop" && stateT > 1.6) {
      state = "idle"; yOff = 0;
    }
    if (state === "gone") { gl.clear(gl.COLOR_BUFFER_BIT); return; }

    // Throttle DOM writes for the slowly decaying bar.
    uiT += dt;
    if (uiT > 0.25) { uiT = 0; renderPatience(); }

    const breathe = state === "idle" ? 1 + 0.006 * Math.sin(now / 520) : 1;
    for (let k = 0; k < count; k++) {
      const x2 = k * 2;
      const rx = rest[x2], ry = rest[x2 + 1];
      // Bend from the desk up: the top of the head leans most.
      const h = ry + 0.5;
      const a = lean * h;
      const ca = Math.cos(a), sa = Math.sin(a);
      let x = rx + disp[x2], y = ry + disp[x2 + 1] + 0.5;
      const bx = x * ca - y * sa, by = x * sa + y * ca;
      x = (bx * scale + shakeX) * S + cx;
      y = (by * scale * breathe - 0.5 + yOff) * S + cy;
      pos[x2] = x;
      pos[x2 + 1] = y;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, pos);

    const flush = state === "swell" ? 1 : Math.max(0, Math.min(1, (patience - 0.35) / 0.6));
    gl.uniform1f(uFlush, flush);
    gl.uniform1f(uMix, fade);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex[prevFace] || tex.calm);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, tex[face] || tex.calm);

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
  }
  requestAnimationFrame(draw);
}
