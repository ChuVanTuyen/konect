import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createApiClient } from '@konect/shared';
import './styles.css';

const api = createApiClient('/api');

function App() {
  const [status, setStatus] = useState('Checking connection…');

  useEffect(() => {
    let active = true;
    api.health().then(
      health => { if (active) setStatus(`${health.service}: ${health.status}`); },
      () => { if (active) setStatus('API unavailable'); }
    );
    return () => { active = false; };
  }, []);

  return (
    <main>
      <p className="eyebrow">KONECT / ADMIN</p>
      <h1>Dashboard</h1>
      <p>Manage your community from one place.</p>
      <section><h2>API status</h2><p>{status}</p></section>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
