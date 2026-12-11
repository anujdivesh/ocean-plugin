"use client";

import { useState } from "react";
import { checkResults, type CheckFormValues } from "@/lib/checkForm";
import styles from "../page.module.css";

type Props = {
  values: CheckFormValues;
  onChange: (values: CheckFormValues) => void;
  onClear: () => void;
};

/** As the worksheet shows corrections: "+1.7", "-0.1", "0.0". */
const fmt = (n: number | null) => {
  if (n == null) return "";
  const s = n.toFixed(1);
  return Number(s) > 0 ? `+${s}` : s === "-0.0" ? "0.0" : s;
};


const n1 = (s: string) => Number(s).toFixed(1);

/** "1012.0 - 0.3 = 1011.7" */
const sum = (reading: number, correction: number) =>
  `${reading.toFixed(1)} ${correction < 0 ? "-" : "+"} ${Math.abs(correction).toFixed(1)} = ${(reading + correction).toFixed(1)}`;

/** The check worked through in words, from the user's numbers. */
function Explanation({ values }: { values: CheckFormValues }) {
  const [more, setMore] = useState(false);
  const v = values;
  const r = checkResults(values);
  // Shown only once every number the report needs has been entered
  if (
    r.heightsInvalid ||
    r.instrumental == null ||
    r.expected == null ||
    r.seaFull == null ||
    r.seaBallast == null ||
    r.totalFull == null ||
    r.totalBallast == null
  )
    return null;
  const reading = Number(v.reading);
  const instrumental = Number(r.instrumental.toFixed(1));
  const off =
    instrumental === 0
      ? "That is correct, so there is no instrumental error"
      : `That is ${Math.abs(instrumental).toFixed(1)} hPa too ${instrumental < 0 ? "high" : "low"}, so the instrumental error correction is ${fmt(r.instrumental)} hPa`;

  return (
    <div className={styles.example}>
      <p>
        <strong>Report</strong>
      </p>
      <p>
        <strong>What to do:</strong> Add {fmt(r.totalFull)} hPa to every barometer reading at full load, or{" "}
        {fmt(r.totalBallast)} hPa in ballast, to get sea level pressure. Keep using this until the next check.
      </p>
      <button
        type="button"
        className={`${styles.link} ${styles.moreButton}`}
        onClick={() => setMore((m) => !m)}
        aria-expanded={more}
      >
        {more ? "Less information" : "More information"}
      </button>
      {more && (
      <ul>
        <li>
        Ship: the barometer is {n1(v.heightCurrent)} m above sea level and reads {reading.toFixed(1)} hPa.
        </li>
        <li>
        Station: {v.station || "the nearest station"} reports a sea level pressure of {n1(v.stationSlp)} hPa
        and {n1(v.stationTemp)} °C{v.datetime ? ` at ${v.datetime.replace("T", " ")} UTC` : ""}.
        </li>
        <li>
        Check: at {n1(v.heightCurrent)} m, the station’s pressure means your barometer should read{" "}
        {r.expected.toFixed(1)} hPa. It reads {reading.toFixed(1)} hPa. {off}.
        </li>
        <li>
        Full load ({n1(v.heightFullLoad)} m): correction to sea level {fmt(r.seaFull)}, total{" "}
        {fmt(r.totalFull)}. Sea level pressure = {sum(reading, r.totalFull)} hPa.
        </li>
        <li>
        In ballast ({n1(v.heightBallast)} m): correction to sea level {fmt(r.seaBallast)}, total{" "}
        {fmt(r.totalBallast)}. Sea level pressure = {sum(reading, r.totalBallast)} hPa.
        </li>
      </ul>
      )}
    </div>
  );
}

/** The JMA barometer check worksheet: fill the red fields, read the green and blue ones. */
export default function CheckForm({ values, onChange, onClear }: Props) {
  const r = checkResults(values);

  // Once a station is picked, a value it didn't report shows as n/a
  const stationChosen = values.station !== "";

  /** Filled from the station on the map; not typed in. */
  function readOnly(label: string, value: string) {
    return (
      <label className={styles.formRow}>
        <span>{label}</span>
        <span className={styles.formInput}>
          <input
            type="text"
            className={styles.readOnly}
            readOnly
            tabIndex={-1}
            value={value || (stationChosen ? "n/a" : "")}
            title={value || undefined}
          />
        </span>
      </label>
    );
  }

  function field(
    key: keyof CheckFormValues,
    label: string,
    unit?: string,
    type = "number",
    placeholder?: string,
  ) {
    return (
      <label className={styles.formRow}>
        <span>{label}</span>
        <span className={styles.formInput}>
          <input
            type={type}
            inputMode={type === "number" ? "decimal" : undefined}
            step={type === "number" ? "any" : undefined}
            autoComplete="off"
            placeholder={placeholder}
            value={values[key]}
            onChange={(e) => onChange({ ...values, [key]: e.target.value })}
          />
          {unit && <span className={styles.formUnit}>{unit}</span>}
        </span>
      </label>
    );
  }

  return (
    <form className={styles.checkForm} onSubmit={(e) => e.preventDefault()}>
      <section className={styles.box}>
        <h4>
          Ship’s barometer <span className={styles.hint}>(Readings taken on board the ship)</span>
        </h4>
        {field("heightFullLoad", "Height at full load", "m")}
        {field("heightBallast", "Height in ballast", "m")}
        {r.heightsInvalid && (
          <p className={styles.error}>The full-load height can’t be more than the ballast height.</p>
        )}
        {field("heightCurrent", "Current barometer height", "m")}
        {field("reading", "Barometer reading", "hPa")}
      </section>

      <section className={styles.box}>
        <h4>
          Nearest weather station <span className={styles.hint}>(Click on Map)</span>
        </h4>
        {readOnly("Weather station", values.station)}
        {field("stationSlp", "Sea level pressure", "hPa", "number", stationChosen ? "n/a" : undefined)}
        {field("stationTemp", "Temperature", "°C", "number", stationChosen ? "n/a" : undefined)}
        {readOnly("Datetime", values.datetime ? `${values.datetime.replace("T", " ")} UTC` : "")}
      </section>

      <div className={styles.formHead}>
        <h4>Results</h4>
        <button type="button" className={styles.link} onClick={onClear}>
          Clear
        </button>
      </div>
      <table className={styles.resultTable}>
        <thead>
          <tr>
            <th />
            <th>Correction to sea level</th>
            <th>Total correction</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th>At full load</th>
            <td>{fmt(r.seaFull)}</td>
            <td>{fmt(r.totalFull)}</td>
          </tr>
          <tr>
            <th>In ballast</th>
            <td>{fmt(r.seaBallast)}</td>
            <td>{fmt(r.totalBallast)}</td>
          </tr>
        </tbody>
      </table>
      <p className={`${styles.formRow} ${styles.resultRow}`}>
        <span>Correction for instrumental error</span>
        <strong>{r.instrumental == null ? "n/a" : `${fmt(r.instrumental)} hPa`}</strong>
      </p>
      <Explanation values={values} />
    </form>
  );
}
