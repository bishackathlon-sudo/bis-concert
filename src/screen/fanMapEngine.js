// Motorul hărții „De unde ești?” (canvas 1920×1080, scalat pe orice ecran).
// Camera rulează în buclă (62 s): România de aproape → zoom out → glob care se rotește → final → reia.
// Luminile vin din contoare (setCounts): fiecare fan nou apare ca o lumină care „pocnește”,
// iar fanii din diaspora trag un arc până la sala de concert.

const T = 54; // durata unei bucle a camerei, în secunde
const R0 = 7300, R1 = 430, LR0 = Math.log(R0), LR1 = Math.log(R1);
const CAP_PER_PLACE = 320; // peste atât, orașul nu mai primește lumini noi (cifra continuă să crească)
const NB = 6;
const RAD = Math.PI / 180;

const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const fmt = (n) => Math.round(n).toLocaleString('ro-RO');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Româna: „19 fani”, „20 de fani”, „101 fani”, „120 de fani”
export function deN(n, sg, pl) {
  if (n === 1) return `1 ${sg}`;
  const r = n % 100;
  return `${fmt(n)} ${n >= 20 && (r === 0 || r >= 20) ? 'de ' : ''}${pl}`;
}

function rng(seed) {
  let s = (Math.abs(seed) % 2147483646) + 1;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function gauss(r) { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
function hav(a, b) {
  const dl = (b.lon - a.lon) * RAD, p1 = a.lat * RAD, p2 = b.lat * RAD;
  const h = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

function decode(s) {
  const b = atob(s), u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  const a = new Int16Array(u.buffer), n = a.length / 2;
  const o = { n, cl: new Float32Array(n), sl: new Float32Array(n), lam: new Float32Array(n) };
  for (let i = 0; i < n; i++) {
    const lo = a[2 * i] / 100, la = a[2 * i + 1] / 100;
    o.lam[i] = lo * RAD; o.cl[i] = Math.cos(la * RAD); o.sl[i] = Math.sin(la * RAD);
  }
  return o;
}

// Camera în funcție de timpul din buclă. z: 0 = România de aproape, 1 = glob
function cam(t) {
  let R, lon, lat, cx = 975, cy = 610, z = 0;
  if (t < 14) { R = R0 * (1 + t * 0.004); lon = 25.0; lat = 45.9; }
  else if (t < 23) {
    const k = ease((t - 14) / 9);
    R = Math.exp(LR0 + Math.log(1.088) + (LR1 - LR0 - Math.log(1.088)) * k);
    lon = 25.0 - k * 7.9; lat = 45.9 - k * 17.05; z = clamp((t - 14) / 9);
  } else { R = R1; lon = 17.1 - (t - 23) * 6.2; lat = 28.85 - Math.sin((t - 23) / 9) * 6; z = 1; }
  if (t >= 14) { const k = ease(clamp((t - 14) / 9)); cx = 975 - k * 55; cy = 610 - k * 50; }
  return { R, lon, lat, cx, cy, z };
}

function rgbOf(hex) {
  const h = String(hex || '#FF3B5C').replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const mixW = (c, k) => c.map((v) => Math.round(v + (255 - v) * k)).join(','); // spre alb

export function startEngine({ geo, venue, demo, canvas, stage, wrap, hud, places, countries, acc }) {
  // Accentul artistului (tema): cifre, „BIS! LIVE”, aura luminilor, arcele și cercurile
  const AC = rgbOf(acc), A = AC.join(','), A_LT = mixW(AC, 0.55), A_XL = mixW(AC, 0.8);
  const ctx = canvas.getContext('2d');
  const L = {}; for (const k in geo) L[k] = decode(geo[k]);
  const byKey = Object.fromEntries(places.map((p) => [p.key, p]));
  const cname = Object.fromEntries(countries.map((c) => [c.code, c.name]));

  // --- scalare pe ecran ---
  let K = 1;
  function fit() {
    const w = wrap.clientWidth, h = wrap.clientHeight;
    const s = Math.min(w / 1920, h / 1080);
    stage.style.transform = `translate(-50%, -50%) scale(${s})`;
    K = Math.min(2, Math.max(0.6, s * (window.devicePixelRatio || 1)));
    canvas.width = 1920 * K; canvas.height = 1080 * K;
  }
  const ro = new ResizeObserver(fit); ro.observe(wrap); fit();

  // --- sprite-ul luminii (alb cald) ---
  const spr = document.createElement('canvas'); spr.width = spr.height = 128;
  {
    const g = spr.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,252,250,1)'); gr.addColorStop(0.06, `rgba(${A_XL},.9)`);
    gr.addColorStop(0.18, `rgba(${A},.5)`); gr.addColorStop(0.45, `rgba(${A},.1)`); gr.addColorStop(1, `rgba(${A},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }
  // stele
  const ST = []; { const r = rng(3); for (let i = 0; i < 380; i++) ST.push([r() * 1920, r() * 1080, r() * 1.3 + 0.3, r()]); }

  // --- proiecția pe sferă ---
  let C, sp0, cp0, lam0;
  function setCam(c) { C = c; sp0 = Math.sin(c.lat * RAD); cp0 = Math.cos(c.lat * RAD); lam0 = c.lon * RAD; }
  function P(lon, lat, h = 0) {
    const p = lat * RAD, dl = lon * RAD - lam0, cl = Math.cos(p), sl = Math.sin(p), cd = Math.cos(dl);
    const cc = sp0 * sl + cp0 * cl * cd, R = C.R * (1 + h);
    return [C.cx + R * cl * Math.sin(dl), C.cy - R * (cp0 * sl - sp0 * cl * cd), cc];
  }
  const buckets = Array.from({ length: NB }, () => []);
  function layer(o, size, col, aMul, limb) {
    if (aMul <= 0.01) return;
    for (const b of buckets) b.length = 0;
    const R = C.R, cx = C.cx, cy = C.cy, s = size, h = s / 2;
    for (let i = 0; i < o.n; i++) {
      const dl = o.lam[i] - lam0, cl = o.cl[i], sl = o.sl[i], cd = Math.cos(dl);
      const cc = sp0 * sl + cp0 * cl * cd; if (cc <= 0) continue;
      const x = cx + R * cl * Math.sin(dl); if (x < -10 || x > 1930) continue;
      const y = cy - R * (cp0 * sl - sp0 * cl * cd); if (y < -10 || y > 1090) continue;
      const a = limb ? (0.28 + 0.72 * Math.pow(Math.max(0, 1 - cc), 1.6)) * clamp(cc * 8) : 1;
      buckets[Math.min(NB - 1, Math.floor(a * NB))].push(x - h, y - h);
    }
    ctx.fillStyle = col;
    for (let b = 0; b < NB; b++) {
      const arr = buckets[b]; if (!arr.length) continue;
      ctx.globalAlpha = aMul * (b + 1) / NB; ctx.beginPath();
      for (let j = 0; j < arr.length; j += 2) ctx.rect(arr[j], arr[j + 1], s, s);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // --- luminile (un punct per fan, până la CAP_PER_PLACE per oraș) ---
  let counts = {}, drawnLast = 0, prevNow = 0, loopStart = 0;
  const dots = []; // {lon, lat, key, ro, born (ms), arc}
  const shown = {}; // câte lumini are fiecare oraș
  let firstSync = true;
  const start = performance.now();

  // Momentul din buclă (secunde) când se aprinde lumina: România 1–12,5 s; restul lumii pe glob,
  // când orașul e pe fața vizibilă a globului (ca arcul de zbor să se vadă)
  function phaseFor(p, r) {
    if (p.country === 'RO') return 1 + 11.5 * Math.sqrt(r());
    let best = 0, bv = -2;
    for (let k = 0; k < 8; k++) {
      const ph = 21 + 24 * r(), c = cam(ph);
      const v = Math.sin(c.lat * RAD) * Math.sin(p.lat * RAD) + Math.cos(c.lat * RAD) * Math.cos(p.lat * RAD) * Math.cos((p.lon - c.lon) * RAD);
      if (v > bv) { bv = v; best = ph; } if (v > 0.45) break;
    }
    return best;
  }
  function makeDot(p, i, born, arc) {
    const r = rng(hash(p.key) + i * 7919);
    const ro = p.country === 'RO';
    let s = (0.025 + 0.03 * Math.sqrt(p.w)) * (ro ? 1 : 1.4);
    if (ro && r() < 0.2) s *= 3; // o parte din fani vin din împrejurimi
    return { lon: p.lon + gauss(r) * s / Math.cos(p.lat * RAD), lat: p.lat + gauss(r) * s * 0.75, key: p.key, ro, born, arc, p, ph: phaseFor(p, r) };
  }

  function setCounts(next) {
    counts = { ...next };
    const now = performance.now();
    const fresh = [];
    for (const [key, n] of Object.entries(counts)) {
      const p = byKey[key]; if (!p) continue;
      const want = Math.min(n, CAP_PER_PLACE), have = shown[key] || 0;
      for (let i = have; i < want; i++) fresh.push([p, i]);
      if (want < have) { // resetare: scoatem luminile în plus
        for (let j = dots.length - 1, extra = have - want; j >= 0 && extra > 0; j--) if (dots[j].key === key) { dots.splice(j, 1); extra--; }
      }
      shown[key] = want;
    }
    for (const key of Object.keys(shown)) if (!counts[key]) { for (let j = dots.length - 1; j >= 0; j--) if (dots[j].key === key) dots.splice(j, 1); shown[key] = 0; }
    // la prima încărcare, luminile se aprind pe rând în 3,5 s; după aceea, fiecare fan nou apare imediat
    const spreadMs = firstSync ? 4500 : Math.min(4000, Math.max(600, fresh.length * 40));
    const r = rng(fresh.length + dots.length);
    for (const [p, i] of fresh) {
      const ro = p.country === 'RO';
      dots.push(makeDot(p, i, firstSync ? 0 : now + r() * spreadMs, !ro && r() < 0.55));
    }
    if (Object.keys(counts).length) firstSync = false;
    statsDirty = true;
  }

  // --- lista din stânga jos ---
  let feed = [];
  const seenFeed = new Set(); let lastFeedAt = 0;
  function pushFeed(txt) { feed.unshift(txt); feed = feed.slice(0, 3); feedDirty = true; }
  function setFeed(items) { // fanii reali: doar cei noi, în ordine
    const fresh = items.filter((x) => !seenFeed.has(x)); fresh.forEach((x) => seenFeed.add(x));
    if (seenFeed.size === fresh.length) { feed = items.slice(0, 3); feedDirty = true; return; } // prima încărcare
    fresh.reverse().forEach(pushFeed); lastFeedAt = performance.now() + 2500;
  }
  const placeTxt = (p) => (p.country === 'RO' ? p.name : `${p.name} · ${cname[p.country] || p.country}`);

  // --- demo: fani simulați, fără scrieri în baza de date ---
  let demoEvents = null, demoIdx = 0;
  const demoCounts = {};
  if (demo) {
    const r = rng(7), ro = places.filter((p) => p.country === 'RO'), world = places.filter((p) => p.country !== 'RO');
    const picker = (arr) => { const tot = arr.reduce((s, a) => s + a.w, 0); return () => { let x = r() * tot; for (const a of arr) { x -= a.w; if (x <= 0) return a; } return arr[0]; }; };
    const pRO = picker(ro), pW = picker(world);
    const vis = (c, p) => { const p0 = c.lat * RAD, dl = (p.lon - c.lon) * RAD, la = p.lat * RAD; return Math.sin(p0) * Math.sin(la) + Math.cos(p0) * Math.cos(la) * Math.cos(dl); };
    const nicks = ['ana', 'vlad', 'mara', 'radu', 'ioana', 'tudor', 'bianca', 'alex', 'denisa', 'cristi', 'sara', 'matei'];
    demoEvents = [];
    for (let i = 0; i < 7600; i++) demoEvents.push({ t: 2.2 + 19.3 * Math.sqrt((i + r()) / 7600), p: pRO() });
    for (let i = 0; i < 2400; i++) {
      const t = 27 + 27.5 * Math.pow((i + r()) / 2400, 0.85);
      if (r() < 0.1) { demoEvents.push({ t, p: pRO() }); continue; }
      const c = cam(t); let p = pW();
      for (let k = 0; k < 6 && vis(c, p) < 0.25 && r() < 0.85; k++) p = pW();
      demoEvents.push({ t, p });
    }
    demoEvents.forEach((e) => { demoCounts[e.p.key] = (demoCounts[e.p.key] || 0) + 1; });
    void nicks;
  }


  // --- HUD (DOM), actualizat de câteva ori pe secundă ---
  let statsDirty = true, feedDirty = true, lastStats = 0, capTxt = null, shownTotal = 0, lastTotalTxt = '';
  function hudUpdate(t, now) {
    let total = 0, diaspora = 0;
    const byCountry = {}; const cities = [];
    for (const [key, n] of Object.entries(counts)) {
      const p = byKey[key]; if (!p || !n) continue;
      total += n; if (p.country !== 'RO') diaspora += n;
      byCountry[p.country] = (byCountry[p.country] || 0) + n; cities.push([p, n]);
    }
    if (statsDirty || now - lastStats > 1000) {
      statsDirty = false; lastStats = now;
      hud.nCities.textContent = fmt(cities.length);
      hud.nCountries.textContent = fmt(Object.keys(byCountry).length);
      // doar eticheta de sub cifră: „1 oraș / 2 orașe”, „1 țară / 2 țări”
      if (hud.nCities.nextElementSibling) hud.nCities.nextElementSibling.textContent = cities.length === 1 ? 'oraș' : 'orașe';
      if (hud.nCountries.nextElementSibling) hud.nCountries.nextElementSibling.textContent = Object.keys(byCountry).length === 1 ? 'țară' : 'țări';
      const world = t > 18.5 && t < 48;
      hud.listT.textContent = world ? 'Top țări' : 'Top orașe';
      const arr = (world ? Object.entries(byCountry).map(([c, n]) => [cname[c] || c, n]) : cities.map(([p, n]) => [p.name, n]))
        .sort((a, b) => b[1] - a[1]).slice(0, 3);
      const mx = arr.length ? arr[0][1] : 1;
      hud.list.innerHTML = arr.length
        ? arr.map(([k, v]) => `<div class="fm-row"><span>${esc(k)}</span><em>${fmt(v)}</em><div class="fm-bar"><i style="width:${(v / mx * 100).toFixed(1)}%"></i></div></div>`).join('')
        : '<div class="fm-empty">Primele lumini apar când intră fanii.</div>';
      let far = null;
      for (const [p] of cities) { const d = hav(venue, p); if (!far || d > far.d) far = { p, d }; }
      hud.far.innerHTML = far && far.d > 150 ? `Cel mai departe<b>${esc(far.p.name)}, ${fmt(far.d)} km</b>` : '';
      hud.endN.textContent = deN(total, 'FAN', 'FANI').toUpperCase();
      hud.endP.textContent = `din ${deN(Object.keys(byCountry).length, 'țară', 'țări')}, în seara asta, aici.`;
    }
    shownTotal += (total - shownTotal) * 0.09; if (Math.abs(total - shownTotal) < 0.5) shownTotal = total;
    const tt = fmt(shownTotal); if (tt !== lastTotalTxt) { lastTotalTxt = tt; hud.total.textContent = tt; }
    if (feedDirty) { feedDirty = false; hud.feed.innerHTML = feed.map((f) => `<div class="fm-it">${esc(f)}</div>`).join(''); }
    let txt = '';
    if (t > 3 && t < 21) txt = 'România se aprinde<small>Fiecare lumină e un fan care a răspuns.</small>';
    else if (t > 27 && t < 53) txt = diaspora ? 'Și diaspora e aici<small>Fani conectați din toată lumea.</small>' : 'Ești din afara țării?<small>Alege țara ta în aplicație.</small>';
    if (capTxt !== txt) {
      capTxt = txt; hud.cap.style.opacity = 0;
      setTimeout(() => { if (capTxt !== txt) return; hud.cap.innerHTML = txt; hud.cap.style.opacity = txt ? 1 : 0; }, txt ? 400 : 0);
    }
    const endA = clamp((t - 46.5) / 1.2) * (1 - clamp((t - 52.2) / 1));
    hud.end.style.opacity = endA;
    for (const k of ['side', 'feed', 'q', 'cap', 'qr']) hud[k].style.opacity = k === 'cap' ? (capTxt ? 1 - endA : 0) : 1 - endA;
    hud.fade.style.opacity = Math.max(1 - ease(clamp(t / 2.6)), ease(clamp((t - 52.2) / 1.7)));
  }

  // --- desen ---
  function arc(d, age) {
    const k = clamp(age / 1.2), fade = 1 - clamp((age - 1.2) / 1), N = 40, pts = [];
    const a = [d.lon * RAD, d.lat * RAD], b = [venue.lon * RAD, venue.lat * RAD];
    const dd = Math.acos(clamp(Math.sin(a[1]) * Math.sin(b[1]) + Math.cos(a[1]) * Math.cos(b[1]) * Math.cos(a[0] - b[0]), -1, 1));
    if (dd < 0.02) return;
    const hmax = Math.min(0.16, dd * 0.12);
    for (let i = 0; i <= N * k; i++) {
      const f = i / N, A = Math.sin((1 - f) * dd) / Math.sin(dd), B = Math.sin(f * dd) / Math.sin(dd);
      const x = A * Math.cos(a[1]) * Math.cos(a[0]) + B * Math.cos(b[1]) * Math.cos(b[0]);
      const y = A * Math.cos(a[1]) * Math.sin(a[0]) + B * Math.cos(b[1]) * Math.sin(b[0]);
      const zz = A * Math.sin(a[1]) + B * Math.sin(b[1]);
      pts.push(P(Math.atan2(y, x) / RAD, Math.atan2(zz, Math.hypot(x, y)) / RAD, hmax * Math.sin(Math.PI * f)));
    }
    ctx.lineWidth = 1.6; ctx.strokeStyle = `rgba(${A_LT},${0.55 * fade})`; ctx.beginPath();
    let pen = false;
    for (const p of pts) { if (p[2] > -0.08) { if (pen) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); pen = true; } else pen = false; }
    ctx.stroke();
    const h = pts[pts.length - 1];
    if (h && h[2] > -0.08 && k < 1) { ctx.globalAlpha = fade; ctx.drawImage(spr, h[0] - 8, h[1] - 8, 16, 16); ctx.globalAlpha = 1; }
  }

  function labels(c) {
    const z = c.z; ctx.textBaseline = 'middle';
    const list = Object.entries(counts).map(([k, n]) => [byKey[k], n]).filter(([p, n]) => p && n);
    if (z < 0.5) {
      const a = 1 - clamp(z / 0.35);
      const top = list.filter(([p]) => p.country === 'RO').sort((x, y) => y[1] - x[1]).slice(0, 5);
      const used = [];
      for (const [p, n] of top) {
        const q = P(p.lon, p.lat);
        ctx.font = '600 32px Inter';
        if (q[0] + 24 + ctx.measureText(p.name).width > 1350) continue; // nu peste panoul din dreapta
        if (used.some((u) => Math.abs(u[0] - q[0]) < 220 && Math.abs(u[1] - q[1]) < 70)) continue;
        used.push(q);
        ctx.shadowColor = 'rgba(8,6,14,.95)'; ctx.shadowBlur = 10;
        ctx.font = '500 32px Inter'; ctx.fillStyle = `rgba(246,242,250,${0.92 * a})`; ctx.fillText(p.name, q[0] + 24, q[1] - 18);
        ctx.font = '400 32px Inter'; ctx.fillStyle = `rgba(${A_LT},${a})`; ctx.fillText(fmt(n), q[0] + 24, q[1] + 18);
        ctx.shadowBlur = 0;
      }
    } else {
      const a = clamp((z - 0.8) / 0.2);
      const top = list.filter(([p]) => p.country !== 'RO').sort((x, y) => y[1] - x[1]).slice(0, 6);
      ctx.font = '500 32px Inter';
      const used = [];
      for (const [p] of top) {
        const q = P(p.lon, p.lat);
        if (q[2] < 0.35 || q[0] + 14 + ctx.measureText(p.name).width > 1350 || used.some((u) => Math.abs(u[0] - q[0]) < 200 && Math.abs(u[1] - q[1]) < 40)) continue;
        used.push(q);
        ctx.shadowColor = 'rgba(8,6,14,.95)'; ctx.shadowBlur = 10;
        ctx.fillStyle = `rgba(246,242,250,${0.85 * clamp((q[2] - 0.35) / 0.25) * a})`; ctx.fillText(p.name, q[0] + 14, q[1] - 14); ctx.shadowBlur = 0;
      }
      const q = P(venue.lon, venue.lat);
      if (q[2] > 0.3) {
        ctx.font = '400 32px Anton'; ctx.shadowColor = `rgba(${A},.9)`; ctx.shadowBlur = 14;
        ctx.fillStyle = `rgba(${A},${a * clamp((q[2] - 0.3) / 0.2)})`; ctx.fillText('BIS! LIVE', q[0] + 18, q[1] + 26); ctx.shadowBlur = 0;
      }
    }
  }

  function draw(t, now) {
    const c = cam(t); setCam(c);
    ctx.setTransform(K, 0, 0, K, 0, 0); ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#0D0A14'; ctx.fillRect(0, 0, 1920, 1080);
    const z = c.z, globeA = clamp((z - 0.45) / 0.4);
    ctx.fillStyle = '#cfd6e4';
    for (const s of ST) { ctx.globalAlpha = (0.15 + 0.5 * s[3]) * (0.25 + 0.75 * globeA) * (0.6 + 0.4 * Math.sin(t * 1.3 + s[3] * 20)); ctx.fillRect(s[0], s[1], s[2], s[2]); }
    ctx.globalAlpha = 1;
    if (c.R < 4000) {
      const R = c.R;
      const g = ctx.createRadialGradient(c.cx - R * 0.3, c.cy - R * 0.35, R * 0.1, c.cx, c.cy, R);
      g.addColorStop(0, '#120e1c'); g.addColorStop(1, '#05040a'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.cx, c.cy, R, 0, 7); ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      const a = ctx.createRadialGradient(c.cx, c.cy, R * 0.86, c.cx, c.cy, R * 1.12);
      a.addColorStop(0, 'rgba(120,150,200,0)'); a.addColorStop(0.55, `rgba(150,175,215,${0.22 * globeA})`);
      a.addColorStop(0.62, `rgba(110,140,190,${0.1 * globeA})`); a.addColorStop(1, 'rgba(80,110,170,0)');
      ctx.fillStyle = a; ctx.beginPath(); ctx.arc(c.cx, c.cy, R * 1.12, 0, 7); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    const lr = Math.log(c.R);
    const regA = clamp((lr - Math.log(1500)) / (Math.log(4200) - Math.log(1500)));
    const gA = 1 - clamp((lr - Math.log(2200)) / (Math.log(5200) - Math.log(2200)));
    if (regA > 0) {
      const ds = clamp(c.R / R0 * 2.4, 0.9, 3);
      layer(L.reg, ds, '#7d8799', 0.42 * regA, false);
      layer(L.regRo, ds * 1.05, '#b9c2d2', 0.62 * regA, false);
      layer(L.regC, ds * 0.9, '#c5cfdf', 0.55 * regA, false);
      layer(L.regB, ds * 0.85, '#9aa6ba', 0.5 * regA, false);
      layer(L.roB, ds * 1.1, '#e8eef8', 0.85 * regA, false);
    }
    if (gA > 0) { layer(L.fill, 1.6, '#aebbd0', 0.5 * gA, true); layer(L.coast, 1.9, '#dfe8f6', 0.75 * gA, true); }

    // fanii
    ctx.globalCompositeOperation = 'lighter';
    const zoomed = 1 - z, base = 7 + 19 * clamp((c.R - R1) / (R0 - R1));
    const rings = [], stride = Math.max(1, Math.round(1 + 6 * z));
    const dens = clamp(Math.sqrt(700 / Math.max(1, drawnLast)), 0.32, 1); let drawn = 0; let feedPick = null;
    for (let i = 0; i < dots.length; i++) {
      const d = dots[i];
      let eb = loopStart + d.ph * 1000;
      if (d.born > loopStart && d.born < eb) eb = d.born; // fan nou, intrat chiar acum
      if (eb > now) continue;
      if (eb > prevNow && now - lastFeedAt > 420 && (!feedPick || !d.ro)) feedPick = d;
      const age = (now - eb) / 1000;
      if (d.ro && z > 0.3 && i % stride && age > 1) continue;
      const p = P(d.lon, d.lat); if (p[2] <= 0) continue;
      const x = p[0], y = p[1]; if (x < -60 || x > 1980 || y < -60 || y > 1140) continue;
      const pop = Math.exp(-age * 3.2), edge = clamp(p[2] * 5);
      const sz = base * (1 + 2.4 * pop) * (0.85 + 0.3 * ((i * 37) % 10) / 10) * (0.6 + 0.4 * edge);
      ctx.globalAlpha = Math.min(1, (0.5 + 0.5 * pop) * edge * (d.ro ? 1 - 0.45 * z : 1) * (pop > 0.3 ? 1 : dens));
      const s2 = sz * (pop > 0.3 ? 1 : 0.55 + 0.45 * dens);
      ctx.drawImage(spr, x - s2, y - s2, s2 * 2, s2 * 2); drawn++;
      if (age < 1.1) rings.push([x, y, age, edge]);
      if (d.arc && age < 2.2) arc(d, age);
    }
    drawnLast = drawn; prevNow = now;
    if (feedPick) { lastFeedAt = now; pushFeed(placeTxt(feedPick.p)); }
    ctx.globalAlpha = 1; ctx.lineWidth = 1.5;
    for (const [x, y, age, e] of rings) { ctx.strokeStyle = `rgba(${A_LT},${0.38 * (1 - age / 1.1) * e})`; ctx.beginPath(); ctx.arc(x, y, 4 + age * (zoomed > 0.5 ? 34 : 22), 0, 7); ctx.stroke(); }
    // sala de concert, pe glob
    if (z > 0) {
      const p = P(venue.lon, venue.lat);
      if (p[2] > 0) { const pu = (t * 1.2) % 1; ctx.strokeStyle = `rgba(${A_XL},${(1 - pu) * 0.8 * globeA})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p[0], p[1], 6 + pu * 26, 0, 7); ctx.stroke(); }
    }
    ctx.globalCompositeOperation = 'source-over';
    labels(c);
  }

  let raf = 0, stopped = false;
  function frame(now) {
    if (stopped) return;
    const elapsed = (now - start) / 1000;
    const t = elapsed % T;
    loopStart = start + Math.floor(elapsed / T) * T * 1000;
    if (demoEvents && !demoIdx) { demoIdx = 1; setCounts(demoCounts); }
    draw(t, now);
    hudUpdate(t, now);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  return {
    setCounts, setFeed,
    stop() { stopped = true; cancelAnimationFrame(raf); ro.disconnect(); },
  };
}
