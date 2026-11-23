export function BrandLogo() {
  return (
    <div className="flex items-center gap-3">
      <svg viewBox="0 0 64 40" className="h-9 w-14 shrink-0" aria-hidden="true">
        <path d="M2 38 L20 10 L29 22 L40 4 L62 38 Z" fill="#ffffff" />
        <path d="M40 4 L34.5 13 L40 10 L45.5 14 Z M20 10 L16 16.5 L20 14.5 L23.5 18 Z" fill="#9cc3f5" />
      </svg>
      <div className="leading-tight">
        <p className="text-lg font-bold text-white">San José de Maipo</p>
        <p className="text-xs text-white/70">Monitoreo Comunitario</p>
      </div>
    </div>
  );
}
