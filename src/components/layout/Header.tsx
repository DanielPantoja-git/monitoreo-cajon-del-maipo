import { MapPin, Menu, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { COMMUNE_NAME } from '@/constants/app';
import { useSession } from '@/services/auth/SessionContext';
import { ConnectionStatus } from '@/components/sync/ConnectionStatus';
import { SyncIndicator } from '@/components/sync/SyncIndicator';

export function Header({ onOpenMenu }: { onOpenMenu: () => void }) {
  const { isAuthenticated, profile, session } = useSession();
  const displayName = profile?.full_name?.split(' ')[0] || session?.user.email?.split('@')[0] || 'Mi cuenta';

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
          <SyncIndicator />
          <ConnectionStatus />
          <Link
            to={isAuthenticated ? '/mi-cuenta' : '/ingresar'}
            className="flex min-h-11 items-center gap-2 rounded-full border border-line px-3 text-sm font-semibold hover:bg-surface"
            aria-label={isAuthenticated ? 'Mi cuenta' : 'Ingresar'}
          >
            <UserRound className="size-5" />
            <span className="hidden max-w-32 truncate sm:inline">{isAuthenticated ? displayName : 'Ingresar'}</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
