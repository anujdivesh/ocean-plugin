"use client";

import { useEffect, useState } from "react";
import type {
  ExpressionSpecification,
  Map as MaplibreMap,
  MapLayerMouseEvent,
} from "maplibre-gl";
import { withBasePath } from "@/lib/basePath";
import { DATA_BEFORE_ID } from "@/lib/referenceLayers";
import {
  countryColor,
  iso2,
  latestAt,
  legendClasses,
  type Classification,
  type CountryStatus,
  type CountryStatusResponse,
} from "@/lib/mhews/countryStatus";
import LayerCard from "../LayerCard";
import styles from "./MhewsLayerControl.module.css";

// MHEWS trackers, one per kind of post in the MHEWS impact database. Each shades
// every country's EEZ (public/pacific-eez.json) by its most recent post of that
// kind: the warning tracker by hazard posts, the impact tracker by impact
// posts, each on its own colours. Clicking a country opens its posts (CountryPosts, shown
// by the story map).

const ADMIN_LOGIN_URL = "https://opmthredds.gem.spc.int/mhews/admin";

// Both trackers draw from the one source, each with its own pair of layers
const SOURCE = "mhews-eez";
const NO_POSTS = "rgba(0, 0, 0, 0)";

const REFRESH_MS = 5 * 60 * 1000;
// Re-colour between fetches so a country changes class as its latest post ages
const RECOLOR_MS = 60 * 1000;

/** Fill colour per EEZ (`code` is alpha-2), from each country's posts of that kind. */
function fillColor(
  countries: CountryStatus[],
  classification: Classification,
): ExpressionSpecification | string {
  const now = Date.now();
  const pairs = countries.flatMap((country) => {
    const code = iso2(country.iso);
    const color = countryColor(country, classification, now);
    return code && color ? [code, color] : [];
  });
  return pairs.length
    ? (["match", ["get", "code"], ...pairs, NO_POSTS] as unknown as ExpressionSpecification)
    : NO_POSTS;
}

export type MhewsCountry = { iso: string; name: string };

type Props = {
  map: MaplibreMap | null;
  title: string;
  /** The kind of post this tracker maps: hazard (warnings) or impact */
  classification: Classification;
  visible: boolean;
  onVisibleChange?: (visible: boolean) => void;
  radioGroup?: string;
  /** Country whose posts are open, outlined on the map. */
  selected: string | null;
  onSelect: (country: MhewsCountry | null) => void;
};

export default function MhewsLayerControl({
  map,
  title,
  classification,
  visible,
  onVisibleChange,
  radioGroup,
  selected,
  onSelect,
}: Props) {
  const FILL_LAYER = `mhews-${classification}`;
  const SELECTED_LAYER = `mhews-${classification}-selected`;
  const [countries, setCountries] = useState<CountryStatus[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);

  // Fetch while the layer is on: now, then every few minutes.
  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    const load = async () => {
      try {
        const response = await fetch(withBasePath("/api/mhews/country-status"));
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const body = (await response.json()) as CountryStatusResponse;
        if (cancelled) return;
        setCountries(body.countries);
        setFailed(false);
      } catch (error) {
        console.error("Failed to load MHEWS country status", error);
        if (!cancelled) setFailed(true);
      }
    };
    load();
    const refresh = setInterval(load, REFRESH_MS);
    const recolor = setInterval(() => setTick((t) => t + 1), RECOLOR_MS);
    return () => {
      cancelled = true;
      clearInterval(refresh);
      clearInterval(recolor);
    };
  }, [visible]);

  // Add the fill and the selection outline once; remove them on unmount.
  useEffect(() => {
    if (!map || map.getLayer(FILL_LAYER)) return;
    if (!map.getSource(SOURCE)) {
      map.addSource(SOURCE, {
        type: "geojson",
        data: withBasePath("/pacific-eez.json"),
        attribution: "EEZs &copy; Pacific Data Hub",
      });
    }
    map.addLayer(
      {
        id: FILL_LAYER,
        type: "fill",
        source: SOURCE,
        layout: { visibility: "none" },
        paint: { "fill-color": NO_POSTS, "fill-opacity": 0.78 },
      },
      DATA_BEFORE_ID, // keep reference overlays (EEZ lines, names) on top
    );
    map.addLayer(
      {
        id: SELECTED_LAYER,
        type: "line",
        source: SOURCE,
        layout: { visibility: "none" },
        filter: ["==", ["get", "code"], ""],
        paint: { "line-color": "#0b1f3a", "line-width": 2.5 },
      },
      DATA_BEFORE_ID,
    );
    return () => {
      if (!map.getStyle()) return;
      for (const id of [SELECTED_LAYER, FILL_LAYER]) {
        if (map.getLayer(id)) map.removeLayer(id);
      }
    };
  }, [map, FILL_LAYER, SELECTED_LAYER]);

  useEffect(() => {
    for (const id of [FILL_LAYER, SELECTED_LAYER]) {
      if (map?.getLayer(id))
        map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
    }
  }, [map, visible, FILL_LAYER, SELECTED_LAYER]);

  useEffect(() => {
    if (map?.getLayer(FILL_LAYER) && countries)
      map.setPaintProperty(FILL_LAYER, "fill-color", fillColor(countries, classification));
  }, [map, countries, classification, tick, FILL_LAYER]);

  useEffect(() => {
    if (map?.getLayer(SELECTED_LAYER))
      map.setFilter(SELECTED_LAYER, [
        "==",
        ["get", "code"],
        (selected && iso2(selected)) ?? "",
      ]);
  }, [map, selected, SELECTED_LAYER]);

  // Click a country with posts of this kind for its card; a zone without any closes it.
  useEffect(() => {
    if (!map || !visible || !countries) return;
    const countryAt = (e: MapLayerMouseEvent) => {
      const code = e.features?.[0]?.properties?.code;
      return countries.find((c) => latestAt(c, classification) && iso2(c.iso) === code);
    };
    const onClick = (e: MapLayerMouseEvent) => {
      const country = countryAt(e);
      onSelect(country ? { iso: country.iso, name: country.name } : null);
    };
    const onMove = (e: MapLayerMouseEvent) => {
      map.getCanvas().style.cursor = countryAt(e) ? "pointer" : "";
    };
    const onLeave = () => (map.getCanvas().style.cursor = "");
    map.on("click", FILL_LAYER, onClick);
    map.on("mousemove", FILL_LAYER, onMove);
    map.on("mouseleave", FILL_LAYER, onLeave);
    return () => {
      map.off("click", FILL_LAYER, onClick);
      map.off("mousemove", FILL_LAYER, onMove);
      map.off("mouseleave", FILL_LAYER, onLeave);
    };
  }, [map, visible, countries, classification, onSelect, FILL_LAYER]);

  const status = failed
    ? { text: "Could not load posts", error: true }
    : { text: `Most recent ${classification} post · click a country for its posts` };
  const legend = legendClasses(classification).map(({ label, color }) => ({
    label,
    color,
    box: true,
  }));

  return (
    <LayerCard
      title={title}
      visible={visible}
      onVisibleChange={onVisibleChange}
      radioGroup={radioGroup}
      step="monthly"
      times={[]}
      time={null}
      onTimeChange={() => {}}
      legendItems={legend}
      status={status}
      busy={visible && !countries && !failed}
    >
      {/* Staff log in on the impact database's Django admin */}
      <a
        className={styles.login}
        href={ADMIN_LOGIN_URL}
        target="_blank"
        rel="noopener noreferrer"
      >
        Login - For Administrator Only
      </a>
    </LayerCard>
  );
}
