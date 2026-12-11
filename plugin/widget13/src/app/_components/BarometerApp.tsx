"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import * as maplibregl from "maplibre-gl";
import BaseMap from "@/components/Map";
import {
  fetchReadings,
  formatUtc,
  fetchStations,
  READINGS_WINDOW_HOURS,
  stationLabel,
  type Reading,
  type Station,
} from "@/lib/api";
import { EMPTY_CHECK_FORM, type CheckFormValues } from "@/lib/checkForm";
import { ensureStationLayers, STATIONS_LAYER, stationsGeoJSON } from "./stationLayers";
import Card from "./Card";
import CheckForm from "./CheckForm";
import ReadingsTable from "./ReadingsTable";
import styles from "../page.module.css";

type ReadingsState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; readings: Reading[]; start: Date; end: Date };

// A fetch result, tagged with the request it answers so a stale one reads as "loading"
type ReadingsResult = Exclude<ReadingsState, { status: "loading" }> & { key: string };

/** "just now", "2 min ago", "3 h 5 min ago", "2 days ago" */
function timeAgo(from: number, now: number) {
  const min = Math.max(0, Math.floor((now - from) / 60_000));
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return min % 60 ? `${h} h ${min % 60} min ago` : `${h} h ago`;
  const d = Math.floor(h / 24);
  return `${d} day${d > 1 ? "s" : ""} ago`;
}

/**
 * The reading to put in the check form when a station is clicked: the newest one (the top row
 * of the table) that has a pressure. Some stations never report air temperature, so that may be blank.
 */
function defaultReading(readings: Reading[]) {
  return readings.find((r) => r.pressure != null) ?? readings[0] ?? null;
}

/** Form updater: a newly clicked station, its values not loaded yet. */
const withStation = (stn: Station) => (f: CheckFormValues): CheckFormValues => ({
  ...f,
  station: `${stn.country} - ${stationLabel(stn)}`,
  stationSlp: "",
  stationTemp: "",
  datetime: "",
});

/** Form updater: put a station reading in the check form's weather-station fields. */
const withStationReading = (stn: Station, r: Reading) => (f: CheckFormValues): CheckFormValues => ({
  ...f,
  station: `${stn.country} - ${stationLabel(stn)}`,
  stationSlp: r.pressure == null ? "" : String(r.pressure),
  stationTemp: r.air_temp == null ? "" : String(r.air_temp),
  datetime: r.utc.slice(0, 16),
});

// Card geometry (px); keep in step with page.module.css
const PAD = 16;
const GAP = 12;
const NOTES_W = 380;
const READINGS_SHARE = 0.42; // of the viewport height

export default function BarometerApp() {
  const [stations, setStations] = useState<Station[] | null>(null);
  const [stationsError, setStationsError] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [notesOpen, setNotesOpen] = useState(true);
  const [readingsOpen, setReadingsOpen] = useState(true);
  const [form, setForm] = useState<CheckFormValues>(EMPTY_CHECK_FORM);
  const [pickedUtc, setPickedUtc] = useState<string | null>(null);
  const [result, setResult] = useState<ReadingsResult | null>(null);
  const requestKey = `${selected}:${reloadKey}`;
  const readings: ReadingsState =
    result && result.key === requestKey ? result : { status: "loading" };
  const [map, setMap] = useState<maplibregl.Map | null>(null);
  const [styleVersion, setStyleVersion] = useState(0); // bumps on every basemap (re)load
  // Clock for the "updated … ago" label, ticking every 30 s. It starts at 0 because the page is
  // prerendered; until the first tick the label counts from when the readings were fetched.
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchStations(controller.signal)
      .then(setStations)
      .catch((e) => {
        if (controller.signal.aborted) return;
        console.error(e);
        setStationsError(String(e?.message ?? e));
      });
    return () => controller.abort();
  }, []);

  const station = useMemo(
    () => stations?.find((s) => s.stn_num === selected) ?? null,
    [stations, selected],
  );

  // Readings for the selected station: last 12 h up to now
  // Stations by number, for the fetch callback below
  const stationsRef = useRef<Station[] | null>(null);
  useEffect(() => {
    stationsRef.current = stations;
  }, [stations]);
  // The station whose readings last filled the form, so a Refresh doesn't overwrite edits
  const autofilledFor = useRef<string | null>(null);

  useEffect(() => {
    if (!selected) return;
    const key = `${selected}:${reloadKey}`;
    const controller = new AbortController();
    fetchReadings(selected, READINGS_WINDOW_HOURS, controller.signal)
      .then((r) => {
        setResult({ key, status: "ready", ...r });
        if (autofilledFor.current === selected) return;
        autofilledFor.current = selected;
        const stn = stationsRef.current?.find((s) => s.stn_num === selected);
        const reading = defaultReading(r.readings);
        if (stn && reading) {
          setPickedUtc(reading.utc);
          setForm(withStationReading(stn, reading));
        }
      })
      .catch((e) => {
        if (controller.signal.aborted) return;
        console.error(e);
        setResult({ key, status: "error", message: String(e?.message ?? e) });
      });
    return () => controller.abort();
  }, [selected, reloadKey]);

  const onStyleLoad = useCallback((m: maplibregl.Map) => {
    setMap(m);
    setStyleVersion((v) => v + 1);
  }, []);

  const stationsFC = useMemo(() => stationsGeoJSON(stations ?? []), [stations]);

  // (re)add the station layers after data changes or a basemap switch
  useEffect(() => {
    if (!map || !stations) return;
    ensureStationLayers(map, stationsFC, selected);
  }, [map, styleVersion, stations, stationsFC, selected]);

  // Hover popup + click to select; registered per layer id so they survive basemap switches
  const handlersFor = useRef<maplibregl.Map | null>(null);
  useEffect(() => {
    if (!map || handlersFor.current === map) return;
    handlersFor.current = map;
    const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 10 });
    map.on("mousemove", STATIONS_LAYER, (e) => {
      const f = e.features?.[0];
      if (!f) return;
      const el = document.createElement("div");
      el.className = styles.popup;
      el.append(
        Object.assign(document.createElement("strong"), { textContent: f.properties.name }),
      );
      map.getCanvas().style.cursor = "pointer";
      popup
        .setLngLat((f.geometry as GeoJSON.Point).coordinates as [number, number])
        .setDOMContent(el)
        .addTo(map);
    });
    map.on("mouseleave", STATIONS_LAYER, () => {
      map.getCanvas().style.cursor = "";
      popup.remove();
    });
    map.on("click", STATIONS_LAYER, (e) => {
      const stnNum = e.features?.[0]?.properties.stn_num;
      if (stnNum) {
        const stn = stationsRef.current?.find((s) => s.stn_num === String(stnNum));
        // A different station: show its name now; its pressure etc. follow when readings load
        if (stn && autofilledFor.current !== stn.stn_num) {
          autofilledFor.current = null;
          setPickedUtc(null);
          setNotesOpen(true);
          setForm(withStation(stn));
        }
        setSelected(String(stnNum));
        setReadingsOpen(true);
      }
    });
  }, [map]);

  // Copy a station reading into the check form's weather-station fields
  function pickReading(r: Reading) {
    if (!station) return;
    setPickedUtc(r.utc);
    setNotesOpen(true);
    setForm(withStationReading(station, r));
  }

  // Readings are sorted newest first; their utc has no zone suffix but is UTC
  const latestUtc = readings.status === "ready" ? readings.readings[0]?.utc : undefined;
  const now = Math.max(tick, readings.status === "ready" ? readings.end.getTime() : 0);

  // Keep the map's visual centre in the area the cards leave uncovered
  const readingsShown = selected != null && readingsOpen;
  useEffect(() => {
    if (!map) return;
    map.easeTo({
      padding: {
        top: 0,
        left: notesOpen ? PAD + NOTES_W : 0,
        right: 0,
        bottom: readingsShown ? window.innerHeight * READINGS_SHARE + PAD : 0,
      },
      duration: 300,
    });
  }, [map, notesOpen, readingsShown]);

  // The readings card starts beside the notes card, or under it when that is collapsed
  const shellVars = {
    "--inset-left": `${notesOpen ? PAD + NOTES_W + GAP : PAD}px`,
  } as CSSProperties;

  return (
    <div className={styles.shell} style={shellVars}>
      <BaseMap onStyleLoad={onStyleLoad} />

      <div className={styles.legend} aria-label="Legend">
        <span className={styles.legendMarker} aria-hidden />
        Tide Gauge
      </div>

      <Card
        className={styles.notesCard}
        logo
        title="Barometer Calibration"
        subtitle={
          stationsError ? (
            <span className={styles.error}>Could not load stations: {stationsError}</span>
          ) : !stations ? (
            "Loading stations…"
          ) : undefined
        }
        collapsed={!notesOpen}
        onToggle={() => setNotesOpen((o) => !o)}
      >
        <CheckForm
          values={form}
          onChange={setForm}
          onClear={() => {
            setForm(EMPTY_CHECK_FORM);
            setPickedUtc(null);
            autofilledFor.current = null;
          }}
        />
      </Card>

      {station && (
        <Card
          className={styles.readingsCard}
          title={
            <>
              {stationLabel(station)}
              {latestUtc && (
                <span className={styles.updated} title={`Latest reading ${formatUtc(latestUtc)} UTC`}>
                  updated {timeAgo(Date.parse(`${latestUtc}Z`), now)}
                </span>
              )}
            </>
          }
          collapsed={!readingsOpen}
          onToggle={() => setReadingsOpen((o) => !o)}
          actions={
            <>
              <button
                type="button"
                className={styles.iconButton}
                onClick={() => setReloadKey((k) => k + 1)}
                aria-label="Refresh readings"
                title="Refresh"
              >
                ↻
              </button>
              <button
                type="button"
                className={styles.iconButton}
                onClick={() => {
                  setSelected(null);
                  autofilledFor.current = null;
                }}
                aria-label="Close readings"
                title="Close"
              >
                ×
              </button>
            </>
          }
        >
          {readings.status === "loading" && (
            <p className={styles.message}>
              <span className={styles.spinner} role="status" aria-label="Loading" /> Loading last {READINGS_WINDOW_HOURS} h…
            </p>
          )}
          {readings.status === "error" && (
            <p className={`${styles.message} ${styles.error}`}>Could not load readings: {readings.message}</p>
          )}
          {readings.status === "ready" &&
            (readings.readings.length ? (
              <ReadingsTable readings={readings.readings} onPick={pickReading} picked={pickedUtc} />
            ) : (
              <p className={styles.message}>No readings in the last {READINGS_WINDOW_HOURS} hours.</p>
            ))}
        </Card>
      )}

    </div>
  );
}
