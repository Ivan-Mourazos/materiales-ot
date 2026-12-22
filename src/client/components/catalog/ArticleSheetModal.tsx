import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Check, Copy, Download, X, ZoomIn } from 'lucide-react';
import type { Article } from '../../types';
import type { ArticleSheet, SheetArticle, Usage, Variants } from '../../articleSheetTypes';
import { articleStatus } from '../../articleStatus';
import { formatDescription, formatDisplayText } from '../../utils';
import { documentKind, documentUrl } from '../../rpsDocument';
import { ArticleThumb } from '../common/ArticleThumb';
import { PhotoZoom } from '../common/PhotoZoom';
import { ModelDialog } from '../common/ModelDialog';
import { MiniaturaDocumento } from '../visor/MiniaturaDocumento';
import { VisorDocumento, type DocumentoAbrible } from '../visor/VisorDocumento';

/** Las líneas guardadas solo conservan el código; RPS resuelve el identificador real. */
export function ArticleSheetByCode({ code, onClose }: { code: string; onClose: () => void }) {
  const [article, setArticle] = useState<Article | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const title = useId();
  useEffect(() => {
    const c = new AbortController();
    setError('');
    read<{ article: Article }>(`/api/article-by-code?${new URLSearchParams({ code })}`, c.signal).then(d => { if (!c.signal.aborted) setArticle(d.article); }).catch(e => { if (!c.signal.aborted) setError(e.message); });
    return () => c.abort();
  }, [code, attempt]);
  if (article) return <ArticleSheetModal article={article} onClose={onClose} />;
  return <ModelDialog className="article-lookup-modal" labelledBy={title} onClose={onClose}><div className="modal-header"><h2 id={title}>{code}</h2><button className="icon-button" aria-label="Cerrar ficha" onClick={onClose}><X /></button></div>{error ? <ErrorState message={error} onRetry={() => setAttempt(x => x + 1)} /> : <p role="status">Buscando el artículo en RPS…</p>}</ModelDialog>;
}

const number = (n: number | null | undefined) => n == null ? 'No informado' : new Intl.NumberFormat('es-ES', { maximumFractionDigits: 6 }).format(n);
const date = (s: string | null | undefined) => s ? s.slice(0, 10).split('-').reverse().join('/') : 'Sin fecha informada';
const oldDate = (s: string | null) => Boolean(s && Date.now() - Date.parse(s) > 365 * 86400000);
const price = (n: number | null, currency: string | null, unit: string) => `${number(n)} ${currency || '(moneda no informada)'}/${unit || 'unidad no informada'}`;
const quantity = (n: number | null | undefined, unit: string | undefined) => `${number(n)} ${unit || ''}`;
async function read<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('No se pudo cargar la ficha. Comprueba que el servidor está actualizado.');
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'No se pudo consultar RPS.');
  return data;
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);
  // El icono pasa a un visto; el texto «Copiado» es para lectores de pantalla. El fallo sí se escribe.
  return <span className="sheet-copy"><button className="sheet-copy-button" type="button" aria-label={label} title={copied ? 'Copiado' : label} onClick={async () => {
    try { await navigator.clipboard.writeText(value); setCopied(true); setError(false); } catch { setError(true); }
  }}>{copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}</button><span className={error ? 'sheet-copy-status' : 'sr-only'} role="status">{error ? 'No se pudo copiar. Selecciona el texto para copiarlo.' : copied ? 'Copiado' : ''}</span></span>;
}

export function ArticleSheetModal({ article, onClose }: { article: Article; onClose: () => void }) {
  const [history, setHistory] = useState<Article[]>([article]);
  const selected = history[history.length - 1];
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const node = dialog.current;
    const opener = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    node?.showModal();
    return () => { node?.close(); document.body.style.overflow = overflow; if (opener instanceof HTMLElement && opener.isConnected) opener.focus(); };
  }, []);
  return <dialog ref={dialog} className="modal-overlay model-dialog article-sheet-dialog" aria-labelledby={titleId} onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="modal article-sheet-modal">
      <SheetContent key={selected.idArticle} article={selected} titleId={titleId} onClose={onClose} onSelect={a => setHistory(h => [...h, a])} onBack={history.length > 1 ? () => setHistory(h => h.slice(0, -1)) : undefined} />
    </div>
  </dialog>;
}

function SheetContent({ article, titleId, onClose, onSelect, onBack }: { article: Article; titleId: string; onClose: () => void; onSelect: (a: Article) => void; onBack?: () => void }) {
  const [sheet, setSheet] = useState<ArticleSheet | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState('summary');
  const [zoom, setZoom] = useState(false);
  const panelId = useId();
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => closeButton.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    read<ArticleSheet>(`/api/article-sheet?${new URLSearchParams({ idArticle: article.idArticle })}`, controller.signal).then(data => { if (!controller.signal.aborted) setSheet(data); }).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [article.idArticle, attempt]);
  const a = sheet?.article;
  const status = articleStatus(a ?? article);
  const tabs = [['summary', 'Resumen y stock'], ['variants', 'Variantes'], ['purchases', 'Compras'], ['usage', 'Uso'], ['documents', `Documentos${sheet ? ` (${sheet.documents.length})` : ''}`]];
  return <>
    <header className="sheet-header">
      {(a?.hasImage ?? article.hasImage) ? (
        <button className="sheet-photo-button" type="button" onClick={() => setZoom(true)} title="Ver la foto en grande" aria-label={`Ver en grande la foto de ${article.code}`}>
          <ArticleThumb key={article.code} code={article.code} hasImage size="lg" />
          <ZoomIn className="sheet-photo-zoom-icon" aria-hidden="true" />
        </button>
      ) : (
        <ArticleThumb key={article.code} code={article.code} hasImage={a?.hasImage ?? article.hasImage} size="lg" />
      )}
      {zoom && <PhotoZoom code={a?.code || article.code} description={a?.description || article.description} onClose={() => setZoom(false)} />}
      <div className="sheet-identity">
        <div className="sheet-code">{onBack && <button className="icon-button" aria-label="Volver al artículo anterior" onClick={onBack}><ArrowLeft /></button>}<CopyButton value={a?.code || article.code} label="Copiar código" /><h2 id={titleId}>{a?.code || article.code}</h2>{(a || article.isActive !== undefined) && <span className={`status-chip ${status.kind}`}>{status.label}</span>}</div>
        <p className="sheet-description">{formatDescription(a?.description || article.description)}</p>
        {a && <><p className="sheet-muted">{[formatDisplayText(a.family), formatDisplayText(a.subfamily), `Unidad ${a.unitCode}`].filter(Boolean).join(' · ')}{a.genericCode && <span title={a.genericDescription}> · Genérico {a.genericCode}</span>}</p><div className="sheet-chips">{a.attributes.map(x => <span key={x.slot}>{attributeLabel(a, x)}: <strong>{x.value}</strong></span>)}</div><BlockBadges article={a} shown={status.label} /></>}
      </div>
      <button ref={closeButton} className="icon-button sheet-close" type="button" onClick={onClose} aria-label="Cerrar ficha"><X /></button>
    </header>
    <div className="sheet-tabs tira-3d" role="tablist" aria-label="Secciones de la ficha" onKeyDown={event => {
      const index = tabs.findIndex(t => t[0] === tab);
      const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1;
      if (next >= 0) { event.preventDefault(); setTab(tabs[next][0]); event.currentTarget.querySelectorAll<HTMLButtonElement>('[role=tab]')[next].focus(); }
    }}>{tabs.map(([key, label]) => <button key={key} id={`${panelId}-${key}`} className={`pestana${tab === key ? ' pestana-activa' : ''}`} type="button" role="tab" aria-selected={tab === key} aria-controls={`${panelId}-panel`} tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)}>{label}</button>)}</div>
    <section className="sheet-body" id={`${panelId}-panel`} role="tabpanel" aria-labelledby={`${panelId}-${tab}`} tabIndex={0}>
      {error ? <ErrorState message={error} onRetry={() => setAttempt(x => x + 1)} /> : !sheet ? <p role="status">Consultando la ficha en RPS…</p> : <>
        {tab === 'summary' && <Summary sheet={sheet} />}
        <div hidden={tab !== 'variants'}><VariantPanel id={article.idArticle} active={tab === 'variants'} onSelect={onSelect} /></div>
        {tab === 'purchases' && <Purchases sheet={sheet} />}
        <div hidden={tab !== 'usage'}><UsagePanel id={article.idArticle} active={tab === 'usage'} /></div>
        {tab === 'documents' && <Documents sheet={sheet} idArticle={article.idArticle} />}
      </>}
    </section>
    {/* Hora de la consulta en la hora local de quien mira (antes salía en UTC: una hora menos en invierno) */}
    {sheet && <footer className="sheet-footer">Consulta RPS: {new Date(sheet.queriedAt).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'medium' })}</footer>}
  </>;
}

// COLOR también guarda materiales: la etiqueta se adapta a la familia, sin cambiar el dato de RPS.
function attributeLabel(article: SheetArticle, attribute: SheetArticle['attributes'][number]) {
  const context = `${article.family} ${article.subfamily}`;
  if (/TORNILL/i.test(context)) return ['Material', 'Métrica', 'Longitud'][attribute.slot - 1] || attribute.name;
  if (/LONA|TEJIDO|TELA/i.test(context)) return ['Color', 'Ancho (atributo)'][attribute.slot - 1] || attribute.name;
  return attribute.name;
}

/** `shown`: el estado que ya se ve junto al código, para no repetirlo. */
function BlockBadges({ article: a, shown }: { article: Pick<SheetArticle, 'blockedPurchase' | 'blockedManufacturing' | 'blockedSales' | 'blockedMaintenance' | 'inactiveDate'>; shown?: string }) {
  const inactive = a.inactiveDate && a.inactiveDate <= new Date().toISOString().slice(0, 10);
  const labels = [a.blockedPurchase && 'No se compra', a.blockedManufacturing && 'No se fabrica', a.blockedSales && 'No se vende', a.blockedMaintenance && 'Bloq. mantenimiento', inactive && 'De baja'].filter(label => label && label !== shown);
  return labels.length ? <div className="sheet-badges">{labels.map(label => <span key={String(label)}>{label}</span>)}</div> : null;
}
/** Documentos enlazados en RPS: los que el navegador sabe enseñar se abren en el visor; el resto se descarga. */
function Documents({ sheet, idArticle }: { sheet: ArticleSheet; idArticle: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const viewable = useMemo<DocumentoAbrible[]>(() => !sheet.documentsCanOpen ? [] : sheet.documents.flatMap(d => {
    const kind = documentKind(d.path);
    return kind ? [{ id: d.id, nombre: d.name, tipo: d.type, clase: kind, url: documentUrl(idArticle, d.id) }] : [];
  }), [sheet, idArticle]);
  return <>
    {!sheet.documentsCanOpen && sheet.documents.length > 0 && <p className="sheet-muted">Abrirlos desde la web estará disponible cuando el servidor tenga acceso a la carpeta de RPS; mientras tanto, copia la ruta y ábrela desde un equipo de la oficina.</p>}
    {sheet.documents.length ? <div className={sheet.documentsCanOpen ? 'sheet-docs' : undefined}>{sheet.documents.map(d => {
      const index = viewable.findIndex(v => v.id === d.id);
      const url = documentUrl(idArticle, d.id);
      return <article className="sheet-card sheet-doc" key={d.id}>
        {index >= 0
          ? <button className="sheet-doc-preview" type="button" aria-label={`Ver ${d.name}`} title="Ver el documento" onClick={() => setOpen(index)}><MiniaturaDocumento url={url} clase={viewable[index].clase} /></button>
          : d.path && sheet.documentsCanOpen && <a className="sheet-doc-preview" href={url} download aria-label={`Descargar ${d.name}`} title="Descargar el documento"><MiniaturaDocumento url={url} clase={null} /><span className="sheet-doc-download"><Download aria-hidden="true" />Descargar</span></a>}
        <div className="sheet-doc-info">
          <strong title={d.name}>{d.name}</strong>
          <div className="sheet-doc-meta"><span>{d.type}{d.origin !== 'propio' && ' · Genérico'}</span>{d.path && <CopyButton value={d.path} label={`Copiar ruta: ${d.path}`} />}</div>
          {!sheet.documentsCanOpen && <code className="sheet-path">{d.path || 'Sin ruta informada'}</code>}
        </div>
      </article>;
    })}</div> : <Empty>Sin documentos enlazados.</Empty>}
    {open !== null && viewable[open] && <VisorDocumento documentos={viewable} indice={open} onIr={setOpen} onCerrar={() => setOpen(null)} />}
  </>;
}
function Empty({ children }: { children: ReactNode }) { return <p className="sheet-muted sheet-empty">{children}</p>; }
function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) { return <div role="alert" className="sheet-error"><p>{message}</p><button type="button" className="button button-muted button-sm" onClick={onRetry}>Reintentar</button></div>; }
/** `hint` explica de dónde sale el dato: al dejar el ratón encima, para no llenar la ficha de aclaraciones. */
function Metric({ label, value, hint, children }: { label: string; value: ReactNode; hint?: string; children?: ReactNode }) { return <article className="sheet-metric" title={hint}><span>{label}</span><strong>{value}</strong>{children && <small>{children}</small>}</article>; }
/** Una celda sin dato (null) sale como «–», y la columna que no tiene ninguno no se pinta. */
function Table({ headings, rows }: { headings: string[]; rows: ReactNode[][] }) {
  const columns = headings.map((_, i) => i).filter(i => rows.some(row => row[i] != null && row[i] !== ''));
  return <div className="sheet-table-wrap"><table className="sheet-table"><thead><tr>{columns.map(i => <th key={i} scope="col">{headings[i]}</th>)}</tr></thead><tbody>{rows.map((row, r) => <tr key={r}>{columns.map(i => <td key={i}>{row[i] == null || row[i] === '' ? <span className="sheet-none">–</span> : row[i]}</td>)}</tr>)}</tbody></table></div>;
}
const dateOrNone = (s: string | null | undefined) => s ? date(s) : null;

function Summary({ sheet }: { sheet: ArticleSheet }) {
  const [warehouse, setWarehouse] = useState('');
  const { article: a, stock, purchases: p } = sheet;
  const warehouses = [...new Set(stock.rows.map(r => r.warehouseCode))];
  const selected = warehouse || warehouses[0];
  const rows = stock.rows.filter(r => r.warehouseCode === selected);
  const isFabric = /LONA|TEJIDO|TELA/i.test(a.family || '');
  const isMotor = /MOTOR/i.test(`${a.family} ${a.description}`);
  // Color, medida, métrica… ya están arriba, junto al código: aquí solo lo que no se ve en otro sitio
  const specs = [
    isFabric && a.detectedWidth ? ['Ancho', `${number(a.detectedWidth)} cm (${a.widthSource || 'detección de RPS'})`] : null,
    ...(isMotor ? p.suppliers.filter(s => s.reference).map(s => [`Referencia de ${s.name}`, s.reference]) : []),
    a.normaUne ? ['Norma UNE', a.normaUne] : null,
    a.technicalDescription ? ['Descripción técnica', a.technicalDescription] : null,
    a.netWeight ? ['Peso neto', number(a.netWeight)] : null,
    a.grossWeight ? ['Peso bruto', number(a.grossWeight)] : null
  ].filter((spec): spec is string[] => spec !== null);
  return <>
    <div className="sheet-metrics"><Metric label="Stock físico" value={quantity(stock.total, a.unitCode)} hint="Existencias de almacenes vigentes." /><Metric label="Reservado en OF" value={quantity(stock.reserved, a.unitCode)} hint="Reserva física registrada contra OF abiertas. Cubre parte de la necesidad que se ve en Uso; no se descuenta otra vez del stock." /><Metric label="Pendiente de recibir" hint="Pedidos de compra abiertos, agrupados por unidad." value={stock.pending.length ? stock.pending.map((p, i) => <span key={i}>{quantity(p.quantity, p.unit)}<small>Próxima prevista: {date(p.nextDate)}</small></span>) : quantity(0, a.unitCode)} /></div>
    {Boolean(p.stockMin || p.pointOrder) && <div className="sheet-chips">{Boolean(p.stockMin) && <span>Mínimo: <strong>{quantity(p.stockMin, a.unitCode)}</strong></span>}{Boolean(p.pointOrder) && <span>Punto de pedido: <strong>{quantity(p.pointOrder, a.unitCode)}</strong></span>}</div>}
    <h3>Stock por almacén</h3>
    {stock.rows.length ? <><div className="sheet-warehouses">{warehouses.map(code => <button type="button" className={code === selected ? 'selected' : ''} aria-pressed={code === selected} key={code} onClick={() => setWarehouse(code)}><span>{code} · {stock.rows.find(r => r.warehouseCode === code)?.warehouse}</span><strong>{quantity(stock.rows.filter(r => r.warehouseCode === code).reduce((n, r) => n + r.quantity, 0), a.unitCode)}</strong></button>)}</div><Table headings={['Serie', 'Ubicación', 'Stock', 'Última entrada', 'Último movimiento']} rows={rows.map(r => [r.series, [...new Set([r.locationCode, r.location])].filter(Boolean).join(' · '), quantity(r.quantity, a.unitCode), dateOrNone(r.lastEntryDate), dateOrNone(r.lastMovementDate)])} /></> : <Empty>Sin stock físico registrado en almacenes vigentes.</Empty>}
    {stock.reserves.length > 0 && <details className="sheet-card"><summary>Reservas ({stock.reserves.length})</summary><Table headings={['OF', 'Estado', 'Serie', 'Almacén', 'Reserva']} rows={stock.reserves.map(r => [r.order, formatDisplayText(r.situation), r.series, r.warehouseCode, quantity(r.quantity, a.unitCode)])} /></details>}
    {specs.length > 0 && <><h3>Ficha técnica</h3><dl className="sheet-specs">{specs.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></>}
    {a.widthWarning && <p className="sheet-warning">{a.widthWarning}</p>}
  </>;
}

function Purchases({ sheet }: { sheet: ArticleSheet }) {
  const p = sheet.purchases; const r = p.lastReceipt; const v = p.valuation;
  return <>
    <h3>Proveedores</h3>
    {Boolean(p.usualSupplier || p.purchaseLot || p.deliveryDays) && <div className="sheet-chips">{p.usualSupplier && <span>Habitual: <strong>{p.usualSupplier}</strong></span>}{Boolean(p.purchaseLot) && <span>Lote de compra: <strong>{quantity(p.purchaseLot, sheet.article.purchaseUnit)}</strong></span>}{Boolean(p.deliveryDays) && <span>Plazo: <strong>{p.deliveryDays} días</strong></span>}</div>}
    {p.suppliers.length ? <Table headings={['Proveedor', 'Referencia', 'Plazo', 'Estado']} rows={p.suppliers.map(s => [s.name, s.reference, s.deliveryDays ? `${s.deliveryDays} días` : null, s.blocked ? <span className="sheet-warning">Bloqueado</span> : null])} /> : <Empty>Sin proveedores asociados.</Empty>}
    <h3>Última recepción</h3>{r ? <div className="sheet-card"><strong>{r.supplier}</strong><p>Albarán {r.code} · <span className={oldDate(r.date) ? 'sheet-warning' : ''}>{date(r.date)}{oldDate(r.date) ? ' · Fecha antigua' : ''}</span>{r.reference && ` · Ref. ${r.reference}`}</p><div className="sheet-metrics"><Metric label="Precio en el albarán" value={price(r.documentPrice, r.currency, r.documentUnit)} hint={r.documentUnitSource} /><Metric label="Precio en stock" value={price(r.movementPrice, r.valuationCurrency, r.stockUnit)} hint="El del movimiento de stock, tras valoración y descuentos." /></div><details><summary>Descuentos</summary><p>{r.discounts.map(n => `${number(n)} %`).join(' / ')}</p><p>Factor de conversión de precio registrado: {r.priceConversion || 'No informado'}</p></details></div> : <Empty>Sin recepción de compra registrada.</Empty>}
    <h3>Valoración</h3><div className="sheet-metrics"><Metric label="Último precio" value={price(v.lastPrice, v.currency, v.unit)}><span className={oldDate(v.date) ? 'sheet-warning' : ''}>{date(v.date)}{oldDate(v.date) ? ' · Fecha antigua' : ''}</span></Metric><Metric label="Precio medio" value={price(v.averagePrice, v.currency, v.unit)} hint="RPS no informa de cuándo se calculó." /></div>
    <h3>Pendiente de recibir</h3>{p.pending.length ? <Table headings={['Pedido', 'Proveedor', 'Pendiente', 'Prevista', 'Solicitada']} rows={p.pending.map(o => [o.code, o.supplier, quantity(o.quantity, o.unit), dateOrNone(o.expectedDate), dateOrNone(o.requestedDate)])} /> : <Empty>Sin líneas pendientes de recibir.</Empty>}
    <h3 title="Histórico por fecha y tramo. La moneda es la de la asociación actual de proveedor y artículo. Las condiciones pueden solaparse: RPS decide el precio aplicable.">Tarifas de proveedor ({p.tariffs.length})</h3>{p.tariffs.map((t, i) => <article className="sheet-card" key={i}><strong>{t.supplier}</strong><p className="sheet-price">{price(t.price, t.currency, t.priceUnit)}{t.price === 0 ? ' · Sin importe utilizable' : ''}</p><p className={oldDate(t.from) ? 'sheet-warning' : ''}>Desde {date(t.from)} hasta {date(t.to)}{oldDate(t.from) ? ' · Fecha antigua' : ''}</p><details><summary>Tramo, descuentos y lotes</summary><p>Desde {quantity(t.quantityFrom, t.quantityUnit)} · Descuentos: {t.discounts.map(n => `${number(n)} %`).join(' / ')}</p><p>Lote: {number(t.purchaseLot)} · Mínimo: {number(t.minimumLot)} · Referencia: {t.reference || 'No informada'}</p></details></article>)}{!p.tariffs.length && <Empty>Sin tarifas registradas.</Empty>}
  </>;
}

function VariantPanel({ id, active, onSelect }: { id: string; active: boolean; onSelect: (a: Article) => void }) {
  const [filter, setFilter] = useState(''); const [query, setQuery] = useState(''); const [offset, setOffset] = useState(0); const [data, setData] = useState<Variants | null>(null); const [error, setError] = useState(''); const [loading, setLoading] = useState(false); const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (filter === query) return;
    const timer = setTimeout(() => { setQuery(filter); setOffset(0); }, 250);
    return () => clearTimeout(timer);
  }, [filter, query]);
  useEffect(() => {
    if (!active) return;
    const c = new AbortController(); setLoading(true); setError('');
    read<Variants>(`/api/article-sheet/variants?${new URLSearchParams({ idArticle: id, q: query, offset: String(offset), limit: '40' })}`, c.signal).then(d => { if (!c.signal.aborted) setData(d); }).catch(e => { if (!c.signal.aborted) setError(e.message); }).finally(() => { if (!c.signal.aborted) setLoading(false); });
    return () => c.abort();
  }, [id, active, query, offset, attempt]);
  return <><input className="sheet-filter" type="search" aria-label="Filtrar variantes por código, texto o atributo" value={filter} onChange={e => setFilter(e.target.value)} placeholder="Filtrar por código, medida, color…" />{loading ? <p role="status">Consultando variantes…</p> : error ? <ErrorState message={error} onRetry={() => setAttempt(x => x + 1)} /> : data && <><p className="sheet-muted">{data.total ? `${offset + 1}–${offset + data.articles.length} de ${data.total}` : 'Sin variantes para este filtro.'}</p><div className="sheet-variants">{data.articles.map(a => <button type="button" disabled={a.idArticle === id} className="sheet-variant" key={a.idArticle} onClick={() => onSelect(a)}><strong>{a.code}</strong><span className="sheet-variant-name">{formatDescription(a.description)}{a.idArticle === id && <em>Este</em>}</span><BlockBadges article={a} /><span className={a.stockTotal ? 'sheet-variant-stock' : 'sheet-variant-stock none'}>{a.stockTotal ? quantity(a.stockTotal, a.unitCode) : 'Sin stock'}</span></button>)}</div>{data.total > 40 && <div className="sheet-pagination"><button className="button button-muted button-sm" type="button" disabled={!offset} onClick={() => setOffset(x => Math.max(0, x - 40))}>Anterior</button><button className="button button-muted button-sm" type="button" disabled={offset + data.articles.length >= data.total} onClick={() => setOffset(x => x + 40)}>Siguiente</button></div>}</>}</>;
}

function UsagePanel({ id, active }: { id: string; active: boolean }) {
  const [data, setData] = useState<Usage | null>(null); const [error, setError] = useState(''); const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!active || data) return;
    const c = new AbortController(); setError('');
    read<Usage>(`/api/article-sheet/usage?${new URLSearchParams({ idArticle: id })}`, c.signal).then(d => { if (!c.signal.aborted) setData(d); }).catch(e => { if (!c.signal.aborted) setError(e.message); });
    return () => c.abort();
  }, [id, active, data, attempt]);
  if (error) return <ErrorState message={error} onRetry={() => setAttempt(x => x + 1)} />;
  if (!data) return <p role="status">Consultando consumo y necesidades de fabricación…</p>;
  const c = data.consumption;
  return <><h3>Consumo en los últimos 12 meses</h3><div className="sheet-metrics"><Metric label="Consumo neto" value={quantity(c.net, data.unit)}>{c.negative || c.rejected ? <>Positivo: {number(c.positive)}{c.negative ? ` · Rectificaciones: ${number(c.negative)}` : ''}{c.rejected ? ` · Rechazado: ${number(c.rejected)}` : ''}</> : c.lastDate && `Último uso: ${date(c.lastDate)}`}</Metric><Metric label="OF distintas" value={number(c.manufacturingOrders)}>{number(c.imputations)} imputaciones</Metric><Metric label="Pedidos de venta" value={number(c.salesOrders)} hint="Solo los vinculados a sus OF: puede haber OF internas sin pedido." /></div>
    <h3>Últimas OF con consumo</h3>{data.recent.length ? <Table headings={['OF', 'Pedido', 'Estado', 'Último uso', 'Consumo acumulado']} rows={data.recent.map(r => [r.code, r.order, formatDisplayText(r.situation), dateOrNone(r.date), quantity(r.quantity, data.unit)])} /> : <Empty>Sin OF con consumo registrado.</Empty>}
    <h3 title="Material previsto menos imputado, por línea, en OF creadas y activas. Las reservas del resumen pueden cubrir una parte.">Necesidad pendiente en OF abiertas: {quantity(data.needs.total, data.unit)}</h3>{data.needs.groups.map(g => <p key={g.situation}>{formatDisplayText(g.situation)} · {number(g.orders)} OF · {quantity(g.quantity, data.unit)}</p>)}{data.needs.lines.length > 0 && <Table headings={['OF (primeras 5)', 'Estado', 'Pendiente', 'Inicio planificado']} rows={data.needs.lines.map(n => [n.code, formatDisplayText(n.situation), quantity(n.quantity, data.unit), dateOrNone(n.plannedDate)])} />}
    {data.nonConformities.length > 0 && <details className="sheet-card"><summary>No conformidades ({data.nonConformities.length})</summary>{data.nonConformities.map(n => <article className="sheet-card" key={n.code}><strong>{n.code} · {date(n.date)}</strong><p>{n.supplier} · {n.status} · {n.closedDate ? `Cierre: ${date(n.closedDate)}` : 'Sin cierre informado'}</p><p>OF: {n.manufacturingOrder || 'No informada'} · Pedido: {n.order || 'No informado'} · Rechazado: {number(n.rejectedQuantity)} · Severidad: {number(n.severity)}{n.repetitive ? ' · Repetitiva' : ''}</p></article>)}</details>}
  </>;
}
