// 本地缓存的 62 个技能品牌 SVG（位于 web/public/skill-icons/*.svg），0ms 本地直出，彻底消除远程 CDN 加载慢的问题
const LOCAL_SVGS = new Set([
	"aftereffects", "angular", "apachetomcat", "astro", "aws", "c", "claudecode", "clion",
	"codex", "coreldraw", "cplusplus", "cypress", "datagrip", "django", "docker", "elasticsearch",
	"express", "figma", "firebase", "git", "go", "goland", "graphql", "intellijidea", "java",
	"javascript", "jest", "kotlin", "kubernetes", "linux", "mongodb", "mysql", "nextdotjs",
	"nginx", "nodedotjs", "nuxtjs", "opencode", "photoshop", "php", "postgresql", "postman",
	"premierepro", "pycharm", "python", "react", "redis", "rider", "ruby", "rust", "sharp",
	"springboot", "sqlite", "swift", "tailwindcss", "trae", "typescript", "vite", "vscode",
	"vuedotjs", "webpack", "webstorm", "zed",
]);

type BrandMeta = { slug: string; color: string };

const BRAND_MAP: Record<string, BrandMeta> = {
	"node.js": { slug: "nodedotjs", color: "#5FA04E" },
	nodejs: { slug: "nodedotjs", color: "#5FA04E" },
	java: { slug: "java", color: "#ED8B00" },
	python: { slug: "python", color: "#3776AB" },
	"c#": { slug: "sharp", color: "#512BD4" },
	"c++": { slug: "cplusplus", color: "#00599C" },
	c: { slug: "c", color: "#64748B" },
	go: { slug: "go", color: "#00ADD8" },
	rust: { slug: "rust", color: "#18181B" },
	kotlin: { slug: "kotlin", color: "#7F52FF" },
	swift: { slug: "swift", color: "#F05138" },
	ruby: { slug: "ruby", color: "#CC342D" },
	php: { slug: "php", color: "#777BB4" },
	"express.js": { slug: "express", color: "#18181B" },
	"spring boot": { slug: "springboot", color: "#6DB33F" },
	django: { slug: "django", color: "#092E20" },
	nginx: { slug: "nginx", color: "#009639" },
	"apache tomcat": { slug: "apachetomcat", color: "#D97706" },
	graphql: { slug: "graphql", color: "#E10098" },
	react: { slug: "react", color: "#149ECA" },
	"vue.js": { slug: "vuedotjs", color: "#42B883" },
	vue: { slug: "vuedotjs", color: "#42B883" },
	javascript: { slug: "javascript", color: "#EAB308" },
	typescript: { slug: "typescript", color: "#3178C6" },
	angular: { slug: "angular", color: "#DD0031" },
	"next.js": { slug: "nextdotjs", color: "#18181B" },
	"nuxt.js": { slug: "nuxtjs", color: "#00DC82" },
	astro: { slug: "astro", color: "#FF5D01" },
	"tailwind css": { slug: "tailwindcss", color: "#06B6D4" },
	mysql: { slug: "mysql", color: "#4479A1" },
	redis: { slug: "redis", color: "#DC382D" },
	postgresql: { slug: "postgresql", color: "#4169E1" },
	mongodb: { slug: "mongodb", color: "#47A248" },
	sqlite: { slug: "sqlite", color: "#003B57" },
	firebase: { slug: "firebase", color: "#FFCA28" },
	elasticsearch: { slug: "elasticsearch", color: "#005571" },
	datagrip: { slug: "datagrip", color: "#22D3EE" },
	git: { slug: "git", color: "#F05032" },
	docker: { slug: "docker", color: "#2496ED" },
	webpack: { slug: "webpack", color: "#4F46E5" },
	vite: { slug: "vite", color: "#646CFF" },
	"vs code": { slug: "vscode", color: "#007ACC" },
	webstorm: { slug: "webstorm", color: "#00CDD7" },
	"intellij idea": { slug: "intellijidea", color: "#FE315D" },
	pycharm: { slug: "pycharm", color: "#21D789" },
	rider: { slug: "rider", color: "#C90F5E" },
	goland: { slug: "goland", color: "#00ADD8" },
	kubernetes: { slug: "kubernetes", color: "#326CE5" },
	aws: { slug: "aws", color: "#FF9900" },
	linux: { slug: "linux", color: "#EAB308" },
	postman: { slug: "postman", color: "#FF6C37" },
	jest: { slug: "jest", color: "#C21325" },
	cypress: { slug: "cypress", color: "#17202C" },
	codex: { slug: "codex", color: "#18181B" },
	"claude code": { slug: "claudecode", color: "#D97757" },
	trae: { slug: "trae", color: "#10B981" },
	zed: { slug: "zed", color: "#084CCF" },
	opencode: { slug: "opencode", color: "#6366F1" },
	clion: { slug: "clion", color: "#22D3EE" },
	figma: { slug: "figma", color: "#F24E1E" },
	photoshop: { slug: "photoshop", color: "#31A8FF" },
	"after effects": { slug: "aftereffects", color: "#9999FF" },
	"premiere pro": { slug: "premierepro", color: "#9999FF" },
	coreldraw: { slug: "coreldraw", color: "#4C9A2A" },
};

export function resolveLocalSkillBrand(name: string, fallbackColor: string) {
	const key = name.trim().toLowerCase();
	const cfg = BRAND_MAP[key];
	const guessedSlug = cfg?.slug || key.replace(/\+/g, "plus").replace(/#/g, "sharp").replace(/[^a-z0-9]/g, "");
	const hasLocal = LOCAL_SVGS.has(guessedSlug);
	const monogram =
		name
			.split(/[\s.\-_/]+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((part) => part[0])
			.join("")
			.toUpperCase() || name.slice(0, 2).toUpperCase();

	return {
		color: cfg?.color || fallbackColor,
		src: hasLocal ? `/skill-icons/${guessedSlug}.svg` : "",
		monogram,
	};
}
