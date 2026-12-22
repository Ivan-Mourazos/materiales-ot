import type { ReactNode } from 'react';

/** Cuando el documento no se puede enseñar aquí. En otra pestaña el servidor
 *  explica el motivo (no está en la carpeta de RPS, sin acceso…). */
export function AvisoVisor({ url, children }: { url: string; children: ReactNode }) {
  return (
    <div className="visor-aviso" role="alert">
      <p>
        {children}{' '}
        <a href={url} target="_blank" rel="noreferrer">Ábrelo en otra pestaña</a> para ver el motivo.
      </p>
    </div>
  );
}
