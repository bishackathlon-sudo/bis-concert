// „Zbor prin litere”: scenele animate ale ecranului mare (macheta Dariei).
// Doar desen: nu citesc nimic din baza de date, primesc totul de la Screen.jsx.
// Animațiile sunt CSS sau canvas și se opresc singure când scena dispare de pe ecran.
import { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { fmt, plw } from '../data';
import { Logo } from '../ui';

// Textul fix al scenelor, cu {artist}, {i}, {p}, {n} completate aici
export const fill = (s, v = {}) => String(s).replace(/\{(\w+)\}/g, (m, k) => (v[k] ?? m));

// Tunelul: doi pereți cu bannere care curg mereu cu aceeași viteză, plus podeaua și tavanul în grilă
export function Tunnel({ words, dim = false }) {
  const row = (w, cls, off) => {
    const items = Array.from({ length: 8 }, (_, i) => <span key={i}>{w} ·</span>);
    return <div className={`zb-row ${cls}`} style={{ animationDelay: `${-off}s` }}><div>{items}</div><div>{items}</div></div>;
  };
  const wall = (side) => (
    <div className={`zb-wall ${side}`}>
      {row(words[0], 'o', 0)}{row(words[1], 'rf', 7)}{row(words[2], 'o', 13)}
    </div>
  );
  return (
    <div className={`zb-world ${dim ? 'dim' : ''}`} aria-hidden="true">
      <div className="zb-plane b" /><div className="zb-plane t" />
      {wall('l')}{wall('r')}
      <div className="zb-fog" />
    </div>
  );
}

// pre / live: lasere, „VREI BIS?” literă cu literă, apoi literele se strâng și se naște QR-ul mare
export function QrScene({ concert, fanUrl, fanCount, txt, words }) {
  const letters = [...txt.ask];
  const songs = (concert.bisCandidates || []).slice(0, 4);
  return (
    <div className="screen zb" key="zb-qr">
      <Tunnel words={words} />
      <div className="zb-open">
        <i className="zb-lz" style={{ left: 0, bottom: 0, rotate: '-29.4deg' }} />
        <i className="zb-lz r" style={{ right: 0, bottom: 0, rotate: '29.4deg' }} />
        <i className="zb-lz" style={{ left: 0, top: 0, rotate: '29.4deg', animationDelay: '.15s' }} />
        <i className="zb-lz r" style={{ right: 0, top: 0, rotate: '-29.4deg', animationDelay: '.15s' }} />
        <div className="zb-q anton zb-ext">
          {letters.map((c, i) => <i key={i} style={{ animationDelay: `${0.35 + i * 0.09}s` }}>{c === ' ' ? ' ' : c}</i>)}
        </div>
        <div className="zb-sub">{txt.askSub}</div>
      </div>
      <div className="zb-qrs">
        <div className="zb-qcap"><span className="anton zb-ext">{txt.qrTop}</span></div>
        <div className="zb-qrc"><QRCodeSVG value={fanUrl} size={512} bgColor="#FFFFFF" fgColor="#0D0A14" level="M" /></div>
        {songs.map((s, i) => (
          <div className={`zb-pn p${i}`} key={s} style={{ '--d': `${3.35 + i * 0.12}s` }}><b>{i + 1}</b><span>{s}</span><i /></div>
        ))}
        <div className="zb-qlab">
          <span className="anton zb-ext">{fill(txt.qrName, { artist: concert.artist.toUpperCase() })}</span>
          <span className="zb-lb">{txt.qrSub}</span>
        </div>
      </div>
      <div className="zb-hudl zb-lb">{fanCount > 0 ? `${fmt(fanCount)} ${plw(fanCount, 'fan', 'fani')} în sală` : txt.hudOpen}</div>
      <div className="zb-hudr"><Logo size={1} /></div>
    </div>
  );
}

// vote: cursa pe culoare 3D; fiecare vot nou e o lumină care zboară spre piesa ei
export function Race({ concert, tally, msgs, fanUrl, txt, words, fromMap = false }) {
  const songs = concert.bisCandidates || [];
  const by = Object.fromEntries(tally.rows.map((r) => [r.song, r]));
  const max = Math.max(1, ...tally.rows.map((r) => r.weight || r.votes));
  const lead = tally.rows[0] && tally.rows[0].votes > 0 ? tally.rows[0].song : null;
  const span = 48 + 36 * Math.min(1, tally.total / 1400);
  const x = (s) => Math.max(4, (span * ((by[s]?.weight || by[s]?.votes) || 0)) / max);

  // lumini spre capul piesei care a primit voturi noi (maximum 3 odată)
  const layer = useRef(null);
  const prev = useRef(null);
  useEffect(() => {
    const now = Object.fromEntries(songs.map((s) => [s, by[s]?.votes || 0]));
    const before = prev.current; prev.current = now;
    if (!before || !layer.current) return;
    const up = songs.filter((s) => now[s] > before[s]).slice(0, 3);
    up.forEach((s) => {
      const h = layer.current.parentNode.querySelector(`[data-hd="${CSS.escape(s)}"]`);
      if (!h) return;
      const box = layer.current.getBoundingClientRect(), r = h.getBoundingClientRect();
      const tx = ((r.left + r.width / 2 - box.left) / box.width) * 100, ty = ((r.top + r.height / 2 - box.top) / box.height) * 100;
      const sx = 10 + Math.random() * 80;
      const p = document.createElement('i'); p.className = 'zb-vp'; layer.current.appendChild(p);
      const a = p.animate([{ left: `${sx}%`, top: '104%', opacity: 0 }, { opacity: 1, offset: 0.2 }, { left: `${tx}%`, top: `${ty}%`, opacity: 1 }],
        { duration: 850 + Math.random() * 350, easing: 'cubic-bezier(.3,0,.6,1)', fill: 'forwards' });
      a.onfinish = () => p.remove();
    });
  }, [tally.total]); // eslint-disable-line react-hooks/exhaustive-deps

  // mesajele aprobate trec pe margini, câte unul, stânga / dreapta
  const [mi, setMi] = useState(0);
  useEffect(() => {
    if (!msgs.length) return undefined;
    const t = setInterval(() => setMi((i) => i + 1), 3600);
    return () => clearInterval(t);
  }, [msgs.length]);
  const m = msgs.length ? msgs[mi % msgs.length] : null;

  return (
    <div className={`screen zb ${fromMap ? 'zb-frommap' : ''}`} key="zb-race">
      {fromMap && <div className="zb-ringcl" aria-hidden="true" />}
      <Tunnel words={words} dim />
      <div className="zb-hudl zb-lb">{fill(txt.raceHud, { artist: concert.artist.toUpperCase() })}</div>
      <div className="zb-lvq anton zb-ext">{txt.raceTitle}</div>
      <div className="zb-tot"><span className="zb-lb">{txt.raceTotal}</span><b>{fmt(tally.total)}</b></div>
      <div className="zb-rb3">
        <div className="zb-rb">
          {songs.map((s, i) => {
            const r = by[s] || { votes: 0, pct: 0 };
            return (
              <div className={`zb-ln ${s === lead ? 'lead' : ''}`} key={s}>
                <div className="zb-nm"><small>{fill(txt.piesa, { i: i + 1 })}</small>{s}</div>
                <div className="zb-tr">
                  <i className="zb-trail" style={{ width: `${x(s)}%` }} />
                  <i className="zb-hd" data-hd={s} style={{ left: `${x(s)}%` }} />
                  <span className="zb-crown" style={{ left: `${x(s)}%` }}>{txt.lead}</span>
                  <span className={`zb-vt ${x(s) > 62 ? 'in' : ''}`} style={{ left: `${x(s)}%` }}>{fmt(r.votes)}<em>{r.pct}%</em></span>
                  <i className="zb-fl" />
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="zb-vps" ref={layer} />
      {m && <div key={`${m.id}-${mi}`} className={`zb-mc ${mi % 2 ? 'r' : 'l'}`}>„{m.text}” <small>· {m.nickname}</small></div>}
      <div className="zb-sqr"><QRCodeSVG value={fanUrl} size={180} bgColor="#FFFFFF" fgColor="#0D0A14" level="M" /><span>{txt.raceQr}</span></div>
    </div>
  );
}

// reveal: negru, câteva lumini în spate, 3-2-1, apoi cardul 3D vine rotindu-se și se oprește pe piesă
export function Reveal({ winner, row, total, txt }) {
  const name = (winner || '…').toUpperCase();
  const fs = name.length > 13 ? 6.4 : name.length > 9 ? 8 : 10;
  return (
    <div className="screen zb zb-rev" key="zb-rev">
      <div className="zb-bk" aria-hidden="true">
        <i style={{ left: '22%', '--r1': '-18deg', '--r2': '6deg' }} />
        <i style={{ left: '50%', '--r1': '-8deg', '--r2': '8deg', animationDelay: '-2s' }} />
        <i style={{ left: '78%', '--r1': '-6deg', '--r2': '18deg', animationDelay: '-3s' }} />
      </div>
      {['3', '2', '1'].map((n, i) => <div className="zb-cd anton" key={n} style={{ animationDelay: `${0.9 + i}s` }}>{n}</div>)}
      <div className="zb-c3">
        <div className="zb-card">
          {[0.8, 0.4, 0, -0.4, -0.8].map((z) => <div className="zb-sl" key={z} style={{ transform: `translateZ(${z}cqw)` }} />)}
          <div className="zb-fc f"><Logo size={1} /></div>
          <div className="zb-fc b"><div className="zb-lb">{txt.revK}</div><div className="anton zb-ext zb-wt" style={{ fontSize: `${fs}cqw` }}>{name}</div></div>
        </div>
      </div>
      {winner && row && <div className="zb-wp">{fill(txt.revP, { p: row.pct, n: `${fmt(total)} ${plw(total, 'vot', 'voturi')}` })}</div>}
    </div>
  );
}

// Puncte dintr-un text scris cu Anton, pentru particule
function sample(w, h, lines, fs, ys) {
  const o = document.createElement('canvas'); o.width = w; o.height = h;
  const g = o.getContext('2d');
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${fs}px Anton, Impact, sans-serif`;
  lines.forEach((t, i) => g.fillText(t, w / 2, ys[i]));
  const d = g.getImageData(0, 0, w, h).data, out = [], step = Math.max(2, Math.round(w / 400));
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) if (d[(y * w + x) * 4 + 3] > 128) out.push([x, y]);
  for (let i = out.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

// Particulele: „in” = titlul câștigător se desface și scrie textul; „out” = zboară spre cameră
export function Particles({ mode, lines, from, acc, glow = false }) {
  const ref = useRef(null);
  useEffect(() => {
    let raf = 0, alive = true;
    const go = () => {
      const cv = ref.current; if (!alive || !cv) return;
      const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = (r.width * dpr) | 0; cv.height = (r.height * dpr) | 0;
      const w = cv.width, h = cv.height, cx = cv.getContext('2d');
      const tg = sample(w, h, lines, h * 0.24, [h * 0.36, h * 0.64]);
      const src = mode === 'in' && from ? sample(w, h, [from.toUpperCase()], Math.min(h * 0.22, (w * 0.9) / Math.max(4, from.length * 0.5)), [h * 0.5]) : null;
      const pts = tg.map((t, i) => {
        const s = mode !== 'in' ? t : (src && src.length ? src[i % src.length] : [Math.random() * w, Math.random() * h]);
        return { x: s[0], y: s[1], tx: t[0], ty: t[1], on: mode !== 'in' || !!src, s: Math.random(), z: 1 };
      });
      for (let i = 0; i < 400; i++) pts.push({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * 0.3, vy: (Math.random() - 0.5) * 0.3, star: true, s: Math.random(), z: 1 });
      const nT = tg.length, t0 = performance.now(); let last = t0, lit = 0;
      cx.fillStyle = '#07050b'; cx.fillRect(0, 0, w, h);
      const frame = (now) => {
        if (mode === 'dim' && now - t0 > 3200) { cx.globalAlpha = 1; cx.fillStyle = '#07050b'; cx.fillRect(0, 0, w, h); return; }
        const dt = Math.min(50, now - last); last = now; const el = (now - t0) / 1000;
        if (mode === 'in' && el > 0.5) lit = Math.min(nT, lit + (nT * dt) / (src ? 2600 : 4000));
        cx.globalCompositeOperation = 'source-over'; cx.fillStyle = 'rgba(7,5,11,.35)'; cx.fillRect(0, 0, w, h);
        cx.globalCompositeOperation = 'lighter';
        const sz = Math.max(1.5, w / 700);
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          if (mode === 'out') { const dx = p.x - w / 2, dy = p.y - h / 2; p.x += dx * 0.06; p.y += dy * 0.06; p.z = Math.min(3, p.z * 1.04); }
          else if (!p.star && i < lit) { p.x += (p.tx - p.x) * 0.06; p.y += (p.ty - p.y) * 0.06; p.on = true; }
          else if (!p.star && src) { p.x += Math.sin(el * 2 + p.s * 9) * 0.3; p.y += Math.cos(el * 2 + p.s * 9) * 0.3; }
          else if (p.star) { p.x = (p.x + p.vx * dt * 0.06 + w) % w; p.y = (p.y + p.vy * dt * 0.06 + h) % h; }
          // „dim”: luminile se sting una câte una, până rămâne negru
          const dm = mode === 'dim' ? Math.max(0, Math.min(1, 1 - (el - p.s * 2.3) / 0.35)) : 1;
          if (dm <= 0) continue;
          const tw = 0.55 + 0.45 * Math.sin(el * 3 + p.s * 20), s = sz * (p.on ? 1.05 : 0.7) * p.z;
          cx.globalAlpha = dm;
          cx.fillStyle = p.on ? (p.s < 0.08 ? acc : '#fff') : `rgba(255,240,215,${0.25 + 0.35 * tw})`;
          cx.globalAlpha = (p.on ? 0.75 + 0.25 * tw : 1) * dm; cx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
          if (glow && p.on && !p.star && lit >= nT) { cx.globalAlpha = 0.5 * dm; cx.fillStyle = acc; cx.fillRect(p.x - s * 1.4, p.y - s * 1.4, s * 2.8, s * 2.8); }
          if (p.on && p.s > 0.92) { cx.globalAlpha = 0.25 * dm; cx.fillStyle = acc; cx.fillRect(p.x - s * 2, p.y - s * 2, s * 4, s * 4); }
        }
        cx.globalAlpha = 1;
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    };
    (document.fonts ? document.fonts.load('100px Anton') : Promise.resolve()).then(go, go);
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, [mode, from, acc, glow, lines.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas className="zb-pc" ref={ref} aria-hidden="true" />;
}

// showCities: QR-ul devine cerc, cercul devine glob, camera intră pe România; apoi harta lui Radu, neschimbată
export function MapIntro({ children }) {
  const [done, setDone] = useState(false);
  useEffect(() => { const t = setTimeout(() => setDone(true), 2300); return () => clearTimeout(t); }, []);
  return (
    <div className={`zb-map ${done ? 'done' : ''}`}>
      <div className="zb-mapclip">{children}</div>
      {!done && (
        <div className="zb-mapin" aria-hidden="true">
          <div className="zb-qrm" />
          <div className="zb-globe"><i /></div>
          <div className="zb-ring" />
        </div>
      )}
    </div>
  );
}

// Timp limitat pentru o scenă de trecere (ex. particulele dinaintea luminilor)
export function useAfter(ms) {
  const [on, setOn] = useState(false);
  useEffect(() => { const t = setTimeout(() => setOn(true), ms); return () => clearTimeout(t); }, [ms]);
  return on;
}

// Un inel 3D de litere (pentru numele artistului și detaliile concertului)
function Ring({ text, n, r, cls = '', style }) {
  let a = [];
  while (a.length < n) a = a.concat([...text]);
  a = a.slice(0, n);
  return (
    <div className={`zb-rg ${cls}`} style={style}>
      {a.map((c, i) => {
        const t = `rotateY(${((i * 360) / n).toFixed(2)}deg) translateZ(${r}cqw)`;
        const ch = c === ' ' ? ' ' : c;
        return [<b key={`f${i}`} style={{ transform: t }}>{ch}</b>, <b key={`k${i}`} className="k" style={{ transform: `${t} rotateY(180deg)` }}>{ch}</b>];
      })}
    </div>
  );
}
const fit = (str, steps) => { const l = [...str].length; for (const [k, v] of steps) if (l <= k) return v; return steps[steps.length - 1][1]; };

// 1 · Artistul curent: numele ca bloc 3D, cu un inel care se rotește cu sala, orașul, data și ora. Fără mesaje.
export function ArtistSlide({ concert, time, txt, words, backdrop }) {
  const name = concert.artist.toUpperCase();
  const fs = fit(name, [[5, 17], [7, 13.5], [9, 11], [99, 8.5]]);
  const info = [concert.venue, concert.city, concert.date, time].filter(Boolean).join(' · ');
  return (
    <div className="screen zb zb-art" key="zb-art">
      {backdrop ? <div className="zb-backdrop">{backdrop}</div> : <Tunnel words={words} />}
      <i className="zb-lz" style={{ left: 0, bottom: 0, rotate: '-29.4deg' }} />
      <i className="zb-lz r" style={{ right: 0, bottom: 0, rotate: '29.4deg' }} />
      <div className="zb-a3"><div className="zb-a3w">
        <div className="zb-nm3" style={{ '--fs': `${fs}cqw` }}>
          {Array.from({ length: 14 }, (_, j) => 14 - j).map((k) => (
            <i key={k} style={{ transform: `translateZ(${(-k * 0.26).toFixed(2)}cqw)`, color: `color-mix(in srgb, var(--acc) ${Math.max(18, 78 - k * 4)}%, #000)` }}>{name}</i>
          ))}
          <i className="fr">{name}</i>
        </div>
        {info && <div className="zb-orb"><Ring text={`${info} · `.toUpperCase()} n={96} r={34} cls="info" /></div>}
      </div></div>
      <div className="zb-a1t"><span className="zb-lb">{txt.artTop}</span></div>
      <div className="zb-a1b">
        <span className="anton zb-ext">{time ? `${time} · ${name}` : name}</span>
        <span className="zb-lb">{[concert.venue, concert.city, concert.date].filter(Boolean).join(' · ')}</span>
      </div>
      <div className="zb-hudr"><Logo size={1} /></div>
    </div>
  );
}

// 8 · Bis-ul: din întuneric se ridică un turn 3D de inele cu numele artistului; dedesubt, piesa aleasă
export function BisTower({ concert, txt, afterLights }) {
  const t = `${concert.artist.toUpperCase()} · `;
  return (
    <div className="screen zb zb-bis" key="zb-bis">
      <i className="zb-bm" style={{ left: '14%', '--r1': '-22deg', '--r2': '4deg' }} />
      <i className="zb-bm" style={{ left: '46%', '--r1': '-8deg', '--r2': '8deg', animationDelay: '-2s' }} />
      <i className="zb-bm" style={{ left: '78%', '--r1': '-4deg', '--r2': '22deg', animationDelay: '-3.5s' }} />
      <div className="zb-flr" />
      <div className={`zb-tw3 ${afterLights ? 'late' : ''}`}><div className="zb-tw"><div className="zb-twt">
        <Ring text={t} n={40} r={23} cls="o" style={{ '--y': '-7.5cqw', '--sd': '22s' }} />
        <Ring text={t} n={40} r={23} cls="rf" style={{ '--y': '0cqw', '--sd': '15s', '--dir': 'reverse' }} />
        <Ring text={t} n={40} r={23} cls="o" style={{ '--y': '7.5cqw', '--sd': '19s' }} />
      </div></div></div>
      {concert.winner && <div className={`zb-a2b ${afterLights ? 'late' : ''}`}><span className="zb-lb">{txt.bisK}</span><span className="anton zb-ext">{concert.winner}</span></div>}
      <div className="zb-hudl zb-lb">{fill(txt.bisHud, { artist: concert.artist.toUpperCase() })}</div>
      <div className="zb-hudr"><Logo size={1} /></div>
      {afterLights && <div className="zb-outro dim"><Particles mode="dim" lines={txt.lights} acc="#fff" /></div>}
    </div>
  );
}

// 9 · Mulțumim: tunel de inele de lumină și un prism 3D care se rostogolește între fețe; apoi negru (Gata)
export function Thanks({ concert, txt }) {
  const black = useAfter(txt.thxMs);
  const [rings] = useState(() => Array.from({ length: 26 }, (_, k) => ({ a: (k * 360) / 26 + Math.random() * 8, d: -Math.random() * 1.6 })));
  if (black) return <div className="screen zb zb-black zb-fadein" key="zb-black" />;
  const faces = txt.thxFaces.map((f) => fill(f, { city: concert.city.toUpperCase(), artist: concert.artist.toUpperCase() }));
  return (
    <div className="screen zb zb-thx" key="zb-thx">
      <div className="zb-rns" aria-hidden="true">
        {Array.from({ length: 8 }, (_, k) => <i key={`r${k}`} className="zb-rn" style={{ '--c': k % 2 ? 'var(--acc2)' : 'var(--acc)', animationDelay: `${(-k * 0.6).toFixed(1)}s` }} />)}
        {rings.map((r, k) => <i key={`s${k}`} className="zb-sk" style={{ '--a': `${r.a.toFixed(0)}deg`, animationDelay: `${r.d.toFixed(2)}s` }} />)}
      </div>
      <div className="zb-pv"><div className="zb-pw"><div className="zb-pr">
        {faces.map((x, i) => (
          <div key={i} className={`zb-pf ${i % 2 ? 'g' : ''}`} style={{ transform: `rotateX(${-i * 90}deg) translateZ(8cqw)` }}>
            <span style={{ '--fs': `${fit(x, [[9, 12], [12, 10], [16, 7.6], [99, 5.8]])}cqw` }}>{x}</span>
          </div>
        ))}
      </div></div></div>
      <div className="zb-th3">{txt.thxSub}</div>
      <div className="zb-hudr"><Logo size={1} /></div>
    </div>
  );
}
