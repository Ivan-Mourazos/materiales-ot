import type { ReactNode } from 'react';
import { Database, FolderX, Moon, Sun, UserRound } from 'lucide-react';
import { personaDe, tintaSobre } from '../personas';
import { QuickStockButton } from './catalog/QuickStock';
import type { ConnectionState } from '../types';

const statusErrors = {
  database: { label: 'Sin conexión con RPS', title: 'No se pueden buscar artículos ni traer OFs hasta que RPS responda.' },
  network: { label: 'Sin carpeta de red', title: 'No se puede generar la asignación hasta que vuelva la carpeta de red.' }
};

/** Cabecera de CoordinaOT: logo, pestañas, estado y modo en una sola barra. */
export function Header({
  databaseState,
  networkState,
  theme,
  onToggleTheme,
  userName,
  onChangeUser,
  navigation
}: {
  databaseState: ConnectionState;
  networkState: ConnectionState;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  userName: string;
  onChangeUser: () => void;
  navigation: ReactNode;
}) {
  return (
    <header className="cabecera glass-header">
      <div className="cabecera-logo">
        <h1 className="sr-only">Materiales OT - Asignaciones</h1>
        <img className="logo-claro" src="/logo-light.png" alt="Materiales OT" />
        <img className="logo-oscuro" src="/logo-dark.png" alt="Materiales OT" />
      </div>
      {navigation}
      <div className="cabecera-derecha">
        <QuickStockButton />
        <button
          type="button"
          className="estado-chip glass-chip usuario-chip"
          onClick={onChangeUser}
          title={userName
            ? `${userName}. Tu nombre queda apuntado en lo que crees, cambies o borres. Pulsa para cambiarlo.`
            : 'Tu nombre queda apuntado en lo que crees, cambies o borres. Pulsa para cambiarlo.'}
        >
          <UserAvatar name={userName} />
          <span className="cabecera-usuario-nombre">{userName || 'Sin nombre'}</span>
        </button>
        <StatusChip kind="database" state={databaseState} />
        <StatusChip kind="network" state={networkState} />
        {/* Como el ThemeToggle de CoordinaOT: en claro enseña la luna, en oscuro el sol */}
        <button
          type="button"
          className="cabecera-modo glass-chip"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
          title={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
        >
          {theme === 'dark' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
        </button>
      </div>
    </header>
  );
}

/** Solo se ve si algo falla (Iván, 22/12/2026): mientras todo va bien no aporta nada. */
function StatusChip({ kind, state }: { kind: 'database' | 'network'; state: ConnectionState }) {
  if (state !== 'error') return null;
  return (
    <div className="estado-chip glass-chip cabecera-aviso error" role="alert" title={statusErrors[kind].title}>
      {kind === 'database' ? <Database aria-hidden="true" /> : <FolderX aria-hidden="true" />}
      {statusErrors[kind].label}
    </div>
  );
}

/** Círculo de iniciales con el color de cada persona (el de CoordinaOT); sin nombre, un icono. */
function UserAvatar({ name }: { name: string }) {
  if (!name) return <UserRound aria-hidden="true" />;
  const { iniciales, color } = personaDe(name);
  return (
    <span className="usuario-avatar" aria-hidden="true" style={color ? { background: color, color: tintaSobre(color) } : undefined}>
      {iniciales}
    </span>
  );
}
