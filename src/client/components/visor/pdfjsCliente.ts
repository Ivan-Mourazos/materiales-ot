import type { PDFWorker } from 'pdfjs-dist';
// Con `?url`, Vite publica el worker con hash: siempre es el de esta versión.
import rutaWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

// ─── pdf.js en el navegador ──────────────────────────────────────────────────
// Se carga con import() la primera vez que se abre un visor, no con la web:
// son cientos de KB que la mayoría de visitas no necesita.
//
// Un solo worker para todos los documentos. Por defecto pdf.js levanta uno por
// documento, y pasando documentos con las flechas serían arranques de
// worker en cadena. Al que se le pasa un worker de fuera, pdf.js no lo destruye
// al cerrar el documento: vive lo que vive la pestaña.

type PdfJs = typeof import('pdfjs-dist');

/** Los recursos que pdf.js pide aparte. Los deja en `public/pdfjs/<versión>/`
 *  vite.config.ts. Sin `wasmUrl`, los escaneos en JBIG2 salen en blanco; los
 *  cmaps y las fuentes son para los PDF que no traen las suyas. La versión va
 *  en la ruta porque el servidor manda `public/` con caché de un año. */
export function recursosPdfjs(version: string) {
  const base = `/pdfjs/${version}`;
  return {
    wasmUrl: `${base}/wasm/`,
    cMapUrl: `${base}/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${base}/standard_fonts/`,
    iccUrl: `${base}/iccs/`
  };
}

let modulo: Promise<PdfJs> | null = null;
let worker: PDFWorker | null = null;

export function cargarPdfJs(): Promise<PdfJs> {
  modulo ??= import('pdfjs-dist')
    .then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = rutaWorker;
      return pdfjs;
    })
    .catch((e) => {
      // Que un fallo de red al cargarlo no deje el visor muerto hasta recargar.
      modulo = null;
      throw e;
    });
  return modulo;
}

export async function workerCompartido(): Promise<PDFWorker> {
  const pdfjs = await cargarPdfJs();
  if (!worker) {
    const creado = new pdfjs.PDFWorker();
    worker = creado;
    // Un worker que no arranca no se queda para siempre: el siguiente
    // documento que se abra lo vuelve a intentar.
    creado.promise.catch(() => {
      if (worker === creado) worker = null;
    });
  }
  return worker;
}
