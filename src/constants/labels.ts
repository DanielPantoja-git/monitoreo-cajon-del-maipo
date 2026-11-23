import type {
  MeasurementSource,
  MeasurementStatus,
  ModerationStatus,
  ObservationCategory,
  TimeQuality,
  UserRole,
  ValidationStatus,
} from '@/types/domain';

export const ROLE_LABELS: Record<UserRole, string> = {
  visitor: 'Visitante',
  observer: 'Observador comunitario',
  admin: 'Administrador',
};

export const SOURCE_LABELS: Record<MeasurementSource, string> = {
  community: 'Comunidad',
  automatic: 'Automático',
  simulated: 'Simulado',
};

export const STATUS_LABELS: Record<MeasurementStatus, string> = {
  quantified: 'Medición cuantificada',
  zero: 'Sin precipitación (0 mm)',
  trace: 'Traza',
  snow: 'Nieve',
  overflow: 'Rebalsado',
  not_measured: 'No medido',
  instrument_unavailable: 'Instrumento no disponible',
  doubtful: 'Lectura ilegible o dudosa',
};

export const STATUS_SHORT: Record<MeasurementStatus, string> = {
  quantified: '',
  zero: '0 mm',
  trace: 'Traza',
  snow: 'Nieve',
  overflow: 'Rebalse',
  not_measured: 'No medido',
  instrument_unavailable: 'Sin instrumento',
  doubtful: 'Dudosa',
};

export const VALIDATION_LABELS: Record<ValidationStatus, string> = {
  pending_review: 'Pendiente de revisión',
  validated: 'Validado',
  flagged: 'Marcado para revisión',
  rejected: 'Rechazado',
};

export const TIME_QUALITY_LABELS: Record<TimeQuality, string> = {
  server: 'Hora del servidor',
  client: 'Hora informada por el observador',
  ntp: 'Sincronizada por NTP',
  rtc: 'Reloj RTC',
  estimated: 'Hora estimada',
  unknown: 'Hora desconocida',
};

export const OBSERVATION_CATEGORY_LABELS: Record<ObservationCategory, string> = {
  river_flow_increase: 'Aumento del caudal de ríos o esteros',
  landslide: 'Deslizamiento',
  rockfall: 'Caída de rocas',
  water_accumulation: 'Acumulación de agua',
  road_damage: 'Daño en camino',
  connectivity_issue: 'Problema de conectividad',
  hail: 'Granizo',
  snow: 'Nieve',
  other: 'Otra observación',
};

export const MODERATION_LABELS: Record<ModerationStatus, string> = {
  pending_review: 'Pendiente de revisión',
  needs_clarification: 'Requiere aclaración',
  published_unverified: 'Publicada · No verificada',
  verified: 'Verificada',
  rejected: 'Rechazada',
  marked_incorrect: 'Marcada como incorrecta',
};
