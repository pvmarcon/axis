import { detectDefaultAtmosphere, ATMOSPHERES, type AtmosphereKey } from './atmospheres';

export interface WeatherContext {
  atmosphere: AtmosphereKey;
  conditionLabel: string;
  temperatureC?: number;
  source: 'weather' | 'clock';
}

const CACHE_KEY = 'axis_weather_cache_v1';
const CACHE_TTL_MS = 30 * 60 * 1000;

interface CachedWeather {
  ts: number;
  code: number;
  temp: number;
  isDay: number;
}

function periodLabel(hour: number): string {
  if (hour >= 0 && hour < 5) return 'Madrugada';
  if (hour >= 5 && hour < 12) return 'Manhã';
  if (hour >= 12 && hour < 17) return 'Tarde';
  if (hour >= 17 && hour < 20) return 'Entardecer';
  return 'Noite';
}

function wmoCondition(code: number): { label: string; isRainy: boolean; isCloudy: boolean } {
  if (code === 0) return { label: 'Céu limpo', isRainy: false, isCloudy: false };
  if (code === 1 || code === 2) return { label: 'Parcialmente nublado', isRainy: false, isCloudy: false };
  if (code === 3) return { label: 'Nublado', isRainy: false, isCloudy: true };
  if (code === 45 || code === 48) return { label: 'Neblina', isRainy: false, isCloudy: true };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return { label: 'Chuva', isRainy: true, isCloudy: true };
  if (code >= 71 && code <= 77) return { label: 'Neve', isRainy: true, isCloudy: true };
  if (code >= 95) return { label: 'Tempestade', isRainy: true, isCloudy: true };
  return { label: 'Céu estável', isRainy: false, isCloudy: false };
}

export function resolveAtmosphereFromTimeAndWeather(hour: number, wmoCode?: number, tempC?: number): WeatherContext {
  const period = periodLabel(hour);

  if (typeof wmoCode !== 'number') {
    const key = detectDefaultAtmosphere();
    return {
      atmosphere: key,
      conditionLabel: ATMOSPHERES[key].label,
      source: 'clock',
    };
  }

  const cond = wmoCondition(wmoCode);
  let atmosphere: AtmosphereKey;

  if (cond.isRainy) {
    atmosphere = 'afternoon-rain';
  } else if (hour >= 0 && hour < 5) {
    atmosphere = 'dawn-aurora';
  } else if (hour >= 5 && hour < 12) {
    atmosphere = cond.isCloudy ? 'afternoon-rain' : 'morning-sun';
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

function getCoords(timeoutMs = 4000): Promise<{ lat: number; lon: number } | null> {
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

export async function detectLiveWeatherContext(): Promise<WeatherContext> {
  const hour = new Date().getHours();

  // Check localStorage cache first
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) {
      const cached = JSON.parse(raw) as CachedWeather;
      if (Date.now() - cached.ts < CACHE_TTL_MS) {
        return resolveAtmosphereFromTimeAndWeather(hour, cached.code, cached.temp);
      }
    }
  } catch {
    // ignore storage issues
  }

  // Try geolocation + Open-Meteo (free, keyless, privacy-friendly)
  try {
    const coords = await getCoords(3800);
    if (!coords) {
      return resolveAtmosphereFromTimeAndWeather(hour);
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat.toFixed(3)}&longitude=${coords.lon.toFixed(3)}&current=temperature_2m,weather_code,is_day`;
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);

    if (!res.ok) {
      return resolveAtmosphereFromTimeAndWeather(hour);
    }

    const json = (await res.json()) as {
      current?: { temperature_2m?: number; weather_code?: number; is_day?: number };
    };
    const code = json.current?.weather_code;
    const temp = json.current?.temperature_2m;
    const isDay = json.current?.is_day ?? 1;

    if (typeof code === 'number' && typeof temp === 'number') {
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), code, temp, isDay }));
      } catch {
        // ignore
      }
      return resolveAtmosphereFromTimeAndWeather(hour, code, temp);
    }
  } catch {
    // Offline or blocked — gracefully fall back to local clock
  }

  return resolveAtmosphereFromTimeAndWeather(hour);
}
