import { PLACES, findPlace } from './places';

export const COLORS = {
  noapte: '#0D0A14', catifea: '#1A1424', catifea2: '#251C33', rosu: '#FF3B5C',
  reflector: '#FFC53D', fum: '#9C93AE', alb: '#F6F2FA', verde: '#3DDC97',
};

export const THEMES = {
  bis: { name: 'BIS!', acc: '#FF3B5C', acc2: '#FFC53D', glow: '#4a0f26' },
  ilinca: { name: 'Ilinca Nor', acc: '#FF7AC6', acc2: '#B69CFF', glow: '#4b1640' },
  moto: { name: 'MOTO ZEN', acc: '#39E6FF', acc2: '#D7FF3D', glow: '#0d3a4a' },
};

export function themeVars(themeKey) {
  const t = themeOf(themeKey); // cheie din THEMES sau concertul întreg (cu culorile din panou)
  return { '--acc': t.acc, '--acc2': t.acc2, '--glow': t.glow };
}

export const DEMO_CONCERTS = [
  {
    id: 'cluj-1406', artist: 'Ilinca Nor', venue: 'Sala Polivalentă', city: 'Cluj-Napoca',
    date: '14 iunie 2027', theme: 'ilinca',
    bisCandidates: ['Aproape', 'Lumini de iulie', 'Nord', 'Fără semnal'],
  },
  {
    id: 'arene-2106', artist: 'MOTO ZEN', venue: 'Arenele Romane', city: 'București',
    date: '21 iunie 2027', theme: 'moto',
    bisCandidates: ['Asfalt', '3 dimineața', 'Neon', 'Ultimul tren'],
  },
];

export const STATUSES = [
  { key: 'pre', label: 'Înainte' },
  { key: 'live', label: 'Live' },
  { key: 'vote', label: 'Vot' },
  { key: 'reveal', label: 'Dezvăluire' },
  { key: 'ended', label: 'Final' },
];

// Orașe din România (nume, latitudine, longitudine) — lista completă, cu diaspora, e în places.js
export const CITIES = PLACES.filter((p) => p.country === 'RO').map((p) => [p.name, p.lat, p.lon]);

// Caută orice oraș (România sau diaspora) după nume
export function cityCoords(name) {
  const p = findPlace(name);
  return p ? [p.name, p.lat, p.lon] : null;
}

export function distanceKm(a, b) {
  const A = cityCoords(a), B = cityCoords(b);
  if (!A || !B) return null;
  const r = (x) => (x * Math.PI) / 180;
  const dLat = r(B[1] - A[1]), dLon = r(B[2] - A[2]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(A[1])) * Math.cos(r(B[1])) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(h)));
}

export function fmt(n) { return (n || 0).toLocaleString('ro-RO'); }

// Pluralul în română: „1 vot”, „2 voturi”, „20 de voturi”, „101 voturi”, „120 de voturi”.
// plw dă doar cuvântul (cu „de” când trebuie), pentru textele unde cifra e îngroșată separat.
export function plw(n, sg, pl) {
  const v = n || 0;
  if (v === 1) return sg;
  const r = v % 100;
  return `${v >= 20 && (r === 0 || r >= 20) ? 'de ' : ''}${pl}`;
}
// Mesajul din panou când se apasă „Dezvăluie bisul” fără niciun vot
export const NO_VOTES_NOTE = 'Nimeni nu a votat încă, așa că nu avem un bis de dezvăluit. Ecranul rămâne neschimbat. Așteaptă primele voturi sau treci direct la pasul următor.';
// Pentru etichete sub o cifră mare (cifra și cuvântul pe rânduri diferite): doar singular / plural
export const sgpl = (n, sg, plural) => ((n || 0) === 1 ? sg : plural);
export function pl(n, sg, plural) { return `${fmt(n)} ${plw(n, sg, plural)}`; }

export function voteTally(votes, candidates) {
  const total = votes.length;
  const rows = candidates.map((song) => {
    const v = votes.filter((x) => x.song === song).length;
    return { song, votes: v, pct: total ? Math.round((v / total) * 100) : 0 };
  });
  rows.sort((a, b) => b.votes - a.votes);
  return { total, rows };
}

export const RANKS = [
  { name: 'Enjoyer', min: 0, color: '#9C93AE', line: 'Ai venit, ți-a plăcut.' },
  { name: 'Certified Groupie', min: 300, color: '#B69CFF', line: 'Știi refrenul pe de rost.' },
  { name: 'SoundCloud Regular', min: 1000, color: '#FF3B5C', line: 'Îi ascultai de dinainte să fie cool.' },
  { name: 'Lowkey Obsessed', min: 2500, color: '#FFC53D', line: 'Zici că e doar un concert. Nu e.' },
  { name: 'GOAT', min: 5000, color: '#F6F2FA', line: 'Faci parte din sală.' },
];
export const POINTS = { join: 100, vote: 20, win: 10, message: 10, share: 30 };
export function rankFor(points = 0) {
  let i = 0;
  RANKS.forEach((r, k) => { if (points >= r.min) i = k; });
  const next = RANKS[i + 1] || null;
  const pct = next ? Math.round(((points - RANKS[i].min) / (next.min - RANKS[i].min)) * 100) : 100;
  return { ...RANKS[i], level: i, next, pct, toNext: next ? next.min - points : 0 };
}

// Emailul de pe bilet: îl comparăm doar ca amprentă (SHA-256), nu ca text
export function normEmail(e) { return String(e || '').trim().toLowerCase(); }
export function isEmail(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normEmail(e)); }
export async function emailHash(e) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normEmail(e)));
  return [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

// ── Seara cu mai mulți artiști (festival) ────────────────────────────────────
// Fiecare artist rămâne un concerts/{id} (statusuri, tally, origins, mesaje, lumini ca până acum).
// Seara e un singur document mic, nights/{id}: programul, artistul curent, Instagram-ul.
// Culorile alese din panou (concert.colors = [acc, acc2]) au prioritate față de THEMES.
function mixHex(hex, k, base = [13, 10, 20]) {
  const n = parseInt(String(hex || '#FF3B5C').slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v, i) => Math.round(v * k + base[i] * (1 - k)));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
export function themeOf(concertOrKey) {
  if (!concertOrKey || typeof concertOrKey === 'string') return THEMES[concertOrKey] || THEMES.bis;
  const base = THEMES[concertOrKey.theme] || THEMES.bis;
  const [acc, acc2] = concertOrKey.colors || [];
  if (!acc) return base;
  return { ...base, name: concertOrKey.artist || base.name, acc, acc2: acc2 || base.acc2, glow: mixHex(acc, 0.28) };
}

// Fundalurile animate ale setului (fără fișiere: CSS pur). Poza / clipul vin separat (meta/bg).
export const BG_PRESETS = [
  { key: 'aurora', label: 'Aurora', d: 'animat' },
  { key: 'grid', label: 'Neon grid', d: 'animat' },
  { key: 'beam', label: 'Reflectoare', d: 'animat' },
];

// Cei 10 pași ai fiecărui artist (BIS-plan-concert.docx). Fiecare pas schimbă doar câmpuri care
// există deja: status, screen (ce arată ecranul mare), showCities (harta), lightShow.
// screen: 'bg' fundalul setului · 'qr' codul · null = după status (vot / dezvăluire / final)
export const FLOW = [
  { title: 'Intră artistul', desc: 'Îl marchezi artist curent; ecranul și telefoanele preiau tema lui.', cta: 'Marchează artist curent', scr: 'bg', phone: 'Ecranul de intrare, în culorile artistului.' },
  { title: 'Codul QR pe ecranul mare', desc: 'Fanii scanează și intră, fără instalare.', cta: 'Arată codul QR', scr: 'qr', phone: 'Intră cu porecla, orașul și biletul. Văd piesele, dar nu pot vota încă.' },
  { title: 'Start vot', desc: 'Fanii votează bisul și pot scrie mesaje. Ecranul arată votul live.', cta: 'Deschide votul', scr: 'vote', phone: 'Votul și mesajele sunt deschise.' },
  { title: 'Mesajele pe ecran', desc: 'Filtru automat + aprobarea echipei, apoi apar pe ecranul mare.', cta: 'Arată fundalul cu mesaje', scr: 'bg', phone: 'Fanii votează și scriu mesaje.' },
  { title: 'Setul se termină: harta fanilor', desc: 'România, apoi globul, cu câți oameni sunt prezenți.', cta: 'Arată harta', scr: 'map', phone: 'Votul e încă deschis până la dezvăluire.' },
  { title: 'Dezvăluie piesa câștigătoare', desc: 'Votul se închide; ecranul și telefoanele arată bisul ales.', cta: 'Dezvăluie bisul', scr: 'win', phone: 'Bisul ales de public.' },
  { title: 'Aprinde luminile telefoanelor', desc: 'Artistul îi roagă pe oameni să ridice telefoanele.', cta: 'Aprinde telefoanele', scr: 'lights', phone: '„Ridică telefonul sus”, în culoarea aleasă.' },
  { title: 'Artistul cântă bisul', desc: 'Luminile rămân aprinse pe telefoane; ecranul arată fundalul setului.', cta: 'Începe bisul', scr: 'bg', phone: 'Lumina pulsează lent.' },
  { title: 'Stinge luminile', desc: 'Telefoanele revin la ecranul aplicației.', cta: 'Stinge luminile', scr: 'bg', phone: 'Bisul ales de public.' },
  { title: 'Trimite cardul-suvenir', desc: 'Fiecare fan primește cardul de Story pe telefon.', cta: 'Trimite cardurile', scr: 'fin', phone: 'Cardul de Story, gata de distribuit.' },
];
export const SCREEN_NAMES = { bg: 'Fundalul setului', qr: 'Cod QR', vote: 'Votul live', map: 'Harta fanilor', win: 'Piesa câștigătoare', lights: 'Ridicați telefoanele!', fin: 'Mulțumim' };

// Ce scrie fiecare pas în concerts/{id} (o singură scriere, rară: o ascultă toate telefoanele)
export function flowPatch(step, concert, winner) {
  const t = themeOf(concert);
  const color = concert.lightShow?.color || t.acc;
  const p = { step };
  switch (step) {
    case 1: return { ...p, status: 'pre', screen: 'bg', showCities: false, winner: null, 'lightShow.on': false, 'lightShow.color': color };
    case 2: return { ...p, status: 'live', screen: 'qr', showCities: false };
    case 3: return { ...p, status: 'vote', screen: null, showCities: false };
    case 4: return { ...p, status: 'vote', screen: 'bg', showCities: false };
    case 5: return { ...p, status: 'vote', showCities: true };
    case 6: return { ...p, status: 'reveal', screen: null, showCities: false, winner: winner ?? null };
    case 7: return { ...p, 'lightShow.on': true };
    case 8: return { ...p, screen: 'bg' };
    case 9: return { ...p, 'lightShow.on': false };
    case 10: return { ...p, status: 'ended', screen: null, showCities: false, 'lightShow.on': false };
    default: return p;
  }
}

// Seara demo (din macheta panoului): artiști și piese inventate, nume simple
export const DEMO_NIGHT = {
  id: 'seara-1406', name: 'BIS! Live · Sala Polivalentă', venue: 'Sala Polivalentă', city: 'Cluj-Napoca', date: '14 iunie 2027',
  instagram: '@bis.cluj', hashtag: '#BISCluj',
  artists: [
    { id: 'n-andrei', artist: 'Andrei', genre: 'Indie rock', from: 'Timișoara', time: '18:30', colors: ['#FF8A3D', '#FFC53D'], bg: 'beam',
      setlist: ['Ger de mai', 'Tramvaiul de noapte', 'Fum alb', 'Început de vară', 'Pe malul Begăi', 'Sub pod', 'Ultima rundă', 'Plecări'], bis: [0, 2, 4, 6] },
    { id: 'n-ilinca', artist: 'Ilinca', genre: 'Pop alternativ', from: 'Cluj-Napoca', time: '19:30', colors: ['#FF7AC6', '#B69CFF'], bg: 'aurora',
      setlist: ['Aproape de tine', 'Lumini de iulie', 'Drumul spre nord', 'Fără semnal', 'Scrisori de hârtie', 'Cer de plastic', 'Somn ușor', 'Iarna în doi', 'Ecou'], bis: [0, 1, 2, 3] },
    { id: 'n-matei', artist: 'Matei', genre: 'Electro rock', from: 'București', time: '20:45', colors: ['#39E6FF', '#D7FF3D'], bg: 'grid',
      setlist: ['Asfalt ud', 'Ora 3 dimineața', 'Neon pe bulevard', 'Ultimul tren', 'Turație maximă', 'Benzinăria', 'Centura', 'Zen la 200'], bis: [0, 1, 2, 3] },
    { id: 'n-delia', artist: 'Delia', genre: 'Folk electronic', from: 'Tulcea', time: '22:00', colors: ['#8C9BFF', '#FF7AC6'], bg: 'aurora',
      setlist: ['Spre Sulina', 'Printre stuf', 'Pescărușii', 'Gura Portiței', 'Liman', 'Vânt de larg', 'Plute de lemn'], bis: [0, 2, 5] },
    { id: 'n-karim', artist: 'Karim', genre: 'Hip-hop', from: 'Iași', time: '23:15', colors: ['#3DDC97', '#F6F2FA'], bg: 'beam',
      setlist: ['Seri în Copou', 'Blocul 4', 'Tătărași', 'Fără filtru', 'Reci', 'Nopți albe', 'Mai sus'], bis: [0, 3, 5, 6] },
    { id: 'n-luca', artist: 'Luca', genre: 'DJ set', from: 'Constanța', time: '00:30', colors: ['#FF3B5C', '#FFC53D'], bg: 'grid',
      setlist: ['Mamaia la 5', 'Pe faleză', 'Portul', 'Sare pe piele', 'Răsărit', 'Digul'], bis: [0, 1, 4] },
  ],
};
