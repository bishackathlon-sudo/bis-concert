// Panoul de control al serii (macheta „Dashboard artist și echipă”): programul serii, cei 10 pași
// per artist cu previzualizarea ON AIR, pregătirea dinainte de concert, cardul de Story, poarta.
// Totul scrie în câmpurile care există deja (status, screen, showCities, lightShow, bisCandidates…);
// seara e un singur document mic, nights/{id}.
import { useEffect, useRef, useState } from 'react';
import { deleteField, doc, getDoc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import {
  BG_PRESETS, DEMO_NIGHT, FLOW, NO_VOTES_NOTE, SCREEN_NAMES, emailHash, flowPatch, fmt, isEmail, normEmail, themeOf,
} from '../data';
import { CARD_ELEMENTS, canvasToBlob, drawSouvenir } from '../souvenir';
import { lightsLabel } from '../LightControls';
import { GiveawayPanel } from '../Giveaway';

const base = () => window.location.origin;

// ── Seara demo, din macheta panoului ─────────────────────────────────────────
export async function createDemoNight() {
  const n = DEMO_NIGHT;
  const batch = writeBatch(db);
  batch.set(doc(db, 'nights', n.id), {
    name: n.name, venue: n.venue, city: n.city, date: n.date, instagram: n.instagram, hashtag: n.hashtag,
    lineup: n.artists.map((a) => ({ cid: a.id, name: a.artist, time: a.time })), current: null, createdAt: serverTimestamp(),
  }, { merge: true });
  n.artists.forEach((a) => {
    batch.set(doc(db, 'concerts', a.id), {
      night: n.id, artist: a.artist, genre: a.genre, from: a.from, venue: n.venue, city: n.city, date: n.date,
      theme: 'bis', colors: a.colors, bg: { kind: a.bg }, setlist: a.setlist, bisCandidates: a.bis.map((i) => a.setlist[i]),
      status: 'pre', step: 0, screen: 'bg', showCities: false, winner: null, lightShow: { on: false, color: a.colors[0] },
      modMode: 'manual', requireTicket: false, weighted: true, createdAt: serverTimestamp(),
    }, { merge: true });
  });
  await batch.commit();
}

// Ce arată ecranul mare acum (din aceleași câmpuri pe care le citește Screen.jsx)
export function screenNow(c) {
  if (c.lightShow?.on) return 'lights';
  if (c.showCities) return 'map';
  if (c.screen === 'bg') return 'bg';
  if (c.status === 'reveal') return 'win';
  if (c.status === 'ended') return 'fin';
  if (c.status === 'vote') return 'vote';
  return 'qr';
}

// ── Programul serii, sus în panou ────────────────────────────────────────────
export function NightBar({ night, concerts, selected, onSelect }) {
  const [busy, setBusy] = useState(false);
  const lineup = night.lineup || [];
  const curIdx = lineup.findIndex((a) => a.cid === night.current);
  const next = lineup[curIdx + 1];
  const byId = Object.fromEntries(concerts.map((c) => [c.id, c]));

  async function makeCurrent(cid) {
    setBusy(true);
    try {
      const c = byId[cid];
      const batch = writeBatch(db);
      batch.update(doc(db, 'nights', night.id), { current: cid, break: false });
      // pasul 1 al artistului nou: tema lui, fundalul setului pe ecran
      if (c && !(c.step >= 1)) batch.update(doc(db, 'concerts', cid), flowPatch(1, c));
      await batch.commit();
      onSelect(cid);
    } catch (e) { console.error(e); alert('Nu am putut schimba artistul curent.'); }
    setBusy(false);
  }

  return (
    <div className="nbar">
      <div className="nbar-h">
        <div>
          <div className="eyebrow">Programul serii · {night.date} · {night.venue}, {night.city}</div>
          <div className="anton nbar-t">{(night.name || '').toUpperCase()}</div>
        </div>
        <div className="nbar-links">
          <a href={`${base()}/screen/seara/${night.id}`} target="_blank" rel="noreferrer">Ecranul serii ↗</a>
          <a href={`${base()}/sim/${night.id}`} target="_blank" rel="noreferrer" title="Rulează toată seara doar în browser, fără citiri">Simulare locală ↗</a>
          <a href={`${base()}/s/${night.id}`} target="_blank" rel="noreferrer">Link fani (un QR pe seară) ↗</a>
          <a href={`${base()}/admin/raport/${night.id}`} target="_blank" rel="noreferrer">Raportul serii ↗</a>
        </div>
      </div>
      <div className="nbar-row">
        {lineup.map((a, i) => {
          const c = byId[a.cid];
          const st = a.cid === night.current ? 'ACUM' : c?.status === 'ended' ? 'GATA' : i === curIdx + 1 ? 'URMEAZĂ' : '';
          const t = c ? themeOf(c) : null;
          return (
            <button key={a.cid} className={`nchip ${selected === a.cid ? 'sel' : ''} ${a.cid === night.current ? 'cur' : ''}`} onClick={() => onSelect(a.cid)}
              style={t ? { '--c1': t.acc, '--c2': t.acc2 } : undefined}>
              <span className="nc-time">{a.time}</span>
              <b>{a.name}</b>
              {st && <em>{st}</em>}
            </button>
          );
        })}
        {next
          ? <button className="btn sm2 nbar-next" disabled={busy} onClick={() => makeCurrent(next.cid)}>URMEAZĂ → {next.name.toUpperCase()}</button>
          : curIdx === -1 && lineup[0] && <button className="btn sm2 nbar-next" disabled={busy} onClick={() => makeCurrent(lineup[0].cid)}>ÎNCEPE SEARA → {lineup[0].name.toUpperCase()}</button>}
      </div>
      <p className="muted sm">„Urmează” marchează artistul curent: ecranul mare și telefoanele trec pe tema lui, iar fanii intrați deja intră singuri la el.</p>
    </div>
  );
}

// ── Fluxul artistului: 10 pași + ON AIR ──────────────────────────────────────
export function FlowTab({ onGoArtist, concert, night, tally, fanCount, pending, filtered, approvedCount, moderate, setLights, lights, voteBars, onStatusVote, onSimulate, simBusy, simDisabled }) {
  const ref = doc(db, 'concerts', concert.id);
  const step = concert.step || 0;
  const nextStep = Math.min(step + 1, 10);
  const nowScr = screenNow(concert);
  const [busy, setBusy] = useState(false);
  const [seq, setSeq] = useState('');
  const seqT = useRef([]);
  useEffect(() => () => seqT.current.forEach(clearTimeout), []);
  const winner = tally.rows[0]?.votes ? tally.rows[0].song : null;
  const [note, setNote] = useState('');

  async function doStep(i) {
    // Pasul 6 fără niciun vot: mesaj în panou, nimic pe ecran (fără câștigător inventat)
    if (i === 6 && !winner) { setNote(NO_VOTES_NOTE); return; }
    setNote('');
    setBusy(true);
    try {
      const patch = flowPatch(i, concert, winner);
      const batch = writeBatch(db);
      batch.update(ref, patch);
      if (i === 1 && night && (night.current !== concert.id || night.break)) batch.update(doc(db, 'nights', night.id), { current: concert.id, break: false });
      await batch.commit();
      if (patch.status === 'vote' && concert.status !== 'vote') onStatusVote?.();
    } catch (e) { console.error(e); alert('Pasul nu s-a aplicat. Mai încearcă o dată.'); }
    setBusy(false);
  }

  // Secvența din machetă: harta fanilor → piesa câștigătoare → înapoi la fundalul setului
  function runSequence() {
    seqT.current.forEach(clearTimeout); seqT.current = [];
    setSeq('Harta fanilor…');
    doStep(5);
    seqT.current.push(setTimeout(() => { setSeq('Dezvăluim bisul…'); doStep(6); }, 18000));
    seqT.current.push(setTimeout(() => { setSeq(''); updateDoc(ref, { screen: 'bg' }).catch(console.error); }, 32000));
  }

  // După pasul 10: „GATA” pune pe ecranul serii logo-ul mare BIS! (pauză între artiști),
  // apoi „Urmează →” trece la artistul următor, pe același link de ecran și de fani.
  const lineup = night?.lineup || [];
  const myIdx = lineup.findIndex((a) => a.cid === concert.id);
  const nextA = myIdx >= 0 ? lineup[myIdx + 1] : null;
  const onBreak = !!(night && night.break && night.current === concert.id);
  async function endSet() {
    if (!night) return;
    setBusy(true);
    try { await updateDoc(doc(db, 'nights', night.id), { break: true, current: concert.id }); }
    catch (e) { console.error(e); alert('Nu am putut pune ecranul de pauză.'); }
    setBusy(false);
  }
  async function goNext() {
    if (!nextA) return;
    setBusy(true);
    try {
      const nx = await getDoc(doc(db, 'concerts', nextA.cid));
      const batch = writeBatch(db);
      batch.update(doc(db, 'nights', night.id), { current: nextA.cid, break: false });
      if (nx.exists() && !(nx.data().step >= 1)) batch.update(doc(db, 'concerts', nextA.cid), flowPatch(1, { id: nx.id, ...nx.data() }));
      await batch.commit();
      onGoArtist?.(nextA.cid);
    } catch (e) { console.error(e); alert('Nu am putut trece la artistul următor.'); }
    setBusy(false);
  }

  const ns = FLOW[nextStep - 1];
  return (
    <div className="flow">
      <div className="flow-main">
        <div className="onair">
          <div className="onair-h"><span className="onair-dot" />ON AIR · Pe ecran acum: <b>{night && night.break && night.current === concert.id ? 'Pauză · logo BIS!' : SCREEN_NAMES[nowScr]}</b>
            <a href={night ? `${base()}/screen/seara/${night.id}` : `${base()}/screen/${concert.id}`} target="_blank" rel="noreferrer">{night ? 'Ecranul serii ↗' : 'Ecran complet ↗'}</a></div>
          <div className="onair-f"><iframe key={night?.break ? 'brk' : 'set'} src={`${base()}/screen/${concert.id}?preview=1`} title="Ce vede publicul acum" /></div>
        </div>
        {step >= 10 && night ? (
          <div className="next-bar">
            <div>
              <div className="nb-k">{night.current && night.current !== concert.id ? 'SET ÎNCHEIAT · ACUM E PE SCENĂ ALT ARTIST' : onBreak ? 'PAUZĂ · PE ECRANUL SERII: LOGO-UL BIS!' : 'SETUL S-A TERMINAT'}</div>
              <div className="nb-t">{onBreak ? (nextA ? `Urmează ${nextA.name}${nextA.time ? ` · ${nextA.time}` : ''}` : 'Seara s-a încheiat') : 'Pune logo-ul BIS! pe ecran'}</div>
              <div className="nb-s">{onBreak
                ? (nextA ? 'Când urcă artistul pe scenă, apasă butonul: ecranul și telefoanele trec singure la el.' : 'Ecranul arată mulțumirile de final.')
                : 'Fanii își păstrează cardul pe telefon. Ecranul serii arată logo-ul mare și cine urmează.'}</div>
            </div>
            {night.current && night.current !== concert.id
              ? <button className="btn sec" onClick={() => onGoArtist?.(night.current)}>MERGI LA ARTISTUL CURENT</button>
              : !onBreak
              ? <button className="btn" disabled={busy} onClick={endSet}>GATA</button>
              : nextA && <button className="btn" disabled={busy} onClick={goNext}>URMEAZĂ → {nextA.name.toUpperCase()}</button>}
          </div>
        ) : (
          <div className="next-bar">
            <div>
              <div className="nb-k">URMEAZĂ · PASUL {nextStep} DIN 10</div>
              <div className="nb-t">{ns.title}</div>
              <div className="nb-s">Pe ecran va apărea: <b>{SCREEN_NAMES[ns.scr]}</b> · Telefoane: {ns.phone}</div>
            </div>
            <button className="btn" disabled={busy || (step >= 10)} onClick={() => doStep(nextStep)}>{step >= 10 ? 'GATA' : ns.cta.toUpperCase()}</button>
          </div>
        )}
        {note && <p className="flow-note">{note}</p>}
        <div className="steps">
          {FLOW.map((f, i) => {
            const n = i + 1;
            const st = n <= step ? 'done' : n === nextStep ? 'cur' : '';
            return (
              <div key={n} className={`stepc ${st}`}>
                <span className="sn">{n <= step ? '✓' : n}</span>
                <div className="sd"><b>{f.title}</b><span>{f.desc}</span></div>
                <button className="ab" disabled={busy} onClick={() => doStep(n)}>{f.cta}</button>
                {/* Lângă pasul cu codul QR: același buton ca în tab-ul „Control” */}
                {n === 2 && onSimulate && (
                  <button className="ab sim" disabled={simDisabled} onClick={onSimulate}>{simBusy ? 'Simulăm…' : 'Simulează 10.000 de fani (demo)'}</button>
                )}
                {n === 2 && night && (
                  <a className="ab sim" href={`${base()}/sim/${night.id}`} target="_blank" rel="noreferrer" title="Toată seara rulează doar în browser: zero citiri și scrieri">Simulare locală (fără Firebase) ↗</a>
                )}
              </div>
            );
          })}
        </div>
        <div className="row-btns">
          <button className="ghost" disabled={!!seq} onClick={runSequence}>{seq || '▶ Secvența de final: hartă → bis → fundal'}</button>
          <button className="ghost" onClick={() => updateDoc(ref, { screen: concert.screen === 'bg' ? null : 'bg' })}>{concert.screen === 'bg' ? 'Scoate fundalul de pe ecran' : 'Pune fundalul setului pe ecran'}</button>
          <button className="ghost" onClick={() => updateDoc(ref, { showCities: !concert.showCities })}>{concert.showCities ? 'Ascunde harta' : 'Arată harta fanilor'}</button>
        </div>
      </div>

      <div className="flow-side">
        <div className="panel">
          <div className="pt2">Ce vede fanul pe telefon</div>
          <div className="phonepv">
            <b>{step ? FLOW[step - 1].title : 'Înainte de concert'}</b>
            <span>{step ? FLOW[step - 1].phone : 'Pagina de intrare, în culorile artistului.'}</span>
          </div>
          <div className="kpis k2">
            <div><span>Fani</span><b>{fmt(fanCount)}</b></div>
            <div><span>Voturi</span><b>{fmt(tally.total)}</b></div>
          </div>
        </div>

        <div className="panel">
          <div className="pt2">Votul de bis {concert.weighted ? '· ponderat' : ''}</div>
          {voteBars}
          <label className="optin"><input type="checkbox" checked={!!concert.weighted} onChange={(e) => updateDoc(ref, { weighted: e.target.checked })} />
            <span>Vot ponderat după rang: de la SoundCloud Regular (1.000 de puncte) votul contează dublu.</span></label>
        </div>

        <div className="panel">
          <div className="pt2">Mesaje · {pending.length} de aprobat</div>
          <div className="modrow">
            <span>Filtru automat: <b className="g">PORNIT</b></span>
            <button className="ab" onClick={() => updateDoc(ref, { modMode: concert.modMode === 'auto' ? 'manual' : 'auto' })}>
              Aprobare: {concert.modMode === 'auto' ? 'AUTOMATĂ' : 'MANUALĂ'}
            </button>
          </div>
          <p className="muted sm">{fmt(filtered.length)} oprite de filtru · {fmt(approvedCount)} pe ecran</p>
          {pending.length > 1 && <button className="btn sm2" onClick={() => pending.forEach((m) => moderate(m, 'approved'))}>APROBĂ TOT ({pending.length})</button>}
          <div className="queue">
            {pending.slice(0, 5).map((m) => (
              <div className="qrow" key={m.id}>
                <div><b>{m.nickname}{m.rank && m.rank !== 'Enjoyer' ? ` · ${m.rank}` : ''}</b><span>{m.text}</span></div>
                <div className="qa"><button className="ab ok" onClick={() => moderate(m, 'approved')}>Aprobă</button><button className="ab no" onClick={() => moderate(m, 'rejected')}>Respinge</button></div>
              </div>
            ))}
            {pending.length === 0 && <p className="muted sm">Niciun mesaj în așteptare.</p>}
          </div>
        </div>

        <div className={`panel bigl ${concert.lightShow?.on ? 'on' : ''}`} style={{ '--lc': concert.lightShow?.color || themeOf(concert).acc }}>
          <div className="pt2">Luminile telefoanelor</div>
          {lights}
          <button className="lbig" onClick={() => setLights(!concert.lightShow?.on)}>{concert.lightShow?.on ? 'STINGE TELEFOANELE' : 'APRINDE TELEFOANELE'}</button>
          <p className="muted sm">{lightsLabel(concert.lightShow, themeOf(concert).acc)}</p>
        </div>
        <GiveawayPanel concert={concert} />
      </div>
    </div>
  );
}

// ── Imagini comprimate (fără Storage): JPEG mic, sub limita de 1 MB a unui document ───────────────
async function compressImage(file, maxW = 1600) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    let w = Math.min(maxW, img.width), q = 0.78, out = '';
    for (let k = 0; k < 6; k++) {
      const h = Math.round(img.height * (w / img.width));
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      out = c.toDataURL('image/jpeg', q);
      if (out.length < 700000) return out;
      q -= 0.1; w = Math.round(w * 0.82);
    }
    return out;
  } finally { URL.revokeObjectURL(url); }
}

// ── Înainte de concert: program, culori, fundal, setlist și bis, Instagram ─────────────────────
export function PrepTab({ concert, night, concerts }) {
  const ref = doc(db, 'concerts', concert.id);
  const t = themeOf(concert);
  const [colors, setColors] = useState([t.acc, t.acc2]);
  const [setlist, setSetlist] = useState((concert.setlist?.length ? concert.setlist : concert.bisCandidates || []).join('\n'));
  const [info, setInfo] = useState({ artist: concert.artist || '', genre: concert.genre || '', from: concert.from || '' });
  const [ig, setIg] = useState({ instagram: night?.instagram || concert.instagram || '', hashtag: night?.hashtag || concert.hashtag || '' });
  const [msg, setMsg] = useState('');
  const [add, setAdd] = useState({ name: '', time: '' });
  const bg = concert.bg || { kind: 'beam' };
  const songs = setlist.split('\n').map((x) => x.trim()).filter(Boolean);
  const bis = (concert.bisCandidates || []).filter((s) => songs.includes(s));
  const voteStarted = ['vote', 'reveal', 'ended'].includes(concert.status);
  const flash = (m) => { setMsg(m); setTimeout(() => setMsg(''), 2500); };

  // Selectorul de culoare trimite zeci de schimbări pe secundă: salvăm doar după o pauză de 0,5 s
  const colorT = useRef(null);
  useEffect(() => () => clearTimeout(colorT.current), []);
  const saveColors = (c) => {
    setColors(c);
    clearTimeout(colorT.current);
    colorT.current = setTimeout(() => {
      updateDoc(ref, { colors: c, ...(concert.lightShow?.colors?.length ? {} : { 'lightShow.color': c[0] }) }).catch(console.error);
    }, 500);
  };
  async function saveSetlist() { await updateDoc(ref, { setlist: songs }); flash('Setlist salvat.'); }
  async function toggleBis(song) {
    if (voteStarted) return;
    const on = bis.includes(song);
    const nextBis = on ? bis.filter((s) => s !== song) : [...bis, song];
    if (nextBis.length > 4) { flash('Maximum 4 piese pentru bis.'); return; }
    await updateDoc(ref, { bisCandidates: songs.filter((s) => nextBis.includes(s)), setlist: songs });
  }
  async function saveInfo() { await updateDoc(ref, info); if (night) await updateLineupName(info.artist); flash('Salvat.'); }
  async function saveIg() {
    if (night) await updateDoc(doc(db, 'nights', night.id), ig); else await updateDoc(ref, ig);
    flash('Salvat. Apare pe fiecare card de Story.');
  }
  async function updateLineupName(name) {
    const lineup = (night.lineup || []).map((a) => (a.cid === concert.id ? { ...a, name } : a));
    await updateDoc(doc(db, 'nights', night.id), { lineup });
  }
  async function move(i, d) {
    const l = [...night.lineup]; const j = i + d;
    if (j < 0 || j >= l.length) return;
    // orele rămân pe sloturi, artiștii se mută
    const times = l.map((a) => a.time);
    [l[i], l[j]] = [l[j], l[i]];
    await updateDoc(doc(db, 'nights', night.id), { lineup: l.map((a, k) => ({ ...a, time: times[k] })) });
  }
  async function setTime(i, time) {
    const l = night.lineup.map((a, k) => (k === i ? { ...a, time } : a));
    await updateDoc(doc(db, 'nights', night.id), { lineup: l });
  }
  async function addArtist(e) {
    e.preventDefault();
    const name = add.name.trim(); if (!name) return;
    const id = `${night.id}-${name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-')}`.slice(0, 60);
    const batch = writeBatch(db);
    batch.set(doc(db, 'concerts', id), {
      night: night.id, artist: name, venue: night.venue, city: night.city, date: night.date, theme: 'bis', colors: ['#FF3B5C', '#FFC53D'],
      bg: { kind: 'beam' }, setlist: [], bisCandidates: [], status: 'pre', step: 0, screen: 'bg', showCities: false, winner: null,
      lightShow: { on: false, color: '#FF3B5C' }, modMode: 'manual', requireTicket: false, weighted: true, createdAt: serverTimestamp(),
    }, { merge: true });
    batch.update(doc(db, 'nights', night.id), { lineup: [...(night.lineup || []), { cid: id, name, time: add.time || '' }] });
    await batch.commit();
    setAdd({ name: '', time: '' });
  }

  async function onBgFile(e) {
    const f = e.target.files?.[0]; if (!f) return;
    if (f.type.startsWith('video/')) {
      // clipul nu se urcă nicăieri: îl alegi pe laptopul ecranului (vezi ecranul mare)
      await updateDoc(ref, { bg: { kind: 'video', name: f.name } });
      flash('Clipul se alege pe laptopul care rulează ecranul mare: acolo apare butonul „Alege clipul setului”.');
    } else {
      const data = await compressImage(f);
      await setDoc(doc(db, 'concerts', concert.id, 'meta', 'bg'), { data, name: f.name, at: serverTimestamp() });
      await updateDoc(ref, { bg: { kind: 'image', name: f.name } });
      flash('Poza e pe ecranul mare.');
    }
    e.target.value = '';
  }
  const bgName = bg.kind === 'image' || bg.kind === 'video' ? bg.name || bg.kind : `${BG_PRESETS.find((p) => p.key === bg.kind)?.label || 'Reflectoare'} (animat)`;

  return (
    <div className="prep">
      <p className="muted sm">Partea 1 · se completează înainte de concert. În timpul show-ului, totul se aplică automat.</p>
      {msg && <div className="okbar sm">{msg}</div>}

      {night && (
        <div className="panel">
          <div className="pt2">1 · Programul serii</div>
          <p className="muted sm">Ordinea artiștilor și ora de intrare. Mută cu săgețile.</p>
          {(night.lineup || []).map((a, i) => (
            <div className="lrow" key={a.cid}>
              <input className="tm" value={a.time} onChange={(e) => setTime(i, e.target.value)} />
              <b>{a.name}</b>
              <span>{concerts.find((c) => c.id === a.cid)?.genre || ''}</span>
              <button className="ab" onClick={() => move(i, -1)} aria-label="Mută mai sus">↑</button>
              <button className="ab" onClick={() => move(i, 1)} aria-label="Mută mai jos">↓</button>
            </div>
          ))}
          <form className="lrow add" onSubmit={addArtist}>
            <input className="tm" value={add.time} onChange={(e) => setAdd({ ...add, time: e.target.value })} placeholder="21:00" />
            <input value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} placeholder="Numele artistului" />
            <button className="ab ok">Adaugă artist</button>
          </form>
        </div>
      )}

      <div className="panel">
        <div className="pt2">2 · Setul artistic · {concert.artist}</div>
        <div className="row2">
          <label className="field"><span>Nume afișat</span><input value={info.artist} onChange={(e) => setInfo({ ...info, artist: e.target.value })} /></label>
          <label className="field"><span>Gen</span><input value={info.genre} onChange={(e) => setInfo({ ...info, genre: e.target.value })} placeholder="ex. Indie rock" /></label>
          <label className="field"><span>Din orașul</span><input value={info.from} onChange={(e) => setInfo({ ...info, from: e.target.value })} /></label>
          <button className="ab ok" onClick={saveInfo}>Salvează</button>
        </div>
        <div className="pt2 sm">Culorile setului (ecran, telefoane, lumini, hartă)</div>
        <div className="colors">
          <label><input type="color" value={colors[0]} onChange={(e) => saveColors([e.target.value, colors[1]])} /> Principală</label>
          <label><input type="color" value={colors[1]} onChange={(e) => saveColors([colors[0], e.target.value])} /> Secundară</label>
          <div className="cprev" style={{ background: `linear-gradient(120deg, ${colors[0]}, ${colors[1]})` }}><span className="anton">{concert.artist.toUpperCase()}</span></div>
        </div>
        <div className="pt2 sm">Fundalul setului pe ecranul mare</div>
        <div className="bgopts">
          {BG_PRESETS.map((p) => (
            <button key={p.key} className={`bgopt ${bg.kind === p.key ? 'on' : ''}`} onClick={() => updateDoc(ref, { bg: { kind: p.key } })}><b>{p.label}</b><span>{p.d}</span></button>
          ))}
          <label className="bgopt up"><b>Încarcă fișier</b><span>video sau poză</span><input type="file" accept="image/*,video/*" hidden onChange={onBgFile} /></label>
        </div>
        <p className="muted sm">Activ: <b>{bgName}</b>. Pozele se comprimă automat. Clipul video se alege pe laptopul care rulează ecranul mare (planul gratuit nu are spațiu de fișiere).</p>
        {bg.kind === 'video' && (
          <label className="field"><span>Sau link direct către clip (MP4, opțional)</span>
            <input defaultValue={bg.url || ''} placeholder="https://…/clip.mp4" onBlur={(e) => updateDoc(ref, { 'bg.url': e.target.value.trim() || deleteField() })} /></label>
        )}
      </div>

      <div className="panel">
        <div className="pt2">3 · Setlist complet · piese permise pentru bis</div>
        <p className="muted sm">O piesă pe rând. Bifează 2–4 piese dintre care publicul poate alege bisul. {voteStarted ? 'Votul a început: piesele de bis nu se mai pot schimba.' : ''}</p>
        <div className="setl">
          <textarea rows={Math.max(6, songs.length + 1)} value={setlist} onChange={(e) => setSetlist(e.target.value)} onBlur={saveSetlist} />
          <div className="bislist">
            <div className="pt2 sm">{bis.length}/4 permise pentru bis</div>
            {songs.map((s, i) => (
              <label key={s} className={`bisrow ${bis.includes(s) ? 'on' : ''}`}>
                <input type="checkbox" checked={bis.includes(s)} disabled={voteStarted} onChange={() => toggleBis(s)} /><span>{i + 1}</span>{s}
              </label>
            ))}
          </div>
        </div>
        {bis.length < 2 && <p className="err">Alege cel puțin 2 piese pentru bis.</p>}
      </div>

      <div className="panel">
        <div className="pt2">4 · Setări concert · Instagram pentru distribuiri</div>
        <p className="muted sm">Contul de Instagram al concertului apare pe fiecare card de Story. Fanii îl tag-uiesc când distribuie.</p>
        <div className="row2">
          <label className="field"><span>Instagram concert</span><input value={ig.instagram} onChange={(e) => setIg({ ...ig, instagram: e.target.value })} placeholder="@bis.cluj" /></label>
          <label className="field"><span>Hashtag</span><input value={ig.hashtag} onChange={(e) => setIg({ ...ig, hashtag: e.target.value })} placeholder="#BISCluj" /></label>
          <button className="ab ok" onClick={saveIg}>Salvează</button>
        </div>
        {[ig.instagram, ig.hashtag].some((x) => x.trim()) && <p className="muted sm">Pe card apare: <b>{[ig.instagram, ig.hashtag].map((x) => x.trim()).filter(Boolean).join('  ')}</b></p>}
      </div>
    </div>
  );
}

// ── Cardul de Story: grafica artistului, culoarea textului, ce apare pe card ─────────────────
const SAMPLE_FANS = [
  { nickname: 'mara_from_sibiu', fanNumber: 412, rank: 'SoundCloud Regular', city: 'Sibiu' },
  { nickname: 'alex_ldn', fanNumber: 1187, rank: 'Lowkey Obsessed', city: 'Londra' },
  { nickname: 'radu.t', fanNumber: 7, rank: 'GOAT', city: 'Brașov' },
];
export function StoryTab({ concert, night }) {
  const ref = doc(db, 'concerts', concert.id);
  const card = concert.card || {};
  const show = { nick: true, num: true, song: true, rank: true, city: true, date: true, ig: true, ...(card.show || {}) };
  const [fanIdx, setFanIdx] = useState(0);
  const [img, setImg] = useState(null);
  const [url, setUrl] = useState(null);
  const [cardData, setCardData] = useState(null);
  const t = themeOf(concert);

  // grafica încărcată: o citire, doar în acest tab
  useEffect(() => {
    if (!concert.cardImage) { setCardData(null); return; }
    getDoc(doc(db, 'concerts', concert.id, 'meta', 'card'))
      .then((d) => setCardData(d.exists() ? d.data().data : null)).catch(() => {});
  }, [concert.id, concert.cardImage, img]);

  const f = SAMPLE_FANS[fanIdx];
  const song = (concert.bisCandidates || [])[fanIdx % Math.max(1, (concert.bisCandidates || []).length)];
  useEffect(() => {
    let u;
    drawSouvenir({ concert, fan: f, winner: concert.winner || (concert.bisCandidates || [])[0], night, song, rank: f.rank, image: cardData })
      .then(canvasToBlob).then((b) => { u = URL.createObjectURL(b); setUrl(u); });
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [concert, night, fanIdx, cardData]); // eslint-disable-line react-hooks/exhaustive-deps

  const setCard = (patch) => updateDoc(ref, { card: { ...card, show, ...patch } });
  async function onFile(e) {
    const file = e.target.files?.[0]; if (!file) return;
    const data = await compressImage(file, 1080);
    await setDoc(doc(db, 'concerts', concert.id, 'meta', 'card'), { data, name: file.name, at: serverTimestamp() });
    await updateDoc(ref, { cardImage: true, card: { ...card, show, gfx: 'image' } });
    setImg(file.name);
    e.target.value = '';
  }
  const txtColors = [['#F6F2FA', 'Alb scenă'], [t.acc, 'Principală'], [t.acc2, 'Secundară'], ['#FFC53D', 'Reflector']];

  return (
    <div className="story">
      <div className="story-ed">
        <p className="muted sm">Partea 3 · Cardul de Story · {concert.artist}. Format 9:16. Fiecare fan primește cardul la final, cu porecla lui și piesa pe care a votat-o.</p>
        <div className="panel">
          <div className="pt2">Grafica artistului</div>
          <div className="bgopts">
            <button className={`bgopt ${card.gfx !== 'image' ? 'on' : ''}`} onClick={() => setCard({ gfx: 'colors' })}><b>Culorile artistului</b><span>lumini de scenă</span></button>
            <button className={`bgopt ${card.gfx === 'image' ? 'on' : ''}`} disabled={!concert.cardImage} onClick={() => setCard({ gfx: 'image' })}><b>Grafica specială</b><span>{concert.cardImage ? 'încărcată' : 'încarcă mai jos'}</span></button>
            <label className="bgopt up"><b>Încarcă grafică specială</b><span>poză, 9:16 ideal</span><input type="file" accept="image/*" hidden onChange={onFile} /></label>
          </div>
        </div>
        <div className="panel">
          <div className="pt2">Culoarea textului</div>
          <div className="lsrow">
            {txtColors.map(([c, l]) => (
              <button key={l} className={`dot ${(card.textColor || '#F6F2FA') === c ? 'on' : ''}`} style={{ background: c }} title={l} aria-label={l} onClick={() => setCard({ textColor: c })} />
            ))}
          </div>
        </div>
        <div className="panel">
          <div className="pt2">Ce apare pe card</div>
          <div className="toggles">
            {CARD_ELEMENTS.map(([k, l]) => (
              <button key={k} className={`tgl ${show[k] ? 'on' : ''}`} onClick={() => setCard({ show: { ...show, [k]: !show[k] } })}>{show[k] ? '✓' : '+'} {l}</button>
            ))}
          </div>
          {[night?.instagram || concert.instagram, night?.hashtag || concert.hashtag].some((x) => String(x || '').trim()) && (
            <p className="muted sm">Instagram-ul concertului (pentru distribuiri): <b>{[night?.instagram || concert.instagram, night?.hashtag || concert.hashtag].map((x) => String(x || '').trim()).filter(Boolean).join('  ')}</b></p>
          )}
        </div>
      </div>
      <div className="story-pv">
        <div className="svprev">{url ? <img src={url} alt="Previzualizarea cardului" /> : null}</div>
        <button className="ghost" onClick={() => setFanIdx((fanIdx + 1) % SAMPLE_FANS.length)}>Previzualizează cu alt fan</button>
        <p className="muted sm">Previzualizare 9:16 · se trimite la pasul 10.</p>
      </div>
    </div>
  );
}

// ── Bilete pe toată seara + poarta (check-in) + email verificat ───────────────────────────────
// Biletele rămân în concerts/{id}/tickets (regulile și intrarea lui Radu, neschimbate); pentru o seară
// se scriu la toți artiștii serii odată, așa că biletul e valabil toată seara, cu un vot pe artist.
export function GateTab({ concert, night, concerts }) {
  const ids = night ? (night.lineup || []).map((a) => a.cid) : [concert.id];
  const [email, setEmail] = useState('');
  const [log, setLog] = useState([]);
  const [busy, setBusy] = useState('');

  async function checkIn(list) {
    const ok = [...new Set(list.map(normEmail).filter(isEmail))];
    if (!ok.length) return 0;
    let batch = writeBatch(db); let n = 0;
    for (const m of ok) {
      const h = await emailHash(m);
      for (const cid of ids) {
        batch.set(doc(db, 'concerts', cid, 'tickets', h), { checkedIn: true, checkedAt: serverTimestamp() }, { merge: true });
        n++; if (n % 450 === 0) { await batch.commit(); batch = writeBatch(db); }
      }
    }
    await batch.commit();
    return ok.length;
  }
  async function scan(e) {
    e.preventDefault();
    const m = normEmail(email);
    if (!isEmail(m)) { setLog([`Adresa „${email}” nu pare corectă.`, ...log]); return; }
    setBusy('scan');
    try {
      // biletul trebuie să existe deja (import de la casa de bilete); check-in-ul doar îl marchează
      const h = await emailHash(m);
      const tk = await getDoc(doc(db, 'concerts', ids[0], 'tickets', h));
      if (!tk.exists()) setLog([`✗ ${m}: nu există bilet pe acest email.`, ...log]);
      else if (tk.data().checkedIn) setLog([`! ${m}: a intrat deja.`, ...log]);
      else { await checkIn([m]); setLog([`✓ ${m}: check-in făcut, poate intra în aplicație.`, ...log]); }
      setEmail('');
    } catch (e2) { console.error(e2); setLog(['Check-in-ul nu a mers. Mai încearcă o dată.', ...log]); }
    setBusy('');
  }
  async function toggle(key) {
    const val = !concert[key];
    const batch = writeBatch(db);
    ids.forEach((cid) => batch.update(doc(db, 'concerts', cid), { [key]: val }));
    await batch.commit();
  }
  async function demoAll() {
    setBusy('demo');
    try {
      await importAll(Array.from({ length: 50 }, (_, i) => `bilet${i + 1}@demo.bis`));
      const n = await checkIn(Array.from({ length: 40 }, (_, i) => `bilet${i + 1}@demo.bis`));
      setLog([`Bilete demo: bilet1…50@demo.bis la toți artiștii serii; check-in făcut pentru primele ${n} (bilet41…50 = fără check-in).`, ...log]);
    } catch (e) { console.error(e); setLog(['Nu am putut pregăti biletele demo.', ...log]); }
    setBusy('');
  }
  async function importAll(list) {
    const ok = [...new Set(list.map(normEmail).filter(isEmail))];
    let batch = writeBatch(db); let n = 0;
    for (const m of ok) {
      const h = await emailHash(m);
      for (const cid of ids) {
        batch.set(doc(db, 'concerts', cid, 'tickets', h), { addedAt: serverTimestamp() }, { merge: true });
        n++; if (n % 450 === 0) { await batch.commit(); batch = writeBatch(db); }
      }
    }
    await batch.commit();
    return ok.length;
  }
  const [text, setText] = useState('');

  return (
    <div className="panel big tickets">
      <div className="pt2">{night ? `Bilete pentru toată seara (${ids.length} artiști)` : 'Bilete și poartă'}</div>
      <div className="tg3">
        <button className={`tgl ${concert.requireTicket ? 'on' : ''}`} onClick={() => toggle('requireTicket')}>{concert.requireTicket ? '✓' : '+'} Doar cu bilet (email din lista de bilete)</button>
        <button className={`tgl ${concert.requireCheckin ? 'on' : ''}`} onClick={() => toggle('requireCheckin')}>{concert.requireCheckin ? '✓' : '+'} Doar după check-in la poartă</button>
        <button className={`tgl ${concert.requireGoogle ? 'on' : ''}`} onClick={() => toggle('requireGoogle')}>{concert.requireGoogle ? '✓' : '+'} Email verificat cu Google</button>
      </div>
      <p className="muted sm">Un email = un bilet = un vot pe artist. {night ? 'Setările se aplică la toți artiștii serii. ' : ''}„Email verificat cu Google” cere ca Google să fie pornit în Firebase Authentication.</p>

      <div className="pt2 sm">Poarta · check-in</div>
      <form className="row" onSubmit={scan}>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="emailul de pe bilet" autoCapitalize="off" />
        <button className="btn sm" disabled={!!busy}>{busy === 'scan' ? '…' : 'CHECK-IN'}</button>
      </form>
      <div className="gatelog">{log.slice(0, 8).map((l, i) => <div key={i}>{l}</div>)}</div>

      {night && (
        <>
          <div className="pt2 sm">Adaugă emailurile cumpărătorilor (la toți artiștii serii)</div>
          <textarea className="tk-area" rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="Lipește emailurile din exportul casei de bilete" />
          <div className="row-btns">
            <button className="btn sm2" disabled={!!busy || !text.trim()} onClick={async () => { setBusy('imp'); const n = await importAll(text.split(/[\s,;]+/)); setLog([`Am adăugat ${n} bilete pentru toată seara.`, ...log]); setText(''); setBusy(''); }}>ADAUGĂ BILETELE</button>
            <button className="ghost" disabled={!!busy} onClick={demoAll}>{busy === 'demo' ? 'Pregătim…' : 'Bilete demo + check-in (bilet1…40@demo.bis)'}</button>
          </div>
        </>
      )}
    </div>
  );
}

