import { build } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const distDir = resolve(rootDir, 'dist');

function createManifest(prefix = '') {
  return {
    manifest_version: 3,
    name: 'Translate ETS — Google, Dunno & AI Context',
    short_name: 'Translate ETS',
    version: '2.1.1',
    description:
      'Bôi từ và dịch nhanh kết hợp Google Translate API, Từ điển Dunno, AI dịch theo ngữ cảnh (OpenAI-compatible) và Trình đọc PDF tương tác.',
    icons: {
      16: `${prefix}icons/icon16.png`,
      32: `${prefix}icons/icon32.png`,
      48: `${prefix}icons/icon48.png`,
      128: `${prefix}icons/icon128.png`
    },
    permissions: ['storage', 'contextMenus', 'activeTab'],
    host_permissions: ['<all_urls>'],
    content_security_policy: {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';"
    },
    background: {
      service_worker: `${prefix}service-worker.js`,
      type: 'module'
    },
    action: {
      default_title: 'Translate ETS — Dịch nhanh, Đọc PDF & Cài đặt',
      default_popup: `${prefix}popup.html`,
      default_icon: {
        16: `${prefix}icons/icon16.png`,
        32: `${prefix}icons/icon32.png`,
        48: `${prefix}icons/icon48.png`,
        128: `${prefix}icons/icon128.png`
      }
    },
    options_page: `${prefix}options.html`,
    options_ui: {
      page: `${prefix}options.html`,
      open_in_tab: true
    },
    content_scripts: [
      {
        matches: ['<all_urls>'],
        js: [`${prefix}content.js`],
        run_at: 'document_idle',
        all_frames: true
      }
    ],
    web_accessible_resources: [
      {
        resources: [
          `${prefix}icons/*`,
          `${prefix}pdf-reader.html`,
          `${prefix}pdf.worker.min.mjs`,
          `${prefix}wasm/*`,
          `${prefix}standard_fonts/*`
        ],
        matches: ['<all_urls>']
      }
    ],
    commands: {
      'translate-selection': {
        suggested_key: {
          default: 'Alt+Q',
          mac: 'Alt+Q'
        },
        description: 'Dịch văn bản đang bôi đen trên trang'
      }
    }
  };
}

async function runBuild() {
  console.log('1/3 Building Popup, Options & PDF Reader React apps...');
  await build({
    configFile: resolve(rootDir, 'vite.config.ts'),
    logLevel: 'info'
  });

  console.log('2/3 Building Content Script (React + shadcn/ui + inline Shadow DOM CSS)...');
  await build({
    configFile: false,
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { '@': resolve(rootDir, 'src') }
    },
    define: {
      'process.env.NODE_ENV': JSON.stringify('production')
    },
    build: {
      outDir: distDir,
      emptyOutDir: false,
      lib: {
        entry: resolve(rootDir, 'src/content/main.tsx'),
        name: 'TranslateEtsContent',
        formats: ['iife'],
        fileName: () => 'content.js'
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true
        }
      }
    }
  });

  console.log('3/3 Building Background Service Worker...');
  await build({
    configFile: false,
    resolve: {
      alias: { '@': resolve(rootDir, 'src') }
    },
    build: {
      outDir: distDir,
      emptyOutDir: false,
      lib: {
        entry: resolve(rootDir, 'src/background/service-worker.ts'),
        formats: ['es'],
        fileName: () => 'service-worker.js'
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true
        }
      }
    }
  });

  // Copy icons, PDF.js worker, WASM decoders (JBIG2/OpenJPEG/QCMS) & standard fonts into dist
  fs.cpSync(resolve(rootDir, 'icons'), resolve(distDir, 'icons'), { recursive: true });
  fs.copyFileSync(
    resolve(rootDir, 'node_modules/pdfjs-dist/build/pdf.worker.min.mjs'),
    resolve(distDir, 'pdf.worker.min.mjs')
  );
  fs.cpSync(resolve(rootDir, 'node_modules/pdfjs-dist/wasm'), resolve(distDir, 'wasm'), {
    recursive: true
  });
  fs.cpSync(
    resolve(rootDir, 'node_modules/pdfjs-dist/standard_fonts'),
    resolve(distDir, 'standard_fonts'),
    { recursive: true }
  );

  // Write dist/manifest.json
  fs.writeFileSync(
    resolve(distDir, 'manifest.json'),
    JSON.stringify(createManifest(''), null, 2)
  );

  // Write root manifest.json pointing to dist/
  fs.writeFileSync(
    resolve(rootDir, 'manifest.json'),
    JSON.stringify(createManifest('dist/'), null, 2)
  );

  // Also mirror built artifacts into src/ in case user loaded ~/Documents/translate-ets/src
  const srcDir = resolve(rootDir, 'src');
  fs.writeFileSync(
    resolve(srcDir, 'manifest.json'),
    JSON.stringify(createManifest(''), null, 2)
  );
  fs.copyFileSync(resolve(distDir, 'content.js'), resolve(srcDir, 'content.js'));
  fs.copyFileSync(resolve(distDir, 'service-worker.js'), resolve(srcDir, 'service-worker.js'));
  fs.copyFileSync(resolve(distDir, 'popup.html'), resolve(srcDir, 'popup.html'));
  fs.copyFileSync(resolve(distDir, 'options.html'), resolve(srcDir, 'options.html'));
  fs.copyFileSync(resolve(distDir, 'pdf-reader.html'), resolve(srcDir, 'pdf-reader.html'));
  fs.copyFileSync(
    resolve(distDir, 'pdf.worker.min.mjs'),
    resolve(srcDir, 'pdf.worker.min.mjs')
  );
  fs.cpSync(resolve(distDir, 'assets'), resolve(srcDir, 'assets'), { recursive: true });
  fs.cpSync(resolve(distDir, 'icons'), resolve(srcDir, 'icons'), { recursive: true });
  fs.cpSync(resolve(distDir, 'wasm'), resolve(srcDir, 'wasm'), { recursive: true });
  fs.cpSync(resolve(distDir, 'standard_fonts'), resolve(srcDir, 'standard_fonts'), {
    recursive: true
  });

  console.log('\n✅ Build complete! Output ready in dist/ (and synced to root & src/).');
}

runBuild().catch((err) => {
  console.error('Build failed:', err);
  process.exit(1);
});
