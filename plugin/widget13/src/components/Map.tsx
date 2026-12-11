"use client";

import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import type { StyleSpecification } from "maplibre-gl";
import { Protocol } from "pmtiles";
import { layers, namedFlavor } from "@protomaps/basemaps";
import "maplibre-gl/dist/maplibre-gl.css";
import { registerPmtilesSources } from "./pmtilesSource";

const PMTILES_URL =
  "https://s3.ap-southeast-2.wasabisys.com/spc-zarr-file/20261012.pmtiles/20261012.pmtiles";

// Overlay styles live on S3 so they can change without a redeploy
// (built and uploaded by scripts/<name>/build_*.sh). Later entries draw on top.
const OVERLAYS = [
  {
    id: "coastline",
    label: "Coastline",
    styleUrl: "https://s3.ap-southeast-2.wasabisys.com/spc-zarr-file/coastline/style.json",
  },
  {
    id: "eez",
    label: "EEZ",
    styleUrl: "https://s3.ap-southeast-2.wasabisys.com/spc-zarr-file/eez/style.json",
  },
  {
    id: "names",
    label: "Place names",
    styleUrl: "https://s3.ap-southeast-2.wasabisys.com/spc-zarr-file/pacific_names/style.json",
  },
] as const;

type OverlayId = (typeof OVERLAYS)[number]["id"];
type OverlayVisibility = Record<OverlayId, boolean>;

const DEFAULT_VISIBILITY: OverlayVisibility = { coastline: true, eez: true, names: true };

async function fetchOverlayStyle(url: string): Promise<StyleSpecification | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return (await response.json()) as StyleSpecification;
  } catch (error) {
    console.error(`Failed to load overlay style ${url}`, error);
    return null;
  }
}

// Merge an overlay style's sources and layers on top of whatever basemap is loaded
function addOverlay(map: maplibregl.Map, overlay: StyleSpecification, visible: boolean) {
  try {
    // Labels need the overlay's fonts. Swapping the glyph server is safe because
    // every basemap label is blanked in the style.load handler.
    if (overlay.glyphs && map.getGlyphs() !== overlay.glyphs) {
      map.setGlyphs(overlay.glyphs);
    }
    for (const [id, source] of Object.entries(overlay.sources)) {
      if (!map.getSource(id)) map.addSource(id, source);
    }
    for (const layer of overlay.layers) {
      if (!map.getLayer(layer.id)) map.addLayer(layer);
    }
    setOverlayVisibility(map, overlay, visible);
  } catch (error) {
    // A basemap switch is mid-load; the next style.load re-adds the overlay
    console.warn("Overlay not added yet", error);
  }
}

function setOverlayVisibility(
  map: maplibregl.Map,
  overlay: StyleSpecification,
  visible: boolean,
) {
  for (const layer of overlay.layers) {
    if (map.getLayer(layer.id)) {
      map.setLayoutProperty(layer.id, "visibility", visible ? "visible" : "none");
    }
  }
}

type BaseMapMode = "light" | "dark" | "streets" | "positron" | "satellite";

function createStyle(mode: BaseMapMode): StyleSpecification | string {
  if (mode === "streets") {
    return "https://tiles.openfreemap.org/styles/liberty";
  }

  if (mode === "positron") {
    return "https://tiles.openfreemap.org/styles/positron";
  }

  if (mode === "satellite") {
    return {
      version: 8 as const,
      sources: {
        satellite: {
          type: "raster" as const,
          tiles: [
            "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
          ],
          tileSize: 256,
          maxzoom: 19,
          attribution:
            "Imagery © Esri, Maxar, Earthstar Geographics, and the GIS User Community",
        },
      },
      layers: [
        {
          id: "satellite",
          type: "raster" as const,
          source: "satellite",
        },
      ],
    };
  }

  return {
    version: 8 as const,
    glyphs:
      "https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf",
    sprite: `https://protomaps.github.io/basemaps-assets/sprites/v4/${mode}`,
    sources: {
      protomaps: {
        type: "vector" as const,
        url: `pmtiles://${PMTILES_URL}`,
        attribution:
          '<a href="https://protomaps.com">Protomaps</a> © <a href="https://openstreetmap.org">OpenStreetMap</a>',
      },
    },
    layers: layers("protomaps", namedFlavor(mode)),
  };
}

type MapProps = {
  /** Called after each basemap load, once the overlays are in place - add page-specific layers here. */
  onStyleLoad?: (map: maplibregl.Map) => void;
};

export default function Map({ onStyleLoad }: MapProps = {}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onStyleLoadRef = useRef(onStyleLoad);
  useEffect(() => {
    onStyleLoadRef.current = onStyleLoad;
  }, [onStyleLoad]);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const overlaysRef = useRef<(StyleSpecification | null)[]>([]);

  useEffect(() => {
    // The bundler doesn't emit MapLibre's worker, so serve it from public/ (copied on postinstall)
    // Under the app's base path when served from a sub-path (e.g. /widget13)
    maplibregl.setWorkerUrl(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/maplibre-gl-worker.mjs`);

    // Register the pmtiles:// protocol so MapLibre can read tiles via HTTP range requests
    const protocol = new Protocol();
    maplibregl.addProtocol("pmtiles", protocol.tile);
    registerPmtilesSources(protocol, {
      basemap: { type: "vector", url: `pmtiles://${PMTILES_URL}` },
    });

    const map = new maplibregl.Map({
      container: containerRef.current!,
      style: createStyle("light"),
      center: [170, -15],
      zoom: 3,
    });

    mapRef.current = map;
    const overlays = Promise.all(OVERLAYS.map((o) => fetchOverlayStyle(o.styleUrl))).then(
      (loaded) => {
        for (const overlay of loaded) {
          if (overlay) registerPmtilesSources(protocol, overlay.sources);
        }
        return loaded;
      },
    );

    map.on("style.load", () => {
      // setStyle wipes custom layers, so re-add the overlays (in order) after every basemap switch
      overlays.then((loaded) => {
        overlaysRef.current = loaded;
        if (mapRef.current !== map) return;
        loaded.forEach((overlay, i) => {
          if (overlay) addOverlay(map, overlay, DEFAULT_VISIBILITY[OVERLAYS[i].id]);
        });
        onStyleLoadRef.current?.(map);
      });

      const overlaySources = new Set(
        overlaysRef.current.flatMap((o) => (o ? Object.keys(o.sources) : [])),
      );
      for (const layer of map.getStyle().layers) {
        if (layer.type === "symbol" && overlaySources.has(layer.source)) continue;
        if (layer.type === "symbol" && layer.layout?.["text-field"] !== undefined) {
          map.setLayoutProperty(layer.id, "text-field", "");
        }

        if (
          ["label_city", "label_city_capital", "label_town", "label_village"].includes(
            layer.id,
          )
        ) {
          map.setLayoutProperty(layer.id, "icon-image", "");
        }
      }
    });
    map.addControl(new maplibregl.NavigationControl(), "top-right");

    // The map lives in a resizable pane, not the window, so track the container's size
    const resizeObserver = new ResizeObserver(() => map.resize());
    resizeObserver.observe(containerRef.current!);

    return () => {
      resizeObserver.disconnect();
      mapRef.current = null;
      map.remove();
      maplibregl.removeProtocol("pmtiles");
    };
  }, []);

  return <div ref={containerRef} style={{ position: "absolute", inset: 0 }} />;
}
