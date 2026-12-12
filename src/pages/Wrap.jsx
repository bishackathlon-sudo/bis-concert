import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useUser } from '../firebase';
import { useProfile } from '../profile';
import { COLORS, rankFor } from '../data';
import { Beams, Logo } from '../ui';
import { canvasToBlob } from '../souvenir';

const DEMO = { points: 1640, concerts: Array(7).fill(0), km: 1240, votesCount: 7, correctVotes: 5, messages: 23, artists: { 'Ilinca Nor': 3, 'MOTO ZEN': 2, 'Alt artist': 2 } };

async function drawWrap(kind, p) {
  try { await Promise.all([document.fonts.load('100px Anton'), document.fonts.load('700 40px Inter')]); } catch (e) { /* ok */ }
  const r = rankFor(p.points || 0);
  const W = 1080, H = 1920, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const tone = [COLORS.rosu, '#FFC53D', '#B69CFF'][kind - 1];
  g.fillStyle = COLORS.noapte; g.fillRect(0, 0, W, H);
  const rg = g.createRadialGradient(W / 2, -200, 50, W / 2, -200, 1500);
  rg.addColorStop(0, tone); rg.addColorStop(0.4, '#2a1428'); rg.addColorStop(1, COLORS.noapte);
  g.fillStyle = rg; g.fillRect(0, 0, W, H);
  const T = (txt, y, font, color, sp = 0) => {
    g.font = font; g.fillStyle = color; g.textAlign = 'center';
    if ('letterSpacing' in g) g.letterSpacing = `${sp}px`;
    g.fillText(txt, W / 2, y);
    if ('letterSpacing' in g) g.letterSpacing = '0px';
  };
  g.font = '64px Anton'; g.textAlign = 'left'; g.fillStyle = COLORS.alb; g.fillText('BIS', 90, 160);
  const bw = g.measureText('BIS').width; g.fillStyle = COLORS.rosu; g.fillText('!', 90 + bw, 160);
  g.textAlign = 'right'; g.font = '700 34px Inter'; g.fillStyle = COLORS.alb; g.fillText('WRAP 2027', W - 90, 150);

  const top = Object.entries(p.artists || {}).sort((a, b) => b[1] - a[1])[0];
  if (kind === 1) {
    T('ANUL TĂU ÎN SALĂ', 420, '700 40px Inter', COLORS.alb, 10);
    T(String(p.concerts?.length || 0), 900, '460px Anton', COLORS.alb);
    T('CONCERTE', 1040, '120px Anton', COLORS.alb);
    T('Familia ta crede că lucrezi la concerte.', 1180, '400 42px Inter', '#ddd6e8');
  } else if (kind === 2) {
    T('AI MERS PENTRU MUZICĂ', 420, '700 40px Inter', COLORS.alb, 10);
    T((p.km || 0).toLocaleString('ro-RO'), 860, '330px Anton', '#FFC53D');
    T('KILOMETRI', 1000, '120px Anton', COLORS.alb);
    T('Benzina a meritat.', 1140, '400 42px Inter', '#ddd6e8');
  } else {
    T('RANGUL TĂU', 420, '700 40px Inter', COLORS.alb, 10);
    g.font = '700 60px Inter'; const w = g.measureText(r.name.toUpperCase()).width + 100;
    g.fillStyle = r.color; g.beginPath(); g.roundRect(W / 2 - w / 2, 470, w, 100, 50); g.fill();
    T(r.name.toUpperCase(), 542, '700 60px Inter', COLORS.noapte, 6);
    const cells = [[`${p.correctVotes || 0}/${p.votesCount || 0}`, 'bisuri ghicite'], [(p.points || 0).toLocaleString('ro-RO'), 'puncte'],
      [String(p.messages || 0), 'mesaje pe ecran'], [String(p.concerts?.length || 0), 'concerte']];
    cells.forEach(([v, l], i) => {
      const x = i % 2 ? W / 2 + 20 : 110, y = 680 + Math.floor(i / 2) * 300;
      g.fillStyle = 'rgba(13,10,20,0.6)'; g.beginPath(); g.roundRect(x, y, 410, 260, 40); g.fill();
      g.textAlign = 'center'; g.fillStyle = COLORS.alb; g.font = '130px Anton'; g.fillText(v, x + 205, y + 160);
      g.font = '400 34px Inter'; g.fillStyle = '#d0c8dc'; g.fillText(l, x + 205, y + 215);
    });
    if (top) T(`Artistul tău: ${top[0]} · ${top[1]} concerte`, 1360, '600 42px Inter', COLORS.alb);
    T(r.line, 1430, '400 40px Inter', '#ddd6e8');
  }
  T(`${kind}/3`, H - 90, '600 30px Inter', '#cfc7da', 6);
  return c;
}

export default function Wrap() {
  const [params] = useSearchParams();
  const demo = params.get('demo') === '1';
  const user = useUser({ anonymous: true });
  const profile = useProfile(user?.uid);
  const p = demo ? DEMO : profile;
  const [imgs, setImgs] = useState([]);

  useEffect(() => {
    if (!p) return undefined;
    let urls = [];
    Promise.all([1, 2, 3].map((k) => drawWrap(k, p).then(canvasToBlob))).then((blobs) => {
      urls = blobs.map((b) => ({ blob: b, url: URL.createObjectURL(b) }));
      setImgs(urls);
    });
    return () => urls.forEach((u) => URL.revokeObjectURL(u.url));
  }, [JSON.stringify(p)]); // eslint-disable-line react-hooks/exhaustive-deps

  async function share(i) {
    const f = new File([imgs[i].blob], `BIS-wrap-${i + 1}.png`, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch (e) { /* anulat */ } } else {
      const a = document.createElement('a'); a.href = imgs[i].url; a.download = f.name; a.click();
    }
  }

  return (
    <div className="fan wrap-page">
      <Beams />
      <div className="tb"><Logo size={22} /><span className="fanbadge">WRAP 2027</span></div>
      <div className="pad">
        <h1 className="anton h1">ANUL TĂU<br />ÎN SALĂ</h1>
        {demo && <p className="tiny">Exemplu cu date simulate.</p>}
        {!p && !demo && <p className="ptxt">Încă nu ai fost la niciun concert cu BIS!. Scanează codul la următorul și revino aici.</p>}
        <div className="wrap-row">
          {imgs.map((im, i) => (
            <div className="wrap-card" key={im.url}>
              <img src={im.url} alt={`Wrap ${i + 1} din 3`} />
              <button className="btn sm" onClick={() => share(i)}>DISTRIBUIE</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
