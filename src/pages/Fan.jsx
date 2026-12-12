import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  addDoc, doc, getDoc, query, collection, runTransaction, serverTimestamp, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { GoogleAuthProvider, linkWithPopup, signInWithCredential } from 'firebase/auth';
import { auth, db, useDocData, useOnline, useQueryData, useUser } from '../firebase';
import { themeOf, distanceKm, emailHash, isEmail, normEmail, rankFor, themeVars } from '../data';
import { COUNTRIES, placeKey, placesIn } from '../places';
import { plusOne, plusVote, randomShardRef, tallyRows, useShardOnce } from '../origins';
import { checkMessage } from '../moderation';
import { award, joinExtra, msgExtra, useProfile, voteExtra, winExtra } from '../profile';
import { Beams, Check, LightShow, Live, Logo, Spotlight } from '../ui';
import { canvasToBlob, drawSouvenir } from '../souvenir';
import { GiveawayPhone, gwActive } from '../Giveaway';

// Un singur QR pe seară: /s/:nightId urmărește artistul curent din nights/{id} (un document mic)
// și arată pagina lui, cu tema lui. Fanul intră o singură dată; la artistul următor intră singur.
export function NightFan() {
  const { nightId } = useParams();
  const { data: night, loading } = useDocData(`nights/${nightId}`);
  if (loading) return <Loading />;
  if (!night) return <Shell><div className="pad center-col"><h2 className="anton h2">SEARA NU EXISTĂ</h2><p className="ptxt">Verifică codul QR scanat sau întreabă echipa de la intrare.</p></div></Shell>;
  if (!night.current) {
    return <Shell><div className="pad center-col"><h2 className="anton h2">{(night.name || 'BIS!').toUpperCase()}</h2><p className="ptxt">Seara începe curând. Ține pagina deschisă: primul artist apare aici singur.</p><Program night={night} /></div></Shell>;
  }
  return <Fan key={night.current} concertId={night.current} night={night} />;
}

// Programul serii, jos pe telefon (vine din același document al serii, fără citiri în plus)
function Program({ night, current }) {
  if (!night?.lineup?.length) return null;
  return (
    <div className="nprog">
      <div className="nprog-t">ÎN SEARA ASTA</div>
      {night.lineup.map((a) => (
        <div key={a.cid} className={`nprog-r ${a.cid === current ? 'on' : ''}`}><span>{a.time}</span><b>{a.name}</b>{a.cid === current && <em>ACUM</em>}</div>
      ))}
    </div>
  );
}

const passKey = (nightId) => `bis-pass-${nightId}`;
function readPass(nightId) { try { return nightId ? JSON.parse(localStorage.getItem(passKey(nightId)) || 'null') : null; } catch { return null; } }
function savePass(nightId, pass) { try { if (nightId) localStorage.setItem(passKey(nightId), JSON.stringify(pass)); } catch { /* fără stocare */ } }

export default function Fan({ concertId: fromNight, night: nightProp }) {
  const { concertId: fromRoute } = useParams();
  const concertId = fromNight || fromRoute;
  const user = useUser({ anonymous: true });
  const uid = user?.uid;
  const { data: concert, loading } = useDocData(`concerts/${concertId}`);
  const { data: nightDoc } = useDocData(!nightProp && concert?.night ? `nights/${concert.night}` : null);
  const night = nightProp || nightDoc;
  const { data: fan, loading: fanLoading } = useDocData(uid ? `concerts/${concertId}/fans/${uid}` : null);
  const online = useOnline();

  if (loading || user === undefined || (uid && fanLoading)) return <Loading />;
  if (!concert) return <Shell><div className="pad center-col"><h2 className="anton h2">CONCERTUL NU EXISTĂ</h2><p className="ptxt">Verifică codul QR scanat sau întreabă echipa de la intrare.</p></div></Shell>;

  const t = themeOf(concert);
  return (
    <div className="fan" style={themeVars(concert)}>
      {fan && gwActive(concert)
        ? <GiveawayPhone concert={concert} fan={fan} uid={uid} />
        : concert.lightShow?.on && <LightShow ls={concert.lightShow} color={concert.lightShow.color || t.acc} label="Ridică telefonul sus" />}
      {!online && <div className="offline">Semnalul e slab. Ce trimiți se salvează și pleacă singur când revine conexiunea.</div>}
      {!fan ? <Join concert={concert} uid={uid} user={user} night={night} /> : <Inside concert={concert} fan={fan} uid={uid} night={night} />}
    </div>
  );
}

// Intrarea propriu-zisă (folosită de formular și de intrarea automată la artistul următor)
async function joinConcert({ concert, uid, nick, country, city, mail, marketing, rank }) {
  const needTicket = !!concert.requireTicket;
  const hash = mail ? await emailHash(mail) : '';
  await runTransaction(db, async (tx) => {
    const cRef = doc(db, 'concerts', concert.id, 'meta', 'counter');
    const fRef = doc(db, 'concerts', concert.id, 'fans', uid);
    const tRef = doc(db, 'concerts', concert.id, 'tickets', hash);
    const eRef = doc(db, 'concerts', concert.id, 'emails', uid);
    const c = await tx.get(cRef);
    const f = await tx.get(fRef);
    const tk = needTicket ? await tx.get(tRef) : null;
    if (f.exists()) return;
    // Reintrare: același bilet de pe alt telefon / după ce ai ieșit → îți păstrezi numărul de fan
    let again = null;
    if (needTicket) {
      if (!tk.exists()) throw new Error('NO_TICKET');
      const t = tk.data();
      if (concert.requireCheckin && !t.checkedIn) throw new Error('NO_CHECKIN');
      if (t.claimedBy && t.claimedBy !== uid && t.fanNumber) again = t.fanNumber;
    }
    const n = again || (c.exists() ? c.data().nextFanNumber : 1);
    const place = city ? placeKey(country, city) : '';
    if (!again) tx.set(cRef, { nextFanNumber: n + 1 });
    if (needTicket) tx.update(tRef, { claimedBy: uid, claimedAt: serverTimestamp(), fanNumber: n });
    // Emailul e opțional fără verificarea biletelor: fără email nu scriem documentul privat
    if (mail) tx.set(eRef, { email: mail, ticket: hash, marketing, consent: marketing, at: serverTimestamp() });
    tx.set(fRef, { nickname: nick, city: city || '', country, place, fanNumber: n, joinedAt: serverTimestamp(), shared: false, simulated: false, verified: needTicket, rank: rank || 'Enjoyer' });
    // +1 pe harta „De unde ești?” (ecranul mare citește doar aceste contoare)
    if (place && !again) tx.set(randomShardRef(concert.id, 'origins'), plusOne(place), { merge: true });
  });
  if (mail) setDoc(doc(db, 'profiles', uid), { email: mail }, { merge: true }).catch(() => {});
  award(uid, `${concert.id}:join`, 'join', joinExtra(concert, distanceKm(city, concert.city)));
}

function joinError(e) {
  if (e.message === 'NO_TICKET') return 'Nu găsim un bilet pe acest email. Verifică adresa de pe bilet sau treci pe la standul BIS! de la intrare.';
  if (e.message === 'NO_CHECKIN') return 'Biletul tău nu a fost scanat încă la intrare. Intră în sală pe la poartă, apoi încearcă din nou.';
  return 'Nu am reușit să te intrăm în concert. Mai încearcă o dată.';
}

// Email verificat cu Google: contul Google se leagă de sesiunea anonimă (același uid). Dacă e deja
// legat (alt telefon / altă sesiune), intrăm direct în contul acela, ca să nu se dubleze nimic.
async function verifyWithGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const r = await linkWithPopup(auth.currentUser, provider);
    return r.user.email;
  } catch (e) {
    if (e.code === 'auth/credential-already-in-use' || e.code === 'auth/email-already-in-use') {
      const cred = GoogleAuthProvider.credentialFromError(e);
      if (cred) { const r = await signInWithCredential(auth, cred); return r.user.email; }
    }
    if (e.code === 'auth/provider-already-linked') return auth.currentUser.email;
    throw e;
  }
}

function Loading() {
  return <div className="fan loading-screen"><Beams /><Logo size={64} /><div className="ldbar"><i /></div><p className="ptxt">Intrăm în sală…</p></div>;
}

function Shell({ children }) {
  return <div className="fan"><div className="tb"><Logo size={22} /></div>{children}</div>;
}

// Insigna de sus urmează statusul: LIVE doar cât concertul chiar e în desfășurare
function StatusBadge({ status }) {
  if (status === 'live' || status === 'vote' || status === 'reveal') return <Live />;
  return <span className="live off">{status === 'ended' ? 'S-A ÎNCHEIAT' : 'ÎN CURÂND'}</span>;
}
// Textul de pe ecranul de intrare, după statusul concertului
function joinLine(status) {
  if (status === 'vote') return 'Ești în sală? Intră și alege bisul.';
  if (status === 'reveal') return 'Bisul a fost ales. Intră ca să-ți iei cardul-suvenir la final.';
  if (status === 'ended') return 'Concertul s-a încheiat. Intră și ia-ți cardul-suvenir.';
  return 'Ești în sală? Intră în concert. Votul pentru bis se deschide spre final.';
}

function TopBar({ fan, status }) {
  return (
    <div className="tb">
      <Logo size={22} />
      {fan ? <span className="fanbadge">FANUL #{fan.fanNumber}</span> : <StatusBadge status={status} />}
    </div>
  );
}

export function RankBadge({ rank, small }) {
  return <span className={`rbadge ${small ? 'sm' : ''}`} style={{ background: rank.color }}>{rank.name.toUpperCase()}</span>;
}

function ProfileCard({ profile }) {
  const r = rankFor(profile?.points || 0);
  return (
    <div className="rkcard">
      <div className="rk-top"><RankBadge rank={r} /><span className="rk-line">{r.line}</span></div>
      <div className="rk-pts"><b className="anton">{(profile?.points || 0).toLocaleString('ro-RO')}</b> puncte</div>
      <div className="rkbar"><i style={{ width: `${r.pct}%` }} /></div>
      {r.next ? <div className="rknext">Încă <b>{r.toNext.toLocaleString('ro-RO')}</b> puncte până la <RankBadge rank={r.next} small /></div> : <div className="rknext">Ai ajuns în vârf. Faci parte din sală.</div>}
      <div className="stats3">
        <div><b className="anton">{profile?.concerts?.length || 0}</b><span>concerte</span></div>
        <div><b className="anton">{profile?.correctVotes || 0}/{profile?.votesCount || 0}</b><span>bisuri ghicite</span></div>
        <div><b className="anton">{(profile?.km || 0).toLocaleString('ro-RO')}</b><span>km</span></div>
      </div>
      <Link className="link" to="/wrap">Vezi wrap-ul tău</Link>
    </div>
  );
}

function Join({ concert, uid, user, night }) {
  const pass = readPass(night?.id);
  const profile = useProfile(uid);
  const [nickname, setNickname] = useState(pass?.nick || '');
  const [country, setCountry] = useState(pass?.country || 'RO');
  const [city, setCity] = useState(pass?.city || '');
  const googleMail = user && !user.isAnonymous && user.email ? normEmail(user.email) : '';
  const [email, setEmail] = useState(pass?.mail || googleMail);
  const [marketing, setMarketing] = useState(!!pass?.marketing);
  const [auto, setAuto] = useState(!!pass);
  const cityList = useMemo(() => placesIn(country), [country]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const nickRef = useRef(null), cityRef = useRef(null), mailRef = useRef(null), btnRef = useRef(null);
  const needGoogle = !!concert.requireGoogle;
  const needTicket = !!concert.requireTicket;
  // Emailul e obligatoriu doar cu verificarea biletelor (sau cu emailul verificat prin Google)
  const mailRequired = needTicket || needGoogle;
  const mailOk = mailRequired
    ? isEmail(email) && (!needGoogle || (googleMail && normEmail(email) === googleMail))
    : !email.trim() || isEmail(email);
  const target = !nickname.trim() ? nickRef : !city ? cityRef : (mailRequired && !mailOk) ? mailRef : btnRef;
  useEffect(() => { if (googleMail) setEmail(googleMail); }, [googleMail]);

  async function doJoin(nick, mail) {
    setBusy(true); setErr('');
    try {
      await joinConcert({ concert, uid, nick, country, city, mail, marketing, rank: rankFor(profile?.points || 0).name });
      savePass(night?.id, { nick, country, city, mail, marketing });
    } catch (e2) {
      console.error(e2);
      setErr(joinError(e2));
      setAuto(false);
    }
    setBusy(false);
  }

  // Seara: ai intrat deja la un artist → la următorul intri singur, cu aceleași date și același bilet
  useEffect(() => {
    if (!auto || !uid || !pass) return;
    doJoin(pass.nick, pass.mail);
  }, [auto, uid]); // eslint-disable-line react-hooks/exhaustive-deps

  async function google() {
    setErr('');
    try { const m = await verifyWithGoogle(); if (m) setEmail(normEmail(m)); } catch (e2) {
      console.error(e2);
      setErr(e2.code === 'auth/popup-blocked' || e2.code === 'auth/popup-closed-by-user'
        ? 'Fereastra Google s-a închis. Apasă din nou pe „Continuă cu Google”.'
        : 'Nu am putut verifica emailul cu Google. Mai încearcă o dată.');
    }
  }

  async function join(e) {
    e.preventDefault();
    const nick = nickname.trim().slice(0, 24);
    if (!nick) { setErr('Scrie o poreclă ca să intri.'); return; }
    if (needGoogle && !googleMail) { setErr('Verifică emailul cu Google: apasă „Continuă cu Google”.'); return; }
    if (!mailOk) { setErr(needTicket ? 'Scrie emailul cu care ai cumpărat biletul.' : 'Adresa de email nu pare corectă. Poți și să lași câmpul gol.'); return; }
    if (!uid) { setErr('Ne conectăm… mai încearcă o dată în câteva secunde.'); return; }
    await doJoin(nick, email.trim() ? normEmail(email) : '');
  }

  if (auto) {
    return (
      <div className="fan loading-screen"><Beams /><Logo size={64} /><div className="ldbar"><i /></div>
        <p className="ptxt">Urmează {concert.artist}. Te ducem în sală…</p></div>
    );
  }

  return (
    <>
      <Spotlight target={target} watch={`${!!nickname.trim()}-${!!city}-${mailOk}`} />
      <TopBar status={concert.status} />
      <div className="hero"><Beams /><Crowd /></div>
      <form className="pad join" onSubmit={join}>
        <div className="eyebrow">{night?.name ? `${night.name} · ` : ''}{night?.name?.includes(concert.venue) ? '' : `${concert.venue} · `}{concert.city} · {concert.date}</div>
        <h1 className="anton h1">{concert.artist.toUpperCase()}</h1>
        <p className="ptxt">{joinLine(concert.status)}</p>
        <label className="field"><span>Porecla ta</span>
          <input ref={nickRef} value={nickname} maxLength={24} onChange={(e) => setNickname(e.target.value)} placeholder="ex. Andreea_23" autoComplete="nickname" />
        </label>
        <label className="field"><span>Țara ta</span>
          <select value={country} onChange={(e) => { setCountry(e.target.value); setCity(''); }}>
            {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
        </label>
        <label className="field"><span>Orașul tău</span>
          <select ref={cityRef} value={city} onChange={(e) => setCity(e.target.value)}>
            <option value="">Alege orașul…</option>
            {cityList.map((c) => <option key={c.key} value={c.name}>{c.name}</option>)}
          </select>
        </label>
        {needGoogle || googleMail ? (
          <div className="field" ref={mailRef}><span>Emailul de pe bilet</span>
            {googleMail
              ? <div className="gmail"><Check size={16} /> {googleMail}</div>
              : <button type="button" className="btn sec gbtn" onClick={google}>CONTINUĂ CU GOOGLE</button>}
          </div>
        ) : (
          <label className="field"><span>{needTicket ? 'Emailul de pe bilet' : 'Emailul tău (opțional)'}</span>
            <input ref={mailRef} type="email" inputMode="email" autoComplete="email" autoCapitalize="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@exemplu.ro" />
          </label>
        )}
        <p className="mailnote">
          {needTicket ? 'Verificăm că ai bilet, ca să votezi doar publicul din sală. ' : ''}
          {mailRequired ? 'Tot pe email îți păstrăm punctele și rangul de la un concert la altul. ' : 'Dacă lași emailul, îți păstrăm punctele și rangul de la un concert la altul. '}
          Nu apare nicăieri public.
        </p>
        {(mailRequired || email.trim()) && (
          <label className="optin join-optin">
            <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} />
            <span>Vreau să primesc pe email noutăți și presale-uri {concert.artist}. Opțional, poți renunța oricând.</span>
          </label>
        )}
        {err && <p className="err">{err}</p>}
        <button ref={btnRef} className="btn" disabled={busy}>{busy ? (needTicket ? 'VERIFICĂM BILETUL…' : 'INTRĂM…') : 'INTRĂ ÎN CONCERT'}</button>
        <p className="tiny">Fără parolă. Fără aplicație de instalat.</p>
      </form>
    </>
  );
}

function Crowd() {
  // Siluete simple de public, în CSS
  const heads = Array.from({ length: 14 }, (_, i) => i);
  return <div className="crowd">{heads.map((i) => <span key={i} style={{ left: `${i * 7.6 - 3}%` }} />)}</div>;
}

function Inside({ concert, fan, uid, night }) {
  const { status } = concert;
  const profile = useProfile(uid);
  const { data: myVote } = useDocData(`concerts/${concert.id}/votes/${uid}`);
  useEffect(() => {
    if ((status === 'reveal' || status === 'ended') && concert.winner && myVote?.song === concert.winner) {
      award(uid, `${concert.id}:win`, 'win', winExtra());
    }
  }, [status, concert.winner, myVote?.song, uid, concert.id]);
  return (
    <>
      <TopBar fan={fan} />
      <div className="pad">
        {night && <div className="nowart"><span>ACUM PE SCENĂ</span><b className="anton">{concert.artist.toUpperCase()}</b>{concert.genre && <em>{concert.genre}</em>}</div>}
        {(status === 'pre' || status === 'live') && (
          <div className="stc">
            <h2 className="anton h2">VOTUL PENTRU BIS SE DESCHIDE SPRE FINAL</h2>
            <p className="ptxt">Ține pagina deschisă. Te anunțăm aici când începe. Până atunci, uite piesele dintre care alegi.</p>
            <Options concert={concert} disabled />
          </div>
        )}
        {status === 'vote' && <Vote concert={concert} uid={uid} profile={profile} />}
        {status === 'reveal' && (
          <div className="stc center">
            <div className="rv-k">BISUL ALES DE PUBLIC ESTE</div>
            <h2 className="anton reveal-t">{(concert.winner || '…').toUpperCase()}</h2>
            <p className="ptxt">Uită-te la scenă. Suvenirul tău apare aici la final.</p>
          </div>
        )}
        {status === 'ended' && <Souvenir concert={concert} fan={fan} uid={uid} night={night} mySong={myVote?.song} profile={profile} />}
        {status !== 'ended' && <Message concert={concert} fan={fan} uid={uid} profile={profile} />}
        <ProfileCard profile={profile} />
        <Program night={night} current={concert.id} />
      </div>
    </>
  );
}

function Options({ concert, selected, onSelect, disabled }) {
  return (
    <div className="opts">
      {concert.bisCandidates.map((s, i) => (
        <button type="button" key={s} disabled={disabled} className={`opt ${selected === s ? 'sel' : ''}`} onClick={() => onSelect?.(s)}>
          <span className="ono">{i + 1}</span>{s}<span className={`orad ${selected === s ? 'on' : ''}`} />
        </button>
      ))}
    </div>
  );
}

function Vote({ concert, uid, profile }) {
  const rank = rankFor(profile?.points || 0);
  // Votul ponderat (dacă e pornit din panou): de la SoundCloud Regular (1.000 de puncte) votul contează dublu
  const w = concert.weighted && (profile?.points || 0) >= 1000 ? 2 : 1;
  const { data: myVote, loading } = useDocData(`concerts/${concert.id}/votes/${uid}`);
  // După vot, telefonul citește doar cele 10 contoare, nu toate voturile (merge la orice număr de fani)
  const { counts } = useShardOnce(myVote ? concert.id : null, 'tally', concert.status);
  const [sel, setSel] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const { weighted } = useShardOnce(myVote ? concert.id : null, 'tally', `${concert.status}-w`);
  const tally = useMemo(() => tallyRows(counts, concert.bisCandidates, concert.weighted ? weighted : null), [counts, weighted, concert.bisCandidates, concert.weighted]);
  const optsRef = useRef(null), voteBtnRef = useRef(null);

  async function send() {
    if (!sel) { setErr('Alege o piesă mai întâi.'); return; }
    setBusy(true); setErr('');
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'concerts', concert.id, 'votes', uid), { song: sel, at: serverTimestamp(), simulated: false, w, rank: rank.name });
      batch.set(randomShardRef(concert.id, 'tally'), plusVote(sel, w), { merge: true });
      if (concert.requireTicket) {
        // un bilet = un vot, chiar dacă intri de pe mai multe telefoane
        const me = await getDoc(doc(db, 'concerts', concert.id, 'emails', uid));
        const h = me.exists() && me.data().ticket;
        if (h) {
          const tk = await getDoc(doc(db, 'concerts', concert.id, 'tickets', h));
          if (tk.exists() && tk.data().voted) throw new Error('VOTED');
          batch.update(doc(db, 'concerts', concert.id, 'tickets', h), { voted: true });
        }
      }
      await batch.commit();
      award(uid, `${concert.id}:vote`, 'vote', voteExtra());
    } catch (e) {
      console.error(e);
      setErr(e.message === 'VOTED' ? 'Cu biletul acesta s-a votat deja (de pe alt telefon). Un bilet = un vot.' : 'Votul nu a intrat. Poate s-a închis votul sau ai votat deja.');
    }
    setBusy(false);
  }

  if (loading) return null;
  if (myVote) {
    return (
      <div className="stc">
        <div className="okbar"><Check /> Votul tău a intrat: {myVote.song}. Ține-te bine.</div>
        <div className="opts">
          {tally.rows.map((r, i) => (
            <div key={r.song} className={`opt voted ${i ? 'dim' : ''}`}>
              <i style={{ width: `${r.pct}%` }} /><span className="ono">{concert.bisCandidates.indexOf(r.song) + 1}</span>{r.song}<span className="opct">{r.pct}%</span>
            </div>
          ))}
        </div>
        <p className="tiny">Un singur vot de pe fiecare telefon. Rezultatul apare pe ecranul mare.</p>
      </div>
    );
  }
  return (
    <div className="stc">
      <Spotlight target={sel ? voteBtnRef : optsRef} watch={sel || 'none'} />
      <h1 className="anton h1">CE PIESĂ<br />CÂNTĂ LA BIS?</h1>
      <div ref={optsRef}><Options concert={concert} selected={sel} onSelect={setSel} /></div>
      {err && <p className="err">{err}</p>}
      <button ref={voteBtnRef} className="btn" onClick={send} disabled={busy}>{busy ? 'TRIMITEM…' : 'VOTEAZĂ'}</button>
      <p className="tiny">Un singur vot de pe fiecare telefon.{w > 1 ? ` Ești ${rank.name}: votul tău contează dublu.` : ''}</p>
    </div>
  );
}

function Message({ concert, fan, uid, profile }) {
  const mine = useQueryData(`mine-${concert.id}-${uid}`, () => query(collection(db, 'concerts', concert.id, 'messages'), where('uid', '==', uid)));
  const last = [...mine].sort((a, b) => (b.at?.seconds || 0) - (a.at?.seconds || 0))[0];
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    mine.filter((m) => m.status === 'approved').forEach((m) => award(uid, `${concert.id}:msg:${m.id}`, 'message', msgExtra()));
  }, [mine, uid, concert.id]);

  const open = concert.status === 'vote' || concert.status === 'reveal';
  async function send() {
    const t = text.trim().slice(0, 120);
    if (!t || !open) return;
    setBusy(true); setErr('');
    // Filtrul automat: ce e vulgar sau reclamă nu ajunge la echipă și nici pe ecran
    const chk = checkMessage(t);
    const status = chk.blocked ? 'filtered' : (concert.modMode === 'auto' ? 'approved' : 'pending');
    try {
      await addDoc(collection(db, 'concerts', concert.id, 'messages'), { uid, nickname: fan.nickname, rank: rankFor(profile?.points || 0).name, text: t, status, at: serverTimestamp(), ...(chk.blocked ? { reason: chk.reason } : {}) });
      setText('');
    } catch (e) { console.error(e); setErr('Mesajul nu a plecat. Mai încearcă o dată.'); }
    setBusy(false);
  }

  return (
    <div className="msgbox">
      <h3 className="anton h3">SCRIE PE ECRANUL MARE</h3>
      <div className="ta">
        <textarea value={text} maxLength={120} disabled={!open} onChange={(e) => setText(e.target.value)} placeholder={open ? 'Un salut pentru artist și pentru sală…' : 'Mesajele se deschid odată cu votul.'} />
        <span className="cnt">{text.length}/120</span>
      </div>
      {err && <p className="err">{err}</p>}
      <button className="btn sec" onClick={send} disabled={busy || !text.trim() || !open}>{open ? 'TRIMITE' : 'SE DESCHIDE LA VOT'}</button>
      {last && (
        <div className={`msg ${last.status === 'rejected' ? 'rej' : ''}`}>
          <b>Mesajul tău</b>{last.text}
          {last.status === 'pending' && <span className="mst pend">E LA ECHIPĂ. APARE ÎN CÂTEVA SECUNDE.</span>}
          {last.status === 'approved' && <span className="mst ok"><Check size={12} /> PE ECRAN</span>}
          {last.status === 'rejected' && <span className="mst no">NU A FOST AFIȘAT. ECHIPA AFIȘEAZĂ DOAR MESAJE RESPECTUOASE. POȚI TRIMITE ALTUL.</span>}
          {last.status === 'filtered' && <span className="mst no">FILTRUL L-A OPRIT: FĂRĂ CUVINTE URÂTE SAU LINKURI. POȚI TRIMITE ALTUL.</span>}
        </div>
      )}
    </div>
  );
}

function Souvenir({ concert, fan, uid, night, mySong, profile }) {
  // Grafica specială a artistului (o imagine comprimată): o citire, doar aici
  const { data: card, loading: cardLoading } = useDocData(concert.cardImage ? `concerts/${concert.id}/meta/card` : null);
  const [url, setUrl] = useState(null);
  const [blob, setBlob] = useState(null);
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [saved, setSaved] = useState(false);
  const { data: myMail } = useDocData(`concerts/${concert.id}/emails/${uid}`);
  const [err, setErr] = useState('');

  const rankName = rankFor(profile?.points || 0).name;
  const waitCard = concert.cardImage && cardLoading;
  useEffect(() => {
    if (waitCard) return undefined;
    let u;
    drawSouvenir({ concert, fan, winner: concert.winner, night, song: mySong, rank: rankName, image: card?.data }).then(canvasToBlob).then((b) => {
      setBlob(b); u = URL.createObjectURL(b); setUrl(u);
    });
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [concert, fan, night, mySong, rankName, card?.data, waitCard]);

  async function share() {
    if (!blob) return;
    const file = new File([blob], `BIS-${concert.artist}-fanul-${fan.fanNumber}.png`, { type: 'image/png' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Am fost acolo.', text: [night?.instagram || concert.instagram, night?.hashtag || concert.hashtag].map((x) => String(x || '').trim()).filter(Boolean).join(' ') || undefined });
      } else {
        download();
      }
      updateDoc(doc(db, 'concerts', concert.id, 'fans', uid), { shared: true }).catch(() => {});
      award(uid, `${concert.id}:share`, 'share');
    } catch (e) { /* fanul a anulat */ }
  }
  function download() {
    const a = document.createElement('a'); a.href = url; a.download = `BIS-fanul-${fan.fanNumber}.png`; a.click();
  }
  async function saveEmail(e) {
    e.preventDefault(); setErr('');
    if (!consent) { setErr('Bifează acordul ca să te anunțăm.'); return; }
    const mail = myMail?.email || normEmail(email);
    if (!isEmail(mail)) { setErr('Adresa de email nu pare corectă.'); return; }
    try {
      await setDoc(doc(db, 'concerts', concert.id, 'emails', uid), { email: mail, marketing: true, consent: true, at: serverTimestamp() }, { merge: true });
      setSaved(true);
    } catch (e2) { console.error(e2); setErr('Nu am putut salva emailul. Mai încearcă o dată.'); }
  }

  return (
    <div className="stc">
      <h2 className="anton h2">AI FOST ACOLO. UITE DOVADA.</h2>
      <div className="svprev">{url ? <img src={url} alt="Cardul tău de suvenir" /> : <div className="ldbar"><i /></div>}</div>
      <button className="btn" onClick={share} disabled={!blob}>DISTRIBUIE PE STORY</button>
      <button className="link" onClick={download} disabled={!url}>sau descarcă imaginea</button>
      {saved || myMail?.marketing ? (
        <div className="okbar"><Check /> Gata. Afli primul de presale-uri.</div>
      ) : (
        <form className="optin-form" onSubmit={saveEmail}>
          <label className="optin"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>Vreau să aflu primul de presale-urile {concert.artist}. Poți renunța oricând.</span></label>
          {myMail?.email
            ? <button className="btn sm">DA, ANUNȚĂ-MĂ</button>
            : <div className="row"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@exemplu.ro" /><button className="btn sm">OK</button></div>}
          {err && <p className="err">{err}</p>}
        </form>
      )}
    </div>
  );
}
