// Filtrul automat pentru mesaje (limba română). Rulează pe telefon, înainte de trimitere:
// ce e prins pleacă cu status „filtered” (nu apare nicăieri, doar se numără în raport).
// Prinde variante fără diacritice, cu cifre în loc de litere (p1zd4), cu litere repetate (puuula),
// cu spații sau puncte între litere (p.u.l.a) și linkuri / reclame.

// Rădăcini: se caută oriunde în cuvânt (sunt destul de lungi ca să nu prindă cuvinte nevinovate)
const ROOTS = [
  'pizd', 'muie', 'futui', 'futum', 'futai', 'futut', 'fute', 'fututi', 'cacat', 'kkt', 'curv', 'coaie', 'coai', 'labagi',
  'bulangi', 'poponar', 'pederast', 'sugaci', 'sugipl', 'sugip', 'muist', 'handicapat', 'retardat', 'jegos',
  'tarfa', 'tarfe', 'zdreanta', 'nenorocit', 'idiot', 'cretin', 'imbecil', 'dobitoc', 'bozgor', 'tigan', 'jidan', 'mortiimati', 'mortiimatii', 'mortimati', 'pzda', 'pwla', 'fmm', 'mui3', 'lbagiu', 'gaozar', 'gaoz',
  'fuck', 'shit', 'bitch', 'cunt', 'dick', 'nigg', 'whore', 'slut',
];
// Cuvinte scurte: doar ca vorbă întreagă (altfel ar prinde „sugestie”, „prostire” etc.)
const WORDS = ['fut', 'muia', 'pula', 'pule', 'sug', 'sugi', 'prost', 'proasta', 'prosti', 'boule', 'bou', 'vaca', 'porc', 'porcule', 'mata', 'mati', 'ma-ta', 'mta', 'mtii', 'ft', 'pl', 'plm', 'kt', 'kkt', 'pzd', 'fmm', 'dute', 'dracului'];
// Reclame, linkuri și înșelătorii („Bilete gratis pe bit.ly/xyz”, „Câștigă iPhone”)
const SPAM = [/https?:\/\//i, /www\./i, /\b[a-z0-9-]+\.(ro|com|net|ly|io|xyz|me|link|info)\b/i, /bit\.ly/i, /c[aâ]?[sș]tig[aă]\s/i, /gratis/i, /click aici/i, /\b07\d{8}\b/];

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '|': 'i', '€': 'e' };

export function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '') // ă â î ș ț → a a i s t
    .replace(/[01345786@$!|€]/g, (ch) => LEET[ch] || ch)
    .replace(/(.)\1{2,}/g, '$1$1') // puuuula → puula
    .replace(/(.)\1/g, '$1'); // puula → pula
}

// true dacă mesajul trebuie oprit; reason pentru panou
export function checkMessage(text) {
  const raw = String(text || '');
  for (const re of SPAM) if (re.test(raw)) return { blocked: true, reason: 'link sau reclamă' };
  const n = normalize(raw);
  const words = n.split(/[^a-z-]+/).filter(Boolean);
  const glued = n.replace(/[^a-z]/g, ''); // p.u.l.a / p u l a → pula
  // cuvinte „despicate” cu spații: lipim secvențele de litere izolate
  const singles = n.replace(/\b([a-z])[\s._*-]+(?=[a-z]\b)/g, '$1');
  const singleWords = singles.split(/[^a-z-]+/).filter(Boolean);
  for (const w of [...words, ...singleWords]) if (WORDS.includes(w)) return { blocked: true, reason: 'limbaj vulgar' };
  for (const r of ROOTS) {
    const root = r.trim();
    if (words.some((w) => w.includes(root)) || singles.replace(/[^a-z]/g, ' ').split(' ').some((w) => w.includes(root))) return { blocked: true, reason: 'limbaj vulgar' };
  }
  // doar pentru rădăcini lungi verificăm și textul lipit (prinde „p.u.l.a”, dar nu „Sub pod, la apus”)
  for (const r of ROOTS) if (r.length >= 5 && glued.includes(r.trim())) return { blocked: true, reason: 'limbaj vulgar' };
  return { blocked: false };
}
