/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

function bootstrapCursorStyleAuthFromQuery() {
  if (typeof window === 'undefined') return;

  const params = new URLSearchParams(window.location.search);
  const encodedAuth = params.get('cursor_auth');
  if (!encodedAuth) return;

  try {
    const json = atob(encodedAuth);
    const parsed = JSON.parse(json);
    if (parsed && typeof parsed === 'object') {
      window.__CURSOR_STYLE_AUTH__ = parsed;
    }
  } catch {
    // Ignore malformed payload.
  }
}

bootstrapCursorStyleAuthFromQuery();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
