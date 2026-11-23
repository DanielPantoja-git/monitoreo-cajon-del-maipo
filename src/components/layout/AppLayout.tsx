import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Disclaimer } from './Disclaimer';
import { Header } from './Header';
import { PwaUpdatePrompt } from './PwaUpdatePrompt';
import { Sidebar } from './Sidebar';
import { ReauthBanner } from '@/components/sync/ReauthBanner';
import { useAutoSync } from '@/hooks/useAutoSync';

export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  useAutoSync();

  return (
    <div className="min-h-dvh">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:p-3"
      >
        Saltar al contenido
      </a>
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="flex min-h-dvh flex-col lg:pl-68">
        <Header onOpenMenu={() => setMenuOpen(true)} />
        <main id="contenido" className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-4 py-5 sm:px-6 sm:py-6">
          <ReauthBanner />
          <Outlet />
        </main>
        <footer className="mx-auto w-full max-w-7xl px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6">
          <Disclaimer />
        </footer>
      </div>
      <PwaUpdatePrompt />
    </div>
  );
}
