// Jayesh Bhai: a cartoon face you can pull like taffy.
// The portrait is a 64×64 grid of particles. Each one springs back to its rest
// position, is smoothed against its neighbours, and is pulled toward the drag
// while you hold it. Plain WebGL; no library.

// Faces, all the same framing so a swap never jumps. Loaded in this order:
// the ones a first pull needs come first.
const FACES = ["calm", "ouch", "laugh", "shock", "angry", "blink", "wink", "smug", "dizzy", "cry", "tongue"];
const EXPRESSIONS = Object.fromEntries(FACES.map((f) => [f, `/media/${f}.webp`]));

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
  cry: [
    "Pushpa, I hate tears…",
    "Itna dard? Ye toh emotional scene ban gaya.",
    "Mere aansu bhi slow-motion mein girte hain.",
    "Kuch kuch hota hai… dard hota hai!",
  ],
  dizzy: [
    "Duniya gol hai… aur ghoom rahi hai!",
    "Kitne taare! Ye toh poori star cast hai.",
    "Chakkar aa rahe hain… cut bolo, cut!",
    "Ab toh 360° shot ho gaya.",
  ],
  tap: [
    "Hehe, gudgudi mat karo!",
    "Wink wink. Booking ke liye WhatsApp karo.",
    "Bas itna hi? Zor se kheencho na!",
    "Ek tap = ek take. Chalo.",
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
const N = 48; // grid resolution of the bust surface
const STEP = 1 / 120; // fixed physics step
const MAX_PULL = 0.55;
const CAM = 3.0; // camera distance for the perspective
// Springs tuned to settle with one soft overshoot: premium, not wobbly.
const K_TURN = 70, C_TURN = 12;
const K_PINCH = 140, C_PINCH = 21;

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

// ---------- WebGL: a lit 3D bust ----------
// The cut-out portrait is wrapped on a curved surface (rounded head, nose,
// shoulders), rotated in 3D with perspective, and lit from the top left with
// a rim light in the theme colour. Pulling turns the head toward your finger,
// stretches it a little and pinches the spot you hold; letting go springs it
// back. Expressions crossfade on top.
function start(gl) {
  document.documentElement.classList.add("webgl");
  canvas.style.touchAction = "pan-y";

  const vs = `
    attribute vec3 aPos; attribute vec2 aUV; attribute vec3 aNrm;
    uniform vec2 uRes;
    varying vec2 vUV; varying vec3 vN;
    void main() {
      vUV = aUV; vN = aNrm;
      gl_Position = vec4(aPos.xy / (uRes * 0.5), 0.5 - aPos.z * 0.4, 1.0);
    }`;
  const fs = `
    precision mediump float;
    uniform sampler2D uA; uniform sampler2D uB; uniform float uMix; uniform float uFlush;
    uniform vec3 uRim; uniform vec3 uLight;
    varying vec2 vUV; varying vec3 vN;
    void main() {
      vec4 c = mix(texture2D(uA, vUV), texture2D(uB, vUV), uMix);
      if (c.a < 0.01) discard;
      vec3 rgb = c.rgb / c.a;
      float skin = clamp(1.0 - (rgb.b - rgb.r) * 4.0, 0.0, 1.0) * smoothstep(0.12, 0.35, rgb.r);
      vec3 red = vec3(min(1.0, rgb.r * 1.05 + 0.2), rgb.g * 0.58, rgb.b * 0.52);
      rgb = mix(rgb, red, uFlush * skin * 0.85);
      vec3 n = normalize(vN);
      float lam = max(dot(n, uLight), 0.0);
      float spec = pow(max(dot(reflect(-uLight, n), vec3(0.0, 0.0, 1.0)), 0.0), 26.0);
      float rim = pow(1.0 - max(n.z, 0.0), 2.2);
      rgb = rgb * (0.8 + 0.3 * lam) + spec * 0.14 + uRim * rim * 0.55;
      gl_FragColor = vec4(rgb * c.a, c.a);
    }`;
  const compile = (type, s) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, s);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    return sh;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  const loc = (n) => gl.getUniformLocation(prog, n);
  const uRes = loc("uRes"), uMix = loc("uMix"), uFlush = loc("uFlush"), uRim = loc("uRim"), uLight = loc("uLight");
  gl.uniform1i(loc("uA"), 0);
  gl.uniform1i(loc("uB"), 1);
  {
    const l = [-0.45, 0.55, 0.7], m = Math.hypot(...l);
    gl.uniform3f(uLight, l[0] / m, l[1] / m, l[2] / m);
  }

  // ---------- the bust surface ----------
  // Face coordinates: x right, y up, centred, in face widths. Measured on the
  // cut-out: head centre (0, 0.2), eyes at y 0.17, nose tip at y 0.09.
  const count = N * N;
  const rest = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const headW = new Float32Array(count); // 1 on the head, 0 on the shoulders
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const k = j * N + i;
      const x = i / (N - 1) - 0.5;
      const y = 0.5 - j / (N - 1);
      const e = 1 - (x / 0.27) ** 2 - ((y - 0.2) / 0.31) ** 2;
      const head = e > 0 ? 0.17 * Math.sqrt(e) : 0;
      const nose = 0.04 * Math.exp(-(x * x + (y - 0.09) ** 2) / (2 * 0.035 * 0.035));
      const body = 0.09 * Math.max(0, 1 - (x / 0.56) ** 2) * (y < 0.02 ? 1 : Math.max(0, 1 - (y - 0.02) / 0.1));
      rest[k * 3] = x;
      rest[k * 3 + 1] = y;
      rest[k * 3 + 2] = Math.max(head + nose, body);
      uv[k * 2] = i / (N - 1);
      uv[k * 2 + 1] = j / (N - 1);
      const t = Math.min(1, Math.max(0, (y + 0.12) / 0.17));
      headW[k] = t * t * (3 - 2 * t);
    }
  }
  const pinchW = new Float32Array(count);
  const pos = new Float32Array(count * 3); // transformed, in face widths
  const scr = new Float32Array(count * 3); // projected, in CSS pixels
  const nrm = new Float32Array(count * 3);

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
  const attr = (name, size, buffer) => {
    const l = gl.getAttribLocation(prog, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(l);
    gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0);
  };
  const posBuf = buf(gl.ARRAY_BUFFER, scr, gl.DYNAMIC_DRAW);
  attr("aPos", 3, posBuf);
  attr("aUV", 2, buf(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW));
  const nrmBuf = buf(gl.ARRAY_BUFFER, nrm, gl.DYNAMIC_DRAW);
  attr("aNrm", 3, nrmBuf);
  buf(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

  // Rim light follows the lighting gel.
  const rimColor = () => {
    const c = getComputedStyle(document.documentElement).getPropertyValue("--red").trim() || "#e0442e";
    const m = c.match(/^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i);
    if (m) gl.uniform3f(uRim, parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255);
  };
  rimColor();
  new MutationObserver(rimColor).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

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
      // One at a time, in FACES order, so the faces a first pull needs arrive first.
      return FACES.slice(1).reduce((chain, k) => chain.then(() => loadImage(EXPRESSIONS[k]).then((im) => (tex[k] = upload(im))).catch(() => {})), Promise.resolve());
    })
    .catch(() => { canvas.remove(); document.documentElement.classList.remove("webgl"); loaded(); });

  // ---------- expression crossfade ----------
  let face = "calm", prevFace = "calm", fade = 1, fadeTime = 0.14, faceTimer = 0;
  function setFace(name, holdMs = 0, xfade = 0.14) {
    if (!tex[name]) name = name === "ouch" || name === "angry" ? "shock" : "calm"; // until it has loaded
    if (!tex[name]) name = "calm";
    clearTimeout(faceTimer);
    if (name !== face) { prevFace = face; face = name; fade = 0; fadeTime = xfade; }
    if (holdMs) faceTimer = setTimeout(() => setFace("calm"), holdMs);
  }
  const pickFace = (...names) => names[(Math.random() * names.length) | 0];
  // He blinks every few seconds while resting.
  (function blink() {
    setTimeout(() => {
      if (face === "calm" && state === "idle" && !grabbing && tex.blink) {
        setFace("blink", 0, 0.05);
        setTimeout(() => face === "blink" && setFace("calm", 0, 0.07), 130);
      }
      blink();
    }, 2600 + Math.random() * 3400);
  })();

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
  const hover = { x: 0, y: 0, on: false };
  let pull = 0; // 0..1, strength of the current or last pull
  let state = "idle"; // idle | swell | gone | pop
  let stateT = 0;
  // Spring state: head yaw / pitch / roll (radians), pinch offset, stretch.
  const turn = { yaw: 0, pitch: 0, roll: 0, vy: 0, vp: 0, vr: 0 };
  const pinch = { x: 0, y: 0, vx: 0, vy: 0 };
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
    const s2 = 2 * 0.11 * 0.11;
    for (let k = 0; k < count; k++) {
      const dx = rest[k * 3] - f.x, dy = rest[k * 3 + 1] - f.y;
      pinchW[k] = Math.exp(-(dx * dx + dy * dy) / s2);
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
  // His head follows the cursor when you're just hovering nearby.
  addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const f = toFace(e.clientX, e.clientY);
    hover.x = Math.max(-1, Math.min(1, f.x / 0.9));
    hover.y = Math.max(-1, Math.min(1, (f.y - 0.15) / 0.9));
    hover.on = true;
  }, { passive: true });
  document.addEventListener("pointerleave", () => { hover.on = false; });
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
    // Being pulled hurts; a really hard pull is a shock.
    const want = pull > 0.85 ? "shock" : pull > 0.25 ? "ouch" : face;
    if (want !== face) setFace(want);
  });
  const release = (e) => {
    if (!grabbing || (e && e.pointerId !== pointerId)) return;
    grabbing = false;
    canvas.classList.remove("grabbing");
    // A flick: carry the pull's momentum into the spring.
    turn.vy += drag.x * 3;
    turn.vp += -drag.y * 2;
    react(pull);
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("lostpointercapture", release);

  // Arrow keys turn his head.
  const KEYS = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] };
  canvas.addEventListener("keydown", (e) => {
    const k = KEYS[e.key];
    if (!k || !ready || state !== "idle") return;
    e.preventDefault();
    turn.vy += k[0];
    turn.vp += k[1];
    react(0.45);
  });

  function react(s) {
    if (s < 0.02) { // a tap is a tickle
      setFace(pickFace("wink", "tongue", "laugh"), 1100);
      if (Math.random() < 0.5) say(line("tap"), 1500);
      return;
    }
    countTake();
    patience = Math.min(1, patience + 0.07 + 0.14 * s);
    renderPatience();
    if (patience >= 1) { burst(); return; }
    if (patience > 0.65) {
      if (Math.random() < 0.35) { setFace("cry", 2000); say(line("cry"), 2000); }
      else { setFace("angry", 1700); say(line("tense")); }
    } else if (s > 0.8) {
      setFace("dizzy", 1800); say(line("dizzy"), 1900);
    } else if (s > 0.5) {
      setFace("shock", 650);
      setTimeout(() => state === "idle" && setFace(pickFace("laugh", "smug"), 1400), 650);
      say(line("strong"));
    } else {
      setFace(pickFace("laugh", "smug", "laugh", "tongue"), 1700); say(line("light"));
    }
  }

  // ---------- the blow-up ----------
  function burst() {
    state = "swell"; stateT = 0;
    setFace("angry");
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
      Object.assign(turn, { yaw: 0, pitch: 0, roll: 0, vy: 0, vp: 0, vr: 0 });
      Object.assign(pinch, { x: 0, y: 0, vx: 0, vy: 0 });
      setFace("laugh", 1800);
      setTimeout(() => say(line("back")), 350);
    }, 1000);
  }

  sign.addEventListener("animationend", () => sign.classList.remove("hide"));

  // ---------- springs ----------
  let idleT = 0;
  function step(dt) {
    idleT += dt;
    let ty, tp, tr, px, py;
    if (grabbing) {
      ty = Math.max(-0.5, Math.min(0.5, drag.x * 1.25));
      tp = Math.max(-0.34, Math.min(0.34, -drag.y * 0.95));
      tr = -drag.x * 0.22;
      px = drag.x * 0.1; py = drag.y * 0.1;
    } else if (hover.on) {
      ty = hover.x * 0.24; tp = -hover.y * 0.14; tr = -hover.x * 0.04; px = py = 0;
    } else {
      ty = Math.sin(idleT * 0.5) * 0.08; tp = Math.sin(idleT * 0.37) * 0.04; tr = 0; px = py = 0;
    }
    turn.vy += (K_TURN * (ty - turn.yaw) - C_TURN * turn.vy) * dt;
    turn.vp += (K_TURN * (tp - turn.pitch) - C_TURN * turn.vp) * dt;
    turn.vr += (K_TURN * (tr - turn.roll) - C_TURN * turn.vr) * dt;
    turn.yaw += turn.vy * dt; turn.pitch += turn.vp * dt; turn.roll += turn.vr * dt;
    pinch.vx += (K_PINCH * (px - pinch.x) - C_PINCH * pinch.vx) * dt;
    pinch.vy += (K_PINCH * (py - pinch.y) - C_PINCH * pinch.vy) * dt;
    pinch.x += pinch.vx * dt; pinch.y += pinch.vy * dt;

    if (state === "pop") {
      yOffV += (-120 * yOff - 14 * yOffV) * dt;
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
    fade = Math.min(1, fade + dt / fadeTime);

    let shakeX = 0;
    if (state === "swell") {
      const t = Math.min(1, stateT / 0.85);
      scale = 1 + 0.32 * t * t;
      shakeX = (Math.random() - 0.5) * 0.02 * t;
      if (t >= 1) explode();
    } else if (state === "pop" && stateT > 1.6) {
      state = "idle"; yOff = 0;
    }
    if (state === "gone") { gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); return; }

    // Throttle DOM writes for the slowly decaying bar.
    uiT += dt;
    if (uiT > 0.25) { uiT = 0; renderPatience(); }

    // Pose: the head turns about the neck; the shoulders follow a quarter of it.
    const breathe = state === "idle" ? 1 + 0.006 * Math.sin(now / 520) : 1;
    const plen = Math.hypot(pinch.x, pinch.y);
    const stretch = 1 + Math.min(0.07, plen * 0.6); // a hint of stretch along the pull
    const ux = plen > 1e-4 ? pinch.x / plen : 0, uy = plen > 1e-4 ? pinch.y / plen : 0;
    const PY = -0.06; // neck pivot height
    for (let k = 0; k < count; k++) {
      const k3 = k * 3;
      const hw = headW[k];
      let x = rest[k3], y = rest[k3 + 1] - PY, z = rest[k3 + 2];
      // pinch: the held spot follows the finger and puffs toward the camera
      const w = pinchW[k];
      x += pinch.x * w; y += pinch.y * w; z += plen * w * 0.35;
      // stretch the head along the pull direction
      if (hw > 0) {
        const along = (x * ux + y * uy) * (stretch - 1) * hw;
        x += ux * along; y += uy * along;
      }
      const yaw = turn.yaw * (0.25 + 0.75 * hw), pitch = turn.pitch * hw, roll = turn.roll * (0.3 + 0.7 * hw);
      // roll (z), pitch (x), yaw (y)
      let c = Math.cos(roll), s = Math.sin(roll);
      let x1 = x * c - y * s, y1 = x * s + y * c;
      c = Math.cos(pitch); s = Math.sin(pitch);
      let y2 = y1 * c - z * s, z2 = y1 * s + z * c;
      c = Math.cos(yaw); s = Math.sin(yaw);
      const x3 = x1 * c + z2 * s, z3 = -x1 * s + z2 * c;
      pos[k3] = (x3 * scale + shakeX);
      pos[k3 + 1] = ((y2 + PY + 0.5) * scale * breathe - 0.5 + yOff);
      pos[k3 + 2] = z3 * scale;
    }
    // normals from the posed surface, then perspective to pixels
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const k = j * N + i, k3 = k * 3;
        const l = (i > 0 ? k - 1 : k) * 3, r = (i < N - 1 ? k + 1 : k) * 3;
        const u = (j > 0 ? k - N : k) * 3, d = (j < N - 1 ? k + N : k) * 3;
        const ax = pos[r] - pos[l], ay = pos[r + 1] - pos[l + 1], az = pos[r + 2] - pos[l + 2];
        const bx = pos[u] - pos[d], by = pos[u + 1] - pos[d + 1], bz = pos[u + 2] - pos[d + 2];
        nrm[k3] = ay * bz - az * by;
        nrm[k3 + 1] = az * bx - ax * bz;
        nrm[k3 + 2] = ax * by - ay * bx;
        const f = CAM / (CAM - pos[k3 + 2]);
        scr[k3] = pos[k3] * f * S + cx;
        scr[k3 + 1] = (pos[k3 + 1] * f) * S + cy;
        scr[k3 + 2] = pos[k3 + 2];
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, scr);
    gl.bindBuffer(gl.ARRAY_BUFFER, nrmBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, nrm);

    const flush = state === "swell" ? 1 : Math.max(0, Math.min(1, (patience - 0.35) / 0.6));
    gl.uniform1f(uFlush, flush);
    gl.uniform1f(uMix, fade);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex[prevFace] || tex.calm);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, tex[face] || tex.calm);

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
  }
  requestAnimationFrame(draw);
}
