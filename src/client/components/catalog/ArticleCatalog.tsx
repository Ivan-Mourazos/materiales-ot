import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, Loader2, MapPin, PackagePlus, RotateCcw, Ruler, Search } from 'lucide-react';
import { ArticleThumb } from '../common/ArticleThumb';
import type { Article, ArticleFilters, CatalogFilterState, OfBlock } from '../../types';
import { articleStatus } from '../../articleStatus';
import { formatDisplayText, formatNumber, formatUnitLabel } from '../../utils';
import { parseQuantityInput, type QuantityInput } from '../../quantities';
import { FilterSelect } from '../common/FilterSelect';
import { ArticleSheetModal } from './ArticleSheetModal';

const defaultCatalogFilters: CatalogFilterState = {
  q: '',
  family: '',
  subfamily: '',
  unit: '',
  productionSection: ''
};

// Se pinta por tandas: la búsqueda es inmediata, lo que cuesta es dibujar cientos de filas
const pageSize = 60;
const maxArticles = 600;
const newOfValue = '__new__';

export function ArticleCatalog({
  ofs,
  onAddLineToOf
}: {
  ofs: OfBlock[];
  onAddLineToOf: (of: string, article: Article, quantity: QuantityInput) => boolean;
}) {
  const [filters, setFilters] = useState<CatalogFilterState>(defaultCatalogFilters);
  const [filterOptions, setFilterOptions] = useState<ArticleFilters>({
    family: [],
    subfamily: [],
    unit: [],
    productionSection: []
  });
  const [articles, setArticles] = useState<Article[]>([]);
  const [total, setTotal] = useState(0);
  const [limit, setLimit] = useState(pageSize);
  const [loadError, setLoadError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [stockArticle, setStockArticle] = useState<Article | null>(null);

  // OF de destino: se elige una vez arriba y vale para todas las filas
  const writtenOfs = useMemo(() => [...new Set(ofs.map((ofBlock) => ofBlock.of.trim()).filter(Boolean))], [ofs]);
  const [selectedOf, setSelectedOf] = useState('');
  const [newOf, setNewOf] = useState('');
  const ofChoice =
    writtenOfs.length === 0 || selectedOf === newOfValue
      ? newOfValue
      : writtenOfs.includes(selectedOf)
        ? selectedOf
        : writtenOfs.length === 1
          ? writtenOfs[0]
          : '';
  const ofTarget = ofChoice === newOfValue ? newOf.trim() : ofChoice;

  // Siempre la misma función: así, al elegir OF o escribir en una fila no se redibujan las demás
  const addRef = useRef<(article: Article, quantity: QuantityInput) => boolean>(() => false);
  useEffect(() => {
    addRef.current = (article, quantity) => {
      const added = onAddLineToOf(ofTarget, article, quantity);
      if (added && ofChoice === newOfValue) {
        setSelectedOf(ofTarget);
        setNewOf('');
      }
      return added;
    };
  });
  const addLine = useCallback((article: Article, quantity: QuantityInput) => addRef.current(article, quantity), []);

  function changeFilters(changes: Partial<CatalogFilterState>) {
    setFilters((current) => ({ ...current, ...changes }));
    setLimit(pageSize);
  }

  useEffect(() => {
    const params = new URLSearchParams({
      family: filters.family,
      subfamily: filters.subfamily
    });

    fetch(`/api/article-filters?${params.toString()}`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('filters failed'))))
      .then((data) => setFilterOptions(data.filters || { family: [], subfamily: [], unit: [], productionSection: [] }))
      .catch(() => {});
  }, [filters.family, filters.subfamily]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setIsLoading(true);

      const params = new URLSearchParams({
        q: filters.q,
        family: filters.family,
        subfamily: filters.subfamily,
        unit: filters.unit,
        productionSection: filters.productionSection,
        limit: String(limit)
      });

      fetch(`/api/article-list?${params.toString()}`, { signal: controller.signal })
        .then((response) => (response.ok ? response.json() : Promise.reject(new Error('catalog failed'))))
        .then((data) => {
          setArticles(data.articles || []);
          setTotal(data.total ?? (data.articles || []).length);
          setLoadError(false);
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          setArticles([]);
          setTotal(0);
          setLoadError(true);
        })
        .finally(() => {
          // Una petición cancelada no apaga el indicador de la que la sustituye
          if (!controller.signal.aborted) setIsLoading(false);
        });
    }, 60);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [filters, limit]);

  const activeFilterCount =
    Number(Boolean(filters.q.trim())) +
    Number(Boolean(filters.family)) +
    Number(Boolean(filters.subfamily)) +
    Number(Boolean(filters.unit)) +
    Number(Boolean(filters.productionSection));

  return (
    <section className="catalog-shell">
      <div className="catalog-panel">
        <div className="catalog-search-row">
          <label className="field catalog-search">
            <span>Búsqueda</span>
            <div className="search-input">
              <Search aria-hidden="true" />
              <input
                value={filters.q}
                onChange={(event) => changeFilters({ q: event.target.value })}
                placeholder="Código, descripción o nº de serie…"
                autoComplete="off"
              />
              {isLoading && <Loader2 className="spin" aria-hidden="true" />}
            </div>
          </label>

          <FilterSelect
            label="Familia"
            value={filters.family}
            options={filterOptions.family}
            onChange={(family) => changeFilters({ family, subfamily: '' })}
          />
          <FilterSelect
            label="Subfamilia"
            value={filters.subfamily}
            options={filterOptions.subfamily}
            onChange={(subfamily) => changeFilters({ subfamily })}
          />
          <FilterSelect
            label="Unidad"
            value={filters.unit}
            options={filterOptions.unit}
            onChange={(unit) => changeFilters({ unit })}
          />
          <FilterSelect
            label="Sección"
            value={filters.productionSection}
            options={filterOptions.productionSection}
            onChange={(productionSection) => changeFilters({ productionSection })}
          />
        </div>

        <div className="catalog-toggles-row">
          <span className="catalog-count" role="status">
            {total === 1 ? '1 artículo' : `${formatNumber(total)} artículos`}
            {!filters.q.trim() && total > 1 && ' · los más usados primero'}
          </span>
          <div className="catalog-actions">
            {activeFilterCount > 0 && (
              <button
                className="button button-muted button-sm"
                type="button"
                onClick={() => changeFilters(defaultCatalogFilters)}
              >
                <RotateCcw aria-hidden="true" />
                Limpiar filtros
              </button>
            )}
            <a
              className="button button-muted button-sm"
              href="/api/reports/width-conflicts.csv"
              download
              title="Descarga (para Excel) los artículos cuyo ancho no cuadra entre la ficha de RPS, el código y la descripción, para corregirlos en RPS"
            >
              <Ruler aria-hidden="true" />
              Anchos dudosos
            </a>
            <div className="catalog-target">
              <label htmlFor="catalog-target-of">Añadir a</label>
              {writtenOfs.length > 0 && (
                <select id="catalog-target-of" value={ofChoice} onChange={(event) => setSelectedOf(event.target.value)}>
                  <option value="">Elegir OF</option>
                  {writtenOfs.map((of) => (
                    <option key={of} value={of}>
                      OF {of}
                    </option>
                  ))}
                  <option value={newOfValue}>Otra OF…</option>
                </select>
              )}
              {ofChoice === newOfValue && (
                <input
                  id={writtenOfs.length > 0 ? undefined : 'catalog-target-of'}
                  value={newOf}
                  onChange={(event) => setNewOf(event.target.value.trim())}
                  placeholder="N.º de OF"
                  aria-label="Número de la OF nueva"
                  inputMode="numeric"
                  autoComplete="off"
                />
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="catalog-table-wrap">
        <table className="catalog-table">
          <thead>
            <tr>
              <th>Referencia</th>
              <th>Artículo</th>
              <th>Familia</th>
              <th>Formato</th>
              <th>Stock</th>
              <th>Sección</th>
              <th>Añadir</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && articles.length === 0 ? (
              <SkeletonRows />
            ) : articles.length === 0 ? (
              <tr>
                <td className="empty-row" colSpan={7}>
                  {loadError
                    ? 'No se pudo consultar RPS. Vuelve a intentarlo en unos segundos.'
                    : 'No hay ningún artículo en RPS con esos filtros.'}
                </td>
              </tr>
            ) : (
              articles.map((article) => (
                <ArticleRow
                  key={article.idArticle}
                  article={article}
                  onAdd={addLine}
                  onOpenStock={setStockArticle}
                />
              ))
            )}
          </tbody>
        </table>
        {articles.length < total && (
          <div className="catalog-more">
            {articles.length < Math.min(total, maxArticles) && (
              <button className="button button-muted button-sm" type="button" onClick={() => setLimit((current) => Math.min(current + pageSize * 2, maxArticles))}>
                <ChevronDown aria-hidden="true" />
                Mostrar más ({formatNumber(articles.length)} de {formatNumber(total)})
              </button>
            )}
            {articles.length >= maxArticles && articles.length < total && (
              <span>Se muestran {maxArticles} de {formatNumber(total)}. Afina la búsqueda para ver el resto.</span>
            )}
          </div>
        )}
      </div>

      {stockArticle && <ArticleSheetModal article={stockArticle} onClose={() => setStockArticle(null)} />}
    </section>
  );
}

const ArticleRow = memo(function ArticleRow({
  article,
  onAdd,
  onOpenStock
}: {
  article: Article;
  onAdd: (article: Article, quantity: QuantityInput) => boolean;
  onOpenStock: (article: Article) => void;
}) {
  const [quantity, setQuantity] = useState('');
  const quantityRef = useRef<HTMLInputElement>(null);

  function commitCatalogLine() {
    // "-" o "1e" a medias: el campo dice "vacío" pero no es "sin cantidad"
    const qty = quantityRef.current?.validity.badInput ? 'invalid' : parseQuantityInput(quantity);
    if (onAdd(article, qty)) setQuantity('');
  }

  const status = articleStatus(article);
  const showProductLine =
    article.productLine && !article.productLine.toLowerCase().startsWith('creado en traspaso');

  return (
    <tr>
      <td className="catalog-reference">
        <div className="catalog-reference-inner">
          <button
            className="article-thumb-button"
            type="button"
            onClick={() => onOpenStock(article)}
            title="Abrir la ficha del artículo"
            aria-label={`Abrir la ficha de ${article.code}`}
          >
            <ArticleThumb key={article.code} code={article.code} hasImage={article.hasImage} />
          </button>
          <div>
            {/* El código y la descripción también abren la ficha (Iván, 08/11/2026) */}
            <button
              className="catalog-open-sheet"
              type="button"
              onClick={() => onOpenStock(article)}
              title="Abrir la ficha del artículo"
            >
              <strong>{article.code}</strong>
            </button>
            {status.kind !== 'active' && <span className={`status-chip ${status.kind}`}>{status.label}</span>}
            {article.normaUne && <span>{formatDisplayText(article.normaUne)}</span>}
          </div>
        </div>
      </td>
      <td className="catalog-article">
        <button
          className="catalog-open-sheet"
          type="button"
          onClick={() => onOpenStock(article)}
          title="Abrir la ficha del artículo"
          tabIndex={-1}
        >
          <span>{formatDisplayText(article.description) || '-'}</span>
        </button>
        {showProductLine && <em>{formatDisplayText(article.productLine)}</em>}
      </td>
      <td className="catalog-classification">
        {article.family && <strong>{formatDisplayText(article.family)}</strong>}
        {article.subfamily && <span>{formatDisplayText(article.subfamily)}</span>}
        {!article.family && !article.subfamily && <span className="catalog-muted">-</span>}
      </td>
      <td className="catalog-format" title={formatDisplayText(article.unitDescription)}>
        <strong>{formatUnitLabel(article)}</strong>
        {article.detectedWidth && (
          <span
            className={article.widthWarning ? 'width-warning' : ''}
            title={article.widthWarning || undefined}
          >
            Ancho {formatNumber(article.detectedWidth)} cm
            {article.widthWarning && <AlertTriangle aria-label={article.widthWarning} />}
          </span>
        )}
      </td>
      <StockCell article={article} onOpenStock={onOpenStock} />
      <td className="catalog-section">{formatDisplayText(article.productionSection) || '-'}</td>
      <td className="catalog-add-cell">
        <div className="row-add">
          <input
            ref={quantityRef}
            value={quantity}
            onChange={(event) => setQuantity(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                commitCatalogLine();
              }
            }}
            type="number"
            min="0"
            step="0.01"
            aria-label={`Cantidad de ${article.code}`}
            placeholder="Cant."
          />
          <button className="row-add-button" type="button" onClick={commitCatalogLine} aria-label={`Añadir ${article.code}`}>
            <PackagePlus aria-hidden="true" />
            Añadir
          </button>
        </div>
      </td>
    </tr>
  );
});

function StockCell({
  article,
  onOpenStock
}: {
  article: Article;
  onOpenStock: (article: Article) => void;
}) {
  const stock = article.stockTotal;
  const isZero = stock === 0;
  const isNegative = typeof stock === 'number' && stock < 0;
  const series = article.stockSeries?.length || 0;

  return (
    <td className="catalog-stock-cell">
      <button
        className="stock-badge-button"
        type="button"
        onClick={() => onOpenStock(article)}
        title="Ver existencias por almacén y paños"
      >
        <span className={`stock-badge ${isNegative ? 'negative' : isZero || stock == null ? 'zero' : 'positive'}`}>
          <MapPin aria-hidden="true" />
          {typeof stock === 'number' ? formatNumber(stock) : 'Sin stock'}
        </span>
        {series > 0 && (
          <span className="stock-series">
            {series} {series === 1 ? 'paño' : 'paños'}
          </span>
        )}
      </button>
    </td>
  );
}

const skeletonWidths = [
  ['72%', '88%', '64%', '52%', '60%', '58%', '90%'],
  ['58%', '74%', '80%', '44%', '52%', '58%', '84%'],
  ['66%', '92%', '52%', '58%', '66%', '58%', '78%'],
  ['80%', '68%', '72%', '48%', '58%', '58%', '88%'],
  ['62%', '82%', '58%', '54%', '48%', '58%', '82%'],
  ['70%', '76%', '68%', '50%', '62%', '58%', '86%']
];

function SkeletonRows() {
  return (
    <>
      {skeletonWidths.map((row, rowIndex) => (
        <tr className="skeleton-row" key={rowIndex}>
          {row.map((width, cellIndex) => (
            <td key={cellIndex} aria-label="Cargando">
              <span className="skeleton-bar" style={{ width }} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
