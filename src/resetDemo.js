// „Resetează demo-ul”: readuce toate concertele la început, ca pentru un test cap-coadă.
// Șterge fanii, voturile, mesajele, emailurile, contoarele și profilurile de fan,
// eliberează biletele (biletele rămân) și pune concertele pe „înainte”.
import { collection, deleteField, doc, getDocs, writeBatch } from 'firebase/firestore';
import { db } from './firebase';

async function wipe(ref) {
  const snap = await getDocs(ref);
  for (let i = 0; i < snap.docs.length; i += 400) {
    const b = writeBatch(db);
    snap.docs.slice(i, i + 400).forEach((d) => b.delete(d.ref));
    await b.commit();
  }
  return snap.size;
}

export async function resetDemo(concerts) {
  let n = 0;
  for (const c of concerts) {
    for (const col of ['fans', 'votes', 'messages', 'emails', 'origins', 'tally']) {
      // Emailurile le poate șterge doar contul echipei; în intrarea demo le sărim
      try { n += await wipe(collection(db, 'concerts', c.id, col)); } catch (e) { if (col !== 'emails') throw e; }
    }
    const tickets = await getDocs(collection(db, 'concerts', c.id, 'tickets'));
    const used = tickets.docs.filter((t) => t.data().claimedBy || t.data().voted);
    for (let i = 0; i < used.length; i += 400) {
      const b = writeBatch(db);
      used.slice(i, i + 400).forEach((t) => b.update(t.ref, { claimedBy: null, claimedAt: deleteField(), fanNumber: deleteField(), voted: deleteField() }));
      await b.commit();
    }
    const b = writeBatch(db);
    // din meta: doar contorul de fani și simularea; fundalul (meta/bg) și grafica cardului (meta/card) rămân
    b.delete(doc(db, 'concerts', c.id, 'meta', 'counter'));
    b.delete(doc(db, 'concerts', c.id, 'meta', 'sim'));
    b.update(doc(db, 'concerts', c.id), {
      status: 'pre', winner: null, sim: deleteField(), showCities: false, 'lightShow.on': false, giveaway: deleteField(),
      step: 0, screen: c.night ? 'bg' : null,
    });
    // seara: niciun artist curent, se pornește din nou cu „Începe seara”
    if (c.night) b.update(doc(db, 'nights', c.night), { current: null, break: false });
    await b.commit();
  }
  n += await wipe(collection(db, 'profiles'));
  return n;
}
