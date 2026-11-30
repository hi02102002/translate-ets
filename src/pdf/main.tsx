import * as React from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/globals.css';
import './pdf-layer.css';
import '../content/main';
import { PdfReaderApp } from './PdfReaderApp';

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <PdfReaderApp />
    </React.StrictMode>
  );
}
