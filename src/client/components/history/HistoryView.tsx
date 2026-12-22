import { useEffect, useState } from 'react';
import { FileSpreadsheet, History, Loader2, RefreshCw, ScrollText, Search, X } from 'lucide-react';
import type { HistoryEntry } from '../../types';
import { formatNumber } from '../../utils';
import { HistoryCard } from './HistoryCard';
import { AuditLog } from './AuditLog';

const pageSize = 50;

/** Lo generado (Asignaciones) y quién ha tocado qué (Cambios), con un solo buscador para los dos. */
export function HistoryView({
  version,
  onReuse
}: {
  version: number;
  onReuse: (entry: HistoryEntry) => void;
}) {
  const [section, setSection] = useState<'assignments' | 'changes'>('assignments');
  const [searchText, setSearchText] = useState('');
  const [query, setQuery] = useState('');

  // La búsqueda la hace el servidor, sobre todo el historial: se espera a que se deje de escribir.
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(searchText.trim()), 200);
    return () => window.clearTimeout(timer);
  }, [searchText]);

  return (
    <section className="history-view view">
      <div className="history-toolbar">
        <div className="tira-3d" role="group" aria-label="Qué ver del historial">
          <button
            type="button"
            className={`pestana${section === 'assignments' ? ' pestana-activa' : ''}`}
            aria-pressed={section === 'assignments'}
            onClick={() => setSection('assignments')}
          >
            <FileSpreadsheet aria-hidden="true" />
            Asignaciones
          </button>
          <button
            type="button"
            className={`pestana${section === 'changes' ? ' pestana-activa' : ''}`}
            aria-pressed={section === 'changes'}
            onClick={() => setSection('changes')}
          >
            <ScrollText aria-hidden="true" />
            Cambios
          </button>
        </div>
        <div className="drafts-search-box">
          <Search size={18} color="var(--ink-3)" aria-hidden="true" />
          <input
            type="search"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder={
              section === 'assignments' ? 'Buscar pedido, OF, artículo o persona…' : 'Buscar persona, borrador, modelo o pedido…'
            }
            aria-label={section === 'assignments' ? 'Buscar en las asignaciones' : 'Buscar en los cambios'}
            autoComplete="off"
          />
          {searchText && (
            <button type="button" className="icon-button" onClick={() => setSearchText('')} aria-label="Borrar búsqueda">
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {section === 'assignments' ? (
        <AssignmentHistory key={query} query={query} version={version} onReuse={onReuse} />
      ) : (
        <AuditLog version={version} query={query} />
      )}
    </section>
  );
}

function AssignmentHistory({
  query,
  version,
  onReuse
}: {
  query: string;
  version: number;
  onReuse: (entry: HistoryEntry) => void;
}) {
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const offset = (pages - 1) * pageSize;
    setStatus('loading');
    fetch(`/api/history?${new URLSearchParams({ q: query, limit: String(pageSize), offset: String(offset) })}`, {
      signal: controller.signal
    })
      .then((response) => {
        if (!response.ok) throw new Error('history failed');
        return response.json();
      })
      .then((data) => {
        const page: HistoryEntry[] = data.entries || [];
        // Si alguien genera otra mientras se mira, las páginas se desplazan: no se repite ninguna.
        setEntries((current) => {
          if (offset === 0) return page;
          const seen = new Set(current.map((entry) => entry.id));
          return [...current, ...page.filter((entry) => !seen.has(entry.id))];
        });
        setTotal(data.total ?? page.length);
        setStatus('ready');
      })
      .catch((error) => {
        if (error.name !== 'AbortError') setStatus('error');
      });
    return () => controller.abort();
  }, [query, version, pages, attempt]);

  if (status === 'error' && entries.length === 0) {
    return (
      <div className="history-empty" role="alert">
        <History aria-hidden="true" />
        <p>No se pudo cargar el historial.</p>
        <button className="button button-muted" type="button" onClick={() => setAttempt((current) => current + 1)}>
          <RefreshCw aria-hidden="true" /> Reintentar
        </button>
      </div>
    );
  }

  if (entries.length === 0) {
    return status === 'loading' ? (
      <div className="history-empty">
        <Loader2 className="spin" aria-hidden="true" />
        Cargando historial…
      </div>
    ) : (
      <div className="history-empty" role="status">
        <History aria-hidden="true" />
        <p>{query ? `Nada en el historial para “${query}”.` : 'Aún no hay asignaciones generadas desde la web.'}</p>
        {!query && <span>Cuando generes una asignación aparecerá aquí, con sus OFs y materiales.</span>}
      </div>
    );
  }

  return (
    <>
      {query && (
        <p className="history-results" role="status">
          {total === 1 ? '1 asignación' : `${formatNumber(total)} asignaciones`}
        </p>
      )}
      {entries.map((entry) => (
        <HistoryCard key={entry.id} entry={entry} onReuse={onReuse} />
      ))}
      {entries.length < total && (
        <button
          className="button button-muted history-more"
          type="button"
          disabled={status === 'loading'}
          onClick={() => (status === 'error' ? setAttempt((current) => current + 1) : setPages((current) => current + 1))}
        >
          {status === 'loading' && <Loader2 className="spin" aria-hidden="true" />}
          {status === 'error'
            ? 'No se pudieron cargar más. Reintentar'
            : `Mostrar más (${formatNumber(entries.length)} de ${formatNumber(total)})`}
        </button>
      )}
    </>
  );
}
