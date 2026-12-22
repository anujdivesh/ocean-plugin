import { connection } from "next/server";
import type { CountryStatusResponse } from "@/lib/mhews/countryStatus";
import { getImpactData } from "@/lib/mhews/impactDatabase";

export async function GET() {
  await connection();
  try {
    const { countries } = await getImpactData();
    return Response.json({ countries } satisfies CountryStatusResponse);
  } catch (error) {
    console.error("Failed to load posts from the impact database", error);
    return Response.json({ error: "Could not reach the impact database" }, { status: 502 });
  }
}
