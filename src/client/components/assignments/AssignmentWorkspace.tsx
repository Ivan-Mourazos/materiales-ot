import { ChevronsDownUp, ChevronsUpDown, FileClock, Plus, Save, X } from 'lucide-react';
import type { Article, OfBlock } from '../../types';
import type { Quantity, QuantityInput } from '../../quantities';
import { OfCard } from './OfCard';
import { StockCheckContext, useStockCheck } from '../../stockContext';
import type { DropPosition } from '../../reorder';
import { SummaryPanel } from './SummaryPanel';

export function AssignmentWorkspace({
  orderCode,
  setOrderCode,
  ofs,
  totals,
  duplicateOfs,
  isSavingToNetwork,
  activeDraft,
  onSave,
  onImportOrderOfs,
  onOpenCopyConsumption,
  isImportingOfs = false,
  onOpenSaveDraft,
  onQuickSaveDraft,
  isQuickSavingDraft = false,
  onClearActiveDraft,
  onAddOf,
  onOpenLoadModel,
  onOpenLoadDraft,
  onOpenSaveAsModel,
  onClearAll,
  onUpdateOf,
  onUpdateOfDescription,
  onRemoveOf,
  onAddLine,
  onRemoveLine,
  onUpdateLineQuantity,
  onMoveOf,
  onMoveOfBy,
  onMoveLine,
  onMoveLineBy,
  collapsedOfs,
  onToggleCollapsed,
  onSetAllCollapsed
}: {
  orderCode: string;
  setOrderCode: (value: string) => void;
  ofs: OfBlock[];
  totals: { ofs: number; lines: number; units: number; missing: number };
  duplicateOfs: Set<string>;
  isSavingToNetwork: boolean;
  activeDraft?: { id: string; name: string } | null;
  onSave: () => void;
  onImportOrderOfs: () => void;
  onOpenCopyConsumption: () => void;
  isImportingOfs?: boolean;
  onOpenSaveDraft: () => void;
  onQuickSaveDraft?: () => void;
  isQuickSavingDraft?: boolean;
  onClearActiveDraft?: () => void;
  onAddOf: () => void;
  onOpenLoadModel: () => void;
  onOpenLoadDraft: () => void;
  onOpenSaveAsModel: () => void;
  onClearAll: () => void;
  onUpdateOf: (id: string, of: string) => void;
  onUpdateOfDescription: (id: string, description: string) => void;
  onRemoveOf: (id: string) => void;
  onAddLine: (ofId: string, article: Article, quantity: QuantityInput) => boolean;
  onRemoveLine: (ofId: string, lineId: string) => void;
  onUpdateLineQuantity: (ofId: string, lineId: string, quantity: Quantity) => void;
  onMoveOf: (ofId: string, targetOfId: string, position: DropPosition) => void;
  onMoveOfBy: (ofId: string, delta: -1 | 1) => void;
  onMoveLine: (lineId: string, targetOfId: string, targetLineId: string | null, position: DropPosition) => void;
  onMoveLineBy: (lineId: string, delta: -1 | 1) => void;
  collapsedOfs: Set<string>;
  onToggleCollapsed: (ofId: string) => void;
  onSetAllCollapsed: (collapsed: boolean) => void;
}) {
  const stockCheck = useStockCheck(ofs);
  const allCollapsed = ofs.every((ofBlock) => collapsedOfs.has(ofBlock.id));

  return (
    // Stock libre y bloqueos de lo que lleva la asignación, para los avisos de cada línea
    <StockCheckContext.Provider value={stockCheck}>
    <section className="workspace view" key="assignments">
      <SummaryPanel
        orderCode={orderCode}
        setOrderCode={setOrderCode}
        totals={totals}
        isSavingToNetwork={isSavingToNetwork}
        activeDraft={activeDraft}
        onSave={onSave}
        onImportOrderOfs={onImportOrderOfs}
        onOpenCopyConsumption={onOpenCopyConsumption}
        isImportingOfs={isImportingOfs}
        onOpenSaveDraft={onOpenSaveDraft}
        onOpenLoadModel={onOpenLoadModel}
        onOpenLoadDraft={onOpenLoadDraft}
        onOpenSaveAsModel={onOpenSaveAsModel}
        onClearAll={onClearAll}
      />

      <section className="of-list">
        {activeDraft && (
          <div className="active-draft-banner">
            <div className="active-draft-info">
              <FileClock aria-hidden="true" />
              <span>
                Editando borrador: <strong>{activeDraft.name}</strong>
              </span>
            </div>
            <div className="active-draft-actions">
              {onQuickSaveDraft && (
                <button
                  className="button button-primary"
                  type="button"
                  onClick={onQuickSaveDraft}
                  disabled={isQuickSavingDraft}
                  title="Guardar los cambios actuales en este borrador"
                >
                  <Save size={14} aria-hidden="true" />
                  {isQuickSavingDraft ? 'Guardando…' : 'Guardar cambios'}
                </button>
              )}
              <button
                className="button button-muted"
                type="button"
                onClick={onOpenSaveDraft}
                title="Opciones de guardado / Cambiar nombre"
              >
                Opciones
              </button>
              {onClearActiveDraft && (
                <button
                  className="icon-button"
                  type="button"
                  onClick={onClearActiveDraft}
                  title="Desvincular borrador (mantener materiales en asignación actual)"
                  aria-label="Desvincular borrador"
                >
                  <X size={15} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}
        {ofs.length > 1 && (
          <div className="of-list-toolbar">
            <button className="button button-muted button-sm" type="button" onClick={() => onSetAllCollapsed(!allCollapsed)}>
              {allCollapsed ? <ChevronsUpDown aria-hidden="true" /> : <ChevronsDownUp aria-hidden="true" />}
              {allCollapsed ? 'Desplegar todas' : 'Plegar todas'}
            </button>
          </div>
        )}
        {ofs.map((ofBlock, index) => (
          <OfCard
            key={ofBlock.id}
            index={index}
            ofBlock={ofBlock}
            isDuplicate={Boolean(ofBlock.of.trim()) && duplicateOfs.has(ofBlock.of.trim())}
            onChangeOf={onUpdateOf}
            onChangeDescription={onUpdateOfDescription}
            onRemoveOf={onRemoveOf}
            onAddLine={onAddLine}
            onRemoveLine={onRemoveLine}
            onUpdateLineQuantity={onUpdateLineQuantity}
            onMoveOf={onMoveOf}
            onMoveOfBy={onMoveOfBy}
            onMoveLine={onMoveLine}
            onMoveLineBy={onMoveLineBy}
            isCollapsed={collapsedOfs.has(ofBlock.id)}
            onToggleCollapsed={onToggleCollapsed}
          />
        ))}
        <button className="add-of-button" type="button" onClick={onAddOf}>
          <Plus aria-hidden="true" />
          Añadir OF
        </button>
      </section>
    </section>
    </StockCheckContext.Provider>
  );
}
