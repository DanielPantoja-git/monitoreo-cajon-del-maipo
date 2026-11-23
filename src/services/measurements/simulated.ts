import type {
  DeviceSummary,
  Measurement,
  MeasurementStatus,
  Observation,
} from '@/types/domain';
import { SIMULATED_STATIONS } from '@/services/stations/simulated';
import { addCivilDays, chileDateOf, chileLocalToUtc } from '@/utils/datetime';
import { hashString, seededRandom } from '@/utils/random';

/**
 * GENERADOR DE DATOS SIMULADOS (PROMPT §20).
 * Todo registro generado aquí lleva source = 'simulated'. Los valores son
 * ficticios, no representan condiciones reales de San José de Maipo y no
 * deben usarse para sugerir alertas ni riesgos.
 *
 * Es determinista por día: la misma fecha produce los mismos datos.
 */

const DAYS = 30;
const READING_TIME = '08:00';
const AUTO_STATION = 'sim-st-04';
const AUTO_DEVICE = 'SIM-001';

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

function precipitationStatus(r: number, wetSpell: boolean): MeasurementStatus {
  if (wetSpell) {
    if (r < 0.75) return 'quantified';
    if (r < 0.88) return 'trace';
    if (r < 0.94) return 'zero';
    return 'not_measured';
  }
  if (r < 0.74) return 'zero';
  if (r < 0.86) return 'trace';
  if (r < 0.93) return 'quantified';
  if (r < 0.97) return 'not_measured';
  return 'doubtful';
}

interface SimulatedDataset {
  measurements: Measurement[];
  observations: Observation[];
  devices: DeviceSummary[];
  generatedAt: string;
}

export function generateSimulatedDataset(now = new Date()): SimulatedDataset {
  const todayCL = chileDateOf(now);
  const todayReading = chileLocalToUtc(todayCL, READING_TIME);
  // Última lectura manual: hoy a las 08:00 si ya pasó; si no, ayer.
  const lastEndDate = todayReading <= now ? todayCL : addCivilDays(todayCL, -1);
  const rnd = seededRandom(hashString(lastEndDate));

  // Episodios húmedos compartidos (la lluvia suele afectar a varias estaciones).
  const wetDays = new Set<number>();
  for (let d = 0; d < DAYS; d++) if (rnd() < 0.22) wetDays.add(d);
  wetDays.add(2);
  wetDays.add(3);

  const measurements: Measurement[] = [];
  let seq = 0;

  SIMULATED_STATIONS.forEach((station, idx) => {
    const isAuto = station.id === AUTO_STATION;
    const elevationFactor = 1 + idx * 0.18; // ficticio: más lluvia hacia la cordillera

    for (let d = DAYS - 1; d >= 0; d--) {
      const endDate = addCivilDays(lastEndDate, -d);
      const startDate = addCivilDays(endDate, -1);
      const periodStart = chileLocalToUtc(startDate, READING_TIME).toISOString();
      const periodEnd = chileLocalToUtc(endDate, READING_TIME).toISOString();
      const wet = wetDays.has(d);
      let status = precipitationStatus(rnd(), wet);
      if (isAuto && (status === 'not_measured' || status === 'doubtful')) status = 'zero';

      let value: number | null = null;
      let estimatedMinValue: number | null = null;
      let form: Measurement['precipitationForm'] = 'rain';
      let notes: string | null = null;

      if (status === 'quantified') value = round1((0.4 + rnd() * 18) * elevationFactor);
      if (status === 'zero') value = 0;
      // Casos especiales para mostrar estados no numéricos.
      if (d === 3 && idx === 1) {
        status = 'overflow';
        value = null;
        estimatedMinValue = 100;
        notes = 'Recipiente rebalsado. Valor mínimo estimado = capacidad conocida. (SIMULADO)';
      }
      if (d === 2 && idx === 2) {
        status = 'snow';
        value = null;
        form = 'snow';
        notes = 'Precipitación sólida observada; sin fusión documentada. (SIMULADO)';
      }
      if (status === 'trace') form = 'drizzle';

      const late = !isAuto && rnd() < 0.08;
      const delayH = isAuto ? 0.05 : late ? 20 + rnd() * 30 : 0.1 + rnd() * 2.5;
      const received = new Date(new Date(periodEnd).getTime() + delayH * 3_600_000);

      measurements.push({
        id: `sim-m-${++seq}`,
        variableType: 'precipitation',
        value,
        unit: 'mm',
        status,
        measuredAt: periodEnd,
        periodStart,
        periodEnd,
        receivedAtServer: (received > now ? now : received).toISOString(),
        timeQuality: isAuto ? 'ntp' : 'client',
        stationId: station.id,
        source: 'simulated',
        deviceCode: isAuto ? AUTO_DEVICE : null,
        precipitationForm: value === 0 || status === 'not_measured' ? null : form,
        estimatedMinValue,
        validationStatus: status === 'doubtful' || status === 'overflow' ? 'pending_review' : 'validated',
        notes,
      });

      // Temperatura manual a la hora de lectura.
      if (!isAuto && status !== 'not_measured') {
        const base = 9 - idx * 1.6 + Math.sin(d / 4) * 2.5;
        measurements.push({
          id: `sim-m-${++seq}`,
          variableType: 'temperature',
          value: round1(base + (rnd() - 0.5) * 3),
          unit: '°C',
          status: 'quantified',
          measuredAt: periodEnd,
          periodStart: null,
          periodEnd: null,
          receivedAtServer: (received > now ? now : received).toISOString(),
          timeQuality: 'client',
          stationId: station.id,
          source: 'simulated',
          deviceCode: null,
          precipitationForm: null,
          estimatedMinValue: null,
          validationStatus: 'validated',
          notes: 'Termómetro en abrigo ventilado (simulado)',
        });
      }
    }
  });

  // Nodo automático simulado: temperatura horaria de los últimos 7 días.
  const hourMs = 3_600_000;
  const lastHour = Math.floor(now.getTime() / hourMs) * hourMs;
  const stationIdx = SIMULATED_STATIONS.findIndex((s) => s.id === AUTO_STATION);
  for (let h = 7 * 24; h >= 0; h--) {
    const at = new Date(lastHour - h * hourMs);
    // Hora local para el ciclo diario (formatInTimeZone vía chileDateOf no da la hora):
    const localHour = Number(
      new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'America/Santiago' })
        .format(at),
    );
    const daily = Math.sin(((localHour - 9) / 24) * 2 * Math.PI) * 7;
    measurements.push({
      id: `sim-m-${++seq}`,
      variableType: 'temperature',
      value: round1(6 - stationIdx * 1.2 + daily + (rnd() - 0.5) * 1.5),
      unit: '°C',
      status: 'quantified',
      measuredAt: at.toISOString(),
      periodStart: null,
      periodEnd: null,
      receivedAtServer: new Date(at.getTime() + 40_000).toISOString(),
      timeQuality: 'ntp',
      stationId: AUTO_STATION,
      source: 'simulated',
      deviceCode: AUTO_DEVICE,
      precipitationForm: null,
      estimatedMinValue: null,
      validationStatus: 'validated',
      notes: 'Sensor con protección contra radiación (simulado)',
    });
  }

  const obsAt = (daysAgo: number, time: string) =>
    chileLocalToUtc(addCivilDays(todayCL, -daysAgo), time).toISOString();

  const observations: Observation[] = [
    {
      id: 'sim-o-1',
      category: 'rockfall',
      description: 'Rocas sueltas en la berma del camino. Registro de prueba. (SIMULADO)',
      observedAt: obsAt(1, '13:50'),
      receivedAtServer: obsAt(1, '14:05'),
      stationId: 'sim-st-03',
      sector: 'San Alfonso',
      moderationStatus: 'published_unverified',
      source: 'simulated',
      hasPhoto: true,
    },
    {
      id: 'sim-o-2',
      category: 'river_flow_increase',
      description: 'Se observa mayor caudal en un estero respecto de la semana anterior. (SIMULADO)',
      observedAt: obsAt(2, '19:20'),
      receivedAtServer: obsAt(2, '19:31'),
      stationId: 'sim-st-02',
      sector: 'San José de Maipo',
      moderationStatus: 'verified',
      source: 'simulated',
      hasPhoto: false,
    },
    {
      id: 'sim-o-3',
      category: 'snow',
      description: 'Nieve visible en laderas altas tras el último episodio. (SIMULADO)',
      observedAt: obsAt(3, '09:10'),
      receivedAtServer: obsAt(3, '11:42'),
      stationId: 'sim-st-04',
      sector: 'San Gabriel',
      moderationStatus: 'verified',
      source: 'simulated',
      hasPhoto: true,
    },
    {
      id: 'sim-o-4',
      category: 'connectivity_issue',
      description: 'Sin señal móvil durante la mañana. (SIMULADO)',
      observedAt: obsAt(0, '07:30'),
      receivedAtServer: obsAt(0, '07:45'),
      stationId: 'sim-st-01',
      sector: 'Las Vertientes',
      // Pendiente: NO debe aparecer en vistas públicas.
      moderationStatus: 'pending_review',
      source: 'simulated',
      hasPhoto: false,
    },
  ].filter((o) => new Date(o.receivedAtServer) <= now) as Observation[];

  const devices: DeviceSummary[] = [
    {
      code: AUTO_DEVICE,
      name: 'Nodo ESP32 simulado',
      stationId: AUTO_STATION,
      lastSeenAt: new Date(lastHour + 40_000).toISOString(),
      isActive: true,
      isSimulated: true,
    },
  ];

  return { measurements, observations, devices, generatedAt: now.toISOString() };
}
