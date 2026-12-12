import { arrayUnion, doc, increment, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db, useDocData } from './firebase';
import { POINTS } from './data';

export function useProfile(uid) {
  return useDocData(uid ? `profiles/${uid}` : null).data;
}

// Acordă puncte o singură dată pentru un eveniment (key unic, ex. "cluj-1406:vote")
export async function award(uid, key, kind, extra = {}) {
  if (!uid) return;
  const ref = doc(db, 'profiles', uid);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const ev = (snap.exists() && snap.data().events) || {};
      if (ev[key]) return;
      const data = {
        points: increment(POINTS[kind] || 0),
        [`events.${key}`]: true,
        updatedAt: serverTimestamp(),
        ...extra,
      };
      if (!snap.exists()) {
        tx.set(ref, { points: 0, concerts: [], votesCount: 0, correctVotes: 0, km: 0, messages: 0, artists: {}, events: {}, simulated: false });
      }
      tx.update(ref, data);
    });
  } catch (e) { console.error('award', e); }
}

export const joinExtra = (concert, km) => ({
  concerts: arrayUnion(concert.id), km: increment(km || 0), [`artists.${concert.artist}`]: increment(1),
});
export const voteExtra = () => ({ votesCount: increment(1) });
export const winExtra = () => ({ correctVotes: increment(1) });
export const msgExtra = () => ({ messages: increment(1) });
