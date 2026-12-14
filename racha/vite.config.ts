import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const BASE = '/racha/';
const BROWSERS = ['es2020', 'chrome87', 'edge88', 'firefox78', 'safari14', 'ios14'];
const ROOT = fileURLToPath(new URL('.', import.meta.url));

/** Lista os arquivos de `public/` (ícones, manifesto) para o cache offline. */
function publicFiles(dir = join(ROOT, 'public'), root = dir): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? publicFiles(path, root) : [relative(root, path)];
  });
}

/**
 * Gera o service worker (`sw.js`) com a lista exata de arquivos do build, para
 * o app abrir mesmo sem internet. A versão muda sempre que algum arquivo muda.
 */
function serviceWorker(): Plugin {
  return {
    name: 'racha-service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const hash = createHash('sha256');
      const files = Object.values(bundle)
        .filter((item) => !item.fileName.endsWith('.map'))
        .sort((a, b) => a.fileName.localeCompare(b.fileName))
        .map((item) => {
          hash.update(item.fileName).update(item.type === 'chunk' ? item.code : item.source);
          return item.fileName;
        });
      const statics = publicFiles();
      for (const file of statics) hash.update(file).update(readFileSync(join(ROOT, 'public', file)));

      const source = readFileSync(join(ROOT, 'sw', 'sw.js'), 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__PRECACHE__', JSON.stringify([...files, ...statics].sort()));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  root: ROOT,
  base: BASE,
  plugins: [react(), serviceWorker()],
  build: {
    outDir: join(ROOT, '..', 'public', 'racha'),
    emptyOutDir: true,
    // Celulares mais antigos também (iPhone com iOS 14+, Android com Chrome 87+).
    // Com navegadores explícitos o minificador de CSS mantém os prefixos e as
    // alternativas (vh antes de dvh, cor sólida antes de color-mix) em vez de
    // descartá-los.
    target: BROWSERS,
    cssTarget: BROWSERS,
    // Bibliotecas em arquivos separados: uma atualização do app não obriga
    // ninguém a baixar o Firebase e o React de novo.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'firebase', test: /node_modules[\\/](@firebase|firebase|re2js|idb)[\\/]/, priority: 2 },
            { name: 'vendor', test: /node_modules[\\/]/, priority: 1 },
          ],
        },
      },
    },
    chunkSizeWarningLimit: 700,
  },
  server: {
    port: 5173,
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'node',
  },
});
