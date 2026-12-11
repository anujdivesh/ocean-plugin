export const API_BASE =
  process.env.NEXT_PUBLIC_SEA_LEVEL_API ?? "https://sea-level-dev.cosppac.cloud/api";

/** Hours of readings to show, counted back from now. */
export const READINGS_WINDOW_HOURS = 12;

export type Station = {
  stn_num: string;
  stn_name: string;
  disp_name: string;
  country: string;
  latitude: number;
  longitude: number; // some stations use 0-360
  elevation: number | null;
  date_open: string | null;
  date_close: string | null;
  network: string;
  timezone: string | null;
  short_name: string | null;
  active_sensor: number;
  status: number;
};

export type Reading = {
  utc: string; // "YYYY-MM-DDTHH:MM:SS", UTC without a suffix
  stn_num: string;
  msg_num: number;
  pressure: number | null;
  pressure_qc: number | null;
  air_temp: number | null;
  air_temp_qc: number | null;
  wtr_temp: number | null;
  wtr_temp_qc: number | null;
  wtr_level: number | null;
  wtr_level_qc: number | null;
  wind_spd: number | null;
  wind_spd_qc: number | null;
  wind_spd_max: number | null;
  wind_spd_max_qc: number | null;
  wind_dir: number | null;
  wind_dir_qc: number | null;
  enclosure_temperature: number | null;
  battery_voltage: number | null;
};

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
  return (await response.json()) as T;
}

export async function fetchStations(signal?: AbortSignal): Promise<Station[]> {
  const stations = await getJson<Station[]>(`${API_BASE}/stations/`, signal);
  return stations
    .filter((s) => Number.isFinite(s.latitude) && Number.isFinite(s.longitude))
    .sort(
      (a, b) =>
        Number(isAustralian(a)) - Number(isAustralian(b)) ||
        a.country.localeCompare(b.country) ||
        stationLabel(a).localeCompare(stationLabel(b)),
    );
}

/** Australian tide gauges are listed after the Pacific stations. */
export const isAustralian = (s: Station) => s.country === "Australia" || s.network === "aus";

/** Readings for the last `hours` hours up to now, newest first. */
export async function fetchReadings(
  stnNum: string,
  hours = READINGS_WINDOW_HOURS,
  signal?: AbortSignal,
): Promise<{ readings: Reading[]; start: Date; end: Date }> {
  const end = new Date();
  const start = new Date(end.getTime() - hours * 3_600_000);
  const params = new URLSearchParams({
    start_time: start.toISOString(),
    end_time: end.toISOString(),
    stn_num: stnNum,
    step: "1",
  });
  const readings = await getJson<Reading[]>(`${API_BASE}/get_obs?${params}`, signal);
  readings.sort((a, b) => b.utc.localeCompare(a.utc));
  return { readings, start, end };
}

/** Station name without its country/state prefix: "Fiji, Suva" -> "Suva". */
export const stationLabel = (s: Station) => {
  const name = s.disp_name || s.stn_name;
  const comma = name.indexOf(", ");
  return comma === -1 ? name : name.slice(comma + 2);
};

/** Keep Pacific stations on one side of the antimeridian (the map is centred on 170°E). */
export const pacificLongitude = (lon: number) => (lon < 0 ? lon + 360 : lon);

export const formatUtc = (utc: string) => utc.slice(0, 16).replace("T", " ");
