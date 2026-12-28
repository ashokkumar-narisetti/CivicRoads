import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Upload } from 'lucide-react';

const testUpload =
  import.meta.env.VITE_ENABLE_GALLERY === 'true' ||
  (import.meta.env.DEV && import.meta.env.VITE_ENABLE_TEST_UPLOAD !== 'false');

type Props = {
  preview: string;
  onPhoto: (file?: File) => void;
  active: boolean;
  setActive: (value: boolean) => void;
};

function CameraView({
  onCapture,
  onCancel,
  onError,
}: {
  onCapture: (file: File) => void;
  onCancel: () => void;
  onError: (message: string) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const player = video.current!;
    let disposed = false;
    let stream: MediaStream | undefined;
    const stop = () => stream?.getTracks().forEach((track) => track.stop());
    const interrupted = () => {
      if (!disposed) onError('Camera stopped. Open it again to take a photo.');
    };
    const hidden = () => {
      if (document.hidden) {
        stop();
        interrupted();
      }
    };
    document.addEventListener('visibilitychange', hidden);
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        if (disposed) {
          stop();
          return;
        }
        stream.getVideoTracks()[0].onended = interrupted;
        player.srcObject = stream;
        await player.play();
      } catch (error) {
        if (disposed) return;
        onError(
          error instanceof DOMException && error.name === 'NotAllowedError'
            ? 'Camera permission was denied. Allow camera access in your browser and try again.'
            : 'Unable to open the camera. Check that it is available and not in use.',
        );
      }
    }
    const timeout = window.setTimeout(() => {
      if (disposed) return;
      disposed = true;
      stop();
      onError('Camera startup timed out. Check permission, close other camera apps and try again.');
    }, 15000);
    const playing = () => {
      window.clearTimeout(timeout);
      if (!disposed) setReady(true);
    };
    player.addEventListener('playing', playing);
    void start();
    return () => {
      disposed = true;
      window.clearTimeout(timeout);
      player.removeEventListener('playing', playing);
      document.removeEventListener('visibilitychange', hidden);
      stop();
      player.srcObject = null;
    };
  }, [onError]);

  async function capture() {
    const player = video.current;
    if (!player?.videoWidth || saving) return;
    setSaving(true);
    try {
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 1920 / Math.max(player.videoWidth, player.videoHeight));
      canvas.width = Math.round(player.videoWidth * scale);
      canvas.height = Math.round(player.videoHeight * scale);
      const context = canvas.getContext('2d');
      if (!context) throw Error();
      context.drawImage(player, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
      if (!blob) throw Error();
      if (video.current === player) onCapture(new File([blob], 'pothole.jpg', { type: blob.type }));
    } catch {
      if (video.current === player) onError('Could not capture the photo. Please try again.');
    }
  }

  return (
    <>
      {!ready && (
        <p role="status" className="text-sm text-slate">
          Opening camera...
        </p>
      )}
      <video
        ref={video}
        muted
        playsInline
        autoPlay
        aria-label="Live camera preview"
        className="w-full max-h-80 object-contain rounded bg-navy"
      />
      <div className="flex gap-3 justify-center mt-3">
        <button type="button" onClick={onCancel} className="px-4 py-3 font-semibold text-navy focus-ring">
          Cancel
        </button>
        <button
          type="button"
          disabled={!ready || saving}
          onClick={capture}
          className="px-5 py-3 rounded bg-yellow text-navy font-bold disabled:opacity-50 focus-ring"
        >
          {saving ? 'Saving...' : 'Capture photo'}
        </button>
      </div>
    </>
  );
}

export default function PhotoCapture({ preview, onPhoto, active, setActive }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const fail = useCallback(
    (message: string) => {
      setActive(false);
      setError(message);
    },
    [setActive],
  );

  function open() {
    if (!navigator.mediaDevices?.getUserMedia) {
      fail(
        window.isSecureContext
          ? 'Camera access is unavailable in this browser.'
          : 'Open this site over HTTPS to use your camera.',
      );
      return;
    }
    setError('');
    setActive(true);
  }

  function accept(file: File) {
    if (file.size > 5242880) return fail('Maximum size is 5 MB.');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
      return fail('Choose a JPEG, PNG or WebP photo.');
    setActive(false);
    setError('');
    onPhoto(file);
  }

  return (
    <section>
      <h2 className="block text-sm font-semibold text-navy mb-2">Pothole photo</h2>
      <div className="border-2 border-dashed border-slate-300 rounded p-4 text-center">
        {active ? (
          <CameraView onCapture={accept} onCancel={() => setActive(false)} onError={fail} />
        ) : (
          <>
            {preview && (
              <img
                className="mx-auto max-h-64 w-full object-contain rounded mb-4"
                src={preview}
                alt="Selected pothole photo"
                onError={() => {
                  onPhoto(undefined);
                  fail('Unable to read this photo. Please try again.');
                }}
              />
            )}
            <button
              type="button"
              onClick={open}
              className="inline-flex items-center gap-2 px-5 py-3 rounded bg-navy text-white font-semibold focus-ring"
            >
              <Camera size={20} />
              {preview ? 'Retake photo' : 'Take photo'}
            </button>
            <p className="text-sm text-slate mt-2">
              Keep the pothole in frame. Avoid faces and number plates.
            </p>
            {testUpload && (
              <>
                <input
                  hidden
                  ref={input}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const file = e.currentTarget.files?.[0];
                    e.currentTarget.value = '';
                    if (file) accept(file);
                  }}
                />
                <button
                  type="button"
                  onClick={() => input.current?.click()}
                  className="inline-flex items-center gap-2 mt-3 py-2 px-4 border border-slate-300 rounded text-blue text-sm font-semibold focus-ring"
                >
                  <Upload size={16} />
                  {import.meta.env.DEV ? 'Upload image (testing only)' : 'Choose gallery photo'}
                </button>
              </>
            )}
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="text-red mt-2 text-sm">
          {error}
        </p>
      )}
    </section>
  );
}
