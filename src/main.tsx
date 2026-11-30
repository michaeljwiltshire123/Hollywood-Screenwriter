import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ensurePwaIconFallbacks } from './lib/pwa/reelIconFallback';
import './index.css';

ensurePwaIconFallbacks();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
