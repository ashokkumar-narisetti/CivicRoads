import { Component, lazy, Suspense, type ReactNode } from 'react';
import PhotoCapture from './PhotoCapture';
import { isAxiosError } from 'axios';
import { ReportReceipt, type Receipt } from './ReportReceipt';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api,citizenApi } from '../../lib/api';
import { MapPin, AlertCircle, ArrowLeft } from 'lucide-react';

const LocationMap = lazy(() => import('./LocationMap'));
class MapFallback extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p role="status">Map unavailable. Use GPS or enter the coordinates below.</p>
    ) : (
      this.props.children
    );
  }
}

export default function ReportDefectPage() {
  const [coords, setCoords] = useState({ latitude: '', longitude: '' });
  const [confirmed, setConfirmed] = useState(false);
  const [progress,setProgress]=useState(0);const [loading, setLoading] = useState(false);
  const [locationStatus, setLocationStatus] = useState<'idle' | 'locating' | 'success' | 'error'>('idle');
  const [photo, setPhoto] = useState<File>();
  const [preview, setPreview] = useState('');
  const [receipt, setReceipt] = useState<Receipt>();
  const [cameraActive, setCameraActive] = useState(false);

  useEffect(() => {
    if (!photo) return;
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const [accuracy, setAccuracy] = useState<number>();
  const [area,setArea]=useState('')
useEffect(()=>{
if(!confirmed){setArea('');return}
const controller=new AbortController()
setArea('Identifying your service area...')
api.post('/citizen/area',{latitude:Number(coords.latitude),longitude:Number(coords.longitude),accuracy,confirmed:true},{signal:controller.signal,timeout:6000}).then(r=>{
const {postalCode,locality}=r.data.data
if(!controller.signal.aborted)setArea(postalCode?[locality,postalCode].filter(Boolean).join(' / '):'Location confirmed. Jurisdiction verification pending.')
}).catch(()=>{if(!controller.signal.aborted)setArea('Location confirmed. You can submit while jurisdiction verification is pending.')})
return()=>controller.abort()
},[confirmed,coords.latitude,coords.longitude,accuracy])
  const [captured, setCaptured] = useState('');
  const [warning, setWarning] = useState('');
  const validPoint = (lat: number, lng: number) =>
    Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lng) && Math.abs(lng) <= 180;
  const lat = Number(coords.latitude),
    lng = Number(coords.longitude);
  const valid = !!coords.latitude && !!coords.longitude && validPoint(lat, lng);
  function manual(next: typeof coords) {
    setCoords(next);
    setAccuracy(undefined);
    setConfirmed(false);
    setLocationStatus('idle');
    setCaptured(new Date().toISOString());
  }
  function fail(message: string) {
    setLocationStatus('error');
    setWarning(message);
  }
  const handleGetLocation = () => {
    setConfirmed(false);
    setLocationStatus('locating');
    setAccuracy(undefined);
    setCoords({ latitude: '', longitude: '' });
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude, accuracy } = position.coords;
          if (!validPoint(latitude, longitude) || !Number.isFinite(accuracy) || accuracy < 0)
            return fail('Invalid GPS reading.');
          setAccuracy(accuracy);
          setCaptured(new Date(position.timestamp).toISOString());
          setCoords({
            latitude: String(position.coords.latitude),
            longitude: String(position.coords.longitude),
          });
          setConfirmed(false);
          setLocationStatus('success');
        },
        (error) =>
          fail(
            error.code === 1
              ? 'Location permission denied.'
              : error.code === 3
                ? 'GPS timed out.'
                : 'GPS unavailable.',
          ),
        { timeout: 15000, enableHighAccuracy: true },
      );
    } else {
      fail('This browser does not support GPS.');
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (loading || !valid || !confirmed || !preview || !photo || cameraActive) return;
    setProgress(0);setLoading(true);
    try {
      const form = new FormData(e.currentTarget);
      form.set('image', photo);
      form.set('locationConfirmed', 'true');
      form.set('locationCapturedAt', captured);
      form.set('locationSource', accuracy === undefined ? 'MANUAL_MAP_SELECTION' : 'DEVICE_GPS');
      if (accuracy !== undefined) form.set('locationAccuracyMeters', String(accuracy));

      const res = await citizenApi.reportDefect(form,setProgress);
      const value = (key: string) => String(form.get(key) ?? '').trim();
      const { complaintCode, createdAt } = res.data.data;
      setReceipt({
        complaintCode,
        photoUrl: preview,
        submitted:
          new Date(createdAt)
            .toLocaleString('en-IN', {
              timeZone: 'Asia/Kolkata',
              dateStyle: 'medium',
              timeStyle: 'short',
            })
            .replace(/\s+/g, ' ') + ' IST',
        name: value('citizenName'),
        latitude: value('latitude'),
        longitude: value('longitude'),
        address: value('address'),
        description: value('description'),
      });
    } catch (error) {
      alert(
        (isAxiosError(error) && error.response?.data?.message) ||
          'Submission could not be confirmed. Retry with the same details.',
      );
    } finally {
      setLoading(false);
    }
  };

  if (receipt)
    return (
      <ReportReceipt
        receipt={receipt}
        onReset={() => {
          setReceipt(undefined);
          setPhoto(undefined);
          setPreview('');
          setConfirmed(false);
          manual({ latitude: '', longitude: '' });
          setLocationStatus('idle');
          window.scrollTo(0, 0);
        }}
      />
    );

  return (
    <div className="min-h-screen bg-concrete py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-slate hover:text-navy transition-colors mb-6 focus-ring rounded"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Home
        </Link>

        <div className="bg-white rounded shadow-sm border border-slate-200 overflow-hidden">
          <div className="bg-navy p-6 md:p-8 text-concrete relative overflow-hidden">
            <div className="absolute top-0 right-10 bottom-0 road-line-y opacity-20 hidden sm:block"></div>
            <h1 className="text-2xl md:text-3xl font-display font-bold mb-2">Report a Pothole</h1>
            <p className="text-slate-300">
              Submit a photo and location. Save your complaint code to track progress.
            </p>
          </div>

          <div className="p-6 md:p-8">
            <form onSubmit={handleSubmit}>
              <fieldset disabled={loading} className="space-y-6 min-w-0">
                <div className="space-y-2">
                  <div>
                    <label className="block text-sm font-semibold text-navy mb-2" htmlFor="citizenName">
                      Name
                    </label>
                    <input
                      name="citizenName"
                      id="citizenName"
                      maxLength={100}
                      required
                      placeholder="e.g. Jane Doe"
                      className="w-full border border-slate-300 rounded p-3 focus:outline-none focus:border-yellow focus:ring-1 focus:ring-yellow transition-all"
                    />
                  </div>
                  <p className="text-xs text-slate">
                    Your name is private and will not appear in tracking or officer views.
                  </p>
                </div>
                <PhotoCapture
                  preview={preview}
                  active={cameraActive}
                  setActive={setCameraActive}
                  onPhoto={(file) => {
                    setPreview('');
                    setConfirmed(false);
                    setPhoto(file);
                  }}
                />
                <div>
                  <label className="block text-sm font-semibold text-navy mb-2">Location</label>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      disabled={loading || locationStatus === 'locating'}
                      onClick={handleGetLocation}
                      className="flex-1 bg-concrete border border-slate-300 text-navy py-3 px-4 rounded font-medium hover:bg-slate-100 transition-colors flex items-center justify-center gap-2 focus-ring"
                    >
                      <MapPin className="w-5 h-5" />
                      {locationStatus === 'locating'
                        ? 'Locating...'
                        : locationStatus === 'success'
                          ? 'Retry GPS'
                          : 'Get Current Location'}
                    </button>
                  </div>
                  {locationStatus === 'error' && (
                    <p className="text-xs text-red mt-2 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" /> {warning} Retry or select the pothole manually.
                    </p>
                  )}
                  <p className="text-sm mt-2">
                    Tap the map, drag the pin or enter coordinates. For gallery photos, mark where the photo
                    was taken.
                  </p>
                  <MapFallback>
                    <Suspense fallback={<p>Loading map...</p>}>
                      <LocationMap
                        point={valid ? [lat, lng] : undefined}
                        accuracy={accuracy}
                        disabled={loading || locationStatus === 'locating'}
                        select={(a, b) => manual({ latitude: String(a), longitude: String(b) })}
                      />
                    </Suspense>
                  </MapFallback>
                  {valid && (
                    <p className="text-sm mt-2" role="status">
                      {accuracy === undefined
                        ? 'Manual selection'
                        : 'GPS within about ' + Math.ceil(accuracy) + ' m'}{' '}
                      &middot; {lat.toFixed(6)}, {lng.toFixed(6)}
                      {accuracy !== undefined && accuracy > 50 && (
                        <strong> Low accuracy. Retry outdoors or correct the pin.</strong>
                      )}
                    </p>
                  )}
                  <div className="grid grid-cols-2 gap-3 mt-3">
                    {(['latitude', 'longitude'] as const).map((key) => {
                      const limit = key === 'latitude' ? 90 : 180;
                      return (
                        <label key={key} className="capitalize text-sm">
                          {key}
                          <input
                            required
                            type="number"
                            step="any"
                            min={-limit}
                            max={limit}
                            name={key}
                            className="block w-full border rounded p-2"
                            value={coords[key]}
                            disabled={locationStatus === 'locating'}
                            onChange={(e) => {
                              manual({ ...coords, [key]: e.target.value });
                            }}
                          />
                        </label>
                      );
                    })}
                  </div>
                  <label className="block mt-3 text-sm">
                    <input
                      type="checkbox"
                      required
                      disabled={!valid || locationStatus === 'locating'}
                      checked={confirmed}
                      onChange={(e) => setConfirmed(e.target.checked)}
                    />{' '}
                    I confirm these coordinates mark the pothole.
</label><p className="text-xs text-slate-600">For service area checks, confirmed road coordinates may be shared with an external geocoder. Use only a public road location. Map data <a href="https://www.openstreetmap.org/copyright">&copy; OpenStreetMap contributors</a>.</p><p role="status">{area}</p>
                  <input
                    name="address"
                    maxLength={300}
                    placeholder="Address or landmark (optional)"
                    className="mt-3 w-full border rounded p-2"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-navy mb-2">
                    Additional Description (Optional)
                  </label>
                  <textarea
                    name="description"
                    maxLength={2000}
                    placeholder="Any landmarks or extra details?"
                    className="w-full border border-slate-300 rounded p-3 h-24 focus:outline-none focus:border-yellow focus:ring-1 focus:ring-yellow transition-all resize-none"
                  />
                </div>

                <div className="pt-4 border-t border-slate-200">
                  <button
                    type="submit"
                    disabled={
                      loading || cameraActive || !preview || !confirmed || locationStatus === 'locating'
                    }
                    className="w-full bg-yellow text-navy py-4 rounded font-bold text-lg hover:bg-[#F2BD35] transition-colors focus-ring disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {loading ? (progress===100?'Processing report...':'Uploading '+progress+'%') : 'Submit Report'}
                  </button>
                </div>
              </fieldset>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
