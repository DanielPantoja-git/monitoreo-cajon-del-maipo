import type { Station } from '@/types/domain';

/**
 * ESTACIONES SIMULADAS — solo para desarrollo y pruebas.
 * Las coordenadas son referencias GENERALIZADAS del sector (centro aproximado
 * de la localidad), no ubicaciones de viviendas ni de pluviómetros reales.
 * Las estaciones reales las crea un administrador (Fase 8).
 */
export const SIMULATED_STATIONS: Station[] = [
  {
    id: 'sim-st-01',
    code: 'SIM-01',
    name: 'Estación simulada Las Vertientes',
    sector: 'Las Vertientes',
    latitudePublic: -33.58,
    longitudePublic: -70.46,
    gaugeType: 'Pluviómetro artesanal (simulado)',
    gaugeCapacityMm: 120,
    isActive: true,
    isSimulated: true,
  },
  {
    id: 'sim-st-02',
    code: 'SIM-02',
    name: 'Estación simulada San José centro',
    sector: 'San José de Maipo',
    latitudePublic: -33.64,
    longitudePublic: -70.35,
    gaugeType: 'Pluviómetro artesanal (simulado)',
    gaugeCapacityMm: 100,
    isActive: true,
    isSimulated: true,
  },
  {
    id: 'sim-st-03',
    code: 'SIM-03',
    name: 'Estación simulada San Alfonso',
    sector: 'San Alfonso',
    latitudePublic: -33.73,
    longitudePublic: -70.30,
    gaugeType: 'Pluviómetro artesanal (simulado)',
    gaugeCapacityMm: 100,
    isActive: true,
    isSimulated: true,
  },
  {
    id: 'sim-st-04',
    code: 'SIM-04',
    name: 'Estación simulada San Gabriel',
    sector: 'San Gabriel',
    latitudePublic: -33.78,
    longitudePublic: -70.24,
    gaugeType: 'Nodo ESP32 simulado (balancín)',
    gaugeCapacityMm: null,
    isActive: true,
    isSimulated: true,
  },
];
