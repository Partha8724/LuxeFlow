import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// If a product photo fails to load, show a neutral placeholder instead of a broken image.
window.addEventListener(
  'error',
  (e) => {
    const el = e.target;
    if (el instanceof HTMLImageElement && !el.dataset.fallback) {
      el.dataset.fallback = '1';
      el.srcset = '';
      el.src = '/placeholder.svg';
    }
  },
  true,
);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
