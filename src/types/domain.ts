/**
 * Tipos de dominio. Reflejan el modelo de datos de docs/ARCHITECTURE.md §7
 * y se reemplazarán/complementarán con los tipos generados desde Supabase (Fase 2).
 */

export type UserRole = 'visitor' | 'observer' | 'admin';

/** Origen del registro. `simulated` nunca debe mezclarse con datos reales. */
export type MeasurementSource = 'community' | 'automatic' | 'simulated';

export type VariableType = 'precipitation' | 'temperature';

/**
 * Estado de la medición (PROMPT §6.4). Solo `quantified` y `zero` aportan un
 * valor numérico exacto; ningún otro estado se convierte en número.
 */
export type MeasurementStatus =
  | 'quantified'
  | 'zero'
  | 'trace'
  | 'snow'
  | 'overflow'
  | 'not_measured'
  | 'instrument_unavailable'
  | 'doubtful';

export type ValidationStatus = 'pending_review' | 'validated' | 'flagged' | 'rejected';

/** Calidad de la referencia temporal de `measuredAt` (PROMPT §13.3). */
export type TimeQuality = 'server' | 'client' | 'ntp' | 'rtc' | 'estimated' | 'unknown';

export type PrecipitationForm = 'rain' | 'drizzle' | 'snow' | 'hail' | 'mixed' | 'unknown';

export interface Station {
  id: string;
  code: string;
  name: string;
  sector: string;
  /** Coordenadas generalizadas, aptas para publicación. Nunca las privadas. */
  latitudePublic: number;
  longitudePublic: number;
  gaugeType: string;
  gaugeCapacityMm: number | null;
  isActive: boolean;
  isSimulated: boolean;
}

export interface Measurement {
  id: string;
  variableType: VariableType;
  /** null cuando el estado no permite un valor exacto. */
  value: number | null;
  unit: 'mm' | '°C';
  status: MeasurementStatus;
  /** Momento de lectura (UTC ISO). */
  measuredAt: string;
  /** Intervalo de acumulación; obligatorio en precipitación manual. */
  periodStart: string | null;
  periodEnd: string | null;
  receivedAtServer: string;
  timeQuality: TimeQuality;
  stationId: string;
  source: MeasurementSource;
  deviceCode: string | null;
  precipitationForm: PrecipitationForm | null;
  /** Límite inferior estimado (p. ej., rebalse). Nunca un valor exacto. */
  estimatedMinValue: number | null;
  validationStatus: ValidationStatus;
  notes: string | null;
}

export type ObservationCategory =
  | 'river_flow_increase'
  | 'landslide'
  | 'rockfall'
  | 'water_accumulation'
  | 'road_damage'
  | 'connectivity_issue'
  | 'hail'
  | 'snow'
  | 'other';

export type ModerationStatus =
  | 'pending_review'
  | 'needs_clarification'
  | 'published_unverified'
  | 'verified'
  | 'rejected'
  | 'marked_incorrect';

export interface Observation {
  id: string;
  category: ObservationCategory;
  description: string;
  observedAt: string;
  receivedAtServer: string;
  stationId: string | null;
  sector: string;
  moderationStatus: ModerationStatus;
  source: MeasurementSource;
  hasPhoto: boolean;
  /** Ruta en el bucket público (solo fotos aprobadas y verificadas sin metadatos). */
  publicPhotoPath: string | null;
}

export interface DeviceSummary {
  code: string;
  name: string;
  stationId: string;
  lastSeenAt: string | null;
  isActive: boolean;
  isSimulated: boolean;
}
