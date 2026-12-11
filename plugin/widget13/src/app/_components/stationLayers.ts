import type * as maplibregl from "maplibre-gl";
import { pacificLongitude, stationLabel, type Station } from "@/lib/api";

export const STATIONS_SOURCE = "stations";
export const STATIONS_LAYER = "stations-circles";
const SELECTED_LAYER = "stations-selected";

export function stationsGeoJSON(stations: Station[]): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: "FeatureCollection",
    features: stations.map((s) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [pacificLongitude(s.longitude), s.latitude] },
      properties: { stn_num: s.stn_num, name: stationLabel(s), country: s.country },
    })),
  };
}

/** Add (or refresh) the station layers; safe to call after every basemap switch. */
export function ensureStationLayers(
  map: maplibregl.Map,
  data: GeoJSON.FeatureCollection,
  selected: string | null,
) {
  const source = map.getSource(STATIONS_SOURCE) as maplibregl.GeoJSONSource | undefined;
  if (source) source.setData(data);
  else map.addSource(STATIONS_SOURCE, { type: "geojson", data });

  if (!map.getLayer(STATIONS_LAYER)) {
    map.addLayer({
      id: STATIONS_LAYER,
      type: "circle",
      source: STATIONS_SOURCE,
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 2, 4, 8, 8],
        "circle-color": "#f97316",
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": 1.5,
      },
    });
  }
  if (!map.getLayer(SELECTED_LAYER)) {
    map.addLayer({
      id: SELECTED_LAYER,
      type: "circle",
      source: STATIONS_SOURCE,
      paint: {
        // the selected station: larger orange marker with a brand-blue ring
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 2, 8, 8, 12],
        "circle-color": "#f97316",
        "circle-stroke-color": "#0065f8",
        "circle-stroke-width": 3,
      },
    });
  }
  map.setFilter(SELECTED_LAYER, ["==", ["get", "stn_num"], selected ?? ""]);
}
