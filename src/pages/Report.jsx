// Raportul de implicare a publicului, per seară și per artist, gata de printat (A4) sau salvat ca PDF.
// Citește doar contoare și numărători (getCountFromServer = o citire la 1.000 de documente),
// niciodată liste întregi: ~35 de citiri pe artist, doar când se deschide raportul.
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { collection, doc, getCountFromServer, getDoc, getDocs, query, where } from 'firebase/firestore';
import { ADMIN_EMAILS, db, useUser } from '../firebase';
import { RANKS, fmt, pl, sgpl, themeOf } from '../data';
import { PLACE_BY_KEY, findPlace } from '../places';
import { tallyRows } from '../origins';
import { Logo } from '../ui';
import { consentEmails, exportCsv, exportEmailsCsv, exportJson, exportMarkdown, reportData } from '../reportExport';

const PIE = ['#FF3B5C', '#8C6CFF', '#FFC53D', '#1FB57A', '#2BB8D6', '#9C93AE'];

function sumShards(snap) {
  const counts = {}, weighted = {}; let total = 0;
  snap.docs.forEach((d) => {
    const x = d.data(); total += x.total || 0;
    Object.entries(x.c || {}).forEach(([k, v]) => { counts[k] = (counts[k] || 0) + v; weighted[k] = (weighted[k] || 0) + (x.w && x.w[k] != null ? x.w[k] : v); });
  });
  return { total, counts, weighted };
}

async function artistStats(c) {
  const ref = (...p) => doc(db, 'concerts', c.id, ...p);
  const col = (name) => collection(db, 'concerts', c.id, name);
  const cnt = (q) => getCountFromServer(q).then((r) => r.data().count).catch(() => 0);
  const [counter, sim, tally, origins, msgs, shared, ranks, mails] = await Promise.all([
    getDoc(ref('meta', 'counter')), getDoc(ref('meta', 'sim')), getDocs(col('tally')), getDocs(col('origins')),
    Promise.all(['approved', 'rejected', 'filtered', 'pending'].map((s) => cnt(query(col('messages'), where('status', '==', s))))),
    cnt(query(col('fans'), where('shared', '==', true))),
    Promise.all(RANKS.map((r) => cnt(query(col('fans'), where('rank', '==', r.name))))),
    cnt(query(col('emails'), where('marketing', '==', true))),
  ]);
  const fans = Math.max(0, ((counter.exists() && counter.data().nextFanNumber) || 1) - 1);
  const s = sim.exists() ? sim.data() : {};
  const t = sumShards(tally);
  const o = sumShards(origins);
  const votes = tallyRows(t.counts, c.bisCandidates || [], c.weighted ? t.weighted : null);
  const home = findPlace(c.city, 'RO')?.key;
  let local = 0, ro = 0, abroad = 0; const countries = new Set();
  Object.entries(o.counts).forEach(([k, v]) => {
    const p = PLACE_BY_KEY[k]; if (p) countries.add(p.country);
    if (k === home) local += v; else if (k.startsWith('ro-')) ro += v; else abroad += v;
  });
  const topCities = Object.entries(o.counts).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => [PLACE_BY_KEY[k]?.name || k, v]);
  const [approved, rejected, filtered, pending] = msgs;
  const sharedAll = shared + (s.shared || 0);
  return {
    c, fans, voted: t.total, votes, local, ro, abroad, countries: countries.size, cities: Object.keys(o.counts).length, topCities,
    msgs: { approved, rejected, filtered, pending, total: approved + rejected + filtered + pending },
    shared: sharedAll, ranks: RANKS.map((r, i) => [r.name, ranks[i]]), mails,
  };
}

function Pie({ title, items, center, centerL, note, first }) {
  const tot = items.reduce((x, it) => x + it[1], 0);
  let acc = 0;
  const parts = items.map((it, i) => {
    const col = i === 0 && first ? first : PIE[(first ? i : i) % PIE.length];
    const a0 = acc; acc += tot ? (it[1] * 100) / tot : 0;
    return { l: it[0], v: it[1], col, a0, a1: acc, pct: tot ? Math.round((it[1] * 100) / tot) : 0 };
  });
  const bg = tot ? `conic-gradient(${parts.map((p) => `${p.col} ${p.a0.toFixed(2)}% ${p.a1.toFixed(2)}%`).join(', ')})` : '#E8E2EF';
  return (
    <div className="rp-pie">
      <div className="rp-pt">{title}</div>
      <div className="rp-pw">
        <div className="rp-donut" style={{ background: bg }}><div><b>{center}</b><span>{centerL}</span></div></div>
        <div className="rp-leg">
          {parts.map((p) => <div key={p.l}><i style={{ background: p.col }} /><span>{p.l}</span><b>{p.pct}%</b></div>)}
          {!tot && <div className="muted">Încă nu sunt date.</div>}
        </div>
      </div>
      {note && <div className="rp-note">{note}</div>}
    </div>
  );
}

export function ReportView({ nightId, only, inline }) {
  const [night, setNight] = useState(null);
  const [list, setList] = useState(null);
  const [sel, setSel] = useState(only || 'all');
  const [err, setErr] = useState('');
  const [k, setK] = useState(0);
  const [slow, setSlow] = useState(false);
  const [exp, setExp] = useState(''); // mesaj scurt lângă butoanele de export
  const again = () => { setErr(''); setSlow(false); setK((x) => x + 1); };
  // Dacă după 8 secunde tot nu avem date, nu lăsăm ecranul blocat la „Generăm raportul…”
  useEffect(() => {
    if (list) return undefined;
    const t = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(t);
  }, [list, k]);

  useEffect(() => {
    let stop = false;
    (async () => {
      try {
        setList(null);
        let n = null, concerts = [];
        if (nightId) {
          const nd = await getDoc(doc(db, 'nights', nightId));
          if (nd.exists()) {
            n = { id: nd.id, ...nd.data() };
            const docs = await Promise.all((n.lineup || []).map((a) => getDoc(doc(db, 'concerts', a.cid))));
            concerts = docs.filter((d) => d.exists()).map((d) => ({ id: d.id, ...d.data() }));
          }
        }
        if (!n) {
          const cd = await getDoc(doc(db, 'concerts', only || nightId));
          if (cd.exists()) concerts = [{ id: cd.id, ...cd.data() }];
        }
        const stats = await Promise.all(concerts.map(artistStats));
        if (!stop) { setNight(n); setList(stats); }
      } catch (e) { console.error(e); if (!stop) setErr(REPORT_FAIL); }
    })();
    return () => { stop = true; };
  }, [nightId, only, k]);

  const view = useMemo(() => {
    if (!list || !list.length) return null;
    const pick = sel === 'all' ? list : list.filter((x) => x.c.id === sel);
    if (!pick.length) return null;
    const sum = (f) => pick.reduce((s, x) => s + f(x), 0);
    const one = pick.length === 1 ? pick[0] : null;
    return {
      one, pick,
      fans: sum((x) => x.fans), voted: sum((x) => x.voted), shared: sum((x) => x.shared), mails: sum((x) => x.mails),
      local: sum((x) => x.local), ro: sum((x) => x.ro), abroad: sum((x) => x.abroad), cities: Math.max(...pick.map((x) => x.cities)),
      countries: Math.max(...pick.map((x) => x.countries)),
      msgs: { total: sum((x) => x.msgs.total), filtered: sum((x) => x.msgs.filtered), approved: sum((x) => x.msgs.approved) },
      ranks: RANKS.map((r, i) => [r.name, sum((x) => x.ranks[i][1])]),
      topCities: Object.entries(pick.reduce((m, x) => { x.topCities.forEach(([n, v]) => { m[n] = (m[n] || 0) + v; }); return m; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 6),
    };
  }, [list, sel]);

  if (!nightId && !only) return <div className="report-wrap"><p className="muted">Alege un concert în panou, apoi deschide raportul.</p></div>;
  if (err || (!list && slow)) {
    return <div className="report-wrap"><p className="err">{err || REPORT_FAIL}</p><button className="ghost" onClick={again}>Recalculează</button></div>;
  }
  if (!list) return <div className="report-wrap"><p className="muted">Generăm raportul din contoare…</p></div>;
  if (!view) return <div className="report-wrap"><p className="muted">Nu există încă date pentru raport.</p></div>;

  const first = list[0].c;
  const title = view.one ? view.one.c.artist : (night?.name || first.artist);
  const acc = view.one ? themeOf(view.one.c).acc : '#FF3B5C';
  const ig = night?.instagram || first.instagram || '';
  const tag = night?.hashtag || first.hashtag || '';
  const data = () => reportData({ view, list, night, title });
  // Emailurile se citesc doar acum, la cerere (o citire pe email + una pe fan), doar pentru artiștii din raport
  async function withEmails(fn) {
    setExp('Pregătim emailurile cu acord…');
    try {
      const emails = await consentEmails(view.pick);
      fn(data(), emails);
      setExp(emails.length ? `${pl(emails.length, 'email', 'emailuri')} cu acord exportate.` : 'Niciun fan nu și-a lăsat emailul cu acord.');
    } catch (e) { console.error(e); setExp('Nu am putut citi emailurile. Încearcă din nou.'); }
  }
  const diaspora = view.fans ? Math.round((view.abroad * 100) / Math.max(1, view.local + view.ro + view.abroad)) : 0;
  const winner = view.one?.votes.rows[0];
  const summary = view.one
    ? `${pl(view.fans, 'fan', 'fani')} ${view.fans === 1 ? 'a intrat' : 'au intrat'} în aplicație la ${view.one.c.artist}, ${fmt(view.voted)} ${view.voted === 1 ? 'a votat' : 'au votat'} bisul${winner?.votes ? `, iar „${winner.song}” a câștigat cu ${winner.pct}%` : ''}. ${pl(view.shared, 'card de Story', 'carduri de Story')} ${view.shared === 1 ? 'a fost distribuit' : 'au fost distribuite'}${ig ? ` cu ${ig}` : ''}.`
    : `${pl(view.fans, 'intrare', 'intrări')} în aplicație pe parcursul serii, ${pl(view.voted, 'vot', 'voturi')} de bis la ${pl(view.pick.length, 'artist', 'artiști')} și ${pl(view.shared, 'card de Story distribuit', 'carduri de Story distribuite')}${ig ? ` cu ${ig}` : ''}.`;

  return (
    <div className={`report-wrap ${inline ? 'inline' : ''}`}>
      <div className="rp-tools noprint">
        <span>Raport pentru</span>
        {list.length > 1 && <button className={`tgl ${sel === 'all' ? 'on' : ''}`} onClick={() => setSel('all')}>Toată seara</button>}
        {list.map((x) => <button key={x.c.id} className={`tgl ${sel === x.c.id ? 'on' : ''}`} onClick={() => setSel(x.c.id)}>{x.c.artist}</button>)}
        <button className="btn sm2" onClick={() => window.print()}>PRINTEAZĂ / SALVEAZĂ PDF</button>
        <span className="rp-exp">
          <span>Export:</span>
          <button className="ghost" title="Cifrele raportului într-un fișier Markdown, gata de lipit într-un asistent AI. Fără emailuri." onClick={() => exportMarkdown(data())}>.md pentru AI</button>
          <button className="ghost" title="Toate cifrele, pentru Excel sau Google Sheets" onClick={() => exportCsv(data())}>CSV</button>
          <button className="ghost" title="Datele brute, inclusiv lista de emailuri cu acord" onClick={() => withEmails((d, e) => exportJson(d, e))}>JSON</button>
          <button className="ghost" title="Doar fanii care au bifat acordul de marketing" onClick={() => withEmails((d, e) => exportEmailsCsv(d, e))}>Emailuri cu acord (CSV)</button>
          {exp && <em>{exp}</em>}
        </span>
        <button className="ghost" onClick={() => setK(k + 1)}>Recalculează</button>
        {inline && nightId && <a className="link" href={`/admin/raport/${nightId}`} target="_blank" rel="noreferrer">Deschide pagina A4 ↗</a>}
      </div>

      <div className="a4">
        <div className="rp-head">
          <div><Logo size={34} /><div className="rp-kick">RAPORT DE IMPLICARE A PUBLICULUI</div></div>
          <div className="rp-meta">
            {ig && <div>Instagram concert: <b>{ig}</b></div>}
            {tag && <div>Hashtag: <b>{tag}</b></div>}
            <div>Sursa datelor: <b>BIS!, contoare live</b></div>
          </div>
        </div>
        <div className="rp-title" style={{ borderColor: acc }}>
          <h1>{title.toUpperCase()}</h1>
          <p>{view.one?.c.genre ? `${view.one.c.genre} · ` : ''}{first.date} · {first.venue}, {first.city}</p>
        </div>

        <div className="rp-kpis">
          <div><span>FANI ÎN APLICAȚIE</span><b>{fmt(view.fans)}</b><em>{fmt(view.mails)} cu acord de email</em></div>
          <div><span>AU VOTAT BISUL</span><b>{fmt(view.voted)}</b><em>{view.fans ? Math.round((view.voted * 100) / view.fans) : 0}% din fani</em></div>
          <div><span>MESAJE</span><b>{fmt(view.msgs.total)}</b><em>{fmt(view.msgs.filtered)} filtrate automat</em></div>
          <div className="ig"><span>STORY-URI PE INSTAGRAM</span><b>{fmt(view.shared)}</b><em>{ig ? `cu tag ${ig}` : 'distribuite din aplicație'}</em></div>
          <div><span>DIN DIASPORA</span><b>{diaspora}%</b><em>{pl(view.countries, 'țară', 'țări')} · {pl(view.cities, 'oraș', 'orașe')}</em></div>
        </div>

        <div className="rp-pies">
          <Pie title="Participare" items={[['Au votat', view.voted], ['Doar au intrat', Math.max(0, view.fans - view.voted)]]} center={fmt(view.fans)} centerL={sgpl(view.fans, 'fan', 'fani')} first={acc} />
          {view.one
            ? <Pie title="Voturi pe piese" items={view.one.votes.rows.map((r) => [r.song, r.weight])} center={fmt(view.voted)} centerL={sgpl(view.voted, 'vot', 'voturi')} first={acc}
                note={winner?.votes ? `Câștigă „${winner.song}”: piesa cântată la bis.${view.one.c.weighted ? ' Vot ponderat după rang.' : ''}` : ''} />
            : <Pie title="Fani pe artiști" items={view.pick.map((x) => [x.c.artist, x.fans])} center={view.pick.length} centerL={sgpl(view.pick.length, 'artist', 'artiști')} />}
          <Pie title="De unde au venit fanii" items={[[first.city, view.local], ['Alte orașe din România', view.ro], ['Din străinătate', view.abroad]]} center={view.cities} centerL={sgpl(view.cities, 'oraș', 'orașe')} note="Din orașul ales la intrare în aplicație." first={acc} />
          <Pie title="Social media" items={[['Au distribuit cardul', view.shared], ['Nu (încă)', Math.max(0, view.fans - view.shared)]]} center={fmt(view.shared)} centerL={sgpl(view.shared, 'story', 'story-uri')} first="#C2185B" />
          <Pie title="Ranguri" items={view.ranks} center={fmt(view.ranks.reduce((s, r) => s + r[1], 0))} centerL={`${sgpl(view.ranks.reduce((s, r) => s + r[1], 0), 'fan', 'fani')} cu rang`} note="Punctele vin din intrare, vot, mesaje și distribuiri." />
        </div>

        <div className="rp-bottom">
          <div className="rp-cities">
            <div className="rp-pt">Top orașe</div>
            {view.topCities.map(([n, v]) => <div key={n}><span>{n}</span><b>{fmt(v)}</b></div>)}
            {!view.topCities.length && <div className="muted">Încă nu sunt date.</div>}
          </div>
          {list.length > 1 && (
            <table className="rp-table">
              <thead><tr><th>Toată seara, pe artiști</th><th>Fani</th><th>Au votat</th><th>Story-uri</th><th>Bis</th></tr></thead>
              <tbody>{list.map((x) => (
                <tr key={x.c.id}><td>{x.c.artist}</td><td>{fmt(x.fans)}</td><td>{fmt(x.voted)}</td><td>{fmt(x.shared)}</td><td>{x.c.winner || '—'}</td></tr>
              ))}</tbody>
            </table>
          )}
        </div>
        <div className="rp-sum"><b>Pe scurt:</b> {summary}</div>
        <div className="rp-foot">Generat automat de BIS! · doar fanii cu acord apar în exporturi · {new Date().toLocaleDateString('ro-RO')}</div>
      </div>
    </div>
  );
}

const REPORT_FAIL = 'Nu am putut genera raportul. Apasă Recalculează.';

// Pagina separată /admin/raport/:nightId (doar pentru echipă). Fără seară/concert în link,
// folosește concertul selectat ultima dată în panou (păstrat local pe acest calculator).
export default function Report() {
  const { nightId: fromLink } = useParams();
  let last = null;
  try { last = JSON.parse(localStorage.getItem('bis-admin-sel') || 'null'); } catch { /* */ }
  const nightId = fromLink || last?.n || last?.c || null;
  const only = fromLink ? null : (last?.c || null);
  const user = useUser();
  if (user === undefined) return <div className="admin" />;
  if (!user || user.isAnonymous || !ADMIN_EMAILS.includes(user.email)) {
    return <div className="admin login"><div className="login-box"><Logo size={56} /><p className="ptxt">Raportul e doar pentru echipă.</p><Link className="btn" to="/admin">INTRĂ ÎN PANOU</Link></div></div>;
  }
  return <div className="report-page"><ReportView nightId={nightId} only={only} /></div>;
}
