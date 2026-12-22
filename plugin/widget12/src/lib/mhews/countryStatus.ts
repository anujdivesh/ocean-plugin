import { withBasePath } from "@/lib/basePath";

/** A country in the impact database and when its most recent approved post was published. */
export type CountryStatus = {
  /** ISO 3166-1 alpha-3 code; matches `iso` in public/eez.geojson */
  iso: string;
  name: string;
  /** UTC time of the most recent post tagged with this country, or null if it has none */
  latestPostAt: string | null;
  /** UTC time of the most recent hazard post, or null */
  latestHazardAt: string | null;
  /** UTC time of the most recent impact post, or null */
  latestImpactAt: string | null;
};

/** The two kinds of post; the map has a tracker for each */
export type Classification = "hazard" | "impact";

export type CountryStatusResponse = {
  countries: CountryStatus[];
};

/** A label on a post: its category (Alert, Warning...) or a hazard / impact category or keyword. */
export type PostTag = {
  label: string;
  kind: "category" | "hazard" | "impact";
};

/** An approved post, trimmed to what the country card shows. */
export type CountryPost = {
  id: number;
  url: string;
  author: string;
  classification: Classification;
  text: string;
  /** Categories, then hazard and impact categories and keywords; each label appears once */
  tags: PostTag[];
  /**
   * Status words from the database's category list (Advisory, Warning, Cancelled...): those the
   * post was filed under plus those found in its text
   */
  status: string[];
  /** Hazard and impact categories the post was filed under (Coastal hazards, Humanitarian response...) */
  hazardImpactCategories: string[];
  /** UTC time the source published it */
  publishedAt: string;
};

export type CountryPostsResponse = {
  posts: CountryPost[];
};

/**
 * ISO 3166-1 alpha-2 code for each alpha-3 code the impact database uses. The EEZ shapes in
 * public/pacific-eez.json are keyed by alpha-2 (`code`).
 */
const ISO2: Record<string, string> = {
  ASM: "AS",
  AUS: "AU",
  COK: "CK",
  CXR: "CX",
  FJI: "FJ",
  FSM: "FM",
  GUM: "GU",
  KIR: "KI",
  MHL: "MH",
  MNP: "MP",
  NCL: "NC",
  NFK: "NF",
  NIU: "NU",
  NRU: "NR",
  NZL: "NZ",
  PCN: "PN",
  PLW: "PW",
  PNG: "PG",
  PYF: "PF",
  SLB: "SB",
  TKL: "TK",
  TON: "TO",
  TUV: "TV",
  VUT: "VU",
  WLF: "WF",
  WSM: "WS",
};

export function iso2(iso: string): string | undefined {
  return ISO2[iso];
}

/**
 * Flag image in public/flags, copied from the Pacific Tides app: named by alpha-2 code, except
 * PNG.png (Papua New Guinea) and NM.png (Northern Mariana Islands).
 */
const FLAG_FILE_EXCEPTIONS: Record<string, string> = { PG: "PNG", MP: "NM" };

export function flagUrl(iso: string): string | null {
  const code = ISO2[iso];
  const file = code && (FLAG_FILE_EXCEPTIONS[code] ?? code);
  // next/image does not add basePath to src by itself
  return file ? withBasePath(`/flags/${file}.png`) : null;
}

const HOUR_MS = 60 * 60 * 1000;

/**
 * Recency classes, newest first, on one orange ramp from dark (recent) to light (old).
 * A post belongs to the first class whose maxAgeHours it is under.
 */
export const RECENCY_CLASSES = [
  { label: "Last 24 hours", maxAgeHours: 24, color: "#8a4b2d" },
  { label: "24–48 hours ago", maxAgeHours: 48, color: "#bd7341" },
  { label: "48–72 hours ago", maxAgeHours: 72, color: "#d9a672" },
  { label: "Older than 72 hours", maxAgeHours: Infinity, color: "#ead6b5" },
] as const;

/** The same classes for the impact tracker, on a purple ramp so the two maps are not mistaken */
export const IMPACT_RECENCY_CLASSES = [
  { label: "Last 24 hours", maxAgeHours: 24, color: "#54278f" },
  { label: "24–48 hours ago", maxAgeHours: 48, color: "#806bb1" },
  { label: "48–72 hours ago", maxAgeHours: 72, color: "#b0a4d0" },
  { label: "Older than 72 hours", maxAgeHours: Infinity, color: "#dcd8ec" },
] as const;

type RecencyClasses = typeof RECENCY_CLASSES | typeof IMPACT_RECENCY_CLASSES;

function recencyColor(classes: RecencyClasses, publishedAt: string, now: number): string {
  const ageHours = (now - Date.parse(publishedAt)) / HOUR_MS;
  return (classes.find((c) => ageHours < c.maxAgeHours) ?? classes[3]).color;
}

/** When the country's most recent post of that kind was published, or null if it has none */
export const latestAt = (country: CountryStatus, classification: Classification) =>
  classification === "hazard" ? country.latestHazardAt : country.latestImpactAt;

/** Legend of a tracker, in the order drawn */
export const legendClasses = (classification: Classification) =>
  classification === "hazard" ? RECENCY_CLASSES : IMPACT_RECENCY_CLASSES;

/**
 * A country's colour on a tracker, by how recent its latest post of that kind is (hazard posts
 * on the warning tracker), or null if it has none.
 */
export function countryColor(
  country: CountryStatus,
  classification: Classification,
  now: number,
): string | null {
  const latest = latestAt(country, classification);
  return latest ? recencyColor(legendClasses(classification), latest, now) : null;
}

/** Relative time in words: "Just now", "12 minutes ago", "5 hours ago", "1 day ago" */
export function timeAgo(publishedAt: string, now: number): string {
  const minutes = Math.max(0, Math.floor((now - Date.parse(publishedAt)) / 60_000));
  const ago = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"} ago`;
  if (minutes < 1) return "Just now";
  if (minutes < 60) return ago(minutes, "minute");
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return ago(hours, "hour");
  return ago(Math.floor(hours / 24), "day");
}

/** A keyword written as a hashtag: "Small craft advisory" -> "#SmallCraftAdvisory", "El Niño" -> "#ElNiño" */
export function hashtag(label: string): string {
  const words = label.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return "#" + words.map((word) => word[0].toUpperCase() + word.slice(1)).join("");
}
