export const APP_TIMEZONE = 'America/Santiago';
export const APP_LOCALE = 'es-CL';
export const COMMUNE_NAME = 'San José de Maipo';

/** Centro aproximado de la comuna para el mapa (no corresponde a ninguna estación). */
export const MAP_CENTER: [number, number] = [-33.68, -70.35];
export const MAP_ZOOM = 10;

/** Retraso a partir del cual se destaca un registro como "ingresado con retraso". */
export const LATE_ENTRY_THRESHOLD_HOURS = 6;
/** Tiempo sin transmitir para considerar un dispositivo "sin comunicación". */
export const DEVICE_STALE_HOURS = 3;

export const DISCLAIMER_TEXT =
  'Este sistema es informativo y de apoyo a la gestión preventiva. No constituye un sistema oficial de alerta ni predice aluviones. Las mediciones y observaciones comunitarias tienen características y limitaciones propias. Ante una emergencia, siga las indicaciones de las autoridades y los canales oficiales.';
