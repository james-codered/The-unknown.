import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { GlbInspector } from './components/GlbInspector.tsx';
import './index.css';

function isInspectorMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.hash === '#inspector' ||
    new URLSearchParams(window.location.search).has('inspector')
  );
}

function Root() {
  const [inspector, setInspector] = useState<boolean>(() => isInspectorMode());

  useEffect(() => {
    const sync = () => setInspector(isInspectorMode());
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, []);

  if (inspector) {
    return (
      <GlbInspector
        onExit={() => {
          if (window.location.hash === '#inspector') {
            window.location.hash = '';
          } else {
            const url = new URL(window.location.href);
            url.searchParams.delete('inspector');
            window.history.replaceState({}, '', url.toString());
          }
          setInspector(false);
        }}
      />
    );
  }

  return <App />;
}

createRoot(document.getElementById('root')!).render(<Root />);
