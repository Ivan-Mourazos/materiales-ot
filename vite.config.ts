import { cpSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Deja en public/pdfjs/<versión>/ los recursos que el visor de documentos pide aparte (ver
 * src/client/components/visor/pdfjsCliente.ts). No se guardan en git: salen del propio paquete, así
 * que siempre van con su versión. Se hace al leer esta configuración para que sirva igual en
 * `pnpm dev` y en `pnpm build`, antes de que Vite mire qué hay en public/.
 */
function prepararRecursosPdfjs() {
  const paquete = path.dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));
  const { version } = JSON.parse(readFileSync(path.join(paquete, 'package.json'), 'utf8'));
  const raiz = fileURLToPath(new URL('./public/pdfjs/', import.meta.url));
  const destino = path.join(raiz, version);
  const carpetas = ['wasm', 'cmaps', 'standard_fonts', 'iccs'];
  if (carpetas.every((carpeta) => existsSync(path.join(destino, carpeta)))) return;
  rmSync(raiz, { recursive: true, force: true });
  for (const carpeta of carpetas) {
    cpSync(path.join(paquete, carpeta), path.join(destino, carpeta), { recursive: true });
  }
}

prepararRecursosPdfjs();

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true
  }
});
