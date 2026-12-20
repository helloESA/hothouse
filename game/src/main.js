// HOTHOUSE — a night keeper's torch grows the vines that seal the gate,
// and something nests in what you grew. Original canvas horror, offline,
// keyboard + mouse. 6 wings · 36 beds · 12 species · 6 nights · 24 feats.
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const W = 1152, H = 720;
cv.width = W; cv.height = H;
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || '';
const SEED = parseInt(params.get('seed') || '7', 10) || 7;

function mulberry(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
const fmt = n => Math.round(n).toLocaleString('en-US');

const WINGS = [
  { name: 'FERN HALL', icon: '🌿', obstacle: 'vines grow fast', vine: 1.5, expo: 0.8, dark: 0 },
  { name: 'ORCHID VAULT', icon: '🌸', obstacle: 'pitch dark, short cone', vine: 1.0, expo: 0.95, dark: 1 },
  { name: 'CARNIVORE ROW', icon: '🪴', obstacle: 'jumpscares come often', vine: 1.1, expo: 1.45, dark: 0 },
  { name: 'CACTUS DRY WING', icon: '🌵', obstacle: 'thorns cost health', vine: 0.9, expo: 1.0, dark: 0, thorn: 1 },
  { name: 'FLOODED BEDS', icon: '💧', obstacle: 'slow feet, loud water', vine: 1.0, expo: 1.15, dark: 0, flood: 1 },
  { name: 'MOTHER TREE', icon: '🌳', obstacle: 'final night — it is angry', vine: 1.35, expo: 1.7, dark: 1, mother: 1 },
];
const SPECIES = [
  ['🌿', 'Glass Fern'], ['🌸', 'Moth Orchid'], ['🌵', 'Widow Cactus'], ['🪴', 'Pitcher Maw'],
  ['🌺', 'Corpse Flower'], ['🍄', 'Lantern Fungus'], ['🌻', 'Night Sunflower'], ['🌷', 'Blood Tulip'],
  ['🪷', 'Drowned Lotus'], ['🌾', 'Whisper Reed'], ['🍃', 'Mirror Ivy'], ['🌲', 'Mother Sapling'],
];
const FEATS = [
  ['First Prune', 'prune a vine once'], ['Prune Master', '10 prune saves'], ['It Blinked First', 'survive 2 jumpscares in a night'],
  ['Dark Streak ×5', 'reach a ×5 multiplier'], ['Seed Keeper', 'collect 10 seeds'], ['Night One Done', 'escape night 1'],
  ['Halfway Haunted', 'escape night 3'], ['Mother Tree', 'escape night 6'], ['Botanist', 'discover 6 species'],
  ['Full Codex', 'discover all 12 species'], ['Untouched', 'escape with full health'], ['Gate Runner', 'escape with 2:00 to spare'],
  ['Battery Miser', 'escape with 50% battery'], ['Go Dark', 'stay dark 30s in a night'], ['Close Call', 'survive at 1 heart'],
  ['Vine Whisperer', 'prune a fully sealed door'], ['Quiet Feet', 'escape Flooded Beds'], ['Thorn Walker', 'escape Cactus Dry Wing'],
  ['Orchid Ghost', 'escape Orchid Vault'], ['Carnivore Bait', 'survive 3 jumpscares total'], ['Score 5,000', 'reach 5,000 total score'],
  ['Score 15,000', 'reach 15,000 total score'], ['All Grades A', 'grade A or better on 3 nights'], ['It Knows You', 'hear it whisper your name'],
];

// ---- persistent progress (best effort; game works without it) ----
const save = { unlocked: 1, grades: {}, codex: [], feats: [], totalScore: 0, seeds: 0, prunes: 0, scaresSurvived: 0 };
try { Object.assign(save, JSON.parse(localStorage.getItem('hothouse-save') || '{}')); } catch (e) { /* offline/private mode */ }
function persist() { try { localStorage.setItem('hothouse-save', JSON.stringify(save)); } catch (e) { /* ignore */ } }

// ---- audio: original WebAudio synthesis, sound as information ----
let AC = null;
function audio() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } } if (AC && AC.state === 'suspended') AC.resume(); return AC; }
function tone(f, dur, type = 'sine', vol = 0.12, slide = 0) {
  const ac = audio(); if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, ac.currentTime);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), ac.currentTime + dur);
  g.gain.setValueAtTime(vol, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + dur);
}
function noise(dur, vol = 0.1, freq = 800) {
  const ac = audio(); if (!ac) return;
  const len = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource(); src.buffer = buf;
  const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = ac.createGain(); g.gain.value = vol;
  src.connect(f).connect(g).connect(ac.destination); src.start();
}
const sfx = {
  prune: () => { noise(0.12, 0.16, 2400); tone(620, 0.1, 'triangle', 0.08, -260); },
  point: m => tone(660 + m * 90, 0.16, 'sine', 0.1),
  seed: () => tone(980, 0.12, 'sine', 0.09, 240),
  rustle: () => noise(0.35, 0.05, 500),
  crack: () => { noise(0.25, 0.22, 3200); tone(140, 0.4, 'sawtooth', 0.12, -80); },
  scare: () => { tone(880, 0.5, 'sawtooth', 0.16, -620); noise(0.5, 0.2, 1400); },
  breath: () => noise(0.7, 0.045, 380),
  heart: () => { tone(58, 0.14, 'sine', 0.2); setTimeout(() => tone(52, 0.12, 'sine', 0.15), 170); },
  gate: () => { tone(392, 0.3, 'triangle', 0.12); setTimeout(() => tone(587, 0.4, 'triangle', 0.12), 160); },
  feat: () => { tone(784, 0.18, 'sine', 0.1); setTimeout(() => tone(1046, 0.28, 'sine', 0.1), 140); },
  water: () => noise(0.5, 0.07, 900),
  whisper: () => { noise(0.9, 0.06, 1700); tone(1180, 0.8, 'sine', 0.025, -420); },
};

// ---- state ----
let screen = 'title'; // title | map | codex | play | debrief | dead
let buttons = [];
const keys = {};
const mouse = { x: W * 0.7, y: H * 0.45, down: false };
let G = null; // night state
let toast = null; // feat toast
let tGlobal = 0;

function newNight(n) {
  const rng = mulberry(SEED * 100 + n * 17);
  const wing = WINGS[n - 1];
  const beds = [];
  const cols = [300, 565, 830], rows = [405, 565];
  let bi = 0;
  for (const ry of rows) for (const cx of cols) {
    beds.push({
      x: cx + (rng() - 0.5) * 36, y: ry + (rng() - 0.5) * 22, w: 215, h: 78,
      species: (bi * 2 + n + Math.floor(rng() * 2)) % 12, growth: rng() * 0.5,
      water: false, needWater: false, shake: 0, seed: rng(),
    });
    bi++;
  }
  const need = 2 + Math.ceil(n / 2) + (wing.mother ? 1 : 0);
  const order = beds.map((_, i) => i).sort(() => rng() - 0.5);
  for (let i = 0; i < need; i++) beds[order[i]].needWater = true;
  const nest = order[need % 6];
  const pickups = [];
  const kinds = ['seed', 'battery', 'shears', 'seed'];
  kinds.forEach((k, i) => { const b = beds[order[(i + 2) % 6]]; pickups.push({ kind: k, x: b.x + (rng() - 0.5) * 120, y: b.y + 52, taken: false, bob: rng() * 6 }); });
  return {
    night: n, wing, beds, nest, pickups,
    px: 150, py: 560, aim: -0.4, light: true, battery: 100, shears: 3, health: 4,
    timer: 360, doorVine: 0.08, vineRate: 0, exposure: 0, warn: 0, warnState: '',
    thing: { x: beds[nest].x, y: beds[nest].y - 30, home: nest, creep: 0 },
    score: 0, mult: 1, streakT: 0, darkT: 0, popups: [], banner: '', bannerT: 0,
    stats: { prune: 0, pruneSave: 0, species: 0, dark: 0, scareSurvived: 0, seeds: 0, grade: 0 },
    watered: 0, need, gateOpen: false, scareT: 0, crack: 0, hurtCd: 0, heartT: 0, breathT: 0,
    tutorial: n === 1 ? 0 : 99, cause: '', whispered: false, elapsed: 0, shakeT: 0,
  };
}
function addScore(base, label, x, y, mult = true) {
  const pts = Math.round(base * (mult ? G.mult : 1));
  G.score += pts;
  G.popups.push({ text: `+${fmt(pts)} ${label}`, x, y, t: 0 });
  sfx.point(G.mult);
  return pts;
}
function banner(text) { G.banner = text; G.bannerT = 2.6; }
function unlockFeat(name) {
  if (save.feats.includes(name)) return;
  save.feats.push(name); persist();
  if (G) G.featOpened = name;
  toast = { text: `🏆 FEAT OPENED — ${name}`, t: 0 };
  sfx.feat();
}
function checkFeats() {
  const s = G ? G.stats : null;
  if (save.prunes >= 1) unlockFeat('First Prune');
  if (save.prunes >= 10) unlockFeat('Prune Master');
  if (s && s.scareSurvived >= 2) unlockFeat('It Blinked First');
  if (G && G.mult >= 5) unlockFeat('Dark Streak ×5');
  if (save.seeds >= 10) unlockFeat('Seed Keeper');
  if (save.codex.length >= 6) unlockFeat('Botanist');
  if (save.codex.length >= 12) unlockFeat('Full Codex');
  if (save.scaresSurvived >= 3) unlockFeat('Carnivore Bait');
  if (save.totalScore >= 5000) unlockFeat('Score 5,000');
  if (save.totalScore >= 15000) unlockFeat('Score 15,000');
  if (Object.values(save.grades).filter(g => g === 'S' || g === 'A').length >= 3) unlockFeat('All Grades A');
}

// ---- update ----
function keeperScale() { return 1.02 + (G.py - 330) / 338 * 0.42; }
function torchPos() { const s = keeperScale(); return { x: G.px + Math.cos(G.aim) * 58 * s, y: G.py - 104 * s + Math.sin(G.aim) * 52 * s }; }
function inCone(x, y) {
  if (!G.light || G.battery <= 0) return false;
  const t = torchPos();
  const d = dist(t.x, t.y, x, y);
  const len = coneLen();
  if (d > len) return false;
  let a = Math.atan2(y - t.y, x - t.x) - G.aim;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return Math.abs(a) < 0.44;
}
function coneLen() {
  const base = G.wing.dark ? 400 : 520;
  return base * (0.45 + 0.55 * clamp(G.battery / 60, 0, 1));
}
function thingDist() { return dist(G.px, G.py, G.thing.x, G.thing.y) / 62; } // metres-ish

function update(dt) {
  if (screen !== 'play' || !G) return;
  G.elapsed += dt;
  G.timer -= dt;
  if (G.timer <= 0) return die('Mother Thorn locked the gate. The vines kept you.');
  // movement
  let mx = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
  let my = (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0);
  const flooded = G.wing.flood && G.py > 500;
  const speed = (flooded ? 128 : 205) * (G.light ? 1 : 0.92);
  if (mx || my) {
    const m = Math.hypot(mx, my);
    G.px = clamp(G.px + mx / m * speed * dt, 80, 1085);
    G.py = clamp(G.py + my / m * speed * dt, 330, 668);
    if (flooded && Math.random() < dt * 2) { sfx.water(); G.exposure = clamp(G.exposure + 0.012, 0, 1); }
    if (G.tutorial === 0) G.tutorial = 1;
  }
  G.aim = Math.atan2(mouse.y - (G.py - 104 * keeperScale()), mouse.x - G.px);
  // light / battery / dark streak
  if (G.light && G.battery > 0) {
    G.battery = Math.max(0, G.battery - dt * 1.15);
    if (G.battery === 0) banner('🔦 THE TORCH DIES — FIND A BATTERY');
    G.streakT = 0;
  } else {
    G.darkT += dt; G.stats.dark += dt; G.streakT += dt;
    if (G.streakT >= 5) { G.streakT -= 5; addScore(10, 'DARK STREAK', G.px, G.py - 110, false); }
    if (G.stats.dark >= 30) unlockFeat('Go Dark');
    // it creeps closer in the dark
    const d = dist(G.px, G.py, G.thing.x, G.thing.y);
    if (d > 120) {
      const sp = 26 + G.night * 5;
      G.thing.x += (G.px - G.thing.x) / d * sp * dt;
      G.thing.y += (G.py - G.thing.y) / d * sp * dt;
      G.thing.creep = 1;
    }
  }
  // beds in cone: growth, species, vine pressure
  let litBeds = 0;
  for (const b of G.beds) {
    b.shake = Math.max(0, b.shake - dt * 2);
    if (inCone(b.x, b.y - 20)) {
      litBeds++;
      const before = Math.floor(b.growth);
      b.growth = clamp(b.growth + dt * 0.22, 0, 2.99);
      if (before < 1 && b.growth >= 1 && !save.codex.includes(b.species)) {
        save.codex.push(b.species); persist(); G.stats.species++;
        addScore(100, SPECIES[b.species][1].toUpperCase(), b.x, b.y - 90, false);
        banner(`🌱 NEW SPECIES — ${SPECIES[b.species][1]}`);
        checkFeats();
      }
    }
  }
  G.vineRate = litBeds > 0 && G.light ? 0.016 * G.wing.vine * (0.6 + litBeds * 0.35) : 0;
  if (G.vineRate > 0) {
    const was = G.doorVine;
    G.doorVine = clamp(G.doorVine + G.vineRate * dt, 0, 1);
    if (was < 1 && G.doorVine >= 1) { banner('🌿 THE VINES SEAL THE GATE — PRUNE THEM'); sfx.rustle(); }
    if (Math.random() < dt * 0.7) sfx.rustle();
  }
  // watering
  for (const b of G.beds) {
    if (b.needWater && !b.water && dist(G.px, G.py, b.x, b.y + 46) < 86 && keys.e) {
      b.waterT = (b.waterT || 0) + dt;
      if (Math.random() < dt * 6) sfx.water();
      if (b.waterT >= 1.1) {
        b.water = true; G.watered++;
        addScore(60, 'WATERED', b.x, b.y - 80, false);
        if (G.tutorial < 2) G.tutorial = 2;
        if (G.watered >= G.need && !G.gateOpen) {
          G.gateOpen = true; banner('🚪 THE GATE IS OPEN — GET OUT BEFORE LOCK-UP'); sfx.gate();
        } else banner(`💧 WATERED ${G.watered}/${G.need}`);
      }
    }
  }
  // pickups
  for (const p of G.pickups) {
    if (!p.taken && dist(G.px, G.py, p.x, p.y) < 52) {
      p.taken = true;
      if (p.kind === 'seed') { save.seeds++; G.stats.seeds++; addScore(50, 'SEED', p.x, p.y - 50, false); sfx.seed(); }
      if (p.kind === 'battery') { G.battery = clamp(G.battery + 45, 0, 100); banner('🔋 BATTERY +45'); sfx.seed(); }
      if (p.kind === 'shears') { G.shears += 2; banner('✂️ SHEARS +2'); sfx.prune(); }
      persist(); checkFeats();
    }
  }
  // thorns
  G.hurtCd = Math.max(0, G.hurtCd - dt);
  if (G.wing.thorn && G.hurtCd === 0) {
    for (const b of G.beds) if (dist(G.px, G.py, b.x, b.y + 30) < 62) {
      G.hurtCd = 1.4; hurt('The widow cactus drank first.');
      break;
    }
  }
  // exposure / waking / jumpscare — caused by your light, warned first
  const thingLit = inCone(G.thing.x, G.thing.y);
  const near = thingDist() < 2.2;
  if (G.warnState === 'waking') {
    G.warn -= dt;
    const escaped = !G.light || thingDist() > 5.6;
    if (escaped) {
      G.warnState = ''; G.exposure = 0.25; G.stats.scareSurvived++; save.scaresSurvived++; persist();
      addScore(200, 'IT BLINKED FIRST', G.thing.x, G.thing.y - 90, false);
      banner('👁️ IT SETTLES BACK INTO THE LEAVES'); sfx.breath(); checkFeats();
      // it returns to its nest bed
      G.thing.x = G.beds[G.thing.home].x; G.thing.y = G.beds[G.thing.home].y - 30;
    } else if (G.warn <= 0) jumpscare();
  } else {
    if (thingLit) G.exposure += dt * 0.34 * G.wing.expo;
    else if (near && G.light) G.exposure += dt * 0.2 * G.wing.expo;
    else G.exposure = Math.max(0, G.exposure - dt * 0.16);
    if (G.exposure >= 1) {
      G.warnState = 'waking'; G.warn = 1.8;
      G.beds[G.thing.home].shake = 1.8;
      banner('⚠️ IT WAKES IN 1.8s — GO DARK OR RUN');
      sfx.rustle(); setTimeout(() => sfx.breath(), 250);
      if (!G.whispered && G.night >= 3) { G.whispered = true; sfx.whisper(); unlockFeat('It Knows You'); }
    }
  }
  // heartbeat / breath as distance information
  G.heartT -= dt; G.breathT -= dt;
  const td = thingDist();
  if (td < 5 && G.heartT <= 0) { sfx.heart(); G.heartT = clamp(td * 0.28, 0.55, 1.5); }
  if (td < 3.4 && G.breathT <= 0) { sfx.breath(); G.breathT = 2.6; }
  // gate exit
  if (G.gateOpen && G.px > 1005 && G.py > 300 && G.py < 520) {
    if (G.doorVine >= 0.85) { if (!G.sealedMsg || G.elapsed - G.sealedMsg > 3) { G.sealedMsg = G.elapsed; banner('🌿 SEALED BY YOUR OWN VINES — PRUNE [F]'); } }
    else return escape();
  }
  // timers / popups
  G.bannerT = Math.max(0, G.bannerT - dt);
  G.scareT = Math.max(0, G.scareT - dt);
  G.crack = Math.max(0, G.crack - dt * 0.25);
  G.shakeT = Math.max(0, G.shakeT - dt);
  for (const p of G.popups) { p.t += dt; p.y -= dt * 34; }
  G.popups = G.popups.filter(p => p.t < 1.6);
}
function hurt(cause) {
  G.health--; G.crack = Math.min(1, G.crack + 0.4); G.shakeT = 0.35; sfx.crack();
  if (G.health <= 0) die(cause);
  else banner(`♥ ${G.health} LEFT — IT IS STILL HUNGRY`);
}
function jumpscare() {
  G.warnState = ''; G.exposure = 0; G.scareT = 0.85; G.mult = 1; G.shakeT = 0.6;
  sfx.scare(); sfx.crack();
  G.thing.x = G.beds[G.thing.home].x; G.thing.y = G.beds[G.thing.home].y - 30;
  hurt('You kept the light on it. It kept you.');
  if (screen === 'play') banner('👁️ IT FOUND YOUR LIGHT — MULTIPLIER LOST');
}
function prune() {
  if (screen !== 'play' || !G) return;
  const nearDoor = dist(G.px, G.py, 1035, 400) < 190;
  const nearNest = dist(G.px, G.py, G.thing.x, G.thing.y) < 170;
  if (!nearDoor && !nearNest) { banner('✂️ NOTHING TO PRUNE HERE — GET CLOSE TO THE VINES'); return; }
  if (G.shears <= 0) { banner('✂️ NO SHEARS LEFT — FIND MORE'); return; }
  const wasSealed = G.doorVine >= 0.98;
  const wasHigh = G.doorVine >= 0.5;
  G.shears--; save.prunes++; G.stats.prune++;
  G.doorVine = Math.max(0, G.doorVine - 0.5);
  sfx.prune();
  if (G.warnState === 'waking' && nearNest) {
    G.warnState = ''; G.exposure = 0.2; G.stats.scareSurvived++; save.scaresSurvived++;
    addScore(200, 'IT BLINKED FIRST', G.thing.x, G.thing.y - 90, false);
  }
  if (wasHigh) {
    G.stats.pruneSave++;
    addScore(150, 'PRUNE SAVE', 1000, 300);
    G.mult = Math.min(8, G.mult + 1);
    banner(`✂️ PRUNE SAVE — MULTIPLIER ×${G.mult}`);
    if (wasSealed) unlockFeat('Vine Whisperer');
  } else addScore(30, 'PRUNED', G.px, G.py - 100, false);
  persist(); checkFeats();
}
function escape() {
  const timeLeft = G.timer;
  let grade = 'C', pts = 50;
  const perf = G.score + timeLeft * 2 + G.health * 150;
  if (perf > 2600) { grade = 'S'; pts = 300; } else if (perf > 1900) { grade = 'A'; pts = 200; } else if (perf > 1200) { grade = 'B'; pts = 100; }
  G.stats.grade = pts; G.grade = grade; G.timeLeft = timeLeft;
  G.score += pts;
  save.totalScore += G.score;
  const prev = save.grades[G.night];
  if (!prev || 'SABC'.indexOf(grade) < 'SABC'.indexOf(prev)) save.grades[G.night] = grade;
  save.unlocked = Math.max(save.unlocked, Math.min(6, G.night + 1));
  persist();
  if (G.night === 1) unlockFeat('Night One Done');
  if (G.night === 3) unlockFeat('Halfway Haunted');
  if (G.night === 6) unlockFeat('Mother Tree');
  if (G.health === 4) unlockFeat('Untouched');
  if (timeLeft >= 120) unlockFeat('Gate Runner');
  if (G.battery >= 50) unlockFeat('Battery Miser');
  if (G.health === 1) unlockFeat('Close Call');
  if (G.wing.flood) unlockFeat('Quiet Feet');
  if (G.wing.thorn) unlockFeat('Thorn Walker');
  if (G.night === 2) unlockFeat('Orchid Ghost');
  checkFeats();
  screen = 'debrief'; sfx.gate();
}
function die(cause) {
  if (!G) return;
  G.cause = cause; G.scareT = 1.2; G.crack = 1;
  save.totalScore += Math.floor(G.score / 2); persist(); checkFeats();
  screen = 'dead'; sfx.scare();
}

// ---- drawing helpers ----
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function text(str, x, y, size, color, font = 'Fredoka', align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px ${font}, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
function shadowText(str, x, y, size, color, font = 'Fredoka', align = 'center', weight = 700) {
  // flat text: one soft offset only, never a thick outline
  ctx.font = `${weight} ${size}px ${font}, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillText(str, x + 1, y + 2);
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
// Flexible font size (Esa's display rule): measure with the real font and
// shrink until the text fits its box with padding — never fixed-and-clipped.
function measureW(str, size, font = 'Fredoka', weight = 700) {
  ctx.font = `${weight} ${size}px ${font}, sans-serif`;
  return ctx.measureText(str).width;
}
function fitSize(str, maxW, size, font = 'Fredoka', weight = 700, min = 10) {
  let sz = size;
  while (sz > min && measureW(str, sz, font, weight) > maxW) sz -= 1;
  return sz;
}
function textFit(str, x, y, maxW, size, color, font = 'Fredoka', align = 'left', weight = 700, min = 10) {
  text(str, x, y, fitSize(str, maxW, size, font, weight, min), color, font, align, weight);
}
function shadowFit(str, x, y, maxW, size, color, font = 'Fredoka', align = 'center', weight = 700, min = 10) {
  shadowText(str, x, y, fitSize(str, maxW, size, font, weight, min), color, font, align, weight);
}
// Wrap to the box first; if a single word still overflows, shrink the size.
function fitWrap(str, x, y, maxW, size, color, font = 'Nunito', align = 'center', weight = 700, lineH = 1.25, shadow = false) {
  let sz = size, lines = [];
  const wrap = () => {
    lines = []; let line = '';
    for (const word of str.split(' ')) {
      const trial = line ? line + ' ' + word : word;
      if (measureW(trial, sz, font, weight) > maxW && line) { lines.push(line); line = word; }
      else line = trial;
    }
    if (line) lines.push(line);
  };
  wrap();
  while (sz > 10 && lines.some(l => measureW(l, sz, font, weight) > maxW)) { sz -= 1; wrap(); }
  const lh = sz * lineH, y0 = y - (lines.length - 1) * lh / 2;
  lines.forEach((l, i) => (shadow ? shadowText : text)(l, x, y0 + i * lh, sz, color, font, align, weight));
  return lines.length * lh;
}
function ellipse(x, y, rx, ry, color) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); }
function button(x, y, w, h, label, fn, opts = {}) {
  buttons.push({ x, y, w, h, fn });
  const hov = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  rr(x, y, w, h, 10);
  ctx.fillStyle = opts.fill || (hov ? '#efe3c2' : 'rgba(10,32,18,.88)');
  ctx.fill();
  ctx.strokeStyle = opts.stroke || '#7fb08a'; ctx.lineWidth = 2; ctx.stroke();
  textFit(label, x + w / 2, y + h / 2 + 1, w - 28, opts.size || 21, opts.color || (hov ? '#26331f' : '#e6efdc'), 'Fredoka', 'center', 700);
}
function vineStroke(points, width, color) {
  ctx.beginPath(); ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length - 1; i++) {
    const xc = (points[i][0] + points[i + 1][0]) / 2, yc = (points[i][1] + points[i + 1][1]) / 2;
    ctx.quadraticCurveTo(points[i][0], points[i][1], xc, yc);
  }
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.stroke();
}
function leaf(x, y, s, rot, color = '#2e7d46') {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.beginPath(); ctx.ellipse(0, 0, s, s * 0.45, 0, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
  ctx.restore();
}

// ---- scene ----
function drawGreenhouse() {
  const grad = ctx.createRadialGradient(W * 0.68, H * 0.1, 80, W * 0.5, H * 0.5, 900);
  grad.addColorStop(0, '#173a22'); grad.addColorStop(0.55, '#0a2013'); grad.addColorStop(1, '#03100a');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  // moon + glass roof arcs + crack
  ellipse(960, 92, 34, 34, 'rgba(232,242,216,.8)');
  ellipse(947, 84, 29, 29, 'rgba(13,38,22,.55)');
  ctx.strokeStyle = 'rgba(143,184,154,.4)'; ctx.lineWidth = 4;
  for (const off of [0, 70, 140]) { ctx.beginPath(); ctx.ellipse(W / 2, 250 + off, 640, 300, 0, Math.PI, Math.PI * 2); ctx.stroke(); }
  ctx.lineWidth = 3;
  for (const fx of [0.08, 0.28, 0.5, 0.72, 0.92]) { ctx.beginPath(); ctx.moveTo(W * fx, H); ctx.lineTo(W * (0.5 + (fx - 0.5) * 0.55), 28); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(207,227,210,.55)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(790, 66); ctx.lineTo(828, 108); ctx.lineTo(806, 116); ctx.lineTo(850, 152); ctx.moveTo(828, 108); ctx.lineTo(864, 96); ctx.moveTo(814, 118); ctx.lineTo(822, 158); ctx.stroke();
  // condensation
  ctx.fillStyle = 'rgba(207,227,210,.45)';
  const rng = mulberry(SEED);
  for (let i = 0; i < 46; i++) { ctx.beginPath(); ctx.arc(rng() * W, rng() * 300, 1.6 + rng() * 2.4, 0, Math.PI * 2); ctx.fill(); }
  // distant silhouettes so the dark stays full: back planters, giant leaves, hanging vines
  ctx.fillStyle = 'rgba(8,30,17,.9)';
  for (let i = 0; i < 7; i++) {
    const bx = 60 + i * 165, bh = 70 + ((i * 53) % 60);
    ctx.beginPath(); ctx.moveTo(bx - 62, 318); ctx.quadraticCurveTo(bx - 50, 318 - bh, bx, 318 - bh - 26);
    ctx.quadraticCurveTo(bx + 50, 318 - bh, bx + 62, 318); ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(20,64,36,.85)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const hx = 70 + i * 128, hl = 90 + ((i * 71) % 130);
    ctx.beginPath(); ctx.moveTo(hx, 6); ctx.quadraticCurveTo(hx + 26, hl * 0.55, hx - 8, hl); ctx.stroke();
    leaf(hx - 8, hl + 8, 17, 0.9, 'rgba(24,74,42,.9)');
    leaf(hx + 14, hl * 0.6, 13, -0.7, 'rgba(24,74,42,.8)');
  }
  // giant monstera silhouettes at the frame edges
  for (const [mx, flip] of [[26, 1], [W - 26, -1]]) {
    for (let i = 0; i < 4; i++) {
      ctx.save(); ctx.translate(mx, 470 - i * 88); ctx.rotate(flip * (0.5 + i * 0.22));
      ctx.beginPath(); ctx.ellipse(flip * 52, 0, 66, 30, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(10,38,21,.92)'; ctx.fill(); ctx.restore();
    }
  }
  // floor
  ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(120, 300); ctx.lineTo(W - 120, 300); ctx.lineTo(W, H); ctx.closePath();
  const fg = ctx.createLinearGradient(0, 300, 0, H);
  fg.addColorStop(0, '#0d2a18'); fg.addColorStop(1, '#06180d');
  ctx.fillStyle = fg; ctx.fill();
  ctx.strokeStyle = 'rgba(70,130,85,.28)'; ctx.lineWidth = 2;
  for (let i = 0; i <= 6; i++) { ctx.beginPath(); ctx.moveTo(120 + i * (W - 240) / 6, 300); ctx.lineTo(i * W / 6, H); ctx.stroke(); }
  for (let i = 0; i < 4; i++) { const y = 350 + i * 105; ctx.beginPath(); ctx.moveTo(90 - i * 22, y); ctx.lineTo(W - 90 + i * 22, y); ctx.stroke(); }
  if (G && G.wing.flood) { ctx.fillStyle = 'rgba(90,160,190,.14)'; ctx.fillRect(0, 520, W, 200); }
}

function drawBed(b) {
  const shake = b.shake > 0 ? Math.sin(tGlobal * 42) * 3.2 * Math.min(1, b.shake) : 0;
  const x = b.x + shake, y = b.y, w = b.w;
  const stage = Math.floor(b.growth);
  const rng = mulberry(Math.floor(b.seed * 9999) + 3);
  ellipse(x + 14, y + 44, w * 0.58, 17, 'rgba(0,0,0,.5)');
  // side face (right) for volume
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2 + 36, y - 32); ctx.lineTo(x + w / 2 + 36, y + 6); ctx.lineTo(x + w / 2, y + 38); ctx.closePath();
  ctx.fillStyle = '#2a1d10'; ctx.fill(); ctx.strokeStyle = '#120c05'; ctx.lineWidth = 2.5; ctx.stroke();
  // front plank wall
  ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.lineTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + 38); ctx.lineTo(x - w / 2, y + 38); ctx.closePath();
  const plank = ctx.createLinearGradient(0, y, 0, y + 38);
  plank.addColorStop(0, '#4a3520'); plank.addColorStop(1, '#2c1f12');
  ctx.fillStyle = plank; ctx.fill(); ctx.strokeStyle = '#160f06'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = 'rgba(16,10,4,.75)'; ctx.lineWidth = 2;
  for (let i = 1; i < 6; i++) { const px2 = x - w / 2 + (w / 6) * i; ctx.beginPath(); ctx.moveTo(px2, y + 3); ctx.lineTo(px2, y + 35); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(x - w / 2, y + 19); ctx.lineTo(x + w / 2, y + 19); ctx.stroke();
  for (const nx of [-w / 2 + 12, w / 2 - 12]) ellipse(x + nx, y + 10, 3, 3, '#c9a24d');
  // soil top (iso parallelogram) with texture
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y); ctx.lineTo(x - w / 2 + 36, y - 32); ctx.lineTo(x + w / 2 + 36, y - 32); ctx.lineTo(x + w / 2, y); ctx.closePath();
  const soil = ctx.createLinearGradient(0, y - 32, 0, y);
  soil.addColorStop(0, '#3a2a18'); soil.addColorStop(1, '#241809');
  ctx.fillStyle = soil; ctx.fill(); ctx.strokeStyle = '#5a4126'; ctx.lineWidth = 3.5; ctx.stroke();
  ctx.fillStyle = 'rgba(120,92,54,.8)';
  for (let i = 0; i < 26; i++) { const sx = x - w / 2 + 14 + rng() * (w - 8), sy = y - 4 - rng() * 24; ctx.beginPath(); ctx.arc(sx + (y - sy) * 0.9, sy, 1.8, 0, Math.PI * 2); ctx.fill(); }
  if (b.water) { ctx.fillStyle = 'rgba(90,160,190,.28)'; ctx.beginPath(); ctx.moveTo(x - w / 2 + 8, y - 3); ctx.lineTo(x - w / 2 + 40, y - 28); ctx.lineTo(x + w / 2 + 28, y - 28); ctx.lineTo(x + w / 2 - 6, y - 3); ctx.closePath(); ctx.fill(); }
  // layered plants: stems + pointed leaves, taller/denser per growth stage
  const hues = [['#2e7d46', '#3f8a54', '#6fae7d'], ['#4a4258', '#635a73', '#9a8fa8'], ['#4a7a52', '#5f9463', '#a8c48f'], ['#5e3a36', '#7d5049', '#b08a7d']];
  const pal = hues[b.species % 4];
  const stalks = 7 + stage * 3;
  const sorted = [];
  for (let i = 0; i < stalks; i++) sorted.push({ ox: -w / 2 + 24 + rng() * (w - 30), hgt: 34 + rng() * 30 + stage * 26, lean: (rng() - 0.5) * 0.9, r: rng() });
  sorted.sort((a, b2) => a.hgt - b2.hgt);
  for (const st of sorted) {
    const bx = x + st.ox + 16, by = y - 16 - st.r * 12;
    const tx = bx + st.lean * 34, ty = by - st.hgt;
    ctx.strokeStyle = pal[0]; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + st.lean * 12, by - st.hgt * 0.55, tx, ty); ctx.stroke();
    const leaves = 3 + stage;
    for (let j = 0; j < leaves; j++) {
      const t = 0.35 + (j / leaves) * 0.65;
      const lx = bx + (tx - bx) * t, ly = by + (ty - by) * t;
      const dir = j % 2 ? 1 : -1;
      ctx.save(); ctx.translate(lx, ly); ctx.rotate(dir * (0.55 + st.r * 0.4) + st.lean * 0.4);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(dir * 20, -13, dir * (34 + stage * 7), -4);
      ctx.quadraticCurveTo(dir * 18, 7, 0, 0); ctx.closePath();
      ctx.fillStyle = j % 2 ? pal[1] : pal[0]; ctx.fill();
      ctx.strokeStyle = 'rgba(6,24,12,.6)'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.restore();
    }
    if (stage >= 1 && st.r > 0.55) { // bloom / maw head per species family
      if (b.species % 4 === 3) { // carnivore maw: two jaws + teeth
        ctx.save(); ctx.translate(tx, ty); ctx.rotate(st.lean * 0.5);
        ctx.beginPath(); ctx.ellipse(0, -7, 17, 10, -0.5, 0, Math.PI * 2); ctx.fillStyle = '#a63a2e'; ctx.fill();
        ctx.beginPath(); ctx.ellipse(0, 7, 17, 10, 0.5, 0, Math.PI * 2); ctx.fillStyle = '#7a2820'; ctx.fill();
        ctx.fillStyle = '#e8e4d2';
        for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(k * 6 - 2, -3); ctx.lineTo(k * 6 + 1, 4); ctx.lineTo(k * 6 + 4, -3); ctx.closePath(); ctx.fill(); }
        ctx.restore();
      } else {
        for (let pt = 0; pt < 5; pt++) ellipse(tx + Math.cos(pt * 1.257) * 9, ty + Math.sin(pt * 1.257) * 9, 8, 8, pal[2]);
        ellipse(tx, ty, 6, 6, '#d8c690');
      }
    }
  }
  if (stage >= 2) { // stage-3 canopy that can hide it
    ellipse(x + 8, y - 96, 86, 42, 'rgba(14,44,25,.94)');
    ellipse(x - 44, y - 78, 56, 32, 'rgba(22,62,36,.92)');
    ellipse(x + 58, y - 80, 52, 30, 'rgba(18,54,31,.92)');
    for (let i = 0; i < 9; i++) leaf(x - 70 + rng() * 160, y - 112 + rng() * 44, 16 + rng() * 10, rng() * 3, i % 2 ? '#2e7d46' : '#1d4d2a');
  }
  // species tag hanging on the front wall, measured so it never collides
  const found = save.codex.includes(b.species);
  const label = found ? SPECIES[b.species][1] : '???';
  const tw = Math.min(196, measureW(label, 15, 'Nunito', 800) + 46);
  ctx.save(); ctx.translate(x - w / 2 + 10, y + 9); ctx.rotate(-0.03);
  ctx.strokeStyle = 'rgba(20,14,6,.8)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(10, -8); ctx.lineTo(16, 2); ctx.stroke();
  rr(0, 0, tw, 25, 3); ctx.fillStyle = found ? '#efe3c2' : 'rgba(150,138,104,.95)'; ctx.fill();
  ctx.strokeStyle = 'rgba(90,70,40,.7)'; ctx.lineWidth = 1.6; ctx.stroke();
  text(SPECIES[b.species][0], 17, 14, 16, '#2c2413', 'Nunito', 'center', 800);
  textFit(label, 32, 14, tw - 40, 15, '#2c2413', 'Nunito', 'left', 800);
  ctx.restore();
  if (b.needWater && !b.water) {
    const bob = Math.sin(tGlobal * 3 + b.seed * 9) * 5;
    shadowText('💧', x + w / 2 - 6, y - 118 + bob, 32, '#bfe3ff');
    if (b.waterT) { rr(x - 42, y - 92, 84, 10, 5); ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fill(); rr(x - 42, y - 92, 84 * clamp(b.waterT / 1.1, 0, 1), 10, 5); ctx.fillStyle = '#7cc4ea'; ctx.fill(); }
  }
  if (b.water) shadowText('✓', x + w / 2 + 18, y - 52, 28, '#9be7ab');
}
function drawDoor() {
  const x = 1032, y = 318;
  ctx.fillStyle = '#160f06'; rr(x - 42, y - 96, 84, 196, 8); ctx.fill();
  ctx.strokeStyle = '#a9853d'; ctx.lineWidth = 5; ctx.stroke();
  ctx.fillStyle = G.gateOpen ? 'rgba(255,233,163,.5)' : 'rgba(255,233,163,.16)';
  rr(x - 28, y - 78, 56, 76, 5); ctx.fill();
  ellipse(x - 26, y + 18, 7, 7, '#c9a24d');
  rr(x - 34, y - 92, 68, 26, 4); ctx.fillStyle = 'rgba(22,15,6,.92)'; ctx.fill();
  ctx.strokeStyle = '#a9853d'; ctx.lineWidth = 1.8; ctx.stroke();
  textFit(G.gateOpen ? 'EXIT' : 'LOCKED', x, y - 78, 60, 17, G.gateOpen ? '#ffe9a3' : '#c9b98d', 'Fredoka', 'center', 700);
  // vines sealing the door, proportional to doorVine
  const v = G.doorVine;
  if (v > 0.03) {
    const rng = mulberry(42);
    const strands = Math.floor(2 + v * 7);
    for (let i = 0; i < strands; i++) {
      const sy = y - 92 + rng() * 185;
      vineStroke([[x - 120 - rng() * 90, sy + 60], [x - 60, sy + 18], [x - 6, sy - 12], [x + 40, sy + 26]], 6.5, i % 2 ? '#3f9e57' : '#2e7d46');
      leaf(x - 40 + rng() * 70, sy, 15, rng() * 3, '#46a35e');
    }
    // tendrils from lit beds reaching toward the door
    for (const b of G.beds) {
      if (inCone(b.x, b.y - 20) && v > 0.1) {
        const t = clamp(v * 1.25, 0, 1);
        const ex = b.x + (x - 60 - b.x) * t, ey = (b.y - 40) + (y - (b.y - 40)) * t;
        vineStroke([[b.x, b.y - 40], [(b.x + ex) / 2, Math.min(b.y, ey) - 46], [ex, ey]], 5, 'rgba(110,205,135,.85)');
        leaf(ex, ey, 13, tGlobal, '#7ed491');
      }
    }
  }
}

function drawThing() {
  const th = G.thing;
  const lit = inCone(th.x, th.y - 60);
  const waking = G.warnState === 'waking';
  const alpha = lit || waking ? 0.98 : 0.62;
  const sway = Math.sin(tGlobal * 1.7) * 5 + (waking ? Math.sin(tGlobal * 26) * 4 : 0);
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.translate(th.x, th.y + 96); ctx.scale(1.3, 1.3); ctx.translate(-th.x, -(th.y + 96));
  ellipse(th.x, th.y + 96, 62, 14, 'rgba(0,0,0,.55)');
  // elongated body rising out of the nest bed, shoulders hunched
  const grd = ctx.createLinearGradient(th.x - 50, 0, th.x + 50, 0);
  grd.addColorStop(0, '#02070a'); grd.addColorStop(0.62, '#07130c'); grd.addColorStop(1, lit ? '#274d33' : '#0a1a10');
  ctx.beginPath();
  ctx.moveTo(th.x - 40, th.y + 94);
  ctx.quadraticCurveTo(th.x - 52, th.y + 6, th.x - 30 + sway * 0.4, th.y - 58);
  ctx.quadraticCurveTo(th.x - 24 + sway, th.y - 118, th.x + sway, th.y - 128);
  ctx.quadraticCurveTo(th.x + 24 + sway, th.y - 118, th.x + 30 + sway * 0.4, th.y - 58);
  ctx.quadraticCurveTo(th.x + 52, th.y + 6, th.x + 40, th.y + 94);
  ctx.closePath(); ctx.fillStyle = grd; ctx.fill();
  // rim light on the cone side
  if (lit || waking) {
    ctx.strokeStyle = 'rgba(255,233,163,.5)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(th.x + 28 + sway * 0.4, th.y - 62);
    ctx.quadraticCurveTo(th.x + 50, th.y + 8, th.x + 39, th.y + 90); ctx.stroke();
  }
  // vine hair / tendrils hanging from the head
  ctx.strokeStyle = '#12331e'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath(); ctx.moveTo(th.x + sway + i * 13, th.y - 122);
    ctx.quadraticCurveTo(th.x + sway + i * 22, th.y - 70, th.x + sway + i * 17 + Math.sin(tGlobal * 2 + i) * 6, th.y - 26 - Math.abs(i) * 8);
    ctx.stroke();
    leaf(th.x + sway + i * 18, th.y - 34 - Math.abs(i) * 8, 11, i * 0.8, '#1d4d2a');
  }
  // long arms with claws, reaching when waking
  const reach = waking ? 44 + Math.sin(tGlobal * 30) * 9 : 12;
  ctx.strokeStyle = '#030a05'; ctx.lineWidth = 16;
  ctx.beginPath(); ctx.moveTo(th.x - 34, th.y - 34); ctx.quadraticCurveTo(th.x - 84, th.y + 26, th.x - 66 - reach, th.y + 92); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(th.x + 34, th.y - 34); ctx.quadraticCurveTo(th.x + 84, th.y + 26, th.x + 66 + reach, th.y + 92); ctx.stroke();
  ctx.strokeStyle = 'rgba(216,230,200,.85)'; ctx.lineWidth = 3.4;
  for (const dir of [-1, 1]) for (let c = 0; c < 3; c++) {
    const hx = th.x + dir * (66 + reach), hy = th.y + 92;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + dir * (10 + c * 5), hy + 17 - c * 4); ctx.stroke();
  }
  // face: uneven burning eyes, long jaw of teeth
  const hx = th.x + sway, hy = th.y - 96;
  const eg = waking ? 9.5 : 7;
  ctx.save();
  ctx.shadowColor = '#ffdf6b'; ctx.shadowBlur = waking ? 26 : 14;
  ellipse(hx - 15, hy, eg, eg * 1.25, '#ffdf6b');
  ellipse(hx + 16, hy + 5, eg * 0.78, eg, '#ffdf6b');
  ctx.restore();
  ellipse(hx - 15, hy, 2.6, 5, '#101820'); ellipse(hx + 16, hy + 5, 2.2, 4, '#101820');
  const jaw = waking ? 26 : 12;
  ctx.beginPath(); ctx.ellipse(hx, hy + 30 + jaw * 0.4, 21, 12 + jaw * 0.55, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#0d0505'; ctx.fill();
  ctx.fillStyle = '#e8e4d2';
  for (let i = 0; i < 7; i++) { const tx = hx - 17 + i * 5.7; ctx.beginPath(); ctx.moveTo(tx, hy + 22); ctx.lineTo(tx + 2.6, hy + 22 + 13 + (i % 2) * 5); ctx.lineTo(tx + 5.2, hy + 22); ctx.closePath(); ctx.fill(); }
  for (let i = 0; i < 6; i++) { const tx = hx - 14 + i * 5.7; ctx.beginPath(); ctx.moveTo(tx, hy + 40 + jaw * 0.7); ctx.lineTo(tx + 2.6, hy + 40 + jaw * 0.7 - 10); ctx.lineTo(tx + 5.2, hy + 40 + jaw * 0.7); ctx.closePath(); ctx.fill(); }
  // root tendrils gripping the bed — broken, gapped, never a leaf skirt
  ctx.strokeStyle = '#0d2a17'; ctx.lineCap = 'round';
  for (const dir of [-1, 1]) {
    for (let rI = 0; rI < 4; rI++) {
      ctx.lineWidth = 7 - rI;
      ctx.beginPath(); ctx.moveTo(th.x + dir * (16 + rI * 7), th.y + 62 + rI * 7);
      ctx.quadraticCurveTo(th.x + dir * (58 + rI * 13), th.y + 84 + rI * 4, th.x + dir * (84 + rI * 16), th.y + 96 - rI * 3);
      ctx.stroke();
    }
    leaf(th.x + dir * 88, th.y + 74, 15, dir * 1.2, '#1d4d2a');
    leaf(th.x + dir * 64, th.y + 96, 12, dir * 0.4, '#265e38');
  }
  ctx.restore();
}

function drawKeeper() {
  const x = G.px, y = G.py, s = keeperScale();
  ellipse(x, y + 10, 52 * s, 13 * s, 'rgba(0,0,0,.6)');
  const moving = keys.w || keys.a || keys.s || keys.d;
  const bob = Math.sin(tGlobal * 7) * (moving ? 3 : 0.8);
  ctx.save(); ctx.translate(x, y + bob); ctx.scale(s, s);
  // long coat, wide silhouette
  const coat = ctx.createLinearGradient(-40, 0, 40, 0);
  coat.addColorStop(0, '#0a1119'); coat.addColorStop(0.7, '#16222e'); coat.addColorStop(1, '#24384a');
  ctx.beginPath();
  ctx.moveTo(-38, 8);
  ctx.quadraticCurveTo(-36, -70, -20, -104);
  ctx.quadraticCurveTo(-8, -118, 8, -118);
  ctx.quadraticCurveTo(24, -104, 32, -66);
  ctx.quadraticCurveTo(38, -20, 40, 8);
  ctx.quadraticCurveTo(0, 18, -38, 8);
  ctx.closePath(); ctx.fillStyle = coat; ctx.fill();
  // warm rim light down the torch side
  ctx.strokeStyle = 'rgba(255,233,163,.75)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(24, -102); ctx.quadraticCurveTo(36, -50, 39, 4); ctx.stroke();
  ctx.strokeStyle = 'rgba(127,176,138,.4)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-20, -102); ctx.quadraticCurveTo(-35, -50, -37, 4); ctx.stroke();
  // belt + satchel + seed pouch
  ctx.fillStyle = '#3a2a16'; rr(-30, -52, 64, 11, 4); ctx.fill();
  ellipse(2, -46, 6, 6, '#c9a24d');
  ctx.fillStyle = '#5a4126'; rr(-44, -44, 24, 30, 5); ctx.fill();
  ctx.strokeStyle = '#2c1f12'; ctx.lineWidth = 2.4; ctx.stroke();
  text('🫘', -32, -28, 17, '#fff', 'Nunito', 'center', 700);
  // head in shadow under a wide hat, one eye catching light
  ellipse(0, -132, 23, 26, '#1a2836');
  ellipse(9, -128, 3.2, 4.2, '#ffe9a3');
  ctx.beginPath();
  ctx.moveTo(-34, -146); ctx.quadraticCurveTo(-30, -176, 0, -178);
  ctx.quadraticCurveTo(30, -176, 34, -146); ctx.closePath();
  ctx.fillStyle = '#0d1620'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -144, 48, 11, 0, 0, Math.PI * 2); ctx.fillStyle = '#0a1219'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,233,163,.55)'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.ellipse(0, -144, 48, 11, 0, -0.4, 1.1); ctx.stroke();
  ctx.fillStyle = '#a63a2e'; rr(-20, -158, 40, 9, 4); ctx.fill(); // hat band
  // scarf
  ctx.fillStyle = '#a63a2e'; rr(-17, -112, 34, 12, 5); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-16, -102); ctx.lineTo(-26, -66); ctx.lineTo(-10, -64); ctx.lineTo(-6, -100); ctx.closePath(); ctx.fill();
  // torch arm toward aim
  const ax = Math.cos(G.aim), ay = Math.sin(G.aim);
  ctx.strokeStyle = '#131f2b'; ctx.lineWidth = 19; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(14, -92); ctx.lineTo(14 + ax * 46, -92 + ay * 46); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,233,163,.5)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(16, -98); ctx.lineTo(16 + ax * 46, -98 + ay * 46); ctx.stroke();
  ctx.save(); ctx.translate(18 + ax * 54, -92 + ay * 54); ctx.rotate(G.aim);
  rr(-6, -10, 32, 20, 5); ctx.fillStyle = '#a9853d'; ctx.fill();
  ctx.strokeStyle = '#5a4126'; ctx.lineWidth = 2.4; ctx.stroke();
  ellipse(28, 0, 9, 12, G.light && G.battery > 0 ? '#fff3c4' : '#5a5142');
  if (G.light && G.battery > 0) { ctx.save(); ctx.shadowColor = '#ffe9a3'; ctx.shadowBlur = 30; ellipse(28, 0, 6, 8, '#ffffff'); ctx.restore(); }
  ctx.restore();
  // shears in the other hand, blades open
  ctx.strokeStyle = '#131f2b'; ctx.lineWidth = 16;
  ctx.beginPath(); ctx.moveTo(-22, -88); ctx.lineTo(-40, -52); ctx.stroke();
  ctx.strokeStyle = '#d7e2ea'; ctx.lineWidth = 4.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-40, -52); ctx.lineTo(-58, -24); ctx.moveTo(-40, -52); ctx.lineTo(-28, -20); ctx.stroke();
  ellipse(-40, -52, 4.5, 4.5, '#c9a24d');
  ctx.restore();
}

function drawCone() {
  if (!G.light || G.battery <= 0) return;
  const t = torchPos(), x = t.x, y = t.y;
  const len = coneLen(), half = 0.46;
  const flick = G.battery < 22 ? (Math.random() < 0.24 ? 0.5 : 1) : 0.94 + Math.sin(tGlobal * 23) * 0.06;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // layered volumetric cone: wide haze, body, hot core
  for (const [hMul, aMul] of [[1.35, 0.14], [1.0, 0.3], [0.62, 0.34], [0.34, 0.36]]) {
    const grad = ctx.createRadialGradient(x, y, 8, x, y, len);
    grad.addColorStop(0, `rgba(255,242,190,${aMul * flick})`);
    grad.addColorStop(0.5, `rgba(255,226,140,${aMul * 0.55 * flick})`);
    grad.addColorStop(1, 'rgba(255,226,140,0)');
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.arc(x, y, len, G.aim - half * hMul, G.aim + half * hMul); ctx.closePath();
    ctx.fillStyle = grad; ctx.fill();
  }
  // light pool where the beam lands
  const ex = x + Math.cos(G.aim) * len * 0.92, ey = y + Math.sin(G.aim) * len * 0.92;
  const pool = ctx.createRadialGradient(ex, ey, 6, ex, ey, 190);
  pool.addColorStop(0, `rgba(255,238,175,${0.34 * flick})`); pool.addColorStop(1, 'rgba(255,238,175,0)');
  ctx.save(); ctx.translate(ex, ey); ctx.scale(1, 0.42); ctx.translate(-ex, -ey);
  ctx.beginPath(); ctx.arc(ex, ey, 190, 0, Math.PI * 2); ctx.fillStyle = pool; ctx.fill();
  ctx.restore();
  // dust + condensation drifting in the beam
  const rng = mulberry(Math.floor(tGlobal * 2) + 9);
  for (let i = 0; i < 42; i++) {
    const d = 36 + rng() * len * 0.92, a = G.aim + (rng() - 0.5) * half * 1.8;
    const mx = x + Math.cos(a) * d, my = y + Math.sin(a) * d + Math.sin(tGlobal * 1.4 + i) * 4;
    ctx.fillStyle = `rgba(255,246,205,${0.25 + rng() * 0.6})`;
    ctx.beginPath(); ctx.arc(mx, my, 1.3 + rng() * 2.2, 0, Math.PI * 2); ctx.fill();
  }
  // source bloom
  const bloom = ctx.createRadialGradient(x, y, 2, x, y, 74);
  bloom.addColorStop(0, `rgba(255,250,220,${0.85 * flick})`); bloom.addColorStop(1, 'rgba(255,240,180,0)');
  ctx.beginPath(); ctx.arc(x, y, 74, 0, Math.PI * 2); ctx.fillStyle = bloom; ctx.fill();
  ctx.restore();
}
function drawDarkness() {
  // breathing vignette (HUD v4) + darkness outside the cone
  const breathe = 0.6 + Math.sin(tGlobal * 0.9) * 0.05 + (G && G.warnState === 'waking' ? 0.1 : 0);
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.95);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.72, `rgba(0,0,0,${breathe * 0.45})`);
  g.addColorStop(1, `rgba(0,0,0,${breathe})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (G && !G.light) { ctx.fillStyle = 'rgba(2,8,14,.42)'; ctx.fillRect(0, 0, W, H); }
}
function drawCracks(amount) {
  if (amount <= 0) return;
  ctx.save(); ctx.globalAlpha = clamp(amount, 0, 1);
  ctx.strokeStyle = 'rgba(225,240,225,.85)'; ctx.lineWidth = 2;
  const rng = mulberry(1234);
  for (let i = 0; i < 9; i++) {
    let x = W / 2 + (rng() - 0.5) * 200, y = H / 2 + (rng() - 0.5) * 160;
    ctx.beginPath(); ctx.moveTo(x, y);
    const ang = rng() * Math.PI * 2;
    for (let s = 0; s < 5; s++) { x += Math.cos(ang + (rng() - 0.5)) * (50 + rng() * 90); y += Math.sin(ang + (rng() - 0.5)) * (50 + rng() * 90); ctx.lineTo(x, y); }
    ctx.stroke();
  }
  ctx.restore();
}
function drawEdgeVines(intensity) {
  // vines creeping over frame/panel corners as the night wears on (HUD v4)
  const grow = clamp(intensity, 0, 1);
  if (grow <= 0.02) return;
  const rng = mulberry(777);
  ctx.save();
  for (const [cx, cy, dx, dy] of [[0, 0, 1, 1], [W, 0, -1, 1], [0, H, 1, -1], [W, H, -1, -1]]) {
    const len = 90 + grow * 260;
    vineStroke([[cx, cy + dy * 10], [cx + dx * len * 0.4, cy + dy * (30 + rng() * 50)], [cx + dx * len, cy + dy * (16 + rng() * 70)]], 8, '#1d4d2a');
    vineStroke([[cx + dx * 10, cy], [cx + dx * (36 + rng() * 44), cy + dy * len * 0.42], [cx + dx * (20 + rng() * 60), cy + dy * len]], 7, '#265e38');
    for (let i = 0; i < 3 + grow * 5; i++) leaf(cx + dx * rng() * len, cy + dy * rng() * len * 0.7, 13 + rng() * 9, rng() * 3, i % 2 ? '#2e7d46' : '#1d4d2a');
  }
  ctx.restore();
}

// ---- HUD v4: the HUD itself is haunted, one greenhouse material ----
function clawScratches(x, y, w, h, n = 3) {
  ctx.save(); ctx.strokeStyle = 'rgba(232,228,210,.5)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    ctx.beginPath();
    ctx.moveTo(x + w * 0.86 + i * 13, y + 8);
    ctx.quadraticCurveTo(x + w * 0.93 + i * 13, y + h * 0.5, x + w * 0.85 + i * 13, y + h - 10);
    ctx.stroke();
  }
  ctx.restore();
}
function handprint(x, y, s, alpha) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(20,26,20,.85)';
  ellipse(0, 12, 17, 21, ctx.fillStyle);
  const fingers = [[-17, -16, 6, 17], [-6, -24, 6, 21], [6, -25, 6, 21], [17, -18, 5.5, 16], [24, 2, 5, 13]];
  for (const [fx, fy, frx, fry] of fingers) ellipse(fx, fy, frx, fry, ctx.fillStyle);
  ctx.restore();
}
function crackedHeart(x, y, s, filled) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(0, 12);
  ctx.bezierCurveTo(-20, -4, -13, -20, 0, -10);
  ctx.bezierCurveTo(13, -20, 20, -4, 0, 12);
  ctx.fillStyle = filled ? '#c23b2e' : 'rgba(90,70,60,.45)'; ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 1.6; ctx.stroke();
  if (filled) { // crack through the heart
    ctx.beginPath(); ctx.moveTo(1, -11); ctx.lineTo(-3, -3); ctx.lineTo(3, 2); ctx.lineTo(-1, 11);
    ctx.strokeStyle = 'rgba(30,6,6,.9)'; ctx.lineWidth = 1.8; ctx.stroke();
  }
  ctx.restore();
}
function drawHUD() {
  const haunted = clamp(G.elapsed / 240 + (G.night - 1) * 0.16, 0, 1);
  drawEdgeVines(haunted * 0.85);
  // chalkboard checklist, claw-scratched, one line rewritten by something else
  ctx.save(); ctx.translate(22, 20); ctx.rotate(-0.016);
  rr(0, 0, 392, 138, 6); ctx.fillStyle = 'rgba(22,36,27,.94)'; ctx.fill();
  ctx.strokeStyle = '#4a3820'; ctx.lineWidth = 6; ctx.stroke();
  clawScratches(0, 0, 392, 138, 3);
  textFit(`🌙 NIGHT ${G.night} — ${G.wing.name}`, 18, 26, 356, 22, '#f2ecd8', 'Patrick Hand', 'left', 400);
  textFit(G.watered >= G.need ? '✓ watered — now GET OUT' : `💧 water the marked beds ${G.watered}/${G.need} [hold E]`, 18, 58, 356, 22, '#d8e6c8', 'Patrick Hand', 'left', 400);
  const knows = G.exposure > 0.45 || G.warnState === 'waking' || G.night >= 4;
  if (knows) {
    textFit("don't let it see you", 18, 90, 218, 22, 'rgba(200,205,190,.55)', 'Patrick Hand', 'left', 400);
    ctx.strokeStyle = 'rgba(216,74,58,.85)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(16, 90); ctx.lineTo(238, 84); ctx.stroke();
    ctx.save(); ctx.translate(248, 92); ctx.rotate(-0.06);
    textFit('it already did', 0, 0, 128, 25, '#ff9d8a', 'Chalk', 'left', 400);
    ctx.restore();
  } else {
    textFit("don't let it see you", 18, 90, 356, 22, '#d8e6c8', 'Patrick Hand', 'left', 400);
  }
  textFit(`⭐ ${fmt(G.score)}   🌑 streak ×${G.mult}`, 18, 120, 356, 22, '#ffe9a3', 'Patrick Hand', 'left', 400);
  ctx.restore();
  // cracked wall clock: gate timer, second hand trembles / slips backward
  const cx = W - 94, cy = 94, cr = 70;
  ellipse(cx + 4, cy + 6, cr, cr, 'rgba(0,0,0,.5)');
  ellipse(cx, cy, cr, cr, '#e9dcba');
  ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.strokeStyle = '#4a3820'; ctx.lineWidth = 8; ctx.stroke();
  ctx.strokeStyle = 'rgba(60,45,25,.65)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(cx - 30, cy - 52); ctx.lineTo(cx - 8, cy - 18); ctx.lineTo(cx - 22, cy + 8); ctx.lineTo(cx + 4, cy + 44); ctx.stroke();
  const mm = Math.floor(Math.max(0, G.timer) / 60), ss = Math.floor(Math.max(0, G.timer) % 60);
  textFit('GATE LOCKS', cx, cy - 30, 104, 15, '#5a4632', 'Nunito', 'center', 800);
  textFit(`${mm}:${String(ss).padStart(2, '0')}`, cx, cy + 2, 112, 40, G.timer < 60 ? '#b30f22' : '#2c2413', 'Fredoka', 'center', 700);
  textFit('Mother Thorn', cx, cy + 36, 104, 17, '#5a4632', 'Patrick Hand', 'center', 400);
  const tremble = Math.sin(tGlobal * 31) * (0.05 + haunted * 0.12) + (Math.sin(tGlobal * 0.7) > 0.93 ? -0.5 : 0);
  const sa = (ss / 60) * Math.PI * 2 - Math.PI / 2 + tremble;
  ctx.strokeStyle = '#b30f22'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(sa) * 52, cy + Math.sin(sa) * 52); ctx.stroke();
  // fogged-glass tracker with a handprint from inside
  const td = thingDist();
  const px = W - 492, py = 182, pw = 332, ph = 122;
  rr(px, py, pw, ph, 8);
  const fog = ctx.createLinearGradient(px, py, px + pw, py + ph);
  fog.addColorStop(0, 'rgba(30,52,38,.88)'); fog.addColorStop(1, 'rgba(52,84,62,.82)');
  ctx.fillStyle = fog; ctx.fill();
  ctx.strokeStyle = 'rgba(196,220,200,.6)'; ctx.lineWidth = 2; ctx.stroke();
  handprint(px + pw - 40, py + 62, 0.8, 0.32 + haunted * 0.3);
  shadowFit(`👁️ IT IS ${td.toFixed(1)} m AWAY`, px + 16, py + 29, pw - 96, 27, '#ffffff', 'Fredoka', 'left');
  const stateLine = G.warnState === 'waking' ? `⚠️ WAKING IN ${Math.max(0, G.warn).toFixed(1)}s!`
    : td < 3.2 ? "IT KNOWS YOU'RE HERE" : G.exposure > 0.25 ? 'leaves trembling…' : 'something nests in the vines';
  shadowFit(stateLine, px + 16, py + 63, pw - 96, 22, G.warnState === 'waking' || td < 3.2 ? '#ffb3a3' : '#ffe9a3', 'Nunito', 'left', 800);
  rr(px + 16, py + 82, pw - 110, 13, 6); ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fill();
  rr(px + 16, py + 82, (pw - 110) * clamp(G.warnState === 'waking' ? 1 - G.warn / 1.8 : G.exposure, 0, 1), 13, 6);
  ctx.fillStyle = '#d84a3a'; ctx.fill();
  // prediction chalk warning + decision
  const sealIn = G.vineRate > 0 ? (1 - G.doorVine) / G.vineRate : Infinity;
  if (G.doorVine > 0.35 || G.warnState === 'waking') {
    ctx.save(); ctx.translate(18, H - 152); ctx.rotate(0.012);
    rr(0, 0, 388, 80, 6); ctx.fillStyle = 'rgba(34,20,16,.94)'; ctx.fill();
    ctx.strokeStyle = '#4a3820'; ctx.lineWidth = 5; ctx.stroke();
    clawScratches(0, 0, 388, 80, 2);
    const line1 = G.doorVine >= 0.98 ? '🌿 THE GATE IS SEALED BY YOUR VINES'
      : sealIn < 90 ? `🌿 vine seals the door in ${sealIn.toFixed(1)}s` : '🌿 your vines are reaching for the door';
    textFit(line1, 16, 25, 356, 24, '#ff9d8a', 'Patrick Hand', 'left', 400);
    textFit('[1] prune −1 shears   [2] go dark, it comes closer', 16, 57, 356, 21, '#f0d9c8', 'Patrick Hand', 'left', 400);
    ctx.restore();
  }
  // wilted plant-tag resource row
  const tags = [];
  const battFlicker = td < 3.4 && Math.sin(tGlobal * 17) > 0.2;
  tags.push({ label: `🔦 ${Math.round(G.battery)}%`, big: true, dim: battFlicker });
  tags.push({ label: `✂️ ×${G.shears}` });
  tags.push({ hearts: true });
  tags.push({ label: `🌡️ ${28 + G.night}°C · 🌱 ${save.codex.length}/12` });
  const widths = tags.map(tag => tag.hearts ? 150 : Math.ceil(measureW(tag.label, tag.big ? 31 : 24, 'Patrick Hand', 400)) + 44);
  let tx = W / 2 - (widths.reduce((a, b) => a + b, 0) + 16 * (tags.length - 1)) / 2;
  tags.forEach((tag, i) => {
    const tw = widths[i];
    ctx.save(); ctx.translate(tx + tw / 2, H - 44); ctx.rotate((i % 2 ? 1 : -1) * (0.02 + haunted * 0.035)); // wilting droop
    rr(-tw / 2, -27, tw, 54, 4);
    ctx.fillStyle = tag.dim ? 'rgba(150,132,96,.92)' : '#efe3c2'; ctx.fill();
    // soil stains
    ctx.fillStyle = 'rgba(96,70,40,.35)';
    ellipse(-tw / 2 + 18, 18, 20, 8, ctx.fillStyle); ellipse(tw / 2 - 14, 20, 15, 7, ctx.fillStyle);
    ctx.strokeStyle = 'rgba(90,70,40,.6)'; ctx.lineWidth = 2; ctx.stroke();
    if (tag.hearts) for (let hIdx = 0; hIdx < 4; hIdx++) crackedHeart(-52 + hIdx * 35, 1, 1.05, hIdx < G.health);
    else textFit(tag.label, 0, 2, tw - 28, tag.big ? 31 : 24, '#2c2413', 'Patrick Hand', 'center', 400);
    ctx.restore();
    tx += tw + 16;
  });
  // banner + popups + tutorial
  if (G.bannerT > 0 || G.mult >= 3) { // dark plaque so banner/streak never fight the scene or glass panel
    rr(W / 2 - 430, 148, 560, G.mult >= 3 ? 92 : 56, 10);
    ctx.fillStyle = 'rgba(4,14,8,.72)'; ctx.fill();
    ctx.strokeStyle = 'rgba(247,236,200,.28)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  if (G.bannerT > 0) shadowFit(G.banner, W / 2 - 60, 178, 640, 29, '#f7ecc8');
  if (G.mult >= 3) shadowFit(`🌑 DARK STREAK ×${G.mult}`, W / 2 - 60, 216, 420, 23, '#cfe3c2');
  for (const p of G.popups) {
    ctx.save(); ctx.globalAlpha = clamp(1.6 - p.t, 0, 1);
    shadowFit(p.text, p.x, p.y, 380, 27, '#ffe9a3');
    ctx.restore();
  }
  if (G.tutorial < 3) {
    const tips = ['WASD move · mouse aims your torch — light grows vines', '💧 hold E at a marked bed to water it', 'F / [1] prune vines · Shift / [2] go dark when it wakes'];
    rr(W / 2 - 330, H - 128, 660, 44, 8); ctx.fillStyle = 'rgba(6,20,11,.85)'; ctx.fill();
    ctx.strokeStyle = '#7fb08a'; ctx.lineWidth = 2; ctx.stroke();
    textFit(tips[G.tutorial], W / 2, H - 105, 628, 21, '#e6efdc', 'Nunito', 'center', 800);
  }
}
function drawPlay() {
  ctx.save();
  if (G.shakeT > 0) ctx.translate((Math.random() - 0.5) * 14 * G.shakeT, (Math.random() - 0.5) * 10 * G.shakeT);
  drawGreenhouse();
  const sorted = [...G.beds].sort((a, b) => a.y - b.y);
  for (const b of sorted) drawBed(b);
  drawDoor();
  for (const p of G.pickups) if (!p.taken) {
    const bob = Math.sin(tGlobal * 3 + p.bob) * 4;
    ellipse(p.x, p.y + 12, 20, 6, 'rgba(0,0,0,.45)');
    shadowText(p.kind === 'seed' ? '🫘' : p.kind === 'battery' ? '🔋' : '✂️', p.x, p.y - 8 + bob, 30, '#fff');
  }
  drawCone();
  drawThing(); // dark silhouette against its own lit nest
  drawKeeper();
  drawDarkness();
  // jumpscare lunge
  if (G.scareT > 0) {
    const k = 1 - G.scareT / 0.85;
    ctx.fillStyle = `rgba(0,0,0,${0.35 + k * 0.3})`; ctx.fillRect(0, 0, W, H);
    const fx = W / 2, fy = H / 2 - 30, fs = 1.6 + k * 2.6;
    ctx.save(); ctx.translate(fx, fy); ctx.scale(fs, fs);
    ellipse(0, 30, 74, 96, '#030a05');
    ellipse(-27, -18, 11, 13, '#ffdf6b'); ellipse(27, -18, 11, 13, '#ffdf6b');
    ctx.beginPath(); ctx.arc(0, 26, 40, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.strokeStyle = '#d8e6c8'; ctx.lineWidth = 5; ctx.stroke();
    for (let i = 0; i < 7; i++) { ctx.beginPath(); const tx2 = -30 + i * 10; ctx.moveTo(tx2, 44); ctx.lineTo(tx2 + 4, 62); ctx.lineTo(tx2 + 8, 44); ctx.fillStyle = '#e8e4d2'; ctx.fill(); }
    ctx.restore();
  }
  ctx.restore();
  drawCracks(G.crack);
  drawHUD();
}

// ---- screens ----
function logo(x, y, size) {
  // vine + eye ornament beside the wordmark (title/menu/debrief only);
  // wordmark size flexes to its box, ornaments sit off the measured width
  const sz = fitSize('HOTHOUSE', W - 260, size, 'Grenze Gotisch', 900);
  const half = measureW('HOTHOUSE', sz, 'Grenze Gotisch', 900) / 2;
  ctx.save(); ctx.translate(x, y);
  vineStroke([[-half - sz * 0.62, sz * 0.28], [-half - sz * 0.38, -sz * 0.32], [-half - sz * 0.08, sz * 0.1]], 6, '#3f9e57');
  leaf(-half - sz * 0.42, -sz * 0.2, sz * 0.22, -0.7, '#46a35e');
  leaf(-half - sz * 0.16, sz * 0.22, sz * 0.2, 0.6, '#2e7d46');
  shadowText('HOTHOUSE', 0, 0, sz, '#f7ecc8', 'Grenze Gotisch', 'center', 900);
  ellipse(half + sz * 0.42, -sz * 0.05, sz * 0.3, sz * 0.19, '#e8e4d2');
  ellipse(half + sz * 0.42, -sz * 0.05, sz * 0.13, sz * 0.13, '#101820');
  ellipse(half + sz * 0.42, -sz * 0.05, sz * 0.055, sz * 0.055, '#ffdf6b');
  ctx.restore();
}
function drawTitle() {
  if (!G) G = newNight(Math.min(save.unlocked, 6));
  drawGreenhouse();
  for (const b of G.beds) drawBed(b);
  drawDoor(); drawThing();
  G.px = 300; G.py = 612; G.aim = -0.3; drawKeeper(); drawCone(); drawDarkness();
  drawEdgeVines(0.45);
  logo(W / 2, 128, 92);
  shadowFit('YOUR LIGHT GROWS THE VINES — AND SOMETHING NESTS IN WHAT YOU GREW', W / 2, 196, W - 180, 22, '#cfe3c2', 'Nunito', 'center', 800);
  shadowFit('6 WINGS · 36 BEDS · 12 SPECIES · 6 NIGHTS · 1 THING IN THE VINES', W / 2, 232, W - 260, 23, '#ffe9a3');
  const next = Math.min(save.unlocked, 6);
  button(W / 2 - 300, 292, 600, 64, `▶  NIGHT ${next} — ${WINGS[next - 1].name}`, () => startNight(next), { fill: '#efe3c2', color: '#26331f', size: 27 });
  button(W / 2 - 300, 372, 190, 56, '🗺️ WINGS', () => screen = 'map');
  button(W / 2 - 95, 372, 190, 56, `🌱 CODEX ${save.codex.length}/12`, () => screen = 'codex');
  button(W / 2 + 110, 372, 190, 56, `🏆 FEATS ${save.feats.length}/24`, () => screen = 'codex');
  rr(W / 2 - 430, 456, 860, 118, 10); ctx.fillStyle = 'rgba(6,20,11,.86)'; ctx.fill();
  ctx.strokeStyle = '#7fb08a'; ctx.lineWidth = 2; ctx.stroke();
  textFit('WASD move · mouse aims the torch · hold E to water · F prune · Shift / right-click go dark', W / 2, 492, 820, 21, '#e6efdc', 'Nunito', 'center', 800);
  textFit('Water the marked beds, then escape before Mother Thorn locks the gate in 6:00.', W / 2, 526, 820, 21, '#cfe3c2', 'Nunito', 'center', 700);
  textFit('Your light grows vines over the door. It also wakes what nests in them. 🎧 headphones on.', W / 2, 556, 820, 21, '#ffb3a3', 'Nunito', 'center', 800);
  if (save.totalScore > 0) shadowFit(`total score ${fmt(save.totalScore)}`, W / 2, 618, 420, 20, '#9dbb96', 'Nunito', 'center', 700);
}
function drawMap() {
  drawGreenhouse(); drawDarkness(); drawEdgeVines(0.3);
  logo(W / 2, 74, 54);
  shadowFit('THE SIX WINGS — SIX NIGHTS BEFORE THE GATE LOCKS FOR GOOD', W / 2, 126, W - 220, 21, '#cfe3c2', 'Nunito', 'center', 800);
  WINGS.forEach((w, i) => {
    const n = i + 1, x = 86 + (i % 3) * 336, y = 168 + Math.floor(i / 3) * 196;
    const locked = n > save.unlocked, done = !!save.grades[n];
    rr(x, y, 308, 168, 12);
    ctx.fillStyle = locked ? 'rgba(16,34,22,.92)' : done ? 'rgba(239,227,194,.95)' : 'rgba(122,29,29,.92)';
    ctx.fill(); ctx.strokeStyle = n === 6 ? '#c9a24d' : '#7fb08a'; ctx.lineWidth = 3; ctx.stroke();
    const ink = done ? '#26331f' : locked ? '#9dbb96' : '#ffe2e2';
    textFit(`${w.icon} NIGHT ${n}`, x + 22, y + 36, 264, 21, ink, 'Nunito', 'left', 800);
    textFit(w.name, x + 22, y + 74, 264, 30, ink, 'Fredoka', 'left', 700);
    textFit(locked ? '🔒 locked' : w.obstacle, x + 22, y + 112, 264, 20, ink, 'Nunito', 'left', 700);
    textFit(done ? `grade ${save.grades[n]} · replay` : locked ? 'escape the night before' : '▶ enter tonight', x + 22, y + 142, 264, 20, ink, 'Patrick Hand', 'left', 400);
    if (!locked) buttons.push({ x, y, w: 308, h: 168, fn: () => startNight(n) });
  });
  button(86, 584, 220, 56, '← TITLE', () => screen = 'title');
  fitWrap('Obstacle changes every wing — the route home changes because of your own vines.', 696, 612, 680, 20, '#cfe3c2', 'Nunito', 'center', 700, 1.3, true);
}
function drawCodex() {
  drawGreenhouse(); drawDarkness(); drawEdgeVines(0.3);
  logo(W / 2, 66, 48);
  shadowFit(`CODEX — 12 SPECIES × 3 GROWTH STAGES · FOUND ${save.codex.length}/12`, W / 2, 116, W - 220, 22, '#ffe9a3');
  SPECIES.forEach(([icon, name], i) => {
    const x = 86 + (i % 6) * 168, y = 148 + Math.floor(i / 6) * 168;
    const found = save.codex.includes(i);
    rr(x, y, 152, 150, 12);
    ctx.fillStyle = found ? 'rgba(239,227,194,.95)' : 'rgba(16,34,22,.92)'; ctx.fill();
    ctx.strokeStyle = '#7fb08a'; ctx.lineWidth = 2; ctx.stroke();
    text(found ? icon : '❔', x + 76, y + 52, 52, '#fff', 'Fredoka', 'center', 700);
    textFit(found ? name : 'not yet seen', x + 76, y + 104, 136, 18, found ? '#26331f' : '#9dbb96', 'Nunito', 'center', 800);
    textFit(found ? '🌱 🌿 🌳 stages' : 'light it to learn', x + 76, y + 130, 136, 16, found ? '#5a4632' : '#7d9b84', 'Nunito', 'center', 700);
  });
  shadowFit(`🏆 FEATS ${save.feats.length}/24`, 86, 516, 360, 24, '#f7ecc8', 'Fredoka', 'left');
  FEATS.forEach(([name], i) => {
    const x = 86 + (i % 4) * 252, y = 552 + Math.floor(i / 4) * 30;
    const got = save.feats.includes(name);
    textFit(`${got ? '✓' : '○'} ${name}`, x, y, 238, 18, got ? '#9be7ab' : 'rgba(157,187,150,.75)', 'Nunito', 'left', 700);
  });
  button(W - 306, 640, 220, 54, '← TITLE', () => screen = 'title');
}
function drawDebrief() {
  drawGreenhouse(); drawDarkness(); drawEdgeVines(0.35);
  logo(W / 2, 78, 52);
  shadowFit(`NIGHT ${G.night} — YOU GOT OUT`, W / 2 - 80, 152, 560, 40, '#f7ecc8', 'Grenze Gotisch', 'center', 900);
  // grade badge: labelled plaque, letter smaller than the heading line
  rr(W / 2 + 268, 104, 112, 92, 12); ctx.fillStyle = 'rgba(239,227,194,.96)'; ctx.fill();
  ctx.strokeStyle = '#a9853d'; ctx.lineWidth = 3; ctx.stroke();
  textFit('GRADE', W / 2 + 324, 126, 92, 16, '#5a4632', 'Nunito', 'center', 800);
  textFit(G.grade, W / 2 + 324, 164, 92, 52, '#26331f', 'Grenze Gotisch', 'center', 900);
  const rows = [
    ['✂️ Prune saves', G.stats.pruneSave, G.stats.pruneSave * 150],
    ['🌱 New species', G.stats.species, G.stats.species * 100],
    ['👁️ Jumpscares survived', G.stats.scareSurvived, G.stats.scareSurvived * 200],
    ['🫘 Seeds collected', G.stats.seeds, G.stats.seeds * 50],
    ['💧 Beds watered', G.watered, G.watered * 60],
    [`🚪 Escape grade ${G.grade}`, '', G.stats.grade],
  ];
  rr(W / 2 - 380, 208, 760, 330, 14); ctx.fillStyle = 'rgba(239,227,194,.96)'; ctx.fill();
  ctx.strokeStyle = '#a9853d'; ctx.lineWidth = 3; ctx.stroke();
  rows.forEach(([label, count, pts], i) => {
    const y = 248 + i * 40;
    textFit(label, W / 2 - 330, y, 420, 25, '#2c2413', 'Patrick Hand', 'left', 400);
    if (count !== '') textFit(`×${count}`, W / 2 + 120, y, 90, 22, '#5a4632', 'Nunito', 'center', 800);
    textFit(`+${fmt(pts)}`, W / 2 + 320, y, 150, 26, '#26331f', 'Fredoka', 'right', 700);
  });
  ctx.strokeStyle = 'rgba(90,70,40,.5)'; ctx.lineWidth = 2;
  if (G.featOpened) textFit(`🏆 FEAT OPENED — ${G.featOpened}`, W / 2 - 330, 480, 660, 21, '#7a5a1d', 'Nunito', 'left', 800);
  ctx.beginPath(); ctx.moveTo(W / 2 - 330, 496); ctx.lineTo(W / 2 + 330, 496); ctx.stroke();
  textFit('TOTAL', W / 2 - 330, 516, 240, 27, '#2c2413', 'Fredoka', 'left', 700);
  textFit(fmt(G.score), W / 2 + 320, 516, 220, 34, '#26331f', 'Fredoka', 'right', 700);
  if (G.night < 6) button(W / 2 - 310, 556, 300, 60, `▶ NIGHT ${G.night + 1}`, () => startNight(G.night + 1), { fill: '#efe3c2', color: '#26331f' });
  else shadowFit('🌳 THE MOTHER TREE SLEEPS. YOU KEPT THE GATE.', W / 2, 586, 640, 24, '#ffe9a3');
  button(W / 2 + 10, 556, 300, 60, '🗺️ WINGS', () => screen = 'map');
}
function drawDead() {
  ctx.fillStyle = '#020604'; ctx.fillRect(0, 0, W, H);
  drawGreenhouse();
  for (const b of G.beds) drawBed(b);
  drawDarkness();
  // the face, filling the glass
  const fx = W / 2, fy = H / 2 - 60;
  ctx.save(); ctx.translate(fx, fy);
  ellipse(0, 60, 190, 240, '#030a05');
  ellipse(-68, -46, 27, 33, '#ffdf6b'); ellipse(68, -46, 27, 33, '#ffdf6b');
  ellipse(-68, -46, 9, 15, '#101820'); ellipse(68, -46, 9, 15, '#101820');
  ctx.beginPath(); ctx.arc(0, 66, 104, 0.08 * Math.PI, 0.92 * Math.PI);
  ctx.strokeStyle = '#d8e6c8'; ctx.lineWidth = 9; ctx.stroke();
  for (let i = 0; i < 9; i++) { ctx.beginPath(); const tx = -80 + i * 20; ctx.moveTo(tx, 118); ctx.lineTo(tx + 9, 162); ctx.lineTo(tx + 18, 118); ctx.fillStyle = '#e8e4d2'; ctx.fill(); }
  // clawed hands on the glass
  handprint(-330, 130, 2.2, 0.75); handprint(330, 130, 2.2, 0.75);
  ctx.restore();
  drawCracks(1);
  drawEdgeVines(1);
  shadowFit('IT FOUND YOU', W / 2, 104, W - 300, 76, '#f7ecc8', 'Grenze Gotisch', 'center', 900);
  rr(W / 2 - 430, H - 196, 860, 86, 10); ctx.fillStyle = 'rgba(4,14,8,.78)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,179,163,.30)'; ctx.lineWidth = 1.5; ctx.stroke();
  fitWrap(G.cause || 'It found you.', W / 2, H - 168, 820, 27, '#ffb3a3', 'Patrick Hand', 'center', 400, 1.25, true);
  shadowFit(`night ${G.night} · score ${fmt(G.score)} · the vines keep what they catch`, W / 2, H - 128, 820, 21, '#cfe3c2', 'Nunito', 'center', 700);
  button(W / 2 - 310, H - 96, 300, 58, '↻ TRY THE NIGHT AGAIN', () => startNight(G.night), { fill: '#efe3c2', color: '#26331f' });
  button(W / 2 + 10, H - 96, 300, 58, '🗺️ WINGS', () => screen = 'map');
}
function drawToast() {
  if (!toast) return;
  toast.t += 1 / 60;
  if (toast.t > 3.4) { toast = null; return; }
  ctx.save(); ctx.globalAlpha = clamp(3.4 - toast.t, 0, 1);
  rr(W / 2 - 300, H - 176, 600, 52, 10); ctx.fillStyle = 'rgba(239,227,194,.96)'; ctx.fill();
  ctx.strokeStyle = '#a9853d'; ctx.lineWidth = 3; ctx.stroke();
  textFit(toast.text, W / 2, H - 149, 568, 24, '#26331f', 'Fredoka', 'center', 700);
  ctx.restore();
}
function startNight(n) { G = newNight(n); screen = 'play'; audio(); banner(`🌙 NIGHT ${n} — ${WINGS[n - 1].name}`); }

// ---- deterministic screenshot staging ----
function stageShot() {
  if (SHOT === 'cover') {
    G = newNight(3); screen = 'play';
    G.px = 428; G.py = 642; G.aim = -0.26; G.battery = 62; G.shears = 3; G.health = 3;
    G.timer = 341; G.doorVine = 0.62; G.vineRate = 0.02; G.exposure = 0.78;
    G.score = 2450; G.mult = 3; G.watered = 2; G.elapsed = 150; G.tutorial = 99;
    G.beds.forEach((b, i) => { b.growth = [2.4, 1.6, 2.8, 1.2, 2.2, 0.7][i]; b.water = i < 2; });
    G.thing.x = 802; G.thing.y = 462;
    G.popups = [{ text: '+450 PRUNE SAVE!', x: 612, y: 322, t: 0.25 }];
    G.banner = '⚠️ IT WAKES IN 1.8s — GO DARK OR RUN'; G.bannerT = 2;
    G.warnState = 'waking'; G.warn = 1.8;
    save.codex = [...new Set([...G.beds.map(b => b.species), 0, 1, 2, 3, 4, 5, 6])].slice(0, 7);
  } else if (SHOT === 'map') {
    save.unlocked = 3; save.grades = { 1: 'A', 2: 'B' }; save.codex = [0, 1, 2, 3, 4, 5, 6];
    screen = 'map';
  } else if (SHOT === 'codex') {
    save.codex = [0, 1, 2, 3, 4, 5, 6];
    save.feats = FEATS.slice(0, 9).map(f => f[0]);
    screen = 'codex';
  } else if (SHOT === 'debrief') {
    G = newNight(2); screen = 'debrief';
    G.grade = 'A'; G.score = 2040; G.watered = 3;
    G.stats = { prune: 6, pruneSave: 4, species: 1, dark: 42, scareSurvived: 2, seeds: 4, grade: 200 };
    G.featOpened = 'It Blinked First';
  } else if (SHOT === 'dead') {
    G = newNight(3); screen = 'dead';
    G.cause = 'You kept the light on it. It kept you.';
    G.score = 1180; G.crack = 1;
  } else if (SHOT === 'title') {
    screen = 'title';
  }
  tGlobal = 12.5;
}

// ---- input ----
function toGame(e) {
  const r = cv.getBoundingClientRect();
  const scale = Math.min(r.width / W, r.height / H);
  const ox = (r.width - W * scale) / 2, oy = (r.height - H * scale) / 2;
  return { x: (e.clientX - r.left - ox) / scale, y: (e.clientY - r.top - oy) / scale };
}
cv.addEventListener('pointermove', e => { const p = toGame(e); mouse.x = p.x; mouse.y = p.y; });
cv.addEventListener('pointerdown', e => {
  audio();
  const p = toGame(e); mouse.x = p.x; mouse.y = p.y; mouse.down = true;
  for (const b of buttons) if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { b.fn(); return; }
  if (screen === 'play' && e.button === 2) toggleDark();
});
cv.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('pointerup', () => mouse.down = false);
function toggleDark() {
  if (screen !== 'play' || !G) return;
  G.light = !G.light;
  if (G.tutorial === 2 && !G.light) G.tutorial = 3;
  tone(G.light ? 720 : 320, 0.08, 'square', 0.05);
}
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  keys[k] = true;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  audio();
  if (screen === 'play') {
    if (k === 'shift' || k === ' ') toggleDark();
    if (k === 'f' || k === '1') prune();
    if (k === '2' && G.light) toggleDark();
    if (k === 'escape') screen = 'map';
  } else if (k === 'enter' && screen === 'title') startNight(Math.min(save.unlocked, 6));
  else if (k === 'escape') screen = 'title';
});
window.addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);

// ---- main loop ----
let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (!SHOT) tGlobal += dt;
  if (!SHOT) update(dt);
  buttons = [];
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#020d06'; ctx.fillRect(0, 0, W, H);
  if (screen === 'title') drawTitle();
  else if (screen === 'map') drawMap();
  else if (screen === 'codex') drawCodex();
  else if (screen === 'play') drawPlay();
  else if (screen === 'debrief') drawDebrief();
  else if (screen === 'dead') drawDead();
  drawToast();
  requestAnimationFrame(frame);
}
function fit() {
  const scale = Math.min(innerWidth / W, innerHeight / H);
  cv.style.width = `${W * scale}px`; cv.style.height = `${H * scale}px`;
  cv.style.left = `${(innerWidth - W * scale) / 2}px`; cv.style.top = `${(innerHeight - H * scale) / 2}px`;
  cv.style.position = 'fixed';
}
window.addEventListener('resize', fit);
fit();
stageShot();
document.fonts.ready.then(() => { /* first frames redraw with embedded fonts */ });
window.__hothouse = { get screen() { return screen; }, get G() { return G; }, startNight, prune, toggleDark, save };
requestAnimationFrame(frame);
