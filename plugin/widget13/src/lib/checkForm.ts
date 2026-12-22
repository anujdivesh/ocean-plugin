// The JMA "On-board Barometer Independent-check Results" worksheet (checkform.xlsx), as code.

const G = 9.80665; // standard gravity, m/s²
const R = 287.05; // gas constant for dry air, J/(kg·K)
const STANDARD_SLP = 1013.25; // hPa
const STANDARD_TEMP_K = 15 + 273.15;

/** Excel's ROUND(x, 1): halves round away from zero. */
const round1 = (x: number) => (Math.sign(x) * Math.round(Math.abs(x) * 10)) / 10;

/** Pressure drop from sea level to `heightM` in the standard atmosphere (cells D10, D11). */
export function seaLevelCorrection(heightM: number) {
  return round1(STANDARD_SLP * (1 - 1 / Math.exp((G * heightM) / (R * STANDARD_TEMP_K))));
}

/**
 * The station's sea level pressure brought up to the barometer's current height, minus what
 * the barometer read: what to add to a reading to correct the instrument (cell E10).
 */
export function instrumentalErrorCorrection(
  currentHeightM: number,
  readingHpa: number,
  stationSlpHpa: number,
  stationTempC: number,
) {
  return expectedAtHeight(currentHeightM, stationSlpHpa, stationTempC) - readingHpa;
}

/** The station's sea level pressure brought up to the barometer's height (inside cell E10). */
export function expectedAtHeight(heightM: number, stationSlpHpa: number, stationTempC: number) {
  return round1(stationSlpHpa / Math.exp((G * heightM) / (R * (stationTempC + 273.15))));
}

export type CheckFormValues = {
  heightFullLoad: string;
  heightBallast: string;
  heightCurrent: string;
  reading: string;
  datetime: string; // YYYY-MM-DDTHH:MM, UTC
  station: string;
  stationSlp: string;
  stationTemp: string;
};

export const EMPTY_CHECK_FORM: CheckFormValues = {
  heightFullLoad: "",
  heightBallast: "",
  heightCurrent: "",
  reading: "",
  datetime: "",
  station: "",
  stationSlp: "",
  stationTemp: "",
};

const num = (s: string) => (s.trim() === "" ? null : Number(s));
const valid = (n: number | null): n is number => n != null && Number.isFinite(n);

/** The green and blue cells; null where the worksheet would still show a blank. */
export function checkResults(v: CheckFormValues) {
  const full = num(v.heightFullLoad);
  const ballast = num(v.heightBallast);
  const current = num(v.heightCurrent);
  const reading = num(v.reading);
  const slp = num(v.stationSlp);
  const temp = num(v.stationTemp);

  const seaFull = valid(full) ? seaLevelCorrection(full) : null;
  const seaBallast = valid(ballast) ? seaLevelCorrection(ballast) : null;
  const instrumental =
    valid(current) && valid(reading) && valid(slp) && valid(temp)
      ? instrumentalErrorCorrection(current, reading, slp, temp)
      : null;

  return {
    expected: valid(current) && valid(slp) && valid(temp) ? expectedAtHeight(current, slp, temp) : null,
    seaFull,
    seaBallast,
    instrumental,
    totalFull: seaFull != null && instrumental != null ? seaFull + instrumental : null,
    totalBallast: seaBallast != null && instrumental != null ? seaBallast + instrumental : null,
    /** The worksheet's rule: the full-load height can't be greater than the ballast height. */
    heightsInvalid: valid(full) && valid(ballast) && full > ballast,
  };
}
