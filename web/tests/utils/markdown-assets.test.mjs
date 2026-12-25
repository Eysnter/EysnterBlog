import assert from "node:assert/strict";
import { test } from "node:test";

import { getMarkdownStylesheetAssets } from "../../src/utils/markdown-assets.ts";
import { createMarkdownSyntaxSnapshot } from "../../src/utils/markdown-syntaxes.mjs";

test("resolves only manifest-declared Markdown stylesheet packs", async () => {
	assert.deepEqual(
		await getMarkdownStylesheetAssets(createMarkdownSyntaxSnapshot()),
		[],
	);

	const assets = await getMarkdownStylesheetAssets(
		createMarkdownSyntaxSnapshot([
			"acfun",
			"audio-reader",
			"artplayer",
			"bilibili",
			"file-tree",
			"image-grid",
			"youtube",
		]),
	);

	assert.deepEqual(
		assets.map(({ pack }) => pack),
		["audio-reader", "image-grids", "trees", "video-embeds"],
	);
	assert.match(assets[0].css, /\.m3-audio-reader/);
	assert.match(assets[1].css, /\.image-grid/);
	assert.match(assets[2].css, /\.m3-file-tree/);
	for (const provider of ["acfun", "artplayer", "bilibili", "youtube"]) {
		assert.match(assets[3].css, new RegExp("\\." + "m3-" + provider));
		const only = await getMarkdownStylesheetAssets(createMarkdownSyntaxSnapshot([provider]));
		assert.deepEqual(only, [assets[3]]);
	}
	assert.match(assets[3].css, /aspect-ratio: 16 \/ 9/);
	assert.match(assets[3].css, /border-radius: 0.75rem/);
	assert.match(assets[3].css, /margin: 1.25rem auto/);
	assert.doesNotMatch(assets[3].css, /@import|url\(/i);
});
