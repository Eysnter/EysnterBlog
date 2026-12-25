import type { ProfileConfig } from "@/types/config";
import { withUserConfig } from "../utils/config-overlay.ts";

/**
 * 博主资料：头像 / 名称 / 简介 / 社交链接（侧栏 Profile 卡片、页脚、RSS 作者等消费）。
 * 类型见 src/types/config.ts。
 */
export const profileConfig: ProfileConfig = withUserConfig("profile", {
	avatar: "/images/default-profile.png", // Relative to the /src directory. Relative to the /public directory if it starts with '/'
	name: "Eysnter Blog",
	bio: "The rain remembers what the sky forgot to say.",
	links: [
		{
			name: "Bilibili",
			icon: "fa7-brands:bilibili",
			url: "https://space.bilibili.com",
		},
		{
			name: "Pixiv",
			icon: "fa7-brands:pixiv",
			url: "https://www.pixiv.net",
		},
		{
			name: "GitHub",
			icon: "fa7-brands:github",
			url: "https://github.com/Eysnter",
		},
		{
			name: "Twitter",
			icon: "fa7-brands:twitter",
			url: "https://x.com",
		},
	],
});
