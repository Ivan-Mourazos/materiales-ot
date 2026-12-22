import type { ReactNode } from 'react';
import { AlertTriangle, BookmarkPlus, ClipboardList, DownloadCloud, FileClock, Files, Layers, Loader2, RotateCcw, Save } from 'lucide-react';
import { detectOrderYear, formatNumber } from '../../utils';

/**
 * Panel lateral de la asignación, de arriba abajo en el orden en que se usa: el pedido, generar,
 * guardar para después y traer material de otro sitio (Iván, 22/12/2026). Tiene que caber entero
 * en un portátil (700 px de alto): antes eran nueve botones iguales en columna y se cortaba.
 * «Añadir OF» está al final de la lista de OFs, que es donde aparece la nueva.
 */
export function SummaryPanel({
  orderCode,
  setOrderCode,
  totals,
  isSavingToNetwork,
  activeDraft,
  onSave,
  onImportOrderOfs,
  onOpenCopyConsumption,
  isImportingOfs,
  onOpenSaveDraft,
  onOpenLoadModel,
  onOpenLoadDraft,
  onOpenSaveAsModel,
  onClearAll
}: {
  orderCode: string;
  setOrderCode: (value: string) => void;
  totals: { ofs: number; lines: number; units: number; missing: number };
  isSavingToNetwork: boolean;
  activeDraft?: { id: string; name: string } | null;
  onSave: () => void;
  onImportOrderOfs: () => void;
  onOpenCopyConsumption: () => void;
  isImportingOfs: boolean;
  onOpenSaveDraft: () => void;
  onOpenLoadModel: () => void;
  onOpenLoadDraft: () => void;
  onOpenSaveAsModel: () => void;
  onClearAll: () => void;
}) {
  const orderYear = detectOrderYear(orderCode);
  const hasOrderCode = Boolean(orderCode.trim());
  const canSaveDraft = totals.lines > 0 || hasOrderCode;

  return (
    <aside className="summary-panel" aria-label="Asignación">
      <div className="panel-head">
        <h2 className="panel-title">Asignación</h2>
        <button className="panel-clear" type="button" onClick={onClearAll} title="Vaciar el pedido y las OFs (se puede deshacer)">
          <RotateCcw aria-hidden="true" />
          Limpiar
        </button>
      </div>

      <div className="panel-order">
        <label className="field">
          <span>N.º de pedido</span>
          <input
            value={orderCode}
            onChange={(event) => setOrderCode(event.target.value)}
            autoComplete="off"
            placeholder="AR260123"
            title={orderYear ? `Se archivará en ${orderYear}/Reserva Materiales` : undefined}
          />
        </label>
        <button
          className="button button-muted"
          type="button"
          onClick={onImportOrderOfs}
          disabled={!hasOrderCode || isImportingOfs}
          title={
            hasOrderCode
              ? 'Añadir las OFs que tiene este pedido en RPS, con su pieza. No toca las que ya están.'
              : 'Escribe el número de pedido para traer sus OFs de RPS'
          }
        >
          {isImportingOfs ? <Loader2 className="spin" aria-hidden="true" /> : <DownloadCloud aria-hidden="true" />}
          {isImportingOfs ? 'Buscando…' : 'Traer OFs'}
        </button>
        {hasOrderCode && !orderYear && (
          <p className="panel-order-hint">
            <AlertTriangle aria-hidden="true" />
            No se detecta el año (formato: AR26XXXX)
          </p>
        )}
      </div>

      <dl className="panel-totals">
        <Total label={totals.ofs === 1 ? 'OF' : 'OFs'} value={totals.ofs} />
        <Total label={totals.lines === 1 ? 'línea' : 'líneas'} value={totals.lines} />
        <Total label="uds." value={formatNumber(totals.units)} />
      </dl>

      {totals.missing > 0 && (
        <p className="missing-hint" role="status">
          <AlertTriangle aria-hidden="true" />
          {totals.missing === 1 ? 'Falta la cantidad en 1 línea' : `Falta la cantidad en ${totals.missing} líneas`}
        </p>
      )}

      <button
        className="button button-primary panel-generate"
        type="button"
        onClick={onSave}
        disabled={isSavingToNetwork || totals.lines === 0}
        title={totals.lines === 0 ? 'Añade algún material para generar la asignación' : undefined}
      >
        {isSavingToNetwork ? <Loader2 className="spin" aria-hidden="true" /> : <Save aria-hidden="true" />}
        {isSavingToNetwork ? 'Generando…' : 'Generar asignación'}
      </button>

      <PanelGroup title="Guardar como">
        <button
          className="button button-muted"
          type="button"
          onClick={onOpenSaveDraft}
          disabled={!canSaveDraft}
          title={
            !canSaveDraft
              ? 'Introduce un pedido o añade materiales para guardar como borrador'
              : activeDraft
                ? `Actualizar el borrador «${activeDraft.name}»`
                : 'Guardar este pedido a medias para continuar más tarde'
          }
        >
          <FileClock aria-hidden="true" />
          Borrador
        </button>
        <button
          className="button button-muted"
          type="button"
          onClick={onOpenSaveAsModel}
          disabled={totals.lines === 0}
          title={totals.lines === 0 ? 'Añade materiales para guardar como modelo' : 'Guardar las OFs actuales como plantilla de modelo'}
        >
          <BookmarkPlus aria-hidden="true" />
          Modelo
        </button>
      </PanelGroup>

      <PanelGroup title="Traer materiales de">
        <button className="button button-muted" type="button" onClick={onOpenLoadModel} title="Añadir las OFs y materiales de un modelo guardado">
          <Layers aria-hidden="true" />
          Un modelo
        </button>
        <button
          className="button button-muted"
          type="button"
          onClick={onOpenLoadDraft}
          title="Añadir OFs con sus artículos de otro borrador guardado"
        >
          <Files aria-hidden="true" />
          Un borrador
        </button>
        <button
          className="button button-muted panel-wide"
          type="button"
          onClick={onOpenCopyConsumption}
          title="Traer de RPS lo que se gastó de verdad en cada OF de un pedido ya fabricado"
        >
          <ClipboardList aria-hidden="true" />
          Despiece real de un pedido
        </button>
      </PanelGroup>
    </aside>
  );
}

function PanelGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="panel-group" role="group" aria-label={title}>
      <span className="panel-group-title">{title}</span>
      <div className="panel-group-buttons">{children}</div>
    </div>
  );
}

function Total({ label, value }: { label: string; value: number | string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
