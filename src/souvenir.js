import { COLORS, themeOf } from './data';

// Ce apare pe card (se alege din panou, tab-ul „Card Story”); implicit totul
export const CARD_ELEMENTS = [
  ['nick', 'Porecla'], ['num', 'Numărul de fan'], ['song', 'Piesa aleasă de fan'], ['rank', 'Rangul'],
  ['city', 'Orașul de unde a venit'], ['date', 'Data și sala'], ['ig', 'Instagram-ul concertului'],
];
const loadImg = (src) => new Promise((res) => { if (!src) { res(null); return; } const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });

// Desenează cardul-suvenir 1080x1920 pe un canvas și îl întoarce.
// night: seara (Instagram, hashtag) · song: piesa votată de fan · rank: rangul · image: grafica artistului
export async function drawSouvenir({ concert, fan, winner, night, song, rank, image }) {
  const card = concert.card || {};
  const show = { nick: true, num: true, song: true, rank: true, city: true, date: true, ig: true, ...(card.show || {}) };
  const txt = card.textColor || COLORS.alb;
  try {
    await Promise.all([
      document.fonts.load('100px Anton'),
      document.fonts.load('700 40px Inter'),
      document.fonts.load('400 40px Inter'),
    ]);
  } catch (e) { /* fonturile de rezervă sunt ok */ }

  const t = themeOf(concert);
  const W = 1080, H = 1920;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');

  // Fundal: lumină de scenă de sus
  g.fillStyle = COLORS.noapte; g.fillRect(0, 0, W, H);
  const rg = g.createRadialGradient(W / 2, -200, 50, W / 2, -200, 1500);
  rg.addColorStop(0, t.acc); rg.addColorStop(0.35, t.glow); rg.addColorStop(1, COLORS.noapte);
  g.fillStyle = rg; g.fillRect(0, 0, W, H);

  // Fascicule
  const beam = (x, ang, col) => {
    g.save(); g.translate(x, -40); g.rotate(ang);
    const lg = g.createLinearGradient(0, 0, 0, H * 1.1);
    lg.addColorStop(0, col + 'aa'); lg.addColorStop(1, col + '00');
    g.fillStyle = lg; g.beginPath(); g.moveTo(-18, 0); g.lineTo(18, 0); g.lineTo(220, H * 1.1); g.lineTo(-220, H * 1.1); g.closePath(); g.fill();
    g.restore();
  };
  g.globalAlpha = 0.35; beam(W * 0.2, -0.3, t.acc); beam(W * 0.5, 0.05, t.acc2); beam(W * 0.8, 0.32, t.acc); g.globalAlpha = 1;

  // Grafica specială a artistului (încărcată din panou), peste fundal, sub texte
  const art = card.gfx === 'image' ? await loadImg(image) : null;
  if (art) {
    const k = Math.max(W / art.width, H / art.height);
    g.drawImage(art, (W - art.width * k) / 2, (H - art.height * k) / 2, art.width * k, art.height * k);
    const sh = g.createLinearGradient(0, 0, 0, H); sh.addColorStop(0, 'rgba(13,10,20,.35)'); sh.addColorStop(0.6, 'rgba(13,10,20,.55)'); sh.addColorStop(1, 'rgba(13,10,20,.9)');
    g.fillStyle = sh; g.fillRect(0, 0, W, H);
  }

  // Mulțime (siluete)
  g.fillStyle = COLORS.noapte;
  let seed = 7; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  for (const [y, r] of [[H - 330, 34], [H - 240, 44], [H - 130, 58]]) {
    for (let x = -20; x < W + 60; x += r * 2.6 * (0.75 + rnd() * 0.2)) {
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.roundRect(x - r * 1.7, y + r * 0.9, r * 3.4, H, r * 1.2); g.fill();
    }
  }

  const center = (txt, y, font, color, spacing = 0) => {
    g.font = font; g.fillStyle = color; g.textAlign = 'center';
    if ('letterSpacing' in g) g.letterSpacing = `${spacing}px`;
    g.fillText(txt, W / 2, y);
    if ('letterSpacing' in g) g.letterSpacing = '0px';
  };
  const fit = (txt, max, size, family) => {
    let s = size; g.font = `${s}px ${family}`;
    while (g.measureText(txt).width > max && s > 40) { s -= 4; g.font = `${s}px ${family}`; }
    return `${s}px ${family}`;
  };

  center('AM FOST ACOLO.', 300, '700 40px Inter', txt, 10);
  center(concert.artist.toUpperCase(), 470, fit(concert.artist.toUpperCase(), 940, 150, 'Anton'), txt);
  if (show.date) center(`${concert.venue}, ${concert.city} · ${concert.date}`, 550, '400 36px Inter', '#e6def0');
  if (show.num) {
    center('FANUL', 700, '700 40px Inter', t.acc, 10);
    center(`#${fan.fanNumber}`, 900, '220px Anton', t.acc);
  }
  let y = show.num ? 990 : 760;
  if (show.nick) { center(fan.nickname, y, '600 52px Inter', txt); y += 60; }
  if (show.rank && rank) {
    g.font = '700 30px Inter';
    const rw = g.measureText(rank.toUpperCase()).width + 60;
    g.fillStyle = t.acc2; g.beginPath(); g.roundRect(W / 2 - rw / 2, y - 6, rw, 52, 26); g.fill();
    center(rank.toUpperCase(), y + 31, '700 30px Inter', COLORS.noapte, 4); y += 70;
  }
  if (show.city && fan.city) { center(`Am venit din ${fan.city}`, y + 10, '400 34px Inter', '#e6def0'); y += 50; }

  // Piesa aleasă de fan (sau, dacă n-a votat, bisul ales de public)
  const pick = show.song && song ? song : winner;
  if (pick) {
    const label = show.song && song ? (song === winner ? 'AM ALES BISUL. ȘI A CÂȘTIGAT.' : 'PIESA ALEASĂ DE MINE') : 'BISUL ALES DE PUBLIC';
    const top = Math.max(1080, y + 30);
    g.font = '600 50px Inter';
    const w = Math.max(600, g.measureText(`„${pick}”`).width + 120);
    g.fillStyle = 'rgba(13,10,20,0.75)'; g.strokeStyle = t.acc; g.lineWidth = 4;
    g.beginPath(); g.roundRect(W / 2 - w / 2, top, w, 170, 40); g.fill(); g.stroke();
    center(label, top + 65, '700 28px Inter', COLORS.fum, 6);
    center(`„${pick}”`, top + 135, '700 52px Inter', txt);
  }

  // Instagram-ul concertului: fanii îl tag-uiesc, iar distribuirile se pot urmări
  // Rândul apare doar dacă există Instagram sau hashtag (fără liniuțe pentru câmpuri goale)
  const ig = [night?.instagram || concert.instagram, night?.hashtag || concert.hashtag].map((x) => String(x || '').trim()).filter((x) => x && x !== '—').join('  ');
  if (show.ig && ig) center(ig, H - 170, '700 40px Inter', txt, 2);

  // Logo
  g.font = '64px Anton'; g.textAlign = 'center';
  const bw = g.measureText('BIS').width, ew = g.measureText('!').width;
  const x0 = W / 2 - (bw + ew) / 2;
  g.textAlign = 'left'; g.fillStyle = COLORS.alb; g.fillText('BIS', x0, H - 70);
  g.fillStyle = COLORS.rosu; g.fillText('!', x0 + bw, H - 70);
  return c;
}

export function canvasToBlob(canvas) {
  return new Promise((res) => canvas.toBlob(res, 'image/png'));
}
