import { useEffect, useLayoutEffect, useState } from 'react';

export function Logo({ size = 24, mono }) {
  return (
    <span className="logo" style={{ fontSize: size }}>
      BIS<b style={mono ? { color: 'inherit' } : undefined}>!</b>
    </span>
  );
}

export function Live() {
  return <span className="live"><i />LIVE</span>;
}

export function Beams() {
  return (
    <div className="beams" aria-hidden="true">
      <i style={{ left: '14%', transform: 'rotate(-18deg)' }} />
      <i className="b2" style={{ left: '44%', transform: 'rotate(4deg)' }} />
      <i style={{ left: '72%', transform: 'rotate(20deg)' }} />
    </div>
  );
}

export function Check({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="8" fill="var(--verde)" />
      <path d="M4.5 8.3l2.2 2.2 4.8-4.8" stroke="var(--noapte)" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// Show de lumini: ecran complet, culoarea trece lin, iar pulsul e sincronizat
// pe ceas, ca toate telefoanele din sală (și ecranul mare) să respire deodată.
export const PULSE_MS = 2000;
export function pulseDelay() { return `-${Date.now() % (PULSE_MS * 2)}ms`; }

// Configurația luminilor din concerts/{id}.lightShow: { on, color, colors[], mode, hz }
// mode 'pulse' = puls lent (culorile se schimbă la fiecare puls); 'strobe' = flash scurt, apoi negru,
// cu culorile pe rând. Maximum 3 flashuri pe secundă (limita sigură pentru persoanele fotosensibile).
export const STROBE_MAX = 3;
export function lightCfg(ls, fallback) {
  const colors = (Array.isArray(ls?.colors) && ls.colors.length ? ls.colors : [ls?.color || fallback]).filter(Boolean).slice(0, 4);
  const mode = ls?.mode === 'strobe' ? 'strobe' : 'pulse';
  const hz = Math.min(STROBE_MAX, Math.max(1, Number(ls?.hz) || 2));
  return { colors: colors.length ? colors : [fallback || '#FF3B5C'], mode, hz };
}
// Ce culoare e acum, calculat din ceas (la fel pe toate telefoanele și pe ecranul mare)
export function lightFrame(cfg, now = Date.now()) {
  const n = cfg.colors.length;
  if (cfg.mode === 'strobe') {
    const half = 1000 / (cfg.hz * 2);
    const s = Math.floor(now / half);
    const on = s % 2 === 0;
    return { strobe: true, on, color: on ? cfg.colors[Math.floor(s / 2) % n] : '#000000', key: s };
  }
  const k = Math.floor(now / (PULSE_MS * 2));
  return { strobe: false, on: true, color: cfg.colors[k % n], key: n > 1 ? k : 0 };
}
export function useLightFrame(cfg) {
  const [, tick] = useState(0);
  const animated = cfg.mode === 'strobe' || cfg.colors.length > 1;
  const sig = `${cfg.mode}|${cfg.hz}|${cfg.colors.join(',')}`;
  useEffect(() => {
    if (!animated) return undefined;
    let raf; let last = null;
    const loop = () => {
      const k = lightFrame(cfg).key;
      if (k !== last) { last = k; tick((x) => x + 1); }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [sig, animated]); // eslint-disable-line react-hooks/exhaustive-deps
  return lightFrame(cfg);
}
function prefersCalm() {
  try {
    if (sessionStorage.getItem('bis-calm') === '1') return true;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch { return false; }
}

export function LightShow({ ls, color, label }) {
  const [delay] = useState(pulseDelay);
  const [calm, setCalm] = useState(prefersCalm);
  const base = lightCfg(ls || { color }, color);
  // Cine a ales „fără flash” vede pulsul lent, în aceleași culori
  const cfg = calm && base.mode === 'strobe' ? { ...base, mode: 'pulse' } : base;
  const f = useLightFrame(cfg);
  useEffect(() => {
    let lock;
    const get = () => {
      if ('wakeLock' in navigator && document.visibilityState === 'visible') navigator.wakeLock.request('screen').then((l) => { lock = l; }).catch(() => {});
    };
    get();
    document.addEventListener('visibilitychange', get);
    return () => { document.removeEventListener('visibilitychange', get); if (lock) lock.release().catch(() => {}); };
  }, []);
  const toggleCalm = () => {
    const v = !calm; setCalm(v);
    try { sessionStorage.setItem('bis-calm', v ? '1' : '0'); } catch { /* */ }
  };
  return (
    <div className={`lightshow ${f.strobe ? 'strobe' : ''}`} style={{ '--ls': f.color, backgroundColor: f.color, animationDelay: delay }}>
      {base.mode === 'strobe' && (
        <button className="ls-calm" onClick={toggleCalm}>{calm ? 'Pornește flashurile' : 'Fără flash pe telefonul meu'}</button>
      )}
      <div className="ls-mid anton">BIS!</div>
      {label && <div className="ls-bot">{label}</div>}
    </div>
  );
}

// Reflector care se mută pe elementul pe care trebuie să-l completezi acum.
// La intrare, lumina pornește mare, din centru, apoi „aterizează” pe țintă.
export function Spotlight({ target, watch }) {
  const [pos, setPos] = useState(null);
  const [landed, setLanded] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLanded(true), 900); return () => clearTimeout(t); }, []);
  useEffect(() => {
    const el = target?.current;
    if (!el) { setPos(null); return undefined; }
    const upd = () => {
      const r = el.getBoundingClientRect();
      setPos({ x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height });
    };
    upd();
    el.classList.add('lit');
    window.addEventListener('resize', upd);
    window.addEventListener('scroll', upd, { passive: true });
    return () => { el.classList.remove('lit'); window.removeEventListener('resize', upd); window.removeEventListener('scroll', upd); };
  }, [target, watch]);
  if (!pos) return null;
  const vw = window.innerWidth, vh = window.innerHeight;
  const p = landed ? pos : { x: vw / 2, y: vh / 2, w: vw * 1.2, h: vh };
  return (
    <div
      className={`spot ${landed ? 'landed' : ''}`}
      aria-hidden="true"
      style={{ '--sx': `${p.x}px`, '--sy': `${p.y}px`, '--sw': `${p.w / 2 + 34}px`, '--sh': `${p.h / 2 + 30}px`, '--bx': `${vw * 0.5}px` }}
    >
      <div className="spot-beam" />
    </div>
  );
}
