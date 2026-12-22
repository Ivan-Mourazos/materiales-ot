import { useEffect, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { crearCacheDocumentos, escalaParaEncaje, TOPE_PIXEL_RATIO, type Medidas } from '../../visorPdf';
import { cargarPdfJs, recursosPdfjs, workerCompartido } from './pdfjsCliente';

/** Cinco: el que se ve, sus dos vecinos precargados y dos para volver atrás. */
const TOPE_DOCUMENTOS = 5;

/** Lo que guarda la caché: el documento y cómo cerrarlo. En pdf.js 6 quien
 *  cierra es la tarea de carga, no el documento. */
interface Abierto {
  doc: PDFDocumentProxy;
  destroy(): Promise<void>;
}

// SIN RANGE Y SIN STREAM. Las rutas que sirven el PDF no entienden `Range`:
// pdf.js haría una petición de sondeo para nada. Pedido entero en un GET
// normal, la caché del navegador (Cache-Control de 10 min, ya puesto en la
// ruta) lo sirve de disco la segunda vez.
const cache = crearCacheDocumentos<Abierto>(async (url) => {
  const [pdfjs, worker] = await Promise.all([cargarPdfJs(), workerCompartido()]);
  const tarea = pdfjs.getDocument({
    url,
    worker,
    disableRange: true,
    disableStream: true,
    ...recursosPdfjs(pdfjs.version)
  });
  const doc = await tarea.promise;
  return { doc, destroy: () => tarea.destroy() };
}, TOPE_DOCUMENTOS);

/** Lo deja abierto sin enseñarlo: para el siguiente de la lista. No lo fija:
 *  una precarga que nadie llega a mirar es lo primero que debe salir. */
export function precargarPdf(url: string): void {
  cache.obtener(url).catch(() => {});
}

interface Estado {
  url: string;
  doc: PDFDocumentProxy | null;
  error: boolean;
}

/** El documento de `url`, o null mientras carga. Al cambiar de url se ve
 *  vacío al momento (no el documento anterior): la comparación de `url` de
 *  abajo lo resuelve sin un setState dentro del efecto. */
export function usePdfDoc(url: string): { doc: PDFDocumentProxy | null; error: boolean } {
  const [estado, setEstado] = useState<Estado>({ url, doc: null, error: false });
  useEffect(() => {
    let vivo = true;
    // Fijado ANTES de pedirlo: mientras se vea no lo puede cerrar la caché.
    const soltar = cache.fijar(url);
    cache.obtener(url).then(
      ({ doc }) => {
        if (vivo) setEstado({ url, doc, error: false });
      },
      () => {
        if (vivo) setEstado({ url, doc: null, error: true });
      }
    );
    return () => {
      vivo = false;
      soltar();
    };
  }, [url]);
  return estado.url === url ? estado : { doc: null, error: false };
}

// Las vistas previas van de una en una: abrir de golpe todos los PDF de un
// artículo retrasaría el que se quiera ver mientras tanto.
let turno: Promise<unknown> = Promise.resolve();

/** Pinta la primera página en `lienzo`, a la escala en que cabe en `hueco`.
 *  Siempre al doble de resolución: tan pequeñas, las líneas finas de un plano se
 *  emborronan a tamaño justo. Devuelve false si ya no hace falta (`senal` cancelada antes de acabar). */
export function pintarPrimeraPagina(
  url: string,
  lienzo: HTMLCanvasElement,
  hueco: Medidas,
  senal: AbortSignal
): Promise<boolean> {
  const tarea = turno.then(async () => {
    if (senal.aborted) return false;
    // Fijado mientras se pinta; después puede salir de la caché como cualquiera.
    const soltar = cache.fijar(url);
    try {
      const { doc } = await cache.obtener(url);
      const pagina = await doc.getPage(1);
      if (senal.aborted) return false;
      const base = pagina.getViewport({ scale: 1 });
      const escala = escalaParaEncaje({ ancho: base.width, alto: base.height }, 0, hueco, 'Fit');
      const viewport = pagina.getViewport({ scale: escala * TOPE_PIXEL_RATIO });
      lienzo.width = Math.max(1, Math.floor(viewport.width));
      lienzo.height = Math.max(1, Math.floor(viewport.height));
      await pagina.render({ canvas: lienzo, viewport }).promise;
      return !senal.aborted;
    } finally {
      soltar();
    }
  });
  turno = tarea.catch(() => {});
  return tarea;
}
