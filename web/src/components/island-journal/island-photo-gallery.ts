import type { CarouselSlide } from "@fancyapps/ui";

interface IslandPhoto {
	src: string;
	caption?: string;
	thumbnail?: string;
}
// Fancybox interprets slide captions as HTML; photo metadata is plain text.
const captionEntities: Record<string, string> = {
	"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
};
const escapeCaption = (value = "") => value.replace(/[&<>"']/g, (char) => captionEntities[char] || char);

export async function openIslandPhotoGallery(
	photos: IslandPhoto[],
	index: number,
	trigger: HTMLElement,
) {
	if (!photos[index]?.src) return;
	try {
		const { openFancyboxGallery } = await import("@utils/fancybox-handler");
		if (!trigger.isConnected) return;
		const slides: Partial<CarouselSlide>[] = photos.map((photo) => ({
			src: photo.src,
			caption: escapeCaption(photo.caption),
			thumbSrc: photo.thumbnail || photo.src,
			type: "image",
		}));
		await openFancyboxGallery(slides, index, trigger);
	} catch (error) {
		console.warn("Island gallery enhancement unavailable", error);
		if (trigger.isConnected) {
			const original = new URL(photos[index].src, window.location.href);
			if (original.protocol === "https:" || original.protocol === "http:") window.location.assign(original.href);
		}
	}
}