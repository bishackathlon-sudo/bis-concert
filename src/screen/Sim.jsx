// Simularea locală a unei seri: /sim/:nightId (sau /sim/demo)
// Citește o singură dată seara și artiștii (câteva citiri, la deschidere), apoi totul rulează
// în browser: fani, voturi, mesaje, dezvăluire, lumini, pauze. Nu scrie nimic și nu mai citește nimic,
// deci poți repeta seara de câte ori vrei fără să atingi limita planului gratuit.
// Taste: → pasul următor · ← pasul anterior · Spațiu pauză · H ascunde comenzile.
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { DEMO_NIGHT, FLOW, flowPatch } from '../data';
import { tallyRows } from '../origins';
import { Logo } from '../ui';
import { BreakScreen, ScreenView } from '../pages/Screen';

const STEP_SEC = { 1: 6, 2: 8, 3: 14, 4: 10, 5: 14, 6: 9, 7: 12, 8: 8, 9: 4, 10: 9 };
const BREAK_SEC = 9;
const NICKS = ['Ana', 'Vlad', 'Ioana', 'Mihai', 'Bianca', 'Radu', 'Teo', 'Sara', 'Andrei', 'Cami', 'Dani', 'Irina', 'Luca', 'Maria', 'Tudor', 'Ela'];
const LINES = ['Cea mai bună seară din an!', 'Încă una, vă rog!', 'Am venit de departe pentru asta', 'Vocea asta live e altceva', 'BIS! BIS! BIS!',
  'Prima oară la voi, nu ultima', 'Toată sala cântă', 'Mulțumim pentru seara asta', 'Rândul trei vă iubește', 'Nu vreau să se termine'];
const RANK_POOL = ['Enjoyer', 'Enjoyer', 'Enjoyer', 'Certified Groupie', 'Certified Groupie', 'SoundCloud Regular', 'Lowkey Obsessed', 'GOAT'];

function demoNight() {
  const n = DEMO_NIGHT;
  return {
    night: { id: n.id, name: n.name, venue: n.venue, city: n.city, lineup: n.artists.map((a) => ({ cid: a.id, name: a.artist, time: a.time })) },
    concerts: n.artists.map((a) => ({
      id: a.id, artist: a.artist, genre: a.genre, from: a.from, venue: n.venue, city: n.city, theme: 'bis', colors: a.colors,
      bg: { kind: a.bg }, setlist: a.setlist, bisCandidates: a.bis.map((i) => a.setlist[i]), weighted: true, lightShow: { on: false, color: a.colors[0] },
    })),
  };
}

async function loadNight(nightId) {
  if (nightId === 'demo') return demoNight();
  const ns = await getDoc(doc(db, 'nights', nightId));
  if (!ns.exists()) return demoNight();
  const night = { id: ns.id, ...ns.data() };
  const concerts = await Promise.all((night.lineup || []).map(async (a) => {
    const cs = await getDoc(doc(db, 'concerts', a.cid));
    if (!cs.exists()) return null;
    const c = { id: cs.id, ...cs.data() };
    if (c.bg?.kind === 'image') {
      const im = await getDoc(doc(db, 'concerts', c.id, 'meta', 'bg')).catch(() => null);
      c.localImg = im?.exists() ? im.data() : null;
    }
    return c;
  }));
  return { night, concerts: concerts.filter(Boolean) };
}

// Aplică patch-ul unui pas (are și chei cu punct, ca 'lightShow.on') pe o copie locală
function applyPatch(c, patch) {
  const out = { ...c, lightShow: { ...(c.lightShow || {}) } };
  Object.entries(patch).forEach(([k, v]) => {
    if (k.startsWith('lightShow.')) out.lightShow[k.slice(10)] = v;
    else out[k] = v;
  });
  return out;
}
function rnd(seed) { let x = seed * 9301 + 49297; return () => { x = (x * 9301 + 49297) % 233280; return x / 233280; }; }

export default function Sim() {
  const { nightId } = useParams();
  const [src, setSrc] = useState(null);
  const [pos, setPos] = useState({ ai: 0, step: 1, brk: false });
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [hud, setHud] = useState(true);
  const [, setTick] = useState(0);
  const clock = useRef(0); // secunde de simulare în pasul curent
  const data = useRef({}); // per artist: fani, voturi, mesaje, câștigător

  useEffect(() => { loadNight(nightId).then(setSrc).catch(() => setSrc(demoNight())); }, [nightId]);

  const concerts = src?.concerts || [];
  const artist = concerts[pos.ai];

  function bucket(c, ai) {
    if (!data.current[c.id]) {
      const r = rnd(ai + 7);
      const songs = c.bisCandidates?.length ? c.bisCandidates : (c.setlist || []).slice(0, 4);
      data.current[c.id] = { r, target: Math.round(2500 + r() * 7500), fans: 0, votes: {}, w: {}, msgs: [], shared: 0, winner: null,
        pref: songs.map(() => 0.4 + r() * 1.2), songs, nextMsg: 0 };
    }
    return data.current[c.id];
  }

  function go(next) { clock.current = 0; setPos(next); }
  function forward() {
    if (!concerts.length) return;
    if (pos.brk) { go({ ai: Math.min(pos.ai + 1, concerts.length - 1), step: 1, brk: false }); return; }
    if (pos.step < 10) { go({ ...pos, step: pos.step + 1 }); return; }
    if (pos.ai < concerts.length - 1) go({ ...pos, brk: true });
    else setPaused(true);
  }
  function back() {
    if (pos.brk) { go({ ...pos, brk: false, step: 10 }); return; }
    if (pos.step > 1) { go({ ...pos, step: pos.step - 1 }); return; }
    if (pos.ai > 0) go({ ai: pos.ai - 1, step: 10, brk: false });
  }
  function restart() { data.current = {}; go({ ai: 0, step: 1, brk: false }); setPaused(false); }

  // Ceasul simulării: 4 tick-uri pe secundă, doar în browser
  const fwd = useRef(forward); fwd.current = forward;
  useEffect(() => {
    if (!artist) return undefined;
    const id = setInterval(() => {
      if (paused) return;
      const dt = 0.25 * speed;
      clock.current += dt;
      const b = bucket(artist, pos.ai);
      const st = pos.brk ? 0 : pos.step;
      if (st >= 2) b.fans = Math.min(b.target, b.fans + Math.max(3, (b.target - b.fans) * 0.12 * dt * 4));
      if (st >= 3 && st <= 5) {
        const n = (b.fans * 0.86) / 30 * dt;
        const sum = b.pref.reduce((a, x) => a + x, 0);
        b.songs.forEach((s, i) => {
          const v = n * (b.pref[i] / sum) * (0.8 + b.r() * 0.4);
          b.votes[s] = (b.votes[s] || 0) + v;
          b.w[s] = (b.w[s] || 0) + v * 1.12;
        });
      }
      if (st >= 3 && st <= 9) {
        b.nextMsg -= dt;
        if (b.nextMsg <= 0) {
          b.nextMsg = 1.8 + b.r() * 1.4;
          const k = b.msgs.length;
          b.msgs.unshift({ id: `m${k}`, nickname: NICKS[Math.floor(b.r() * NICKS.length)], rank: RANK_POOL[Math.floor(b.r() * RANK_POOL.length)],
            text: LINES[Math.floor(b.r() * LINES.length)], at: { seconds: k } });
          b.msgs = b.msgs.slice(0, 12);
        }
      }
      if (st === 10) b.shared = Math.min(Math.round(b.fans * 0.34), b.shared + b.fans * 0.06 * dt);
      const dur = pos.brk ? BREAK_SEC : STEP_SEC[pos.step];
      if (clock.current >= dur) fwd.current();
      setTick((x) => x + 1);
    }, 250);
    return () => clearInterval(id);
  }, [artist, pos, paused, speed]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowRight') fwd.current();
      else if (e.key === 'ArrowLeft') back();
      else if (e.key === ' ') { e.preventDefault(); setPaused((p) => !p); }
      else if (e.key === 'h' || e.key === 'H') setHud((h) => !h);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function compute() {
    const b = bucket(artist, pos.ai);
    const counts = {}; const w = {};
    b.songs.forEach((s) => { counts[s] = Math.round(b.votes[s] || 0); w[s] = Math.round(b.w[s] || 0); });
    const tally = tallyRows(counts, b.songs, artist.weighted ? w : null);
    if (pos.step >= 6 && !b.winner && tally.total) b.winner = tally.rows[0].song;
    if (pos.step < 6) b.winner = null;
    let c = { ...artist, bisCandidates: b.songs, winner: null, screen: 'bg', showCities: false, status: 'pre' };
    for (let s = 1; s <= pos.step; s += 1) c = applyPatch(c, flowPatch(s, c, b.winner));
    if (pos.step >= 6) c.winner = b.winner;
    return { c, tally, fans: Math.round(b.fans), msgs: [...b.msgs], shared: Math.round(b.shared) };
  }
  // se recalculează la fiecare tick (date mici, totul în memorie)
  const view = artist ? compute() : null;

  if (!src) return <div className="screen center-col"><Logo size={120} /><p className="big-muted">Pregătim simularea…</p></div>;
  if (!artist) return <div className="screen center-col"><Logo size={120} /><p className="big-muted">Seara nu are artiști.</p></div>;

  const night = { ...src.night, current: artist.id, break: pos.brk };
  const dur = pos.brk ? BREAK_SEC : STEP_SEC[pos.step];
  const label = pos.brk ? 'Pauză · logo BIS!' : `${pos.step}/10 · ${FLOW[pos.step - 1]?.title}`;
  return (
    <>
      {pos.brk
        ? <BreakScreen night={night} />
        : <ScreenView key={`${artist.id}-${pos.step}`} concert={view.c} night={night} fanCount={view.fans} tally={view.tally} sorted={view.msgs} sharedCount={view.shared} local />}
      {hud && (
        <div className="simhud">
          <div className="simhud-k">SIMULARE LOCALĂ · NU FOLOSEȘTE BAZA DE DATE</div>
          <div className="simhud-t"><b>{artist.artist}</b> <span>{label}</span></div>
          <div className="simhud-bar"><i style={{ width: `${Math.min(100, (clock.current / dur) * 100)}%` }} /></div>
          <div className="simhud-b">
            <button onClick={back} aria-label="Pasul anterior">◀</button>
            <button onClick={() => setPaused((p) => !p)}>{paused ? 'Pornește' : 'Pauză'}</button>
            <button onClick={() => fwd.current()} aria-label="Pasul următor">▶</button>
            {[1, 2, 4].map((x) => <button key={x} className={speed === x ? 'on' : ''} onClick={() => setSpeed(x)}>{x}×</button>)}
            <button onClick={restart}>De la capăt</button>
          </div>
          <div className="simhud-h">→ ← pași · Spațiu pauză · H ascunde</div>
        </div>
      )}
    </>
  );
}

