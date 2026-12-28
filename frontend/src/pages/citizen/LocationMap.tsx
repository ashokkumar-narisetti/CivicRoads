import { useEffect, useState } from 'react';
import { Circle, MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet';
import { divIcon, type LatLngTuple } from 'leaflet';
import 'leaflet/dist/leaflet.css';

const pin = divIcon({
  className: '',
  html: '<div style="background:#ffc734;border:4px solid #14253b;width:24px;height:24px;border-radius:50%;box-shadow:0 1px 5px #555"></div>',
  iconSize: [24, 24],
});
type Props = {
  point?: LatLngTuple;
  accuracy?: number;
  disabled: boolean;
  select: (lat: number, lng: number) => void;
};
function Selection({ point, accuracy, disabled, select }: Props) {
  const map = useMapEvents({
    click: (e) => {
      if (!disabled) select(e.latlng.lat, e.latlng.wrap().lng);
    },
  });
  const lat = point?.[0],
    lng = point?.[1];
  useEffect(() => {
    if (lat !== undefined && lng !== undefined)
      map.setView([lat, lng], Math.max(map.getZoom(), 16), { animate: false });
  }, [lat, lng, map]);
  if (!point) return null;
  return (
    <>
      {accuracy !== undefined && <Circle center={point} radius={accuracy} interactive={false} />}
      <Marker
        icon={pin}
        position={point}
        draggable={!disabled}
        title="Pothole location"
        eventHandlers={{
          dragend: (e) => {
            const p = e.target.getLatLng().wrap();
            if (!disabled) select(p.lat, p.lng);
          },
        }}
      />
    </>
  );
}
export default function LocationMap(props: Props) {
  const [failed, setFailed] = useState(false);
  return (
    <>
      <MapContainer
        bounds={[
          [-75, -180],
          [75, 180],
        ]}
        scrollWheelZoom={false}
        className="mt-3 h-60 rounded isolate z-0"
        aria-label="Select pothole location"
      >
        <TileLayer
          url={import.meta.env.VITE_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          eventHandlers={{ tileerror: () => setFailed(true), tileload: () => setFailed(false) }}
        />
        <Selection {...props} />
      </MapContainer>
      {failed && (
        <p role="status" className="text-sm text-red">
          Map tiles unavailable. Use GPS or enter coordinates below.
        </p>
      )}
    </>
  );
}
