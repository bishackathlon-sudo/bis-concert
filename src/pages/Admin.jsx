import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  collection, deleteField, doc, getCountFromServer, getDocs, limit, orderBy, query, serverTimestamp, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { signInAnonymously, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { auth, canUsePanel, db, isDemoAdmin, setDemoAdmin, useDocData, useQueryData, useUser } from '../firebase';
import { CITIES, DEMO_CONCERTS, NO_VOTES_NOTE, RANKS, SCREEN_NAMES, STATUSES, THEMES, flowPatch, emailHash, fmt, isEmail, normEmail, pl, themeOf, voteTally } from '../data';
import { PLACES, findPlace } from '../places';
import { rebuildCounters, tallyRows, useTally } from '../origins';
import { resetDemo } from '../resetDemo';
import { Logo } from '../ui';
import LightControls from '../LightControls';
import { GiveawayPanel, gwActive } from '../Giveaway';
import { FlowTab, GateTab, NightBar, PrepTab, StoryTab, createDemoNight, screenNow } from './AdminFlow';
import { ReportView } from './Report';

export default function Admin() {
  const user = useUser();
  const [, setDemoTick] = useState(0);
  if (user === undefined) return <div className="admin" />;
  if (!canUsePanel(user)) return <Login user={user} onDemo={() => setDemoTick((n) => n + 1)} />;
  return <Panel user={user} />;
}

function Login({ user, onDemo }) {
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [err, setErr] = useState('');
  async function go(e) {
    e.preventDefault(); setErr('');
    try { await signInWithEmailAndPassword(auth, email.trim(), pass); } catch (e2) { setErr('Email sau parolă greșită.'); }
  }
  async function demo() {
    setErr('');
    setDemoAdmin(true);
    try {
      if (!auth.currentUser || !auth.currentUser.isAnonymous) await signInAnonymously(auth);
      onDemo();
    } catch (e2) { setDemoAdmin(false); setErr('Nu am putut porni demo-ul. Mai încearcă o dată.'); }
  }
  return (
    <div className="admin login">
      <form className="login-box" onSubmit={go}>
        <Logo size={56} />
        <h1 className="anton h2">PANOUL ARTISTULUI</h1>
        {user && !user.isAnonymous && <p className="err">Contul {user.email} nu are acces la panou.</p>}
        <label className="field"><span>Email</span><input value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" /></label>
        <label className="field"><span>Parolă</span><input type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="current-password" /></label>
        {err && <p className="err">{err}</p>}
        <button className="btn">INTRĂ</button>
        <button type="button" className="btn ghost demo-in" onClick={demo}>INTRĂ FĂRĂ PAROLĂ (DEMO)</button>
      </form>
    </div>
  );
}

function Panel({ user }) {
  const concerts = useQueryData('concerts', () => collection(db, 'concerts'));
  const nights = useQueryData('nights', () => collection(db, 'nights'));
  const [params, setParams] = useSearchParams();
  const sel = params.get('c');
  const nightSel = params.get('n');
  const night = nights.find((n) => n.id === nightSel) || null;
  const setSel = (id, n = nightSel) => setParams({ ...(n ? { n } : {}), c: id, tab: params.get('tab') || 'live' });
  const concert = concerts.find((c) => c.id === sel)
    || (night && concerts.find((c) => c.id === (night.current || night.lineup?.[0]?.cid)))
    || concerts.find((c) => !c.night) || concerts[0];
  const solo = concerts.filter((c) => !c.night);
  // Raportul deschis fără concert în link folosește selecția de aici
  useEffect(() => {
    if (!concert) return;
    try { localStorage.setItem('bis-admin-sel', JSON.stringify({ n: concert.night || null, c: concert.id })); } catch { /* */ }
  }, [concert?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [making, setMaking] = useState(false);

  const [resetting, setResetting] = useState(false);
  async function resetAll() {
    if (!window.confirm('RESETEAZĂ DEMO-UL\n\nSe șterg toți fanii, voturile, mesajele și emailurile de la toate concertele, biletele redevin libere, iar concertele revin la „înainte”. Continui?')) return;
    setResetting(true);
    try { await resetDemo(concerts); alert('Gata. Demo-ul e resetat: poți începe testul de la zero.'); }
    catch (e) { console.error(e); alert('Resetarea nu a mers până la capăt. Mai încearcă o dată.'); }
    setResetting(false);
  }

  async function createDemo() {
    const label = concerts.length ? 'REFĂ CONCERTELE DEMO' : 'CREEAZĂ CONCERTELE DEMO';
    if (!window.confirm(`${label}\n\nConcertele demo (Ilinca Nor, MOTO ZEN) revin la datele inițiale. Continui?`)) return;
    for (const c of DEMO_CONCERTS) {
      const { id, ...rest } = c;
      await setDoc(doc(db, 'concerts', id), {
        ...rest, status: 'pre', winner: null, lightShow: { on: false, color: THEMES[c.theme].acc }, sponsor: null,
        setlist: [], createdAt: serverTimestamp(),
      }, { merge: true });
    }
  }

  return (
    <div className="admin">
      <aside>
        <Logo size={30} />
        <nav>
          {nights.length > 0 && <div className="navk">SERI</div>}
          {nights.map((n) => (
            <button key={n.id} className={night?.id === n.id ? 'on' : ''} onClick={() => setParams({ n: n.id, c: n.current || n.lineup?.[0]?.cid || '', tab: 'live' })}>
              {n.name}<small>{n.date} · {(n.lineup || []).length} artiști</small>
            </button>
          ))}
          {solo.length > 0 && <div className="navk">CONCERTE</div>}
          {solo.map((c) => (
            <button key={c.id} className={!night && concert?.id === c.id ? 'on' : ''} onClick={() => setSel(c.id, null)}>
              {c.artist}<small>{c.city}</small>
            </button>
          ))}
        </nav>
        {/* Acțiunile demo stau împreună, închise implicit, departe de „Ieși” */}
        {/* Simularea locală: toată seara rulează doar în browser, fără citiri sau scrieri în Firebase */}
        {(night || nights[0]) && (
          <a className="btn sm2 simloc" href={`${window.location.origin}/sim/${(night || nights[0]).id}`} target="_blank" rel="noreferrer">▶ Simulare locală (fără Firebase)</a>
        )}
        <details className="demozone">
          <summary>Zonă demo</summary>
          <button className="ghost" disabled={making} onClick={async () => {
            const label = nights.length ? 'REFĂ SEARA DEMO (6 ARTIȘTI)' : 'CREEAZĂ SEARA DEMO (6 ARTIȘTI)';
            if (!window.confirm(`${label}\n\nSeara demo și cei 6 artiști revin la datele inițiale (program, culori, setlist). Continui?`)) return;
            setMaking(true); try { await createDemoNight(); } catch (e) { console.error(e); alert('Nu am putut crea seara demo.'); } setMaking(false);
          }}>
            {nights.length ? 'Refă seara demo (6 artiști)' : 'Creează seara demo (6 artiști)'}</button>
          <button className="ghost reset-demo" onClick={resetAll} disabled={resetting}>{resetting ? 'Resetăm…' : '↺ Resetează demo-ul'}</button>
          <button className="ghost" onClick={createDemo}>{concerts.length ? 'Refă concertele demo' : 'Creează concertele demo'}</button>
        </details>
        <button className="ghost logout" onClick={() => { setDemoAdmin(false); signOut(auth); }}>Ieși ({isDemoAdmin(user) ? 'demo, fără parolă' : user.email})</button>
      </aside>
      <main>
        {night && <NightBar night={night} concerts={concerts} selected={concert?.id} onSelect={(id) => setSel(id, night.id)} />}
        {concert ? <ConcertPanel key={concert.id} concert={concert} night={night && concert.night === night.id ? night : null} concerts={concerts} /> : <p className="muted">Niciun concert încă. Apasă „Creează seara demo”.</p>}
      </main>
    </div>
  );
}

function ConcertPanel({ concert, night, concerts }) {
  const cid = concert.id;
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'live';
  // Panoul nu ascultă liste întregi: ultimii fani intrați, ultimele mesaje, iar numerele vin din contoare
  const fans = useQueryData(`a-fans-${cid}`, () => query(collection(db, 'concerts', cid, 'fans'), orderBy('joinedAt', 'desc'), limit(20)));
  const messages = useQueryData(`a-msgs-${cid}`, () => query(collection(db, 'concerts', cid, 'messages'), orderBy('at', 'desc'), limit(150)));
  // Listele grele se ascultă doar în tab-ul care le arată (fiecare document citit costă din limita zilnică)
  // Emailurile: doar numărate (o citire la 1.000), nu ascultate; lista întreagă se citește doar la export
  const [mailStats, setMailStats] = useState(null);
  useEffect(() => {
    if (tab !== 'general') return;
    const col = collection(db, 'concerts', cid, 'emails');
    Promise.all([getCountFromServer(col), getCountFromServer(query(col, where('marketing', '==', true)))])
      .then(([a, b]) => setMailStats({ all: a.data().count, ok: b.data().count })).catch(() => {});
  }, [tab, cid]);
  const tickets = useQueryData(tab === 'bilete' ? `a-tickets-${cid}` : null, () => collection(db, 'concerts', cid, 'tickets'));
  const [busy, setBusy] = useState('');
  // Votul și numărul de fani din contoare (includ și simularea de 10.000)
  const { counts: voteCounts, weighted: voteWeighted } = useTally(cid);
  const tally = useMemo(() => tallyRows(voteCounts, concert.bisCandidates, concert.weighted ? voteWeighted : null), [voteCounts, voteWeighted, concert.bisCandidates, concert.weighted]);
  const { data: counter } = useDocData(`concerts/${cid}/meta/counter`);
  const { data: simDoc } = useDocData(`concerts/${cid}/meta/sim`);
  const fanCount = Math.max(fans.length, (counter?.nextFanNumber || 1) - 1);
  const lvl = (m) => RANKS.findIndex((r) => r.name === m.rank);
  const pending = messages.filter((m) => m.status === 'pending')
    .sort((a, b) => (lvl(b) - lvl(a)) || ((a.at?.seconds || 0) - (b.at?.seconds || 0)));
  const filtered = messages.filter((m) => m.status === 'filtered');
  const t = themeOf(concert);
  const ref = doc(db, 'concerts', cid);
  const base = window.location.origin;

  const [statusNote, setStatusNote] = useState('');
  async function setStatus(status) {
    // Fără niciun vot nu dezvăluim nimic: ecranul nu trebuie să arate un câștigător inventat
    if (status === 'reveal' && !tally.total) { setStatusNote(NO_VOTES_NOTE); return; }
    setStatusNote('');
    const patch = { status };
    if (status === 'reveal') patch.winner = tally.rows[0]?.votes ? tally.rows[0].song : null;
    if (status === 'pre') patch.winner = null;
    await updateDoc(ref, patch);
    if (status === 'vote') simVotesOnOpen();
  }
  // Fanii simulați votează și ei când se deschide votul (din butoanele de status sau din cei 10 pași)
  function simVotesOnOpen() {
    if (simDoc?.fans && tally.total < simDoc.fans * 0.5) {
      rampVotes(simSongs(Math.round(simDoc.fans * 0.86))).catch((e) => console.error(e));
    }
  }
  const setLights = (on) => updateDoc(ref, { 'lightShow.on': on, ...(concert.lightShow?.color ? {} : { 'lightShow.color': t.acc }) });
  const moderate = (m, status) => updateDoc(doc(db, 'concerts', cid, 'messages', m.id), { status });

  // Simularea „pas cu pas”: ~10.000 de fani (78% din România, restul din toată lumea) intră
  // în ~20 de secunde. Nu scriem 10.000 de documente (planul gratuit): distribuția merge în
  // contoarele origins/sim și tally/sim, numărul în contorul de intrări, plus câțiva fani-mostră
  // pentru lista de pe ecran. Totul se șterge cu „Resetează concertul”.
  const SIM_N = 10000;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function simSongs(nVotes) {
    const w = concert.bisCandidates.map((_, i) => [0.22, 0.58, 0.13, 0.07][i] ?? 0.05).map((x) => x * (0.8 + Math.random() * 0.4));
    const tot = w.reduce((x, y) => x + y, 0);
    const c = {}; let left = nVotes;
    concert.bisCandidates.forEach((song, i) => { const n = i === w.length - 1 ? left : Math.round(nVotes * w[i] / tot); c[song] = n; left -= n; });
    return c;
  }

  // Votul simulat crește treptat (~20 s), ca barele să urce pe ecran
  async function rampVotes(target) {
    const keys = Object.keys(target);
    for (let s = 1; s <= 14; s++) {
      const f = 1 - (1 - s / 14) ** 2;
      const c = Object.fromEntries(keys.map((k) => [k, Math.round(target[k] * f)]));
      await setDoc(doc(db, 'concerts', cid, 'tally', 'sim'), { total: Object.values(c).reduce((x, y) => x + y, 0), c, last: '' });
      await sleep(1400);
    }
  }

  async function simulate() {
    setBusy('sim');
    try {
      const counterRef = doc(db, 'concerts', cid, 'meta', 'counter');
      const base = Math.max(fanCount, 0);
      const home = findPlace(concert.city, 'RO');
      const ro = PLACES.filter((p) => p.country === 'RO' && p.key !== home?.key);
      const world = PLACES.filter((p) => p.country !== 'RO');
      const target = {};
      const spread = (list, n) => { // după mărimea orașului (w), cu puțin noroc; minimum 3 fani per loc
        const w = list.map((p) => (p.w || 1) * (0.6 + Math.random() * 0.8));
        const tot = w.reduce((x, y) => x + y, 0);
        list.forEach((p, i) => { target[p.key] = (target[p.key] || 0) + Math.max(3, Math.round(n * w[i] / tot)); });
      };
      const nRO = Math.round(SIM_N * 0.78);
      if (home) target[home.key] = Math.round(nRO * 0.25);
      spread(ro, nRO - (target[home?.key] || 0));
      spread(world, SIM_N - nRO);
      const keys = Object.keys(target);
      const total = keys.reduce((x, k) => x + target[k], 0);
      // fiecare oraș „se aprinde” la alt moment; România înaintea diasporei
      const off = Object.fromEntries(keys.map((k) => [k, (k.startsWith('ro-') ? 0 : 0.15) + Math.random() * 0.35]));
      const nicks = ['ana', 'vlad', 'mara', 'radu', 'ioana', 'tudor', 'bianca', 'alex', 'denisa', 'cristi', 'sara', 'matei', 'irina', 'paul'];
      const byKey = Object.fromEntries(PLACES.map((p) => [p.key, p]));
      const withVotes = ['vote', 'reveal', 'ended'].includes(concert.status);
      const votes = withVotes ? simSongs(Math.round(total * 0.86)) : null;
      const STEPS = 16; let sampleNo = 0;
      for (let s = 1; s <= STEPS; s++) {
        const f = s / STEPS;
        const c = {};
        keys.forEach((k) => { const x = Math.min(1, Math.max(0, (f - off[k]) / (1 - off[k]))); const n = Math.round(target[k] * (1 - (1 - x) ** 2)); if (n) c[k] = n; });
        const now = s === STEPS ? total : Object.values(c).reduce((x, y) => x + y, 0);
        if (s === STEPS) keys.forEach((k) => { c[k] = target[k]; });
        const batch = writeBatch(db);
        batch.set(doc(db, 'concerts', cid, 'origins', 'sim'), { total: now, c, last: '' });
        batch.set(counterRef, { nextFanNumber: base + now + 1 }, { merge: true });
        batch.set(doc(db, 'concerts', cid, 'meta', 'sim'), { fans: now, shared: Math.round(now * 0.41) });
        if (votes) {
          const vc = Object.fromEntries(Object.entries(votes).map(([k, v]) => [k, Math.round(v * f)]));
          batch.set(doc(db, 'concerts', cid, 'tally', 'sim'), { total: Object.values(vc).reduce((x, y) => x + y, 0), c: vc, last: '' });
        }
        // 4 fani-mostră pe pas, pentru lista „ultimii intrați” de pe ecran
        const lit = Object.keys(c);
        for (let j = 0; j < 4 && lit.length; j++) {
          const p = byKey[lit[Math.floor(Math.random() * lit.length)]];
          const i = sampleNo++;
          batch.set(doc(db, 'concerts', cid, 'fans', `sim-${Date.now()}-${i}`), {
            nickname: `${nicks[i % nicks.length]}${(i * 7) % 97}`, city: p.name, country: p.country, place: p.key,
            fanNumber: base + Math.max(1, Math.round(now * (j + 1) / 4)), joinedAt: serverTimestamp(), shared: false, simulated: true, sample: true,
          });
        }
        await batch.commit();
        if (s < STEPS) await sleep(1300);
      }
      setSimMsgs(true);
    } catch (e) { console.error(e); alert('Simularea nu a mers. Verifică consola.'); }
    setBusy('');
  }

  async function reset() {
    if (!window.confirm('Ștergi toate datele simulate și readuci concertul la început?')) return;
    setBusy('reset');
    try {
      for (const col of ['fans', 'votes', 'messages']) {
        const snap = await getDocs(query(collection(db, 'concerts', cid, col), where('simulated', '==', true)));
        let batch = writeBatch(db); let n = 0;
        for (const d of snap.docs) { batch.delete(d.ref); n++; if (n >= 450) { await batch.commit(); batch = writeBatch(db); n = 0; } }
        await batch.commit();
      }
      const left = await getDocs(collection(db, 'concerts', cid, 'fans'));
      const real = left.docs.map((d) => d.data()).filter((f) => !f.simulated).reduce((mx, f) => Math.max(mx, f.fanNumber || 0), 0);
      await setDoc(doc(db, 'concerts', cid, 'meta', 'counter'), { nextFanNumber: real + 1 });
      const b2 = writeBatch(db);
      b2.delete(doc(db, 'concerts', cid, 'origins', 'sim')); b2.delete(doc(db, 'concerts', cid, 'tally', 'sim'));
      b2.delete(doc(db, 'concerts', cid, 'meta', 'sim'));
      await b2.commit();
      await rebuildCounters(cid);
      await updateDoc(ref, { status: 'pre', winner: null, sim: deleteField(), lightShow: { on: false, color: t.acc } });
    } catch (e) { console.error(e); alert('Resetarea nu a mers. Verifică consola.'); }
    setBusy('');
  }

  async function exportCsv() {
    const [fs, es] = await Promise.all([getDocs(collection(db, 'concerts', cid, 'fans')), getDocs(collection(db, 'concerts', cid, 'emails'))]);
    const byUid = Object.fromEntries(fs.docs.map((d) => [d.id, d.data()]));
    const emails = es.docs.map((d) => ({ id: d.id, ...d.data() }));
    const rows = [['email', 'porecla', 'oras', 'fan_nr']].concat(
      emails.filter((e) => e.consent || e.marketing).map((e) => [e.email, byUid[e.id]?.nickname || '', byUid[e.id]?.city || '', byUid[e.id]?.fanNumber || '']),
    );
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
    a.download = `fani-${cid}.csv`; a.click();
  }

  const idx = STATUSES.findIndex((s) => s.key === concert.status);
  const next = {
    pre: ['live', 'PORNEȘTE CONCERTUL'], live: ['vote', 'DESCHIDE VOTUL'], vote: ['reveal', 'DEZVĂLUIE BISUL'],
    reveal: ['ended', 'TRIMITE SUVENIRURILE'], ended: null,
  }[concert.status];

  // Mesaje simulate „live”: câte unul la ~2 secunde, timp de un minut
  const [simMsgs, setSimMsgs] = useState(false);
  const [autoApprove, setAutoApprove] = useState(true);
  const simRef = useRef(null);
  useEffect(() => {
    if (!simMsgs) return undefined;
    const lines = ['Cea mai tare seară din an!', 'Am venit 300 km pentru seara asta', 'BIS! BIS! BIS!', 'Vă iubim!', 'Prima dată în primul rând',
      'Mai cântați una, vă rugăm', 'Salut din ' + concert.city + '!', 'Pielea de găină la refren', 'Mama e aici cu mine, prima ei dată la concert',
      'Cântați-o pe ' + concert.bisCandidates[1] + '!', 'Mulțumim pentru seara asta', 'Cel mai bun concert din viața mea',
      'Revenim la anul, sigur', 'Fără voce mâine, dar merită', 'Ne vedem la următorul concert'];
    const nicks = ['ana.m', 'vlad_23', 'mara_from_sibiu', 'radu.t', 'ioana', 'tudor', 'bianca.r', 'alex_m', 'denisa', 'cristi', 'sara', 'matei.p'];
    const ranks = ['Enjoyer', 'Enjoyer', 'Enjoyer', 'Certified Groupie', 'Certified Groupie', 'SoundCloud Regular', 'Lowkey Obsessed', 'GOAT'];
    let n = 0;
    simRef.current = setInterval(() => {
      n += 1;
      const id = `sim-live-${Date.now()}`;
      setDoc(doc(db, 'concerts', cid, 'messages', id), {
        uid: `sim-${n}`, nickname: nicks[Math.floor(Math.random() * nicks.length)], rank: ranks[Math.floor(Math.random() * ranks.length)],
        text: lines[Math.floor(Math.random() * lines.length)], status: autoApprove ? 'approved' : 'pending', at: serverTimestamp(), simulated: true,
      }).catch(console.error);
      if (n >= 30) setSimMsgs(false);
    }, 2000);
    return () => clearInterval(simRef.current);
  }, [simMsgs]); // eslint-disable-line react-hooks/exhaustive-deps

  const goTab = (k) => setParams({ ...(night ? { n: night.id } : {}), c: cid, tab: k });
  const TABS = [['live', 'Fluxul artistului'], ['prep', 'Înainte de concert'], ['story', 'Card Story'], ['raport', 'Raport'],
    ['vot', 'Vot'], ['mesaje', 'Mesaje'], ['lumini', 'Lumini și giveaway'], ['ecran', 'Ecran mare'], ['bilete', 'Bilete și poartă'], ['general', 'Control']];
  const approved = messages.filter((m) => m.status === 'approved').sort((a, b) => (b.at?.seconds || 0) - (a.at?.seconds || 0));
  const teamLink = (k) => `${base}/admin?${night ? `n=${night.id}&` : ''}c=${cid}&tab=${k}`;

  const stepper = (
    <>
      <div className="stepper">
        {STATUSES.map((s, i) => (
          <button key={s.key} className={`st ${i < idx ? 'done' : ''} ${i === idx ? 'cur' : ''}`} onClick={() => setStatus(s.key)}>{s.label}</button>
        ))}
      </div>
      {statusNote && <p className="flow-note">{statusNote}</p>}
    </>
  );
  const voteBars = tally.rows.map((r, i) => (
    <div className="mbar" key={r.song}><span>{r.song}</span><div><i style={{ width: `${r.pct}%`, background: i === 0 && r.votes ? 'var(--rosu)' : 'var(--catifea2)' }} /></div><em>{r.pct}% · {fmt(r.votes)}</em></div>
  ));
  const queue = (
    <div className="queue">
      {pending.length === 0 && <p className="muted sm">Niciun mesaj în așteptare.</p>}
      {pending.map((m) => (
        <div className="qrow" key={m.id}>
          <div><b>{m.nickname}{m.rank && m.rank !== 'Enjoyer' ? ` · ${m.rank}` : ''}</b><span>{m.text}</span></div>
          <div className="qa">
            <button className="ab ok" onClick={() => moderate(m, 'approved')}>Aprobă</button>
            <button className="ab no" onClick={() => moderate(m, 'rejected')}>Respinge</button>
          </div>
        </div>
      ))}
    </div>
  );
  const lightDots = <LightControls concert={concert} />;
  const lights = (
    <>
      {lightDots}
      {concert.lightShow?.on
        ? <button className="btn sm2 sec" onClick={() => setLights(false)}>OPREȘTE LUMINILE</button>
        : <button className="btn sm2" onClick={() => setLights(true)}>PORNEȘTE LUMINILE</button>}
    </>
  );

  return (
    <div className="cp">
      {tab !== 'live' && tab !== 'ecran' && <ScreenPreview cid={cid} base={base} />}
      <div className="dh">
        <div>
          <div className="eyebrow">{concert.date} · {concert.venue}, {concert.city}</div>
          <div className="anton dt">{concert.artist.toUpperCase()}</div>
        </div>
        {(tab === 'general' || tab === 'vot') && stepper}
      </div>

      <div className="tabs">
        {TABS.map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => goTab(k)}>
            {l}{k === 'mesaje' && pending.length > 0 && <em>{pending.length}</em>}{k === 'lumini' && (concert.lightShow?.on || gwActive(concert)) && <em className="g">ON</em>}
          </button>
        ))}
      </div>

      {tab === 'live' && (
        <FlowTab onGoArtist={(id) => setParams({ ...(night ? { n: night.id } : {}), c: id, tab: params.get('tab') || 'live' })} concert={concert} night={night} tally={tally} fanCount={fanCount} pending={pending} filtered={filtered}
          approvedCount={approved.length} moderate={moderate} setLights={setLights} lights={lightDots} voteBars={voteBars} onStatusVote={simVotesOnOpen}
          onSimulate={simulate} simBusy={busy === 'sim'} simDisabled={!!busy} />
      )}
      {tab === 'prep' && <PrepTab key={`prep-${cid}`} concert={concert} night={night} concerts={concerts} />}
      {tab === 'story' && <StoryTab concert={concert} night={night} />}
      {tab === 'raport' && <ReportView nightId={night?.id} only={cid} inline />}

      {tab === 'general' && (
        <>
          <div className="links">
            <a href={`${base}/screen/${cid}`} target="_blank" rel="noreferrer">Deschide ecranul mare ↗</a>
            <a href={`${base}/c/${cid}`} target="_blank" rel="noreferrer">Link fani ↗</a>
          </div>
          <div className="kpis">
            <div><span>Fani conectați</span><b>{fmt(fanCount)}</b></div>
            <div><span>Voturi</span><b>{fmt(tally.total)}</b></div>
            <div><span>Mesaje în așteptare</span><b className="y">{pending.length}</b></div>
            <div><span>Emailuri (acord marketing)</span><b>{mailStats ? fmt(mailStats.all) : '…'} <small>({mailStats ? fmt(mailStats.ok) : '…'})</small></b></div>
          </div>
          <div className="panel">
            <div className="pt2">Linkuri pentru echipă (fiecare pe telefonul sau laptopul lui)</div>
            {TABS.slice(1).map(([k, l]) => (
              <div className="teamrow" key={k}><b>{l}</b><code>{teamLink(k)}</code>
                <button className="ab no" onClick={() => navigator.clipboard?.writeText(teamLink(k))}>Copiază</button></div>
            ))}
          </div>
          <div className="tools">
            <button className="ghost" onClick={exportCsv}>Export CSV (doar fanii cu acord)</button>
            <button className="ghost" onClick={simulate} disabled={!!busy}>{busy === 'sim' ? 'Simulăm…' : 'Simulează 10.000 de fani (demo)'}</button>
            <button className="ghost" onClick={() => setSimMsgs((v) => !v)}>{simMsgs ? 'Oprește mesajele simulate' : 'Pornește mesaje simulate (1 min)'}</button>
            <button className="ghost danger" onClick={reset} disabled={!!busy}>{busy === 'reset' ? 'Resetăm…' : 'Resetează concertul'}</button>
          </div>
        </>
      )}

      {tab === 'vot' && (
        <div className="panel big">
          <div className="pt2">Votul de bis · {pl(tally.total, 'vot', 'voturi')}</div>
          {voteBars}
          {next && <button className="btn" onClick={() => setStatus(next[0])}>{next[1]}</button>}
          {statusNote && <p className="flow-note">{statusNote}</p>}
        </div>
      )}

      {tab === 'mesaje' && (
        <div className="dg">
          <div className="panel big">
            <div className="pt2">De aprobat ({pending.length}) · {filtered.length} oprite de filtru</div>
            <button className="ab" onClick={() => updateDoc(ref, { modMode: concert.modMode === 'auto' ? 'manual' : 'auto' })}>Aprobare: {concert.modMode === 'auto' ? 'AUTOMATĂ' : 'MANUALĂ'}</button>
            {pending.length > 1 && <button className="btn sm2" onClick={() => pending.forEach((m) => moderate(m, 'approved'))}>APROBĂ TOT ({pending.length})</button>}
            {queue}
          </div>
          <div className="panel">
            <div className="pt2">Pe ecran acum</div>
            <div className="queue">
              {approved.slice(0, 10).map((m) => (
                <div className="qrow" key={m.id}>
                  <div><b>{m.nickname}{m.simulated ? ' · simulat' : ''}</b><span>{m.text}</span></div>
                  <div className="qa"><button className="ab no" onClick={() => moderate(m, 'rejected')}>Scoate</button></div>
                </div>
              ))}
            </div>
            <div className="pt2 mt">Demo</div>
            <label className="optin"><input type="checkbox" checked={autoApprove} onChange={(e) => setAutoApprove(e.target.checked)} disabled={simMsgs} /><span>Mesajele simulate apar direct pe ecran</span></label>
            <button className="ghost" onClick={() => setSimMsgs((v) => !v)}>{simMsgs ? 'Oprește mesajele simulate' : 'Pornește mesaje simulate (1 min)'}</button>
          </div>
        </div>
      )}

      {tab === 'lumini' && (
        <div className="panel big lights-tab">
          <div className="pt2">Show de lumini {concert.lightShow?.on ? '· PORNIT' : ''}</div>
          <p className="muted sm">Alege oricâte culori (până la 4) și efectul. Schimbările se aplică pe loc, chiar și cu luminile pornite.</p>
          {lights}
        </div>
      )}
      {tab === 'lumini' && <GiveawayPanel concert={concert} />}

      {tab === 'bilete' && <GateTab concert={concert} night={night} concerts={concerts} />}
      {tab === 'bilete' && !night && <Tickets cid={cid} concert={concert} ref_={ref} tickets={tickets} />}

      {tab === 'ecran' && (
        <div className="panel big">
          <div className="pt2">Ecranul mare, live</div>
          <div className="onair wide">
            <div className="onair-h"><span className="onair-dot" />ON AIR · Pe ecran acum: <b>{SCREEN_NAMES[screenNow(concert)]}</b>
              <a href={`${base}/screen/${cid}`} target="_blank" rel="noreferrer">Ecran complet ↗</a></div>
            <div className="onair-f"><iframe src={`${base}/screen/${cid}?preview=1`} title="Ce vede publicul acum" /></div>
          </div>
          {/* Butoanele de scenă din machetă: fiecare face exact ce făcea butonul vechi echivalent */}
          <div className="scenes">
            {/* Cât votul e deschis, „Vot” ar pune statusul înapoi pe „live” și ar închide votul: îl blocăm (ecranul arată deja QR-ul) */}
            <button className={screenNow(concert) === 'qr' ? 'on' : ''} disabled={concert.status === 'vote'} title={concert.status === 'vote' ? 'Votul e deschis: QR-ul e deja pe ecran, lângă cursa de vot.' : ''}
              onClick={() => { if (concert.status !== 'vote') updateDoc(ref, flowPatch(2, concert)); }}>Vot</button>
            <button className={concert.showCities ? 'on' : ''} onClick={() => updateDoc(ref, { showCities: !concert.showCities })}>Hartă</button>
            <button className={screenNow(concert) === 'vote' ? 'on' : ''} onClick={() => setStatus('vote')}>Vot live</button>
            <button className={screenNow(concert) === 'win' ? 'on' : ''} onClick={() => setStatus('reveal')}>Dezvăluire</button>
            <button className={concert.lightShow?.on ? 'on' : ''} onClick={() => setLights(!concert.lightShow?.on)}>Lumini</button>
            <button className={`gata ${screenNow(concert) === 'fin' ? 'on' : ''}`} onClick={() => setStatus('ended')}>Gata</button>
          </div>
          {statusNote && <p className="flow-note">{statusNote}</p>}
          <p className="muted sm">Vot = codul QR · Hartă = „De unde ați venit?” (apasă din nou ca s-o ascunzi) · Vot live = deschide votul · Dezvăluire = bisul ales · Lumini = pornește / oprește luminile · Gata = finalul și suvenirurile.</p>
          <a className="link" href={`${base}/screen/${cid}?demo=1`} target="_blank" rel="noreferrer">Harta în modul demo (fani simulați, nu scrie nimic) ↗</a>
          <button className="ghost" disabled={busy === 'rebuild'} onClick={async () => {
            setBusy('rebuild');
            try { await rebuildCounters(cid); } catch (e) { console.error(e); alert('Recalcularea nu a mers. Verifică consola.'); }
            setBusy('');
          }}>{busy === 'rebuild' ? 'Recalculez…' : 'Recalculează harta și voturile din date'}</button>
                    <p className="muted sm">„De unde ați venit?” apare peste orice pas cât e pornit. Până se strâng orașe reale, arată un exemplu.</p>
        </div>
      )}
    </div>
  );
}

// Ecranul mare, în miniatură, în colțul panoului (se poate strânge)
function ScreenPreview({ cid, base }) {
  const [min, setMin] = useState(() => { try { return localStorage.getItem('bis-pv-min') !== '0'; } catch { return true; } });
  const [k, setK] = useState(0);
  const toggle = () => { const v = !min; setMin(v); try { localStorage.setItem('bis-pv-min', v ? '1' : '0'); } catch { /* fără stocare */ } };
  return (
    <div className={`pv ${min ? 'min' : ''}`}>
      <div className="pv-h">
        <span>Ecran mare · live</span>
        <span className="pv-b">
          {!min && <button onClick={() => setK(k + 1)} title="Reîncarcă">↻</button>}
          <a href={`${base}/screen/${cid}`} target="_blank" rel="noreferrer" title="Deschide">↗</a>
          <button onClick={toggle}>{min ? 'Arată' : 'Ascunde'}</button>
        </span>
      </div>
      {!min && <div className="pv-f"><iframe key={`${cid}-${k}`} src={`${base}/screen/${cid}?preview=1`} title="Previzualizare ecran mare" /></div>}
    </div>
  );
}

// Biletele: lista de emailuri ale cumpărătorilor (salvată doar ca amprentă SHA-256)
function Tickets({ cid, concert, ref_, tickets }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const claimed = tickets.filter((t) => t.claimedBy).length;

  async function addEmails(list) {
    const ok = [...new Set(list.map(normEmail).filter(isEmail))];
    if (!ok.length) { setMsg('Nu am găsit nicio adresă de email validă.'); return 0; }
    let batch = writeBatch(db); let n = 0;
    for (const m of ok) {
      batch.set(doc(db, 'concerts', cid, 'tickets', await emailHash(m)), { addedAt: serverTimestamp() }, { merge: true });
      n++; if (n % 450 === 0) { await batch.commit(); batch = writeBatch(db); }
    }
    await batch.commit();
    return ok.length;
  }

  async function importList() {
    setBusy('imp'); setMsg('');
    try {
      const n = await addEmails(text.split(/[\s,;]+/));
      if (n) { setMsg(`Am adăugat ${n} bilete.`); setText(''); }
    } catch (e) { console.error(e); setMsg('Importul nu a mers. Verifică consola.'); }
    setBusy('');
  }

  async function demo() {
    setBusy('demo'); setMsg('');
    try {
      const n = await addEmails(Array.from({ length: 50 }, (_, i) => `bilet${i + 1}@demo.bis`));
      setMsg(`Am adăugat ${n} bilete demo: bilet1@demo.bis … bilet50@demo.bis`);
    } catch (e) { console.error(e); setMsg('Nu am putut adăuga biletele demo.'); }
    setBusy('');
  }

  async function release() {
    if (!window.confirm('Eliberezi toate biletele folosite? Se pot folosi din nou pe alt telefon (util la teste).')) return;
    setBusy('rel');
    try {
      let batch = writeBatch(db); let n = 0;
      for (const t of tickets.filter((x) => x.claimedBy)) {
        batch.update(doc(db, 'concerts', cid, 'tickets', t.id), { claimedBy: null, claimedAt: null });
        n++; if (n % 450 === 0) { await batch.commit(); batch = writeBatch(db); }
      }
      await batch.commit();
      setMsg('Biletele au fost eliberate.');
    } catch (e) { console.error(e); setMsg('Nu am putut elibera biletele.'); }
    setBusy('');
  }

  return (
    <div className="panel big tickets">
      <div className="pt2">Verificarea biletelor</div>
      <div className="kpis">
        <div><span>Bilete încărcate</span><b>{fmt(tickets.length)}</b></div>
        <div><span>Intrate în aplicație</span><b>{fmt(claimed)}</b></div>
      </div>
      <button className={`btn sm2 ${concert.requireTicket ? 'sec' : ''}`} onClick={() => updateDoc(ref_, { requireTicket: !concert.requireTicket })}>
        {concert.requireTicket ? 'OPREȘTE VERIFICAREA BILETULUI' : 'PORNEȘTE VERIFICAREA BILETULUI'}
      </button>
      <p className="muted sm">
        {concert.requireTicket
          ? 'PORNITĂ: intră și votează doar cine are un email din lista de bilete. Un bilet = un telefon = un vot.'
          : 'OPRITĂ: oricine scanează codul poate intra (emailul se cere totuși, pentru progres și acord).'}
      </p>
      <div className="pt2 sm">Adaugă emailurile cumpărătorilor</div>
      <textarea className="tk-area" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="Lipește emailurile din exportul de la casa de bilete — unul pe rând sau separate prin virgulă" />
      <div className="row-btns">
        <button className="btn sm2" onClick={importList} disabled={!!busy || !text.trim()}>{busy === 'imp' ? 'Adăugăm…' : 'ADAUGĂ BILETELE'}</button>
        <button className="ghost" onClick={demo} disabled={!!busy}>{busy === 'demo' ? 'Adăugăm…' : 'Bilete demo (bilet1…50@demo.bis)'}</button>
        <button className="ghost danger" onClick={release} disabled={!!busy || !claimed}>{busy === 'rel' ? 'Eliberăm…' : 'Eliberează biletele folosite'}</button>
      </div>
      {msg && <p className="muted sm">{msg}</p>}
      <p className="muted sm">Emailurile din listă nu se salvează ca text: păstrăm doar o amprentă (SHA-256), suficientă ca să recunoaștem biletul.</p>
    </div>
  );
}
