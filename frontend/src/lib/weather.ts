import { detectDefaultAtmosphere, ATMOSPHERES, type AtmosphereKey } from './atmospheres';

export interface WeatherContext {
  atmosphere: AtmosphereKey;
  conditionLabel: string;
  temperatureC?: number;
  source: 'weather' | 'clock';
}

const CACHE_KEY = 'axis_weather_cache_v2';
const COORDS_CACHE_KEY = 'axis_coords_cache_v1';
const CACHE_TTL_MS = 10 * 60 * 1000;
const COORDS_TTL_MS = 6 * 60 * 60 * 1000;

interface CachedWeather {
  ts: number;
  code: number;
  temp: number;
  precip: number;
  isDay: number;
}

interface CachedCoords {
  ts: number;
  lat: number;
  lon: number;
}

function periodLabel(hour: number): string {
  if (hour >= 0 && hour < 5) return 'Madrugada';
  if (hour >= 5 && hour < 12) return 'Manhã';
  if (hour >= 12 && hour < 17) return 'Tarde';
  if (hour >= 17 && hour < 20) return 'Entardecer';
  return 'Noite';
}

function wmoCondition(code: number, precipMm = 0): { label: string; isRainy: boolean; isCloudy: boolean } {
  if (code >= 95) return { label: 'Tempestade', isRainy: true, isCloudy: true };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return { label: 'Chuva', isRainy: true, isCloudy: true };
  if (code >= 71 && code <= 77) return { label: 'Neve', isRainy: true, isCloudy: true };
  if (precipMm >= 0.1) return { label: 'Chuva', isRainy: true, isCloudy: true };
  if (code === 0) return { label: 'Céu limpo', isRainy: false, isCloudy: false };
  if (code === 1 || code === 2) return { label: 'Parcialmente nublado', isRainy: false, isCloudy: false };
  if (code === 3) return { label: 'Nublado', isRainy: false, isCloudy: true };
  if (code === 45 || code === 48) return { label: 'Neblina', isRainy: false, isCloudy: true };
  return { label: 'Céu estável', isRainy: false, isCloudy: false };
}

export function resolveAtmosphereFromTimeAndWeather(
  hour: number,
  wmoCode?: number,
  tempC?: number,
  precipMm = 0
): WeatherContext {
  const period = periodLabel(hour);

  if (typeof wmoCode !== 'number') {
    const key = detectDefaultAtmosphere();
    return {
      atmosphere: key,
      conditionLabel: ATMOSPHERES[key].label,
      source: 'clock',
    };
  }

  const cond = wmoCondition(wmoCode, precipMm);
  let atmosphere: AtmosphereKey;

  if (cond.isRainy) {
    if (hour >= 0 && hour < 5) atmosphere = 'dawn-rain';
    else if (hour >= 5 && hour < 12) atmosphere = 'morning-rain';
    else if (hour >= 12 && hour < 17) atmosphere = 'afternoon-rain';
    else if (hour >= 17 && hour < 20) atmosphere = 'dusk-rain';
    else atmosphere = 'night-rain';
  } else if (hour >= 0 && hour < 5) {
    atmosphere = 'dawn-aurora';
  } else if (hour >= 5 && hour < 12) {
    atmosphere = 'morning-sun';
  } else if (hour >= 12 && hour < 17) {
    atmosphere = cond.isCloudy ? 'afternoon-rain' : 'morning-sun';
  } else if (hour >= 17 && hour < 20) {
    atmosphere = 'dusk-warm';
  } else {
    atmosphere = 'night-clear';
  }

  const tempPart = typeof tempC === 'number' ? ` · ${Math.round(tempC)}°C` : '';
  return {
    atmosphere,
    conditionLabel: `${period} · ${cond.label}${tempPart}`,
    temperatureC: typeof tempC === 'number' ? Math.round(tempC) : undefined,
    source: 'weather',
  };
}

function getBrowserCoords(timeoutMs = 3000): Promise<{ lat: number; lon: number } | null> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve(null);
      return;
    }
    const timer = setTimeout(() => resolve(null), timeoutMs);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(timer);
        resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude });
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 600_000 }
    );
  });
}

async function getIPCoords(): Promise<{ lat: number; lon: number } | null> {
  const endpoints = [
    async () => {
      const res = await fetch('https://get.geojs.io/v1/ip/geo.json', { signal: AbortSignal.timeout(4000) });
      if (!res.ok) return null;
      const j = (await res.json()) as { latitude?: string; longitude?: string };
      const lat = Number(j.latitude);
      const lon = Number(j.longitude);
      return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
    },
    async () => {
      const res = await fetch('https://ipwho.is/', { signal: AbortSignal.timeout(4000) });
      if (!res.ok) return null;
      const j = (await res.json()) as { success?: boolean; latitude?: number; longitude?: number };
      return j.success && typeof j.latitude === 'number' && typeof j.longitude === 'number'
        ? { lat: j.latitude, lon: j.longitude }
        : null;
    },
  ];

  for (const fetcher of endpoints) {
    try {
      const coords = await fetcher();
      if (coords) return coords;
    } catch {
      // try next fallback
    }
  }
  return null;
}

async function resolveCoords(): Promise<{ lat: number; lon: number } | null> {
  // 1. Check cached coordinates first
  try {
    const raw = localStorage.getItem(COORDS_CACHE_KEY);
    if (raw) {
      const cached = JSON.parse(raw) as CachedCoords;
      if (Date.now() - cached.ts < COORDS_TTL_MS && Number.isFinite(cached.lat) && Number.isFinite(cached.lon)) {
        return { lat: cached.lat, lon: cached.lon };
      }
    }
  } catch {
    // ignore
  }

  // 2. Try device geolocation, then fall back cleanly to IP geolocation (works on Android WebView without GPS prompt)
  const coords = (await getBrowserCoords(2800)) ?? (await getIPCoords());
  if (coords) {
    try {
      localStorage.setItem(COORDS_CACHE_KEY, JSON.stringify({ ts: Date.now(), ...coords }));
    } catch {
      // ignore
    }
  }
  return coords;
}

export async function detectLiveWeatherContext(): Promise<WeatherContext> {
  const hour = new Date().getHours();

  // Check short-lived weather cache
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) {
      const cached = JSON.parse(raw) as CachedWeather;
      if (Date.now() - cached.ts < CACHE_TTL_MS) {
        return resolveAtmosphereFromTimeAndWeather(hour, cached.code, cached.temp, cached.precip ?? 0);
      }
    }
  } catch {
    // ignore storage issues
  }

  try {
    const coords = await resolveCoords();
    if (!coords) {
      return resolveAtmosphereFromTimeAndWeather(hour);
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4500);
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat.toFixed(3)}&longitude=${coords.lon.toFixed(
      3
    )}&current=temperature_2m,weather_code,precipitation,rain,showers,is_day`;
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);

    if (!res.ok) {
      return resolveAtmosphereFromTimeAndWeather(hour);
    }

    const json = (await res.json()) as {
      current?: {
        temperature_2m?: number;
        weather_code?: number;
        precipitation?: number;
        rain?: number;
        showers?: number;
        is_day?: number;
      };
    };
    const code = json.current?.weather_code;
    const temp = json.current?.temperature_2m;
    const precip = Math.max(json.current?.precipitation ?? 0, json.current?.rain ?? 0, json.current?.showers ?? 0);
    const isDay = json.current?.is_day ?? 1;

    if (typeof code === 'number' && typeof temp === 'number') {
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), code, temp, precip, isDay }));
      } catch {
        // ignore
      }
      return resolveAtmosphereFromTimeAndWeather(hour, code, temp, precip);
    }
  } catch {
    // Offline or blocked — gracefully fall back to local clock
  }

  return resolveAtmosphereFromTimeAndWeather(hour);
}
