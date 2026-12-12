// „De unde ești?” pe ecranul mare: România se aprinde oraș cu oraș, apoi camera se retrage
// într-un glob din puncte unde se aprinde diaspora. Fiecare lumină e un fan.
// Date: cele 10 contoare din concerts/{id}/origins + ultimii 8 fani (pentru lista din stânga).
// ?demo=1 → fani simulați local, nu scrie nimic în baza de date.
import { useEffect, useRef, useState } from 'react';
import { collection, limit, orderBy, query } from 'firebase/firestore';
import { QRCodeSVG } from 'qrcode.react';
import { db, useQueryData } from '../firebase';
import { useOrigins } from '../origins';
import { COUNTRIES, PLACES, PLACE_BY_KEY, countryName, findPlace } from '../places';
import { Logo } from '../ui';
import { themeOf, themeVars } from '../data';
import { startEngine } from './fanMapEngine';

export default function FanMap({ concert, fanUrl, demo }) {
  const origins = useOrigins(demo ? null : concert.id);
  const lastFans = useQueryData(demo ? null : `fm-last-${concert.id}`,
    () => query(collection(db, 'concerts', concert.id, 'fans'), orderBy('joinedAt', 'desc'), limit(8)));
  const wrapRef = useRef(null);
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const hudRef = useRef({});
  const engineRef = useRef(null);
  const [ready, setReady] = useState(false);
  // Până se strâng date reale (min. 3 orașe) arătăm animația demo, marcată „Exemplu”
  const fewData = !demo && origins.ready && Object.keys(origins.counts).length < 3;
  const runDemo = demo || fewData;
  const waiting = !demo && !origins.ready;

  // Pornește motorul hărții după ce se încarcă punctele hărții (import separat, doar aici)
  useEffect(() => {
    let stop = false;
    if (waiting) return undefined;
    import('../geo/mapData').then(({ default: geo }) => {
      if (stop) return;
      const venue = findPlace(concert.city) || PLACE_BY_KEY['ro-bucuresti'];
      engineRef.current = startEngine({
        geo, venue, demo: runDemo, acc: themeOf(concert).acc,
        canvas: canvasRef.current, stage: stageRef.current, wrap: wrapRef.current, hud: hudRef.current,
        places: PLACES, countries: COUNTRIES,
      });
      setReady(true);
    });
    return () => { stop = true; engineRef.current?.stop(); engineRef.current = null; };
  }, [concert.city, concert.theme, runDemo, waiting]);

  useEffect(() => { if (ready && !runDemo) engineRef.current?.setCounts(origins.counts); }, [ready, runDemo, origins.counts]);

  useEffect(() => {
    if (!ready || runDemo) return;
    engineRef.current?.setFeed(lastFans.map((f) => {
      const where = f.city ? `${f.city}${f.country && f.country !== 'RO' ? ` · ${countryName(f.country)}` : ''}` : 'în sală';
      return `${f.nickname} · ${where}`;
    }));
  }, [ready, runDemo, lastFans]);

  const h = (k) => (el) => { hudRef.current[k] = el; };
  return (
    <div className="fm-wrap" ref={wrapRef} style={themeVars(concert)}>
      <div className="fm-stage" ref={stageRef}>
        <canvas ref={canvasRef} />
        <div className="fm-hud fm-brand">
          <Logo size={72} />
          <span className="fm-live">LIVE ACUM</span>
          <div className="fm-art">{concert.artist.toUpperCase()} · {concert.city.toUpperCase()}</div>
        </div>
        <div className="fm-hud fm-q" ref={h('q')}>
          <h1>DE UNDE<br />EȘTI?</h1>
        </div>
        <div className="fm-hud fm-side" ref={h('side')}>
          <div className="fm-total" ref={h('total')}>0</div>
          <div className="fm-unit">FANI</div>
          <div className="fm-mini">
            <div><b ref={h('nCities')}>0</b><span>orașe</span></div>
            <div><b ref={h('nCountries')}>0</b><span>țări</span></div>
          </div>
          {/* păstrate pentru motor, ascunse: ecranul arată doar ce se citește de la 10 metri */}
          <div className="fm-hidden" ref={h('listT')} />
          <div className="fm-hidden" ref={h('list')} />
          <div className="fm-far" ref={h('far')} />
        </div>
        <div className="fm-hud fm-feed" ref={h('feed')} />
        <div className="fm-hud fm-cap" ref={h('cap')} />
        <div className="fm-hud fm-qr" ref={h('qr')}>
          <div className="fm-qrbox"><QRCodeSVG value={fanUrl} size={164} bgColor="#F6F2FA" fgColor="#0D0A14" level="M" /></div>
          <div>APRINDE-ȚI<br />ORAȘUL</div>
        </div>
        <div className="fm-hud fm-end" ref={h('end')}>
          <div><h2 ref={h('endN')}>0 FANI</h2><p ref={h('endP')} /></div>
        </div>
        {(demo || fewData) && <div className="fm-hud fm-demo">Demo</div>}
        <div className="fm-fade" ref={h('fade')} />
      </div>
    </div>
  );
}
