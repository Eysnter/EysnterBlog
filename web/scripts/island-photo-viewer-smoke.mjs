import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const front = process.env.ISLAND_PHOTO_FRONT || "http://127.0.0.1:13471";
const output = process.env.ISLAND_PHOTO_SCREENSHOTS || ".local/island-photo-viewer-smoke";
const fixture = '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="640"><rect width="960" height="640" fill="#b4e5d4"/><circle cx="480" cy="320" r="200" fill="#b29372"/></svg>';
const browser = await chromium.launch({ channel: "chrome", headless: true });

async function newPage(width) {
	const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: "reduce", extraHTTPHeaders: { DNT: "1" } });
	const errors = [];
	page.on("pageerror", (err) => errors.push(err.message));
	await page.route("**/*", (route) => {
		const q = route.request(), url = new URL(q.url());
		// Do not fetch external gallery images, tracking or media during regression tests.
		if (q.resourceType() === "image" && url.origin !== front) return route.fulfill({ contentType: "image/svg+xml", body: fixture });
		return url.origin === front && q.method() === "GET" && q.resourceType() !== "media" && !/\.(?:mp3|wav|ogg|flac|m4a|mp4|webm)$/i.test(url.pathname) ? route.continue() : route.abort();
	});
	return { page, errors };
}

async function waitForLoaded(page) {
	await page.locator(".ij-photo-viewer.is-ready").waitFor();
	await page.waitForFunction(() => Array.from(document.querySelectorAll(".ij-photo-viewer .is-selected img")).some((img) => img.naturalWidth > 0));
}
async function photoCounter(page) {
	return Number(await page.locator(".ij-photo-viewer [data-fancybox-page]").innerText());
}
async function openAndCheckGallery(page, target, width, file) {
	await target.click();
	await waitForLoaded(page);
	const overlay = page.locator(".ij-photo-viewer");
	assert.equal(await overlay.count(), 1);
	const total = Number(await overlay.locator("[data-fancybox-pages]").innerText());
	assert.ok(total >= 1);
	const initial = await photoCounter(page);

	// Zoom uses the original image in the current slide; reset must remain available.
	await overlay.locator("[data-panzoom-action=zoomIn]").click();
	await page.waitForTimeout(250);
	assert.equal(await overlay.locator("[data-panzoom-action=zoomOut]").getAttribute("aria-disabled"), null);
	await overlay.locator("[data-panzoom-action=reset]").click();
	await page.waitForTimeout(250);
	if(total > 1) {
		await page.keyboard.press("ArrowRight");
		await page.waitForFunction((initial) => Number(document.querySelector("[data-fancybox-page]")?.textContent) !== initial, initial);
		const next = await photoCounter(page);
		assert.equal(next, initial === total ? 1 : initial + 1);
		await overlay.locator(".f-button.is-prev").click();
		await page.waitForFunction((initial) => Number(document.querySelector("[data-fancybox-page]")?.textContent) === initial, initial);
	}
	const boxes = await overlay.locator(".f-carousel__toolbar button").evaluateAll((items) => items.filter((n) => n.getBoundingClientRect().width > 0).map((n) => n.getBoundingClientRect().toJSON()));
	assert.ok(boxes.length >= 4);
	for(const box of boxes) assert.ok(box.x >= 0 && box.right <= width + 1, "viewer toolbar outside viewport");
	for(let i=0; i<boxes.length;i++) for(let j=i+1;j<boxes.length;j++) {
		const a=boxes[i],b=boxes[j];
		assert.ok(Math.min(a.right,b.right)-Math.max(a.left,b.left)<1 || Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)<1, "viewer toolbar overlaps");
	}
	await page.screenshot({ path: output + "/" + file + ".png", animations: "disabled" });
	await page.keyboard.press("Escape");
	await overlay.waitFor({ state: "detached" });
	assert.ok(await target.evaluate((el) => el === document.activeElement), "focus was not restored");
}

try {
	for (const width of [1440, 390]) {
		const {page, errors} = await newPage(width);
		await page.goto(front + "/moments/?siteTheme=island-journal", { waitUntil: "domcontentloaded" });
		const tiles = page.locator("button.ij-polaroid");
		await tiles.first().waitFor();
		await page.waitForTimeout(700);
		await openAndCheckGallery(page, tiles.first(), width, "moment-"+width);
		console.log("PASS moments", width);
		await page.goto(front + "/albums/?siteTheme=island-journal", { waitUntil: "domcontentloaded" });
		const link = page.locator('a[href^="/albums/"]:not([href="/albums/"])').first();
		if(await link.count()) {
			await link.click();
			const photos = page.locator("button.ij-polaroid");
			await photos.first().waitFor();await page.waitForTimeout(700);
			await openAndCheckGallery(page, photos.first(), width, "album-"+width);
			console.log("PASS albums", width);
		} else console.log("SKIP album (no public album fixture)");
		assert.equal(errors.length, 0, errors.join("\n"));
		await page.close();
	}
	// Confirm the other theme never receives Island-specific Fancybox styling.
	const {page,errors}=await newPage(1440);
	await page.goto(front + "/moments/?siteTheme=shirone",{waitUntil:"domcontentloaded"});
	assert.equal(await page.locator(".ij-photo-viewer").count(),0);
	assert.equal(errors.length,0,errors.join("\n"));
	await page.close();
	console.log("PASS original-photo gallery navigation, zoom, focus restoration, desktop/mobile controls and theme isolation");
} finally { await browser.close(); }
