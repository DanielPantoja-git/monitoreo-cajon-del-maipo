import { MapPin, Menu, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { COMMUNE_NAME } from '@/constants/app';
import { ROLE_LABELS } from '@/constants/labels';
import { useSession } from '@/services/auth/SessionContext';
import { ConnectionStatus } from '@/components/sync/ConnectionStatus';
import type { UserRole } from '@/types/domain';

export function Header({ onOpenMenu }: { onOpenMenu: () => void }) {
  const { role, isAuthenticated, previewRole, setPreviewRole } = useSession();

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="flex min-h-16 items-center gap-3 px-4 sm:px-6">
        <button
          type="button"
          onClick={onOpenMenu}
          className="-ml-1 rounded-lg p-2 text-ink hover:bg-surface lg:hidden"
          aria-label="Abrir menú"
          aria-controls="main-nav"
        >
          <Menu className="size-6" />
        </button>

        <p className="flex items-center gap-1.5 font-semibold">
          <MapPin className="size-5 text-rain-500" />
          {COMMUNE_NAME}
        </p>

        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <ConnectionStatus />

          {import.meta.env.DEV && (
            <label className="hidden items-center gap-2 rounded-lg border border-dashed border-warn-700/40 bg-warn-50 px-2 py-1 text-xs text-warn-700 md:flex">
              Vista previa de rol (solo desarrollo)
              <select
                className="rounded border border-warn-700/30 bg-white px-1 py-0.5"
                value={previewRole ?? 'visitor'}
                onChange={(e) => {
                  const v = e.target.value as UserRole;
                  setPreviewRole(v === 'visitor' ? null : v);
                }}
              >
                {(['visitor', 'observer', 'admin'] as const).map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </label>
          )}

          <Link
            to="/ingresar"
            className="flex min-h-11 items-center gap-2 rounded-full border border-line px-3 text-sm font-semibold hover:bg-surface"
          >
            <UserRound className="size-5" />
            <span className="hidden sm:inline">
              {isAuthenticated ? ROLE_LABELS[role] : 'Ingresar'}
            </span>
          </Link>
        </div>
      </div>
    </header>
  );
}
