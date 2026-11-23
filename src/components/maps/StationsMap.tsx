import 'leaflet/dist/leaflet.css';
import { Circle, CircleMarker, MapContainer, Popup, TileLayer } from 'react-leaflet';
import { MAP_CENTER, MAP_ZOOM } from '@/constants/app';
import type { Station } from '@/types/domain';

/**
 * Mapa público. Usa SOLO coordenadas generalizadas (latitudePublic/longitudePublic)
 * y dibuja un área aproximada en vez de un punto exacto (PROMPT §10, §19).
 */
export function StationsMap({
  stations,
  height = 280,
  selectedId,
}: {
  stations: readonly Station[];
  height?: number;
  selectedId?: string;
}) {
  return (
    <div style={{ height }} className="overflow-hidden rounded-xl border border-line">
      <MapContainer
        center={MAP_CENTER}
        zoom={MAP_ZOOM}
        scrollWheelZoom={false}
        style={{ height: '100%', width: '100%' }}
        attributionControl
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={14}
        />
        {stations.map((s) => {
          const center: [number, number] = [s.latitudePublic, s.longitudePublic];
          const selected = s.id === selectedId;
          return (
            <Circle
              key={s.id}
              center={center}
              radius={1500}
              pathOptions={{
                color: '#1f66c9',
                weight: selected ? 3 : 1.5,
                fillColor: '#2b7de9',
                fillOpacity: selected ? 0.3 : 0.18,
              }}
            >
              <CircleMarker center={center} radius={6} pathOptions={{ color: '#fff', weight: 2, fillColor: '#1f66c9', fillOpacity: 1 }} />
              <Popup>
                <strong>{s.sector}</strong>
                <br />
                {s.name} ({s.code})
                <br />
                <em>Ubicación aproximada del sector</em>
                {s.isSimulated && (
                  <>
                    <br />
                    <span style={{ color: '#9b2c86' }}>Estación simulada</span>
                  </>
                )}
              </Popup>
            </Circle>
          );
        })}
      </MapContainer>
    </div>
  );
}
