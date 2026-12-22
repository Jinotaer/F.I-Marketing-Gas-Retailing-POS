import * as React from 'react';
import * as ReactDOM from 'react-dom/client';
import { App } from './App';
import './index.css';

// Ensure browser tab title & favicon always reflect F.I Marketing (clearing any stale SW from other localhost apps)
document.title = 'F.I Marketing — Gas Retailing POS';
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then((registrations) => {
    registrations.forEach((registration) => {
      registration.unregister();
    });
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
