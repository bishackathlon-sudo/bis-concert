// Contoare împărțite în 10 documente (shards), ca ecranul mare și telefoanele să citească
// 10 documente mici în loc de toată lista de fani / voturi. Merge la orice număr de fani.
//   concerts/{id}/origins/{0..9} = { total, c: { "ro-bucuresti": 12, "gb-londra": 3 }, last }
//   concerts/{id}/tally/{0..9}   = { total, c: { "Nord": 40, "Aproape": 12 }, last }
// Fiecare +1 se scrie în aceeași scriere cu fanul / votul; regulile acceptă doar +1, o singură dată.
import { useEffect, useState } from 'react';
import { collection, doc, getDocs, increment, onSnapshot, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import { findPlace } from './places';

export const SHARDS = 10;

export const randomShardRef = (cid, coll) => doc(db, 'concerts', cid, coll, String(Math.floor(Math.random() * SHARDS)));

export function plusOne(key) {
  return { total: increment(1), c: { [key]: increment(1) }, last: key };
}

// Votul: +1 în „c” (numărul de voturi) și +w în „w” (voturile cu greutatea rangului, 1 sau 2)
export function plusVote(key, w = 1) {
  return { total: increment(1), c: { [key]: increment(1) }, w: { [key]: increment(w) }, last: key };
}

// Adună shard-urile: counts = numărul de voturi / fani; weighted = cu greutăți (unde lipsește „w”, ca la
// simulare sau la datele vechi, greutatea e 1)
function sumShards(docs) {
  const counts = {}, weighted = {}; let total = 0;
  docs.forEach((d) => {
    const x = d.data();
    total += x.total || 0;
    Object.entries(x.c || {}).forEach(([k, v]) => {
      counts[k] = (counts[k] || 0) + v;
      weighted[k] = (weighted[k] || 0) + (x.w && x.w[k] != null ? x.w[k] : v);
    });
  });
  return { total, counts, weighted };
}

// Cheia orașului unui fan (și pentru fanii vechi, care au doar numele orașului)
export function fanPlaceKey(f) {
  if (f.place) return f.place;
  const p = findPlace(f.city, f.country);
  return p ? p.key : null;
}

// Ascultă cele 10 documente și le adună
export function useShardCounter(cid, coll) {
  const [state, setState] = useState({ total: 0, counts: {}, ready: false });
  useEffect(() => {
    if (!cid) return undefined;
    return onSnapshot(collection(db, 'concerts', cid, coll), (snap) => {
      setState({ ...sumShards(snap.docs), ready: true });
    }, (e) => console.error(coll, e));
  }, [cid, coll]);
  return state;
}

// O singură citire (fără ascultare live) — pentru telefoane; refresh se schimbă ca să recitească
export function useShardOnce(cid, coll, refresh) {
  const [state, setState] = useState({ total: 0, counts: {}, ready: false });
  useEffect(() => {
    if (!cid) return;
    getDocs(collection(db, 'concerts', cid, coll)).then((snap) => {
      setState({ ...sumShards(snap.docs), ready: true });
    }).catch((e) => console.error(coll, e));
  }, [cid, coll, refresh]);
  return state;
}

export const useOrigins = (cid) => useShardCounter(cid, 'origins');
export const useTally = (cid) => useShardCounter(cid, 'tally');

// Tabelul de vot din contoare (aceeași formă ca voteTally din data.js).
// weighted (opțional): cu votul ponderat pornit, procentele și câștigătorul vin din greutăți;
// „votes” rămâne numărul de oameni care au votat piesa.
export function tallyRows(counts, candidates, weighted = null) {
  const by = weighted || counts;
  const total = candidates.reduce((s, song) => s + (counts[song] || 0), 0);
  const wTotal = candidates.reduce((s, song) => s + (by[song] || 0), 0);
  const rows = candidates.map((song) => {
    const v = counts[song] || 0, w = by[song] || 0;
    return { song, votes: v, weight: w, pct: wTotal ? Math.round((w / wTotal) * 100) : 0 };
  });
  rows.sort((a, b) => (b.weight - a.weight) || (b.votes - a.votes));
  return { total, rows };
}

// Adminul: refă contoarele din date (după simulare, resetare sau pentru datele de dinainte)
async function rebuild(cid, coll, keys, weights = null) {
  const shards = Array.from({ length: SHARDS }, () => (weights ? { total: 0, c: {}, w: {} } : { total: 0, c: {} }));
  keys.forEach((key, i) => {
    if (!key) return;
    const s = shards[i % SHARDS];
    s.total += 1; s.c[key] = (s.c[key] || 0) + 1;
    if (weights) s.w[key] = (s.w[key] || 0) + (weights[i] || 1);
  });
  const old = await getDocs(collection(db, 'concerts', cid, coll));
  const batch = writeBatch(db);
  old.docs.forEach((d) => { if (d.id !== 'sim') batch.delete(d.ref); }); // „sim” = simularea de 10.000, o șterge resetarea
  shards.forEach((s, i) => { if (s.total) batch.set(doc(db, 'concerts', cid, coll, String(i)), { ...s, last: '' }); });
  await batch.commit();
}

export async function rebuildCounters(cid) {
  const [fans, votes] = await Promise.all([
    getDocs(collection(db, 'concerts', cid, 'fans')),
    getDocs(collection(db, 'concerts', cid, 'votes')),
  ]);
  // fanii-mostră ai simulării sunt deja numărați în origins/sim
  await rebuild(cid, 'origins', fans.docs.filter((d) => !d.data().sample).map((d) => fanPlaceKey(d.data())));
  await rebuild(cid, 'tally', votes.docs.map((d) => d.data().song), votes.docs.map((d) => d.data().w || 1));
}
