/**
 * Fancybox 配置模块
 * 提供图片灯箱的选择器和默认选项
 */

import type { FancyboxOptions } from "@fancyapps/ui";
import { zh_CN } from "@fancyapps/ui/dist/fancybox/l10n/zh_CN.js";
import { zh_TW } from "@fancyapps/ui/dist/fancybox/l10n/zh_TW.js";

// Fancybox 配置类型
export type FancyboxConfig = Partial<FancyboxOptions>;

// 默认 Fancybox 配置
const getBaseFancyboxConfig = (): FancyboxConfig => ({
	Carousel: {
		infinite: true,
		Lazyload: { preload: 3 },
		Thumbs: { showOnStart: true },
		Toolbar: {
			display: {
				left: ["counter"],
				middle: [
					"zoomIn",
					"zoomOut",
					"toggle1to1",
					"rotateCCW",
					"rotateCW",
					"flipX",
					"flipY",
					"reset",
				],
				right: ["autoplay", "fullscreen", "thumbs", "close"],
			},
		},
		Zoomable: {
			Panzoom: { maxScale: 3, minScale: 1 },
		},
	},
	dragToClose: true,
	keyboard: {
		Escape: "close",
		Delete: "close",
		Backspace: "close",
		PageUp: "next",
		PageDown: "prev",
		ArrowUp: "next",
		ArrowDown: "prev",
		ArrowRight: "next",
		ArrowLeft: "prev",
	},
});

// The Island theme uses photography-first viewing, not the clipped paper modal.
// Keep Shirone's existing viewer and toolbar unchanged.
export const getDefaultFancyboxConfig = (): FancyboxConfig => {
	const config = getBaseFancyboxConfig();
	if (typeof document === "undefined" || document.documentElement.dataset.siteTheme !== "island-journal") return config;
	const compact = window.matchMedia("(max-width: 600px)").matches;
	const lang = document.documentElement.lang;
	const japanese = {
		CLOSE: "閉じる", NEXT: "次へ", PREV: "前へ",
		ZOOM_IN: "拡大", ZOOM_OUT: "縮小", TOGGLE_1TO1: "実寸表示",
		RESET: "リセット", ROTATE_CW: "右回転",
		TOGGLE_FULLSCREEN: "全画面", TOGGLE_THUMBS: "サムネイル切り替え",
		NO_CAPTION: "説明なし", IMAGE_ERROR: "画像を読み込めません。",
	};
	return {
		...config,
		mainClass: "ij-photo-viewer",
		idle: false,
		placeFocusBack: true,
		...(lang === "zh-CN" ? { l10n: zh_CN } : lang === "zh-TW" ? { l10n: zh_TW } : lang === "ja" ? { l10n: japanese } : {}),
		Carousel: {
			...config.Carousel,
			Lazyload: { preload: 1 },
			Thumbs: { showOnStart: !compact },
			Toolbar: {
				absolute: false,
				display: {
					left: ["counter"],
					middle: compact ? ["zoomIn", "zoomOut", "reset"] : ["zoomIn", "zoomOut", "toggle1to1", "rotateCW", "reset"],
					right: compact ? ["thumbs", "close"] : ["fullscreen", "thumbs", "close"],
				},
			},
		},
	};
};
// Fancybox 选择器
export const FANCYBOX_SELECTORS = {
	// 文章正文图片和封面图（排除画廊内图片，避免被整篇轮播组重复捕获）
	articleImages: ".custom-md img:not(.image-grid img), #post-cover img",

	// 画廊网格内带独立分组 ID 的链接（按 data-fancybox 值分组轮播）
	imageGrids: ".image-grid [data-fancybox]",

	// 带 data-fancybox 属性的其他元素（排除画廊链接，防止双绑）
	singleFancybox: "[data-fancybox]:not(.image-grid [data-fancybox])",
} as const;
