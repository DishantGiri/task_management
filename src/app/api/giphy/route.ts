import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/permissions";

interface GiphyImageRendition {
  url?: string;
  width?: string;
  height?: string;
}

interface GiphyApiItem {
  id: string;
  title?: string;
  images?: {
    fixed_width_small?: GiphyImageRendition;
    fixed_width?: GiphyImageRendition;
    downsized_medium?: GiphyImageRendition;
    original?: GiphyImageRendition;
  };
}

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const apiKey = (process.env.GIPHY || process.env.GIPHY_API_KEY || "").trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "GIPHY API key not configured", data: [] },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(request.url);
  const rawType = searchParams.get("type");
  const type = rawType === "stickers" ? "stickers" : "gifs";
  const q = (searchParams.get("q") || "").trim();
  const limitParam = Number(searchParams.get("limit") || 20);
  const limit = Number.isFinite(limitParam)
    ? Math.min(Math.max(Math.round(limitParam), 1), 30)
    : 20;

  const endpoint = q ? "search" : "trending";
  const url = new URL(`https://api.giphy.com/v1/${type}/${endpoint}`);
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("rating", "g");
  if (q) {
    url.searchParams.set("q", q);
    url.searchParams.set("lang", "en");
  }

  try {
    const res = await fetch(url.toString(), {
      next: { revalidate: q ? 60 : 300 },
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: `Giphy API responded with ${res.status}`, data: [] },
        { status: 502 }
      );
    }

    const json = (await res.json()) as { data?: GiphyApiItem[] };
    const items = (json.data || [])
      .map((item) => {
        const previewUrl =
          item.images?.fixed_width_small?.url ||
          item.images?.fixed_width?.url ||
          item.images?.original?.url ||
          "";
        const fullUrl =
          item.images?.fixed_width?.url ||
          item.images?.downsized_medium?.url ||
          item.images?.original?.url ||
          previewUrl;
        const cleanTitle = (item.title || (type === "stickers" ? "Sticker" : "GIF"))
          .replace(/\s*GIF.*$/i, "")
          .replace(/\|/g, "")
          .trim();

        return {
          id: item.id,
          label: cleanTitle || (type === "stickers" ? "Sticker" : "GIF"),
          previewUrl,
          url: fullUrl,
        };
      })
      .filter((item) => Boolean(item.previewUrl && item.url));

    return NextResponse.json({ data: items });
  } catch {
    return NextResponse.json(
      { error: "Failed to reach Giphy API", data: [] },
      { status: 502 }
    );
  }
}
