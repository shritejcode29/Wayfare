let mapsPromise: Promise<typeof google> | null = null;

export const GOOGLE_MAPS_API_KEY = (
  import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined
)?.trim();

/** Lazily loads the Google Maps JS SDK (with Places library) once per page session. */
export function loadGoogleMaps(apiKey = GOOGLE_MAPS_API_KEY): Promise<typeof google> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Maps can only load in the browser'));
  }

  if (window.google?.maps?.places) {
    return Promise.resolve(window.google);
  }

  if (!apiKey) {
    return Promise.reject(new Error('VITE_GOOGLE_MAPS_API_KEY is not configured'));
  }

  if (mapsPromise) {
    return mapsPromise;
  }

  mapsPromise = new Promise<typeof google>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-wayfare-google-maps="true"]',
    );

    if (existingScript) {
      existingScript.addEventListener('load', () => {
        if (window.google?.maps) resolve(window.google);
        else reject(new Error('Google Maps loaded without maps object'));
      });
      existingScript.addEventListener('error', () => {
        mapsPromise = null;
        reject(new Error('Failed to load Google Maps script'));
      });
      return;
    }

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places`;
    script.async = true;
    script.defer = true;
    script.dataset.wayfareGoogleMaps = 'true';

    script.onload = () => {
      if (window.google?.maps) {
        resolve(window.google);
      } else {
        mapsPromise = null;
        reject(new Error('Google Maps loaded without maps object'));
      }
    };

    script.onerror = () => {
      mapsPromise = null;
      reject(new Error('Failed to load Google Maps script'));
    };

    document.head.appendChild(script);
  });

  return mapsPromise;
}
