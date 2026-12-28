import { StrictMode, Profiler } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './index.css';
import App from './App.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      {import.meta.env.VITE_ACADEMIC === '1' && <div className="text-center text-xs font-semibold bg-amber-100 text-amber-950 py-1">Academic demonstration - fictional service areas and staff. Use test photos and fictional details only.</div>}
      {import.meta.env.VITE_PERF === '1' ? (
        <Profiler
          id="app"
          onRender={(_, phase, duration) =>
            performance.measure('react-' + phase, { start: performance.now() - duration, duration })
          }
        >
          <App />
        </Profiler>
      ) : (
        <App />
      )}
    </BrowserRouter>
  </StrictMode>,
);

// Font delivery may be offline. Let the shell paint in its fallback stack first.
window.addEventListener(
  'load',
  () => {
    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href =
      'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap';
    document.head.append(style);
  },
  { once: true },
);
