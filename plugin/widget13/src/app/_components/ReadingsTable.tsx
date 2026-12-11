"use client";

import { formatUtc, type Reading } from "@/lib/api";
import styles from "../page.module.css";

type Column = {
  key: keyof Reading;
  qc?: keyof Reading;
  label: string;
  unit?: string;
  digits: number;
};

const COLUMNS: Column[] = [
  { key: "pressure", qc: "pressure_qc", label: "Pressure", unit: "hPa", digits: 1 },
  { key: "air_temp", qc: "air_temp_qc", label: "Air temp", unit: "°C", digits: 1 },
  { key: "wtr_temp", qc: "wtr_temp_qc", label: "Water temp", unit: "°C", digits: 1 },
  { key: "wtr_level", qc: "wtr_level_qc", label: "Water level", unit: "m", digits: 3 },
  { key: "wind_spd", qc: "wind_spd_qc", label: "Wind speed", unit: "m/s", digits: 1 },
  { key: "wind_spd_max", qc: "wind_spd_max_qc", label: "Wind gust", unit: "m/s", digits: 1 },
  { key: "wind_dir", qc: "wind_dir_qc", label: "Wind dir", unit: "°", digits: 0 },
  { key: "enclosure_temperature", label: "Enclosure", unit: "°C", digits: 1 },
  { key: "battery_voltage", label: "Battery", unit: "V", digits: 1 },
];

function Cell({ reading, column }: { reading: Reading; column: Column }) {
  const value = reading[column.key];
  const qc = column.qc ? reading[column.qc] : 0;
  const flagged = typeof qc === "number" && qc !== 0;
  return (
    <td
      className={flagged ? styles.flagged : undefined}
      title={flagged ? `QC flag ${qc}` : undefined}
    >
      {typeof value === "number" ? value.toFixed(column.digits) : "n/a"}
    </td>
  );
}

type Props = {
  readings: Reading[];
  /** Click a row to use it in the check form. */
  onPick?: (reading: Reading) => void;
  /** utc of the row currently in the check form. */
  picked?: string | null;
};

export default function ReadingsTable({ readings, onPick, picked }: Props) {
  return (
    <div className={styles.tableScroll}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>UTC</th>
            {COLUMNS.map((c) => (
              <th key={c.key}>
                {c.label}
                {c.unit && <span className={styles.unit}>{c.unit}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {readings.map((r) => (
            <tr
              key={`${r.utc}-${r.msg_num}`}
              className={r.utc === picked ? styles.picked : undefined}
              onClick={onPick && (() => onPick(r))}
              title={onPick && "Use this reading in the check form"}
            >
              <td className={styles.time}>{formatUtc(r.utc)}</td>
              {COLUMNS.map((c) => (
                <Cell key={c.key} reading={r} column={c} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
