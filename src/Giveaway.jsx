// Giveaway: toată sala ridică telefoanele, timerul pornește, telefoanele pulsează roșu-alb.
// La final, câștigătorii (1–3) pulsează roșu; restul rămân albe.
//
// Date: concerts/{id}.giveaway = { id, state: 'run' | 'done' | 'off', n, prize, endsAt, winners[], count }
//       concerts/{id}/giveaways/{gid}/entries/{uid} = { r, at, nick, fanNumber } (înscrierea, automată)
// Citiri: telefoanele ascultă deja documentul concertului (3 schimbări = 3 citiri pe telefon).
// Tragerea la sorți citește doar 1–3 înscrieri (r = număr aleator, căutăm cel mai apropiat de un alt aleator).
import { useEffect, useRef, useState } from 'react';
import {
  collection, doc, getCountFromServer, getDocs, limit, orderBy, query, runTransaction, serverTimestamp, setDoc, startAt, updateDoc,
} from 'firebase/firestore';
import { db } from './firebase';
import { fmt, pl } from './data';

const RED = '#FF3B5C';
const WHITE = '#F6F2FA';

export const gwActive = (c) => ['run', 'done'].includes(c?.giveaway?.state);

// Ceasul de ecran: se redesenează de câteva ori pe secundă cât timp merge timerul
function useNow(on, ms = 200) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!on) return undefined;
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [on, ms]);
  return now;
}
// Roșu și alb pe rând, câte o secundă (puls lent, fără flash rapid), la fel pe toate telefoanele
const redWhite = (now) => (Math.floor(now / 1000) % 2 === 0 ? RED : WHITE);
const secsLeft = (gw, now) => Math.max(0, Math.ceil((gw.endsAt - now) / 1000));

// ── Telefonul fanului ─────────────────────────────────────────────────────────────────────────
export function GiveawayPhone({ concert, fan, uid }) {
  const gw = concert.giveaway;
  const now = useNow(true, 250);
  const [entered, setEntered] = useState(() => { try { return sessionStorage.getItem(`bis-gw-${gw.id}`) === '1'; } catch { return false; } });
  const win = gw.state === 'done' && (gw.winners || []).some((w) => w.uid === uid);

  // Înscrierea e automată: oricine are pagina deschisă când pornește timerul e în joc
  useEffect(() => {
    if (gw.state !== 'run' || entered || !uid) return undefined;
    const t = setTimeout(() => {
      setDoc(doc(db, 'concerts', concert.id, 'giveaways', gw.id, 'entries', uid),
        { r: Math.random(), at: serverTimestamp(), nick: fan.nickname || 'Fan', fanNumber: fan.fanNumber || 0 })
        .catch(() => {}) // deja înscris sau timerul s-a oprit: nimic de arătat
        .finally(() => { setEntered(true); try { sessionStorage.setItem(`bis-gw-${gw.id}`, '1'); } catch { /* */ } });
    }, Math.random() * 1500); // împrăștiem scrierile pe 1,5 s
    return () => clearTimeout(t);
  }, [gw.state, gw.id, entered, uid]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ecranul rămâne aprins
  useEffect(() => {
    let lock;
    if ('wakeLock' in navigator) navigator.wakeLock.request('screen').then((l) => { lock = l; }).catch(() => {});
    return () => { if (lock) lock.release().catch(() => {}); };
  }, []);

  if (gw.state === 'run') {
    const left = secsLeft(gw, now);
    return (
      <div className="gw gw-run" style={{ backgroundColor: redWhite(now), '--gwn': redWhite(now) === RED ? WHITE : RED }}>
        <div className="gw-k">GIVEAWAY{gw.prize ? ` · ${gw.prize.toUpperCase()}` : ''}</div>
        <div className="anton gw-n">{left > 0 ? left : '…'}</div>
        <div className="gw-t">{left > 0 ? 'Ține telefonul sus!' : 'Alegem câștigătorii…'}</div>
      </div>
    );
  }

  if (win) {
    return (
      <div className="gw gw-win" style={{ '--gw': RED }}>
        <div className="anton gw-big">AI CÂȘTIGAT!</div>
        {gw.prize && <div className="gw-prize">{gw.prize}</div>}
        <div className="gw-t">Ține telefonul sus, echipa BIS! vine la tine.</div>
        <div className="gw-s">Fanul #{fmt(fan.fanNumber || 0)}</div>
      </div>
    );
  }
  return (
    <div className="gw gw-lose" style={{ backgroundColor: WHITE }}>
      <div className="gw-t dark">Nu de data asta. Ține lumina aprinsă pentru câștigători!</div>
    </div>
  );
}

// ── Ecranul mare ───────────────────────────────────────────────────────────────────────────────
export function GiveawayScreen({ concert }) {
  const gw = concert.giveaway;
  const now = useNow(gw.state === 'run', 250);
  if (gw.state === 'run') {
    const left = secsLeft(gw, now);
    const bg = redWhite(now);
    return (
      <div className="screen gw-sc" style={{ background: bg, color: bg === RED ? WHITE : '#0D0A14' }}>
        <div className="gw-sk">GIVEAWAY{gw.prize ? ` · ${gw.prize.toUpperCase()}` : ''}</div>
        <div className="anton gw-sn">{left > 0 ? left : '…'}</div>
        <div className="anton gw-st">{left > 0 ? 'RIDICAȚI TELEFOANELE!' : 'ALEGEM CÂȘTIGĂTORII…'}</div>
      </div>
    );
  }
  const winners = gw.winners || [];
  return (
    <div className="screen gw-sc gw-done">
      <div className="gw-sk">GIVEAWAY{gw.prize ? ` · ${gw.prize.toUpperCase()}` : ''}</div>
      <div className="anton gw-st">{winners.length === 1 ? 'CÂȘTIGĂTORUL' : winners.length ? 'CÂȘTIGĂTORII' : 'NICIUN PARTICIPANT'}</div>
      <div className="gw-ws">
        {winners.map((w) => (
          <div className="gw-w" key={w.uid}><span>#{fmt(w.fanNumber || 0)}</span><b className="anton">{(w.nick || 'Fan').toUpperCase()}</b></div>
        ))}
      </div>
      {gw.count > 0 && <div className="gw-sf">din {pl(gw.count, 'telefon ridicat', 'telefoane ridicate')} · căutați telefonul roșu din sală</div>}
    </div>
  );
}

// ── Panoul artistului ──────────────────────────────────────────────────────────────────────────
// Tragerea la sorți: pentru puțini participanți îi citim pe toți; pentru mulți, doar 1–3 documente
async function pickWinners(cid, gid, n) {
  const col = collection(db, 'concerts', cid, 'giveaways', gid, 'entries');
  const count = (await getCountFromServer(col)).data().count;
  const picked = new Map();
  const take = (d) => picked.set(d.id, { uid: d.id, nick: d.data().nick || 'Fan', fanNumber: d.data().fanNumber || 0 });
  if (count <= 40) {
    const all = (await getDocs(col)).docs;
    for (let i = all.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
    all.slice(0, n).forEach(take);
  } else {
    for (let tries = 0; picked.size < n && tries < n * 8; tries += 1) {
      let s = await getDocs(query(col, orderBy('r'), startAt(Math.random()), limit(1)));
      if (s.empty) s = await getDocs(query(col, orderBy('r'), limit(1)));
      s.forEach(take);
    }
  }
  return { winners: [...picked.values()].slice(0, n), count };
}

export function GiveawayPanel({ concert }) {
  const ref = doc(db, 'concerts', concert.id);
  const gw = concert.giveaway;
  const running = gw?.state === 'run';
  const now = useNow(running, 250);
  const [n, setN] = useState(1);
  const [secs, setSecs] = useState(15);
  const [prize, setPrize] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const drawing = useRef(false);

  async function start() {
    setMsg('');
    await updateDoc(ref, {
      giveaway: { id: Date.now().toString(36), state: 'run', n, prize: prize.trim().slice(0, 40), endsAt: Date.now() + secs * 1000, winners: [], count: 0 },
    }).catch(() => setMsg('Nu am putut porni giveaway-ul. Mai încearcă o dată.'));
  }
  async function draw() {
    if (drawing.current || !gw) return;
    drawing.current = true; setBusy(true);
    try {
      const res = await pickWinners(concert.id, gw.id, gw.n || 1);
      await runTransaction(db, async (tx) => {
        const cur = (await tx.get(ref)).data()?.giveaway;
        if (!cur || cur.id !== gw.id || cur.state !== 'run') return; // altcineva a tras deja
        tx.update(ref, { 'giveaway.state': 'done', 'giveaway.winners': res.winners, 'giveaway.count': res.count });
      });
    } catch (e) { console.error(e); setMsg('Tragerea nu a mers. Apasă din nou „Alege acum”.'); }
    drawing.current = false; setBusy(false);
  }
  // Când se termină timerul, panoul alege singur (cu 2 s de toleranță pentru telefoanele mai lente)
  useEffect(() => {
    if (running && now > gw.endsAt + 2000) draw();
  }, [running, now]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => updateDoc(ref, { 'giveaway.state': 'off' }).catch(() => {});

  return (
    <div className="panel gwp">
      <div className="pt2">Giveaway {running ? '· ÎN DESFĂȘURARE' : gw?.state === 'done' ? '· CÂȘTIGĂTORI ALEȘI' : ''}</div>
      {!gwActive(concert) && (
        <>
          <div className="gwp-row"><span>Câștigători</span>
            {[1, 2, 3].map((k) => <button key={k} className={n === k ? 'on' : ''} onClick={() => setN(k)}>{k}</button>)}
          </div>
          <div className="gwp-row"><span>Timer</span>
            {[10, 15, 20, 30].map((k) => <button key={k} className={secs === k ? 'on' : ''} onClick={() => setSecs(k)}>{k}s</button>)}
          </div>
          <input placeholder="Premiul (opțional), ex.: Tricou semnat" maxLength={40} value={prize} onChange={(e) => setPrize(e.target.value)} />
          <button className="lbig gwp-go" onClick={start}>PORNEȘTE GIVEAWAY</button>
          <p className="muted sm">Intră automat toți fanii care au pagina deschisă. Telefoanele pulsează roșu-alb; la final câștigătorii pulsează roșu, restul rămân albe.</p>
        </>
      )}
      {running && (
        <>
          <div className="anton gwp-n">{secsLeft(gw, now) || '…'}</div>
          <button className="btn sm2" onClick={draw} disabled={busy}>{busy ? 'Alegem…' : 'ALEGE ACUM'}</button>
        </>
      )}
      {gw?.state === 'done' && (
        <>
          <div className="gwp-ws">
            {(gw.winners || []).map((w) => <div key={w.uid}><b>{w.nick}</b> · fanul #{fmt(w.fanNumber || 0)}</div>)}
            {!(gw.winners || []).length && <div className="muted">Nu s-a înscris niciun telefon.</div>}
          </div>
          <p className="muted sm">{pl(gw.count || 0, 'participant', 'participanți')}.</p>
          <button className="btn sm2 sec" onClick={close}>ÎNCHIDE GIVEAWAY</button>
        </>
      )}
      {msg && <p className="err">{msg}</p>}
    </div>
  );
}
