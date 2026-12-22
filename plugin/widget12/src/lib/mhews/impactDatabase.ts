import type { CountryPost, CountryStatus, PostTag } from "@/lib/mhews/countryStatus";

// Server-side client for the MHEWS impact database. It sends no CORS headers, so the
// browser cannot call it directly; the routes under /api fetch it here instead.
const API_URL = (process.env.MHEWS_API_URL ?? "https://opmthredds.gem.spc.int/mhews/api").replace(
  /\/$/,
  "",
);

const CACHE_MS = 60_000;
// The API has no country filter, so every approved post is read: 50 a page, newest first.
// Posts beyond this many pages are left out.
const MAX_POST_PAGES = 40;
// "Pacific Islands" is a region tag, not a country with its own EEZ
const REGION_CODES = new Set(["PAC"]);

type Page<T> = { next: string | null; results: T[] };
type ApiCountry = { id: number; short_name: string; long_name: string };
type ApiPost = {
  id: number;
  url: string;
  author: string;
  classification: CountryPost["classification"];
  text: string;
  published_at: string;
  countries: number[];
  categories: number[];
  hazard_categories: number[];
  hazard_keywords: number[];
  impact_categories: number[];
  impact_keywords: number[];
};
type Named = { id: number; name: string };
type Keyword = { id: number; keyword: string };

const namesById = (items: Named[]) => new Map(items.map((item) => [item.id, item.name]));
const keywordsById = (items: Keyword[]) => new Map(items.map((item) => [item.id, item.keyword]));

export type ImpactData = {
  countries: CountryStatus[];
  /** Posts per country ISO code, newest first */
  postsByCountry: Map<string, CountryPost[]>;
};

async function getPage<T>(resource: string, page: number): Promise<Page<T>> {
  const response = await fetch(`${API_URL}/${resource}/?page=${page}`, {
    cache: "no-store",
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`${resource} page ${page}: HTTP ${response.status}`);
  return (await response.json()) as Page<T>;
}

async function getAll<T>(resource: string, maxPages: number): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const data = await getPage<T>(resource, page);
    items.push(...data.results);
    if (!data.next) break;
  }
  return items;
}

async function load(): Promise<ImpactData> {
  const [
    apiCountries,
    apiPosts,
    categories,
    hazardCategories,
    hazardKeywords,
    impactCategories,
    impactKeywords,
  ] = await Promise.all([
    getAll<ApiCountry>("countries", 10),
    getAll<ApiPost>("posts", MAX_POST_PAGES),
    getAll<Named>("categories", 10),
    getAll<Named>("hazard-categories", 10),
    getAll<Keyword>("hazard-keywords", 10).then(keywordsById),
    getAll<Named>("impact-categories", 10),
    getAll<Keyword>("impact-keywords", 10).then(keywordsById),
  ]);

  const hazardCategoryNames = namesById(hazardCategories);

  // Each status word with a pattern that finds it in a post: whole word, any case, optional plural
  const statusWords = categories
    .map((category) => ({ id: category.id, name: category.name.trim() }))
    .filter((category) => category.name)
    .map((category) => ({
      ...category,
      pattern: new RegExp(
        `(?<![\\p{L}\\p{N}])${category.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?(?![\\p{L}\\p{N}])`,
        "iu",
      ),
    }));

  // A post's status: the words it was filed under in the database, plus any found in its text
  function statusOf(post: ApiPost): string[] {
    // Facebook posts often use mathematical bold letters, which NFKC turns into plain ones
    const text = post.text.normalize("NFKC");
    return statusWords
      .filter(({ id, pattern }) => post.categories.includes(id) || pattern.test(text))
      .map(({ name }) => name);
  }
  const impactCategoryNames = namesById(impactCategories);

  // Hazard categories, then impact categories, each name once
  function categoriesOf(post: ApiPost): string[] {
    const names = [
      ...post.hazard_categories.map((id) => hazardCategoryNames.get(id)),
      ...post.impact_categories.map((id) => impactCategoryNames.get(id)),
    ]
      .map((name) => name?.trim())
      .filter((name): name is string => Boolean(name));
    return [...new Set(names)];
  }

  // A keyword can repeat its category's name ("Tropical cyclones" / "Tropical cyclone"), or
  // appear under both hazard and impact; keep the first of each, ignoring case and a plural "s".
  function tagsOf(post: ApiPost): PostTag[] {
    const groups: [PostTag["kind"], number[], Map<number, string>][] = [
      ["hazard", post.hazard_categories, hazardCategoryNames],
      ["hazard", post.hazard_keywords, hazardKeywords],
      ["impact", post.impact_categories, impactCategoryNames],
      ["impact", post.impact_keywords, impactKeywords],
    ];
    const seen = new Set<string>();
    const tags: PostTag[] = [];
    for (const [kind, ids, labels] of groups) {
      for (const id of ids) {
        const label = labels.get(id)?.trim();
        const key = label?.toLowerCase().replace(/s$/, "");
        if (!label || !key || seen.has(key)) continue;
        seen.add(key);
        tags.push({ label, kind });
      }
    }
    return tags;
  }
  const tracked = apiCountries.filter((c) => !REGION_CODES.has(c.short_name));
  const isoById = new Map(tracked.map((c) => [c.id, c.short_name]));

  const postsByCountry = new Map<string, CountryPost[]>(tracked.map((c) => [c.short_name, []]));
  for (const post of apiPosts) {
    const tags = tagsOf(post);
    const status = statusOf(post);
    const hazardImpactCategories = categoriesOf(post);
    for (const id of post.countries) {
      const iso = isoById.get(id);
      if (!iso) continue;
      postsByCountry.get(iso)!.push({
        id: post.id,
        url: post.url,
        author: post.author,
        classification: post.classification,
        text: post.text,
        tags,
        status,
        hazardImpactCategories,
        publishedAt: post.published_at,
      });
    }
  }
  for (const posts of postsByCountry.values()) {
    posts.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  }

  return {
    countries: tracked.map((c) => {
      // Newest first, so the first match is the latest
      const posts = postsByCountry.get(c.short_name)!;
      return {
        iso: c.short_name,
        name: c.long_name,
        latestPostAt: posts[0]?.publishedAt ?? null,
        latestHazardAt:
          posts.find((post) => post.classification === "hazard")?.publishedAt ?? null,
        latestImpactAt:
          posts.find((post) => post.classification === "impact")?.publishedAt ?? null,
      };
    }),
    postsByCountry,
  };
}

let cached: { at: number; data: Promise<ImpactData> } | null = null;

/** Countries and their posts, cached for a minute so map and card requests share one read. */
export function getImpactData(): Promise<ImpactData> {
  if (!cached || Date.now() - cached.at > CACHE_MS) {
    const entry = { at: Date.now(), data: load() };
    // Do not keep a failed read; the next request tries again
    entry.data.catch(() => {
      if (cached === entry) cached = null;
    });
    cached = entry;
  }
  return cached.data;
}
