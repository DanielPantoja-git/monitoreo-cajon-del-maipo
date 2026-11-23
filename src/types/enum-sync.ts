/**
 * Verificación en tiempo de compilación: los tipos de dominio del frontend
 * deben coincidir EXACTAMENTE con los enums de PostgreSQL. Si una migración
 * cambia un enum y no se actualiza domain.ts (o viceversa), `tsc` falla.
 */
import type { Enums } from './database.types';
import type {
  MeasurementSource,
  MeasurementStatus,
  ModerationStatus,
  ObservationCategory,
  PrecipitationForm,
  TimeQuality,
  ValidationStatus,
  VariableType,
} from './domain';

type Equal<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Assert<T extends true> = T;

export type EnumSyncChecks = [
  Assert<Equal<MeasurementSource, Enums<'measurement_source'>>>,
  Assert<Equal<MeasurementStatus, Enums<'measurement_status'>>>,
  Assert<Equal<ModerationStatus, Enums<'moderation_status'>>>,
  Assert<Equal<ObservationCategory, Enums<'observation_category'>>>,
  Assert<Equal<PrecipitationForm, Enums<'precipitation_form'>>>,
  Assert<Equal<TimeQuality, Enums<'time_quality'>>>,
  Assert<Equal<ValidationStatus, Enums<'validation_status'>>>,
  Assert<Equal<VariableType, Enums<'variable_type'>>>,
  // El rol "visitor" existe solo en el frontend (sesión anónima).
  Assert<Equal<Exclude<import('./domain').UserRole, 'visitor'>, Enums<'user_role'>>>,
];
