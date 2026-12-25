import { statSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { ResolvedMusicOptions } from "../../config/musicConfig.ts";

const prefix = "/assets/music/local-default/";
const moduleDir = dirname(fileURLToPath(import.meta.url));
// Astro emits server chunks beside the client directory. In dev, serve the source public directory.
const assetRoot = basename(moduleDir) === "server"
	? resolve(moduleDir, "../client")
	: basename(dirname(moduleDir)) === "server"
		? resolve(moduleDir, "../../client")
		: resolve(moduleDir, "../../../public");

function exists(source: string, root: string): boolean {
	if (!source.startsWith(prefix)) return true;
	if (!/^[a-z0-9-]+\.(mp3|jpg|png)$/.test(source.slice(prefix.length))) return false;
	try { return statSync(resolve(root, `.${source}`)).isFile(); }
	catch { return false; }
}

/** Missing local-only media is never sent to the browser; uploaded public library tracks stay usable. */
export function availableMusicOptions(options: ResolvedMusicOptions | null, root = assetRoot): ResolvedMusicOptions | null {
	if (!options) return null;
	const playlist = options.playlist.filter(track => exists(track.source, root)).map(track => (
		track.cover && !exists(track.cover, root) ? { ...track, cover: undefined } : track
	));
	const hasRemotePlaylist = (options.provider === "mixed" || options.provider === "meting") && Boolean(options.meting?.id);
	if (!playlist.length && !hasRemotePlaylist) return null;
	return { ...options, playlist };
}