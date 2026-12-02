import { ShieldCheck, X } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { navItemsForRole } from '@/constants/navigation';
import { useDeviceAccess } from '@/hooks/useDeviceAccess';
import { useSession } from '@/services/auth/SessionContext';
import { cn } from '@/utils/cn';
import { BrandLogo } from './BrandLogo';

export function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { role } = useSession();
  const { canManage } = useDeviceAccess();
  const items = navItemsForRole(role, { deviceAccess: canManage });

  return (
    <>
      {/* Fondo para el menú móvil */}
      <div
        className={cn(
          'fixed inset-0 z-30 bg-navy-950/50 lg:hidden',
          open ? 'block' : 'hidden',
        )}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        id="main-nav"
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-68 flex-col bg-navy-900 px-4 pb-4 pt-[max(1.25rem,env(safe-area-inset-top))] text-white transition-transform lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
        aria-label="Navegación principal"
      >
        <div className="flex items-start justify-between gap-2 px-1">
          <BrandLogo />
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-white/80 hover:bg-white/10 lg:hidden"
            aria-label="Cerrar menú"
          >
            <X className="size-5" />
          </button>
        </div>

        <nav className="mt-8 flex flex-1 flex-col gap-1 overflow-y-auto">
          {items.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={onClose}
              className={({ isActive }) =>
                cn(
                  'flex min-h-12 items-center gap-3 rounded-lg px-3 text-[0.95rem] font-medium transition-colors',
                  isActive ? 'bg-rain-500 text-white shadow-sm' : 'text-white/80 hover:bg-white/10 hover:text-white',
                )
              }
            >
              <Icon className="size-5 shrink-0" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="mt-4 flex items-center gap-3 rounded-xl border border-white/15 bg-white/5 p-3 text-sm text-white/85">
          <ShieldCheck className="size-6 shrink-0 text-rain-100" />
          <span>Informar también es prevenir</span>
        </div>
      </aside>
    </>
  );
}
