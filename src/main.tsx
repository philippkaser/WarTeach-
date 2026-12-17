import '@fontsource/cinzel/400.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/cinzel/900.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import { aiNextAction } from './game/ai';
import * as queries from './game/queries';
import { useStore } from './store';
import { useTutorial } from './tutorial/tutorial';

// Handy for debugging and automated browser tests in development builds only.
if (import.meta.env.DEV) Object.assign(window, { __wt: { useStore, useTutorial, aiNextAction, queries } });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
