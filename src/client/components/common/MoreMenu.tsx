import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { MoreHorizontal } from 'lucide-react';

export type MenuAction = { label: string; icon: ReactNode; onSelect: () => void; danger?: boolean };

/** El navegador abre y cierra el menú con el botón; los que no conocen `commandfor` usan `popovertarget`. */
function invoker(menuId: string): object {
  return 'commandForElement' in HTMLButtonElement.prototype
    ? { commandfor: menuId, command: 'toggle-popover' }
    : { popovertarget: menuId };
}

/**
 * Botón «⋯» con las acciones secundarias de una fila. Es un `popover`: sale por encima de la tarjeta
 * aunque esta recorte, y se cierra solo al pulsar fuera o con Escape.
 */
export function MoreMenu({ label, actions }: { label: string; actions: MenuAction[] }) {
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const enterOnOpen = useRef(false);

  const items = () => Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') || []);

  function handleToggle(isOpen: boolean) {
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (!trigger || !menu) return;
    trigger.setAttribute('aria-expanded', String(isOpen));
    if (!isOpen) return;
    if (!CSS.supports('position-area: block-end')) {
      const box = trigger.getBoundingClientRect();
      const below = box.bottom + menu.offsetHeight + 6 <= window.innerHeight;
      menu.style.left = `${Math.max(8, box.right - menu.offsetWidth)}px`;
      menu.style.top = `${below ? box.bottom + 6 : Math.max(8, box.top - menu.offsetHeight - 6)}px`;
    }
    if (enterOnOpen.current) items()[0]?.focus();
    enterOnOpen.current = false;
  }

  function handleTriggerKey(event: KeyboardEvent<HTMLButtonElement>) {
    const isOpen = menuRef.current?.matches(':popover-open');
    if (event.key === 'Enter' || event.key === ' ') enterOnOpen.current = !isOpen;
    if (event.key !== 'ArrowDown') return;
    event.preventDefault();
    if (isOpen) {
      items()[0]?.focus();
    } else {
      enterOnOpen.current = true;
      triggerRef.current?.click();
    }
  }

  function handleMenuKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Tab') {
      // El foco vuelve al botón antes de que el navegador salte al siguiente control.
      triggerRef.current?.focus();
      menuRef.current?.hidePopover();
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const list = items();
    const current = list.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      event.key === 'Home' ? 0
      : event.key === 'End' ? list.length - 1
      : (current + (event.key === 'ArrowUp' ? -1 : 1) + list.length) % list.length;
    list[next]?.focus();
  }

  return (
    <>
      <button
        ref={triggerRef}
        className="icon-button more-menu-trigger"
        type="button"
        aria-label={label}
        title="Más acciones"
        aria-haspopup="menu"
        aria-expanded="false"
        onKeyDown={handleTriggerKey}
        {...invoker(id)}
      >
        <MoreHorizontal aria-hidden="true" />
      </button>
      <div
        ref={menuRef}
        id={id}
        className="more-menu"
        popover="auto"
        role="menu"
        aria-label={label}
        onToggle={(event) => handleToggle((event.nativeEvent as ToggleEvent).newState === 'open')}
        onKeyDown={handleMenuKey}
      >
        {actions.map((action) => (
          <button
            key={action.label}
            type="button"
            role="menuitem"
            tabIndex={-1}
            className={action.danger ? 'danger' : undefined}
            onPointerMove={(event) => event.currentTarget.focus()}
            onClick={() => {
              triggerRef.current?.focus();
              menuRef.current?.hidePopover();
              action.onSelect();
            }}
          >
            {action.icon}
            {action.label}
          </button>
        ))}
      </div>
    </>
  );
}
