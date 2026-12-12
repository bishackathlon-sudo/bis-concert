import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { collection, limit, orderBy, query, where } from 'firebase/firestore';
import { QRCodeSVG } from 'qrcode.react';
import { db, useDocData, useQueryData } from '../firebase';
import { themeOf, themeVars } from '../data';
import { tallyRows, useTally } from '../origins';
import { GiveawayScreen, gwActive } from '../Giveaway';
import { Beams, Logo, lightCfg, pulseDelay, useLightFrame } from '../ui';
import { ArtistSlide, BisTower, MapIntro, Particles, QrScene, Race, Reveal, Thanks, fill, useAfter } from '../screen/Zbor';

// Textele scenelor de pe ecranul mare („Zbor prin litere”), într-un singur loc.
// {artist}, {i}, {p} și {n} se completează singure.
export const TXT = {
  walls: ['VOT', '{artist}', 'BIS!'],
  ask: 'VREI BIS?',
  askSub: 'Scanează codul. Tu alegi bisul în seara asta.',
  qrTop: 'Scanează și alege bis-ul',
  qrName: '{artist} · alege bis-ul',
  qrSub: 'Deschide camera telefonului',
  hudOpen: 'Intră în concert',
  raceHud: 'Vot live · {artist}',
  raceTitle: 'Întrecerea pentru bis',
  raceTotal: 'Voturi',
  raceQr: 'Scanează și votează',
  piesa: 'Piesa {i}',
  lead: 'În frunte',
  revK: 'Bis-ul este',
  revP: 'cu {p}% din {n}',
  lights: ['RIDICĂ', 'TELEFONUL'],
  artTop: 'Acum pe scenă',
  bisK: 'Bis-ul ales de voi',
  bisHud: 'Bis · {artist}',
  thxFaces: ['MULȚUMIM,', '{city}!', 'PENTRU SEARA ASTA', '{artist}'],
  thxSub: 'Ne vedem la următorul concert',
  thxMs: 14000, // după atât, ecranul de mulțumire se stinge în negru (Gata)
};
const wallWords = (concert) => TXT.walls.map((w) => fill(w, { artist: concert.artist.toUpperCase() }));

// Harta „De unde ești?” (și datele ei geografice) se încarcă doar când e pornită din admin
const FanMap = lazy(() => import('../screen/FanMap'));

// Ecranul serii: /screen/seara/:nightId arată mereu artistul curent (un singur link pe proiector)
export function NightScreen() {
  const { nightId } = useParams();
  const { data: night, loading } = useDocData(`nights/${nightId}`, { poll: 60000 });
  if (loading) return <div className="screen" />;
  if (!night) return <div className="screen center-col"><Logo size={120} /><p className="big-muted">Seara nu există.</p></div>;
  if (!night.current) {
    return (
      <div className="screen center-col view-in"><Beams /><Logo size={160} />
        <p className="anton sc-big" style={{ marginTop: '2vw' }}>{(night.name || '').toUpperCase()}</p>
        <div className="sb-prog">{(night.lineup || []).map((a) => <span key={a.cid}><b>{a.time}</b> {a.name}</span>)}</div>
      </div>
    );
  }
  if (night.break) return <BreakScreen night={night} />;
  return <Screen key={night.current} concertId={night.current} night={night} />;
}

// Pauza dintre artiști: logo-ul mare BIS!, cine urmează și QR-ul serii (același link toată seara)
export function BreakScreen({ night }) {
  const lineup = night.lineup || [];
  const i = lineup.findIndex((a) => a.cid === night.current);
  const next = i >= 0 ? lineup[i + 1] : null;
  const fanUrl = `${window.location.origin}/s/${night.id}`;
  return (
    <div className="screen brk view-in" key="break">
      <Beams />
      <div className="brk-logo"><Logo size={1} /></div>
      {next ? (
        <div className="brk-next">
          <div className="brk-k">URMEAZĂ{next.time ? ` · ${next.time}` : ''}</div>
          <div className="anton brk-n">{next.name.toUpperCase()}</div>
        </div>
      ) : (
        <div className="brk-next"><div className="anton brk-n">MULȚUMIM! NE VEDEM DATA VIITOARE.</div></div>
      )}
      <div className="brk-qr"><div className="qrbox"><QRCodeSVG value={fanUrl} size={512} bgColor="#F6F2FA" fgColor="#0D0A14" /></div><span>Ești nou în sală? Scanează și intră.</span></div>
    </div>
  );
}

// Clipul video al setului se alege pe laptopul ecranului (fără Storage pe planul gratuit)
// și se păstrează local, în IndexedDB, ca să reziste la reîncărcarea paginii.
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('bis-screen', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('videos');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function idbGet(key) { const d = await idb(); return new Promise((res) => { const q = d.transaction('videos').objectStore('videos').get(key); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); }
async function idbPut(key, val) { const d = await idb(); return new Promise((res) => { const tx = d.transaction('videos', 'readwrite'); tx.objectStore('videos').put(val, key); tx.oncomplete = res; tx.onerror = res; }); }

function useLocalVideo(cid, enabled) {
  const [url, setUrl] = useState(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    let u = null;
    idbGet(cid).then((blob) => { if (blob) { u = URL.createObjectURL(blob); setUrl(u); } }).catch(() => {});
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [cid, enabled, n]);
  const pick = async (file) => { if (!file) return; await idbPut(cid, file); setN((x) => x + 1); };
  return [url, pick];
}

// Fundalul setului: animație din presetări (aurora / grid / reflectoare), poză sau clip video
function SetBackground({ concert, preview, local }) {
  const bg = concert.bg || { kind: 'beam' };
  // Simularea locală primește poza deja încărcată (concert.localImg), fără ascultător nou
  const { data: liveImg } = useDocData(bg.kind === 'image' && !local ? `concerts/${concert.id}/meta/bg` : null);
  const img = local ? concert.localImg : liveImg;
  const [localVideo, pick] = useLocalVideo(concert.id, bg.kind === 'video' && !bg.url && !preview);
  const fileRef = useRef(null);
  const video = bg.kind === 'video' ? (bg.url || localVideo) : null;
  return (
    <div className={`setbg k-${bg.kind}`} aria-hidden="true">
      {bg.kind === 'aurora' && <><i className="au a1" /><i className="au a2" /><i className="au a3" /></>}
      {bg.kind === 'grid' && <div className="ngrid"><div className="ngrid-in" /></div>}
      {(bg.kind === 'beam' || !bg.kind) && <Beams />}
      {bg.kind === 'image' && img?.data && <img src={img.data} alt="" />}
      {video && <video src={video} autoPlay muted loop playsInline />}
      {bg.kind === 'video' && !video && !preview && (
        <button className="pickvid" onClick={() => fileRef.current?.click()}>Alege clipul setului de pe acest laptop{bg.name ? ` (${bg.name})` : ''}</button>
      )}
      {bg.kind === 'video' && !video && preview && <Beams />}
      <input ref={fileRef} type="file" accept="video/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  );
}

export default function Screen({ concertId: fromNight, night }) {
  const { concertId: fromRoute } = useParams();
  const concertId = fromNight || fromRoute;
  const preview = new URLSearchParams(window.location.search).get('preview') === '1';
  const { data: concert, loading } = useDocData(`concerts/${concertId}`, { poll: 60000 });
  const { counts: voteCounts, weighted: voteWeighted } = useTally(concert ? concertId : null);
  // Numărul de fani vine din contorul de intrări (include și simularea de 10.000 de fani)
  const { data: counter } = useDocData(concert ? `concerts/${concertId}/meta/counter` : null);
  const approved = useQueryData(concert ? `appr-${concertId}` : null,
    () => query(collection(db, 'concerts', concertId, 'messages'), where('status', '==', 'approved'), orderBy('at', 'desc'), limit(12)));

  const sorted = useMemo(() => [...approved].sort((a, b) => (b.at?.seconds || 0) - (a.at?.seconds || 0)), [approved]);
  const msgs = sorted.slice(0, 4);
  const tally = useMemo(() => (concert ? tallyRows(voteCounts, concert.bisCandidates, concert.weighted ? voteWeighted : null) : { rows: [], total: 0 }), [voteCounts, voteWeighted, concert]);
  const demo = new URLSearchParams(window.location.search).get('demo') === '1';

  // Pauza dintre artiști apare și pe linkul ecranului unui artist (și în previzualizarea din panou)
  const { data: nightDoc } = useDocData(!night && concert?.night ? `nights/${concert.night}` : null);
  const nt = night || nightDoc;
  if (loading) return <div className="screen" />;
  if (!concert) return <div className="screen center-col"><Logo size={120} /><p className="big-muted">Concertul nu există.</p></div>;
  if (nt?.break && nt.current === concertId) return <BreakScreen night={nt} />;
  // Ecranul de final nu mai arată cifre, deci nu mai citim fanii care au distribuit cardul
  const fanCount = Math.max(0, (counter?.nextFanNumber || 1) - 1);
  // Ora artistului vine din programul serii, citit deja mai sus (fără citiri noi)
  const time = (nt?.lineup || []).find((a) => a.cid === concertId)?.time || null;
  return <ScreenView concert={concert} night={night} fanCount={fanCount} tally={tally} sorted={sorted} preview={preview} demo={demo} time={time} />;
}

// Lumina pe ecranul mare: aceleași culori și același ceas ca pe telefoane
// „RIDICĂ TELEFONUL” apare o singură dată, din particule; apoi tot ecranul pulsează în culoarea luminilor,
// pe același ceas ca telefoanele din sală (puls sau stroboscop, ca înainte)
function LightScreen({ concert }) {
  const [lsDelay] = useState(pulseDelay);
  const color = useAfter(4200);
  const f = useLightFrame(lightCfg(concert.lightShow, themeOf(concert).acc));
  return (
    <div className="screen zb zb-black" style={themeVars(concert)}>
      {color && <div className={`zb-glow ${f.strobe ? 'strobe' : ''}`} style={{ '--ls': f.color, animationDelay: lsDelay }} />}
      <Particles mode="in" lines={TXT.lights} from={concert.winner} acc={themeOf(concert).acc} glow />
    </div>
  );
}

// Doar desenul ecranului (fără citiri): îl folosesc și ecranul live, și simularea locală
export function ScreenView({ concert, night, fanCount, tally, sorted, sharedCount = 0, preview = false, demo = false, local = false, time = null }) {
  // Cu seara pornită, QR-ul duce la link-ul serii (unul singur toată noaptea)
  const fanUrl = night ? `${window.location.origin}/s/${night.id}` : `${window.location.origin}/c/${concert.id}`;
  // Scena de dinainte (doar pentru trecerile animate: hartă → vot live, lumini → bis)
  const scene = gwActive(concert) ? 'gw' : concert.lightShow?.on ? 'lights' : (concert.showCities || demo) ? 'map' : `${concert.screen || ''}-${concert.status}`;
  const last = useRef({ now: scene, prev: null });
  if (last.current.now !== scene) last.current = { now: scene, prev: last.current.now };
  const prev = last.current.prev;
  if (gwActive(concert)) return <GiveawayScreen concert={concert} />;
  if (concert.lightShow?.on) return <LightScreen concert={concert} />;

  if (concert.showCities || demo) {
    return (
      <MapIntro>
        <Suspense fallback={<div className="screen fm-loading" />}>
          <FanMap concert={concert} fanUrl={fanUrl} demo={demo || local} />
        </Suspense>
      </MapIntro>
    );
  }

  // Fundalul setului (pașii 1, 8, 9): înainte de vot = artistul curent în 3D; după dezvăluire = bis-ul.
  // În timpul votului, slide-ul „vot deschis, scanează” a fost scos: rămâne întrecerea.
  if (concert.screen === 'bg' && concert.status !== 'vote' && concert.status !== 'ended') {
    if (concert.status === 'reveal' || concert.winner) {
      return <div style={themeVars(concert)}><BisTower concert={concert} txt={TXT} afterLights={prev === 'lights'} /></div>;
    }
    const kind = concert.bg?.kind;
    const backdrop = kind === 'image' || kind === 'video' ? <SetBackground concert={concert} preview={preview} local={local} /> : null;
    return <div style={themeVars(concert)}><ArtistSlide concert={concert} time={time} txt={TXT} words={wallWords(concert)} backdrop={backdrop} /></div>;
  }

  if (concert.status === 'reveal') {
    return (
      <div style={themeVars(concert)}>
        <Reveal winner={concert.winner} row={tally.rows.find((r) => r.song === concert.winner)} total={tally.total} txt={TXT} />
      </div>
    );
  }

  // Final: prismul 3D de mulțumire, apoi negru
  if (concert.status === 'ended') {
    return <div style={themeVars(concert)}><Thanks concert={concert} txt={TXT} /></div>;
  }

  if (concert.status === 'vote') {
    return (
      <div style={themeVars(concert)}>
        <Race concert={concert} tally={tally} msgs={sorted} fanUrl={fanUrl} txt={TXT} words={wallWords(concert)} fromMap={prev === 'map'} />
      </div>
    );
  }

  // înainte / live: tunelul, „VREI BIS?”, apoi QR-ul mare
  return (
    <div style={themeVars(concert)}>
      <QrScene key={`qr-${concert.status}`} concert={concert} fanUrl={fanUrl} fanCount={fanCount} txt={TXT} words={wallWords(concert)} />
    </div>
  );
}
