import { useRef, useState, type ReactNode } from 'react';
import { Minus, Plus } from 'lucide-react';
import { AvisoVisor } from './AvisoVisor';

// ─── Una foto que se puede mirar de cerca ────────────────────────────────────
// En las fotos de artículos hay referencias, medidas y etiquetas que a tamaño de
// pantalla no se leen.
//
// La rueda acerca donde está el puntero, no en el centro: es lo que hace que
// puedas ir a una esquina sin perderla de vista a medio camino. Con la foto
// ampliada se arrastra para moverla, y el doble clic alterna entre el tamaño
// completo y el detalle, que es el gesto que ya hace todo el mundo sin pensar.
//
// NO hay librería: son treinta líneas de aritmética y una transform. Traer un
// paquete de zoom para esto costaría más de mantener que esto mismo.

const MAX = 8;
const ENTERA = { escala: 1, x: 0, y: 0 };

export function FotoConZoom({ src, alt }: { src: string; alt: string }) {
  // Escala y posición juntas: cambian a la vez y una se calcula con la otra.
  const [vista, setVista] = useState(ENTERA);
  const { escala } = vista;
  // El origen del arrastre va en un ref (cambia en cada movimiento del ratón y
  // no debe repintar), pero SI se está arrastrando es estado: de ello dependen
  // el cursor y la transición, que sí se pintan.
  const arrastre = useRef<{ x: number; y: number } | null>(null);
  const [arrastrando, setArrastrando] = useState(false);
  const caja = useRef<HTMLDivElement>(null);

  // Al cambiar de foto se vuelve al tamaño completo: heredar el zoom de la
  // anterior deja la siguiente en un trozo cualquiera, sin saber de dónde.
  //
  // Durante el RENDER y no en un efecto: React descarta este render y repite
  // con el valor bueno, así que la foto nueva nunca llega a pintarse con el
  // zoom de la anterior.
  const [fallo, setFallo] = useState(false);
  const [srcPrevio, setSrcPrevio] = useState(src);
  if (src !== srcPrevio) {
    setSrcPrevio(src);
    setVista(ENTERA);
    setFallo(false);
  }

  /** Acerca o aleja MANTENIENDO bajo el puntero el punto que estaba ahí. Sin
   *  esto, ampliar sobre una esquina la manda fuera de la pantalla. */
  function zoomEn(clientX: number, clientY: number, factor: number) {
    const marco = caja.current?.getBoundingClientRect();
    if (!marco) return;
    // Distancia del puntero al centro del marco, que es el origen del scale.
    const dx = clientX - (marco.left + marco.width / 2);
    const dy = clientY - (marco.top + marco.height / 2);
    setVista((previa) => {
      const escala = Math.min(MAX, Math.max(1, previa.escala * factor));
      if (escala === previa.escala) return previa;
      if (escala === 1) return ENTERA; // de vuelta al tamaño completo, centrada
      const razon = escala / previa.escala;
      return { escala, x: dx - (dx - previa.x) * razon, y: dy - (dy - previa.y) * razon };
    });
  }

  if (fallo) return <AvisoVisor url={src}>No se ha podido abrir esta imagen aquí.</AvisoVisor>;

  return (
    <div
      ref={caja}
      className="visor-foto"
      onClick={(e) => e.stopPropagation()}
      onWheel={(e) => {
        // No se hace preventDefault: el visor ya bloquea el scroll de la página
        // y llamarlo aquí obligaría a un listener no pasivo.
        zoomEn(e.clientX, e.clientY, e.deltaY < 0 ? 1.25 : 1 / 1.25);
      }}
      onDoubleClick={(e) => zoomEn(e.clientX, e.clientY, escala > 1 ? 1 / escala : 3)}
      onPointerDown={(e) => {
        if (escala === 1) return;
        arrastre.current = { x: e.clientX - vista.x, y: e.clientY - vista.y };
        setArrastrando(true);
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!arrastre.current) return;
        const { x, y } = arrastre.current;
        const { clientX, clientY } = e;
        setVista((v) => ({ ...v, x: clientX - x, y: clientY - y }));
      }}
      onPointerUp={() => {
        arrastre.current = null;
        setArrastrando(false);
      }}
      style={{ cursor: escala > 1 ? (arrastrando ? 'grabbing' : 'grab') : 'zoom-in' }}
    >
      <img
        src={src}
        alt={alt}
        draggable={false}
        onError={() => setFallo(true)}
        style={{
          transform: `translate(${vista.x}px, ${vista.y}px) scale(${escala})`,
          // Sin transición mientras se arrastra: la foto iría por detrás del
          // dedo. Al hacer zoom sí, que es un salto y se agradece verlo.
          transition: arrastrando ? 'none' : 'transform 120ms ease-out'
        }}
      />

      {/* Los mandos, para quien no use rueda. Salen siempre: escondidos hasta
          pasar el ratón por encima, no se encuentran. */}
      <div
        className="visor-zoom"
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <BotonZoom
          etiqueta="Alejar"
          onClick={() => {
            const m = caja.current?.getBoundingClientRect();
            if (m) zoomEn(m.left + m.width / 2, m.top + m.height / 2, 1 / 1.5);
          }}
        >
          <Minus aria-hidden="true" />
        </BotonZoom>
        <span className="visor-zoom-valor">{Math.round(escala * 100)}%</span>
        <BotonZoom
          etiqueta="Acercar"
          onClick={() => {
            const m = caja.current?.getBoundingClientRect();
            if (m) zoomEn(m.left + m.width / 2, m.top + m.height / 2, 1.5);
          }}
        >
          <Plus aria-hidden="true" />
        </BotonZoom>
        {escala > 1 && (
          <button
            type="button"
            onClick={() => {
              setVista(ENTERA);
            }}
            className="visor-zoom-ajustar"
          >
            Ajustar
          </button>
        )}
      </div>
    </div>
  );
}

function BotonZoom({
  children,
  etiqueta,
  onClick
}: {
  children: ReactNode;
  etiqueta: string;
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} aria-label={etiqueta} title={etiqueta}>
      {children}
    </button>
  );
}
