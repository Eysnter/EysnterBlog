/** Article handoff: start at the real destination, never scroll up through the previous list.
 * Floating mode reveals the content below the banner; history and hash visits are handled by Swup.
 */
let dispose: (() => void) | undefined;
export function cancelArticleEntrance() { dispose?.(); }

export function playArticleEntrance(main: HTMLElement) {
	cancelArticleEntrance();
	const media = matchMedia("(min-width: 768px) and (prefers-reduced-motion: no-preference)");
	const grid = document.getElementById("main-grid");
	if (main.dataset.articleEntrance !== "float" || !media.matches || !grid ||
		document.documentElement.classList.contains("motion-reduced") || document.hidden) return;

	const delay = 140, duration = 1050;
	// Measure in document coordinates, without counting the grid's animated translation.
	const docTop = (el: HTMLElement) => {
		let y = 0, node: HTMLElement | null = el;
		while (node) { y += node.offsetTop; node = node.offsetParent as HTMLElement | null; }
		return y;
	};
	const target = () => {
		const profile = Array.from(document.querySelectorAll<HTMLElement>("#main-grid .m3-profile"))
			.find(el => el.getClientRects().length > 0);
		const banner = document.getElementById("banner-wrapper");
		const title = main.querySelector<HTMLElement>('[data-pagefind-weight="10"], h1, .post-card');
		const boundary = profile ? docTop(profile) + profile.offsetHeight
			: ((banner && banner.offsetHeight) ? docTop(banner) + banner.offsetHeight + 320 : 0);
		const wanted = profile ? boundary - innerHeight : (boundary ? Math.max(160, boundary - innerHeight) : 0);
		// Never pass the article title or the real document's scroll range.
		return Math.max(0, Math.min(wanted, title ? docTop(title) - 80 : wanted, document.documentElement.scrollHeight - innerHeight));
	};

	const controller = new AbortController();
	const { signal } = controller;
	let frame = 0, finalY: number | undefined;
	const start = performance.now();
	const animation = grid.animate([{transform:"translate3d(0,112px,0)"}, {transform:"translate3d(0,0,0)"}],
		{delay, duration, easing:"cubic-bezier(0.37,0,0.63,1)", fill:"backwards"});
	const stop = () => {
		cancelAnimationFrame(frame); animation.cancel(); controller.abort();
		if (dispose === stop) dispose = undefined;
	};
	dispose = stop;
	for (const name of ["wheel","touchstart","pointerdown","resize","pagehide"] as const)
		window.addEventListener(name, stop, {passive:true,signal});
	window.addEventListener("keydown", (event) => {
		if (["ArrowUp","ArrowDown","PageUp","PageDown","Home","End"," ","Tab"].includes(event.key)) stop();
	}, {signal});
	document.addEventListener("visibilitychange", () => { if(document.hidden) stop(); }, {signal});
	media.addEventListener("change", stop, {signal});

	const tick = (now: number) => {
		if (!main.isConnected) { stop(); return; }
		if (now >= start + delay) {
			if (finalY === undefined) {
				if (window.scrollY > 2) { stop(); return; }
				finalY = target();
			}
			const t = Math.min(1, (now - start - delay) / duration);
			if (finalY > 0) window.scrollTo({top: finalY * (1 - Math.cos(Math.PI * t)) / 2, behavior:"instant"});
			if (t >= 1) { stop(); return; }
		}
		frame = requestAnimationFrame(tick);
	};
	frame = requestAnimationFrame(tick);
}
