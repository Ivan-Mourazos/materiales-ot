import { useEffect, useRef, useState } from 'react';
import { FileText } from 'lucide-react';
import type { DocumentKind } from '../../rpsDocument';
import { pintarPrimeraPagina } from './usePdfDoc';

/** Vista previa de un documento en la ficha: la foto o la primera página del PDF. Si no se puede
 *  (otro formato, archivo que falta), un icono; el motivo lo cuenta el visor al abrirlo. */
export function MiniaturaDocumento({ url, clase }: { url: string; clase: DocumentKind | null }) {
  const [fallo, setFallo] = useState(false);
  if (fallo) return <span className="miniatura-fallo"><FileText className="miniatura-icono" aria-hidden="true" />No disponible</span>;
  if (clase === null || clase === 'text') return <FileText className="miniatura-icono" aria-hidden="true" />;
  if (clase === 'image') return <img src={url} alt="" loading="lazy" decoding="async" onError={() => setFallo(true)} />;
  return <MiniaturaPdf url={url} onFallo={() => setFallo(true)} />;
}

function MiniaturaPdf({ url, onFallo }: { url: string; onFallo: () => void }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const alFallar = useRef(onFallo);
  const [pintada, setPintada] = useState(false);

  // Solo cuando se va a ver: hay artículos con muchos documentos y cada uno viene entero de la red.
  useEffect(() => {
    const canvas = lienzo.current;
    if (!canvas) return;
    const aborto = new AbortController();
    const observador = new IntersectionObserver(([entrada]) => {
      if (!entrada.isIntersecting) return;
      observador.disconnect();
      const marco = canvas.parentElement!;
      const estilo = getComputedStyle(marco);
      const hueco = {
        ancho: marco.clientWidth - parseFloat(estilo.paddingLeft) - parseFloat(estilo.paddingRight),
        alto: marco.clientHeight - parseFloat(estilo.paddingTop) - parseFloat(estilo.paddingBottom)
      };
      pintarPrimeraPagina(url, canvas, hueco, aborto.signal).then(
        (hecha) => { if (hecha) setPintada(true); },
        () => { if (!aborto.signal.aborted) alFallar.current(); }
      );
    }, { rootMargin: '200px' });
    observador.observe(canvas);
    return () => {
      observador.disconnect();
      aborto.abort();
    };
  }, [url]);

  return <canvas ref={lienzo} className={pintada ? 'pintada' : undefined} aria-hidden="true" />;
}
