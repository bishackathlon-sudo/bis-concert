// Panoul luminilor: culori alese liber (până la 4), puls lent sau stroboscop, viteza flashurilor.
// Fiecare salvare e o scriere pe concerts/{id}, pe care o citesc toate telefoanele: de aceea
// schimbările se trimit grupat, la 0,5 s după ultima atingere (nu la fiecare mișcare a cursorului).
import { useEffect, useRef, useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { themeOf } from './data';
import { STROBE_MAX, lightCfg, useLightFrame } from './ui';

export default function LightControls({ concert }) {
  const t = themeOf(concert);
  const saved = lightCfg(concert.lightShow, t.acc);
  const [draft, setDraft] = useState(saved);
  const dirty = useRef(false);
  const timer = useRef(null);
  const savedSig = `${saved.mode}|${saved.hz}|${saved.colors.join(',')}`;

  // Dacă altcineva schimbă luminile din alt panou, preluăm (doar când nu editezi tu)
  useEffect(() => { if (!dirty.current) setDraft(saved); }, [savedSig]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => clearTimeout(timer.current), []);

  function change(next) {
    const d = { ...draft, ...next };
    setDraft(d);
    dirty.current = true;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      updateDoc(doc(db, 'concerts', concert.id), {
        'lightShow.colors': d.colors, 'lightShow.color': d.colors[0], 'lightShow.mode': d.mode, 'lightShow.hz': d.hz,
      }).catch(console.error).finally(() => { dirty.current = false; });
    }, 500);
  }
  const setColor = (i, c) => change({ colors: draft.colors.map((x, k) => (k === i ? c : x)) });
  const remove = (i) => change({ colors: draft.colors.filter((_, k) => k !== i) });
  const add = () => change({ colors: [...draft.colors, draft.colors.length === 1 ? (t.acc2 !== draft.colors[0] ? t.acc2 : '#F6F2FA') : '#F6F2FA'] });

  const f = useLightFrame(draft);
  return (
    <div className="lc" style={{ '--lc': draft.colors[0] }}>
      <div className="lc-row">
        {draft.colors.map((c, i) => (
          <div className="lc-sw" key={i}>
            <input type="color" value={c} onChange={(e) => setColor(i, e.target.value)} aria-label={`Culoarea ${i + 1}`} />
            {draft.colors.length > 1 && <button className="lc-x" onClick={() => remove(i)} aria-label="Scoate culoarea">×</button>}
          </div>
        ))}
        {draft.colors.length < 4 && <button className="lc-add" onClick={add} aria-label="Adaugă o culoare">+</button>}
      </div>
      <div className="lc-modes">
        <button className={draft.mode === 'pulse' ? 'on' : ''} onClick={() => change({ mode: 'pulse' })}>Puls lent</button>
        <button className={draft.mode === 'strobe' ? 'on' : ''} onClick={() => change({ mode: 'strobe' })}>Stroboscop</button>
      </div>
      {draft.mode === 'strobe' && (
        <>
          <label className="lc-spd">
            <span>Viteză</span>
            <input type="range" min="1" max={STROBE_MAX} step="0.5" value={draft.hz} onChange={(e) => change({ hz: Number(e.target.value) })} />
            <b>{String(draft.hz).replace('.', ',')} flash/s</b>
          </label>
          <p className="lc-warn">Maximum {STROBE_MAX} flashuri pe secundă, limita sigură pentru persoanele fotosensibile. Anunță efectul în sală înainte. Fiecare fan îl poate opri pe telefonul lui.</p>
        </>
      )}
      <div className={`lc-prev ${f.strobe ? 'strobe' : ''}`} style={{ backgroundColor: f.color }}>PREVIZUALIZARE</div>
    </div>
  );
}

// Textul scurt de sub butonul mare din fluxul serii
export function lightsLabel(ls, fallback) {
  const c = lightCfg(ls, fallback);
  const n = c.colors.length > 1 ? `${c.colors.length} culori` : 'o culoare';
  return c.mode === 'strobe' ? `Stroboscop, ${String(c.hz).replace('.', ',')} flash/s, ${n}.` : `Puls lent, ${n}.`;
}
