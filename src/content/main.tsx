import * as React from 'react';
import { createRoot } from 'react-dom/client';
import shadowStyles from '../styles/globals.css?inline';
import { ContentApp } from './ContentApp';

export function mountTranslateEtsShadowApp() {
  const existing = document.getElementById('translate-ets-host');
  if (existing) {
    existing.remove();
  }

  const shadowHost = document.createElement('div');
  shadowHost.id = 'translate-ets-host';
  shadowHost.style.cssText =
    'position: fixed; top: 0; left: 0; width: 0; height: 0; z-index: 2147483647; pointer-events: none;';

  const shadowRoot = shadowHost.attachShadow({ mode: 'open' });

  const styleEl = document.createElement('style');
  styleEl.textContent = shadowStyles;

  const appRoot = document.createElement('div');
  appRoot.id = 'ets-shadow-container';
  appRoot.style.cssText = 'pointer-events: auto;';

  shadowRoot.appendChild(styleEl);
  shadowRoot.appendChild(appRoot);
  document.documentElement.appendChild(shadowHost);

  createRoot(appRoot).render(
    <React.StrictMode>
      <ContentApp shadowHost={shadowHost} />
    </React.StrictMode>
  );
}

mountTranslateEtsShadowApp();
