/**
 * Portada con ilustración vectorial de la cordillera (sin fotografías externas,
 * funciona offline y no requiere licencias de imagen).
 */
export function WelcomeHero() {
  return (
    <section className="relative overflow-hidden rounded-xl border border-line bg-white">
      <svg
        className="absolute inset-y-0 right-0 h-full w-full sm:w-[62%]"
        viewBox="0 0 600 200"
        preserveAspectRatio="xMaxYMid slice"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#7fb3ee" />
            <stop offset="1" stopColor="#dbeafe" />
          </linearGradient>
          <linearGradient id="fade" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="0.35" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect width="600" height="200" fill="url(#sky)" />
        <path d="M0 150 L80 70 L130 110 L210 30 L290 115 L350 60 L430 120 L500 50 L600 130 L600 200 L0 200 Z" fill="#5f7fa6" />
        <path d="M210 30 L180 62 L200 56 L212 66 L228 52 L245 64 Z M500 50 L474 80 L494 74 L506 84 L520 72 L532 80 Z M350 60 L332 82 L348 78 L360 86 Z M80 70 L62 90 L78 86 L90 94 Z" fill="#ffffff" />
        <path d="M0 175 L70 130 L150 160 L240 115 L330 158 L420 125 L520 160 L600 140 L600 200 L0 200 Z" fill="#3f6b4f" />
        <path d="M0 190 L120 168 L260 185 L380 165 L520 188 L600 175 L600 200 L0 200 Z" fill="#2f5540" />
        <path d="M300 200 C330 188 360 192 400 182 C440 172 470 178 520 168" stroke="#9cc3f5" strokeWidth="4" fill="none" opacity="0.8" />
        <rect width="600" height="200" fill="url(#fade)" className="hidden sm:block" />
      </svg>
      <div className="relative bg-white/85 p-5 sm:max-w-[52%] sm:bg-transparent sm:p-7">
        <h1 className="text-2xl font-bold leading-tight text-navy-900 sm:text-3xl">
          Bienvenido a la Plataforma de Monitoreo Comunitario
        </h1>
        <p className="mt-2 text-muted">
          Consulte las últimas mediciones y reportes de la comuna.
        </p>
      </div>
    </section>
  );
}
