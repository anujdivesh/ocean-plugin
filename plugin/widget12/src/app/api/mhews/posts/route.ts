import type { NextRequest } from "next/server";
import type { CountryPostsResponse } from "@/lib/mhews/countryStatus";
import { getImpactData } from "@/lib/mhews/impactDatabase";

/** GET /api/mhews/posts?country=TON - a country's approved posts, newest first. */
export async function GET(request: NextRequest) {
  const iso = request.nextUrl.searchParams.get("country") ?? "";
  try {
    const posts = (await getImpactData()).postsByCountry.get(iso);
    if (!posts) return Response.json({ error: "Unknown country" }, { status: 404 });
    return Response.json({ posts } satisfies CountryPostsResponse);
  } catch (error) {
    console.error("Failed to load posts from the impact database", error);
    return Response.json({ error: "Could not reach the impact database" }, { status: 502 });
  }
}
