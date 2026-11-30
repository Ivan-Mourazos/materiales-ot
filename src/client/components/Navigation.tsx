export type ActiveTab = 'assignments' | 'drafts' | 'models' | 'articles' | 'history';

const tabs: { id: ActiveTab; label: string; startsGroup?: boolean }[] = [
  { id: 'assignments', label: 'Asignaciones' },
  { id: 'drafts', label: 'Borradores' },
  { id: 'models', label: 'Modelos' },
  { id: 'articles', label: 'Artículos', startsGroup: true },
  { id: 'history', label: 'Historial' }
];

export function Navigation({
  activeTab,
  onChangeTab,
  draftsCount
}: {
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  draftsCount?: number;
}) {
  return (
    <nav className="cabecera-pestanas" aria-label="Vistas principales">
      {tabs.map((tab) => {
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            className={`pestana${active ? ' pestana-activa' : ''}`}
            data-grupo-inicio={tab.startsGroup ? '' : undefined}
            aria-current={active ? 'page' : undefined}
            type="button"
            onClick={() => onChangeTab(tab.id)}
          >
            {tab.label}
            {/* El contador solo ocupa sitio cuando hay borradores: reservado a
                cero dejaba un hueco tras «Borradores». */}
            {tab.id === 'drafts' && typeof draftsCount === 'number' && draftsCount > 0 && (
              <span className="pestana-contador">{draftsCount}</span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
