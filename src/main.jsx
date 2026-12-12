import React, { Suspense, lazy } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import '@fontsource/anton';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import './styles.css';
import Fan, { NightFan } from './pages/Fan';
import Screen, { NightScreen } from './pages/Screen';
import Admin from './pages/Admin';
import Wrap from './pages/Wrap';
import Report from './pages/Report';
import { Logo } from './ui';

const Sim = lazy(() => import('./screen/Sim'));

function Home() {
  return (
    <div className="home">
      <Logo size={120} />
      <p className="anton home-tag">PUBLICUL CERE BIS.</p>
      <p className="muted">Scanează codul QR de la concert ca să intri.</p>
      <Link className="btn sec small" to="/admin">Panoul artistului</Link>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/c/:concertId" element={<Fan />} />
      <Route path="/s/:nightId" element={<NightFan />} />
      <Route path="/screen/seara/:nightId" element={<NightScreen />} />
      <Route path="/screen/:concertId" element={<Screen />} />
      <Route path="/sim/:nightId" element={<Suspense fallback={null}><Sim /></Suspense>} />
      <Route path="/admin" element={<Admin />} />
      <Route path="/admin/raport/:nightId" element={<Report />} />
      <Route path="/admin/raport" element={<Report />} />
      <Route path="/wrap" element={<Wrap />} />
      <Route path="*" element={<Home />} />
    </Routes>
  </BrowserRouter>,
);
