import { MapContainer, TileLayer, CircleMarker, Tooltip } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
export default function Hotspots({
  points,
}: {
  points: { name: string; latitude: number; longitude: number; total: number }[];
}) {
  return (
    <MapContainer
      bounds={points.map((x) => [x.latitude, x.longitude] as [number, number])}
      maxZoom={16}
      className="h-80 isolate z-0"
    >
      <TileLayer
        url={import.meta.env.VITE_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'}
        attribution="&copy; OpenStreetMap contributors"
      />
      {points.map((x) => (
        <CircleMarker
          key={x.name}
          center={[x.latitude, x.longitude]}
          radius={Math.min(30, 5 * Math.sqrt(x.total))}
        >
          <Tooltip>{x.total} reports</Tooltip>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
