import type { APIRoute } from "astro";
import { readProfile } from "@utils/preview";
import { mergeAppearance } from "@utils/appearance";
export const prerender = false;
export const GET: APIRoute = async () => {
  const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
  try {
    const profile = await readProfile();
    const { cursorPreset, cursorSize, cursorCustomUrl } = mergeAppearance(profile.appearance_settings).extras;
    return new Response(JSON.stringify({ preset: cursorPreset, size: cursorSize, customUrl: cursorCustomUrl }), { headers });
  } catch {
    return new Response(JSON.stringify({ error: "Cursor settings unavailable" }), { status: 503, headers });
  }
};

