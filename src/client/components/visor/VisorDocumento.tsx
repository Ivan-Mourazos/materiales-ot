import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, ExternalLink, MoveHorizontal, MoveVertical, Printer, RotateCcw, X } from 'lucide-react';
import type { DocumentKind } from '../../rpsDocument';
import { CLAVE_ENCAJE_DOCUMENTOS, alternarEncaje, guardarEncaje, leerEncaje, siguienteGiro, type Encaje, type Giro } from '../../visorPdf';
import { FotoConZoom } from './FotoConZoom';
import { imprimirPdf } from './imprimir';
import { precargarPdf } from './usePdfDoc';
import { VisorPdf } from './VisorPdf';

// El visor de documentos de CoordinaOT (VisorDocumento.tsx): se abre encima de la ficha, se pasa
// al siguiente con las flechas y se cierra con Escape, sin salir del artículo. El PDF lo pinta la
// web con pdf.js; la foto es un `img` con zoom.

export type DocumentoAbrible = { id: string; nombre: string; tipo: string; clase: DocumentKind; url: string };

const AJUSTES = [
  { id: 'FitH', Icono: MoveHorizontal, nombre: 'Ajustar al ancho' },
  { id: 'FitV', Icono: MoveVertical, nombre: 'Ajustar al alto' }
] as const;

/** `window.localStorage` puede lanzar solo con tocarlo (cookies bloqueadas). */
function almacen(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function VisorDocumento({ documentos, indice, onIr, onCerrar }: {
  /** Los que se pueden ver, en el mismo orden que en la ficha: por ellos pasean las flechas. */
  documentos: DocumentoAbrible[];
  indice: number;
  onIr: (indice: number) => void;
  onCerrar: () => void;
}) {
  const doc = documentos[indice];
  const esPdf = doc.clase === 'pdf';
  const hayAnterior = indice > 0;
  const haySiguiente = indice < documentos.length - 1;
  const dialogo = useRef<HTMLDialogElement>(null);
  const [encaje, setEncaje] = useState<Encaje>(() => leerEncaje(almacen(), CLAVE_ENCAJE_DOCUMENTOS));
  // El giro va con el documento y no se guarda: el siguiente empieza derecho. Apuntado junto a su
  // URL, al cambiar de documento cuenta como 0 sin tener que reiniciarlo en un efecto.
  const [giroDe, setGiroDe] = useState<{ url: string; giro: Giro }>({ url: '', giro: 0 });
  const giro: Giro = giroDe.url === doc.url ? giroDe.giro : 0;

  // El documento de al lado ya está abierto cuando se llega a él con las flechas.
  useEffect(() => {
    for (const vecino of [documentos[indice - 1], documentos[indice + 1]]) {
      if (vecino?.clase === 'pdf') precargarPdf(vecino.url);
    }
  }, [indice, documentos]);

  useLayoutEffect(() => {
    const node = dialogo.current;
    if (!node) return;
    if (!node.open) node.showModal();
    // El foco al propio cuadro y no al primer botón de la barra.
    node.focus();
  }, []);

  // En fase de captura: las flechas y Escape son del visor mientras está abierto. Escape se atiende
  // aquí y no se deja al navegador porque Chrome puede cerrar de una vez el visor y la ficha que
  // tiene debajo (agrupa los diálogos que no se abrieron con un clic).
  useEffect(() => {
    function alPulsar(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        dialogo.current?.close();
        return;
      }
      const destino = event.key === 'ArrowLeft' ? indice - 1 : event.key === 'ArrowRight' ? indice + 1 : -1;
      if (destino < 0 || destino >= documentos.length) return;
      event.preventDefault();
      event.stopPropagation();
      onIr(destino);
    }
    document.addEventListener('keydown', alPulsar, true);
    return () => document.removeEventListener('keydown', alPulsar, true);
  }, [indice, documentos.length, onIr]);

  // Cerrar pasa siempre por `close()`: así el navegador devuelve el foco al botón que lo abrió.
  const cerrar = () => dialogo.current?.close();

  return (
    <dialog
      ref={dialogo}
      tabIndex={-1}
      className="visor-documento"
      aria-label={doc.nombre}
      onCancel={(event) => event.stopPropagation()}
      onClose={(event) => {
        event.stopPropagation();
        onCerrar();
      }}
      onClick={(event) => {
        event.stopPropagation();
        cerrar();
      }}
    >
      <div className="visor-barra" onClick={(event) => event.stopPropagation()}>
        <strong className="visor-nombre" title={doc.nombre}>{doc.nombre}</strong>
        <span className="visor-tipo">{doc.tipo}</span>
        {documentos.length > 1 && <span className="visor-cuenta">{indice + 1} / {documentos.length}</span>}
        <div className="visor-acciones">
          {esPdf && (
            <>
              <div role="group" aria-label="Cómo se ve el documento" className="visor-grupo">
                {AJUSTES.map(({ id, Icono, nombre }) => (
                  <button
                    key={id}
                    type="button"
                    className="visor-boton"
                    aria-pressed={encaje === id}
                    aria-label={nombre}
                    title={encaje === id ? 'Volver a la página entera' : nombre}
                    onClick={() => {
                      const nuevo = alternarEncaje(encaje, id);
                      guardarEncaje(almacen(), CLAVE_ENCAJE_DOCUMENTOS, nuevo);
                      setEncaje(nuevo);
                    }}
                  >
                    <Icono aria-hidden="true" />
                  </button>
                ))}
                <button
                  type="button"
                  className={`visor-boton${giro !== 0 ? ' puesto' : ''}`}
                  aria-label={`Girar el documento · ahora ${giro}°`}
                  title="Girar el documento"
                  onClick={() => setGiroDe({ url: doc.url, giro: siguienteGiro(giro) })}
                >
                  <RotateCcw aria-hidden="true" />
                </button>
              </div>
              <span className="visor-separador" aria-hidden="true" />
            </>
          )}
          <div role="group" aria-label="Sacar el documento" className="visor-grupo">
            <a className="visor-boton" href={doc.url} target="_blank" rel="noreferrer" aria-label="Abrir en otra pestaña" title="Abrir en otra pestaña">
              <ExternalLink aria-hidden="true" />
            </a>
            <a className="visor-boton" href={doc.url} download aria-label="Descargar" title="Descargar">
              <Download aria-hidden="true" />
            </a>
            {esPdf && (
              <button type="button" className="visor-boton" aria-label="Imprimir" title="Imprimir" onClick={() => imprimirPdf(doc.url)}>
                <Printer aria-hidden="true" />
              </button>
            )}
          </div>
          <span className="visor-separador" aria-hidden="true" />
          <button type="button" className="visor-boton" aria-label="Cerrar el documento" title="Cerrar (Esc)" onClick={cerrar}>
            <X aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="visor-cuerpo">
        {/* La clave con la URL: cada documento empieza en su página 1 y con su zoom. */}
        {esPdf && <VisorPdf key={doc.url} url={doc.url} encaje={encaje} giro={giro} titulo={doc.nombre} />}
        {doc.clase === 'image' && <FotoConZoom src={doc.url} alt={doc.nombre} />}
        {doc.clase === 'text' && <iframe className="visor-texto" src={doc.url} title={doc.nombre} />}
        {hayAnterior && (
          <button type="button" className="visor-flecha izquierda" aria-label="Documento anterior" title="Anterior (←)" onClick={(event) => { event.stopPropagation(); onIr(indice - 1); }}>
            <ChevronLeft aria-hidden="true" />
          </button>
        )}
        {haySiguiente && (
          <button type="button" className="visor-flecha derecha" aria-label="Documento siguiente" title="Siguiente (→)" onClick={(event) => { event.stopPropagation(); onIr(indice + 1); }}>
            <ChevronRight aria-hidden="true" />
          </button>
        )}
      </div>
    </dialog>
  );
}
