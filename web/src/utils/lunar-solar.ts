export interface CalendarMilestoneInput {
	month: number;
	day: number;
	label: string;
	emoji?: string;
}

export interface DayObservance {
	lunarText: string;
	solarTerm?: string;
	festival?: string;
	milestone?: { label: string; emoji: string };
	badge?: string;
	kind?: "milestone" | "festival" | "solar" | "lunar";
}

// 24 节气基准常数（适用于 2000–2099 年，误差 < 1 天）
const SOLAR_TERMS: Array<{ name: string; month: number; c21: number }> = [
	{ name: "小寒", month: 1, c21: 5.4055 },
	{ name: "大寒", month: 1, c21: 20.12 },
	{ name: "立春", month: 2, c21: 3.87 },
	{ name: "雨水", month: 2, c21: 18.73 },
	{ name: "惊蛰", month: 3, c21: 5.63 },
	{ name: "春分", month: 3, c21: 20.646 },
	{ name: "清明", month: 4, c21: 4.81 },
	{ name: "谷雨", month: 4, c21: 20.1 },
	{ name: "立夏", month: 5, c21: 5.52 },
	{ name: "小满", month: 5, c21: 21.04 },
	{ name: "芒种", month: 6, c21: 5.678 },
	{ name: "夏至", month: 6, c21: 21.37 },
	{ name: "小暑", month: 7, c21: 7.108 },
	{ name: "大暑", month: 7, c21: 22.83 },
	{ name: "立秋", month: 8, c21: 7.5 },
	{ name: "处暑", month: 8, c21: 23.13 },
	{ name: "白露", month: 9, c21: 7.646 },
	{ name: "秋分", month: 9, c21: 23.042 },
	{ name: "寒露", month: 10, c21: 8.318 },
	{ name: "霜降", month: 10, c21: 23.438 },
	{ name: "立冬", month: 11, c21: 7.438 },
	{ name: "小雪", month: 11, c21: 22.36 },
	{ name: "大雪", month: 12, c21: 7.18 },
	{ name: "冬至", month: 12, c21: 21.94 },
];

const GREGORIAN_FESTIVALS: Record<string, string> = {
	"1-1": "元旦",
	"2-14": "情人节",
	"3-8": "妇女节",
	"4-1": "愚人节",
	"5-1": "劳动节",
	"5-4": "青年节",
	"6-1": "儿童节",
	"9-10": "教师节",
	"10-1": "国庆节",
	"10-24": "程序员节",
	"10-31": "万圣夜",
	"12-24": "平安夜",
	"12-25": "圣诞节",
};

const LUNAR_FESTIVALS: Record<string, string> = {
	"1-1": "春节",
	"1-15": "元宵节",
	"5-5": "端午节",
	"7-7": "七夕节",
	"8-15": "中秋节",
	"9-9": "重阳节",
	"12-8": "腊八节",
};

const LUNAR_DAY_NAMES = [
	"", "初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
	"十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
	"廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十",
];

const LUNAR_MONTH_NAMES = [
	"", "正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "冬月", "腊月",
];

export function getSolarTerm(year: number, month: number, day: number): string | undefined {
	const y = year % 100;
	for (const term of SOLAR_TERMS) {
		if (term.month !== month) continue;
		const leapCount = Math.floor((y - (month <= 2 ? 1 : 0)) / 4);
		const computedDay = Math.floor(y * 0.2422 + term.c21) - leapCount;
		if (computedDay === day) return term.name;
	}
	return undefined;
}

let chineseFormatter: Intl.DateTimeFormat | null = null;
function getChineseParts(date: Date): { monthNum: number; dayNum: number; monthText: string; dayText: string } | null {
	try {
		if (!chineseFormatter) {
			chineseFormatter = new Intl.DateTimeFormat("zh-CN-u-ca-chinese", {
				month: "numeric",
				day: "numeric",
			});
		}
		const parts = chineseFormatter.formatToParts(date);
		const mRaw = parts.find((p) => p.type === "month")?.value || "";
		const dRaw = parts.find((p) => p.type === "day")?.value || "";
		const monthNum = parseInt(mRaw.replace(/[^\d]/g, ""), 10);
		const dayNum = parseInt(dRaw.replace(/[^\d]/g, ""), 10);
		if (!Number.isFinite(monthNum) || !Number.isFinite(dayNum)) return null;
		const isLeap = mRaw.includes("闰") || mRaw.includes("bis");
		const monthText = (isLeap ? "闰" : "") + (LUNAR_MONTH_NAMES[monthNum] || `${monthNum}月`);
		const dayText = LUNAR_DAY_NAMES[dayNum] || `${dayNum}`;
		return { monthNum, dayNum, monthText, dayText };
	} catch {
		return null;
	}
}

export function getDayObservance(
	year: number,
	month: number,
	day: number,
	milestones: readonly CalendarMilestoneInput[] = [],
): DayObservance {
	const date = new Date(year, month - 1, day, 12);
	const lunar = getChineseParts(date);
	const lunarText = lunar ? (lunar.dayNum === 1 ? lunar.monthText : lunar.dayText) : "";
	const solarTerm = getSolarTerm(year, month, day);
	const lunarFest = lunar ? LUNAR_FESTIVALS[`${lunar.monthNum}-${lunar.dayNum}`] : undefined;
	const gregFest = GREGORIAN_FESTIVALS[`${month}-${day}`];
	const festival = lunarFest || gregFest;
	const hitMilestone = milestones.find((m) => m.month === month && m.day === day);
	const milestone = hitMilestone
		? { label: hitMilestone.label, emoji: hitMilestone.emoji || "🎂" }
		: undefined;

	if (milestone) {
		return { lunarText, solarTerm, festival, milestone, badge: milestone.emoji, kind: "milestone" };
	}
	if (festival) {
		return { lunarText, solarTerm, festival, badge: festival.slice(0, 2), kind: "festival" };
	}
	if (solarTerm) {
		return { lunarText, solarTerm, badge: solarTerm, kind: "solar" };
	}
	return { lunarText, badge: lunarText, kind: "lunar" };
}

export function getCurrentSolarTermContext(date = new Date()): { current: string; hint: string } {
	const y = date.getFullYear();
	const m = date.getMonth() + 1;
	const d = date.getDate();
	const todayTerm = getSolarTerm(y, m, d);
	if (todayTerm) {
		return { current: todayTerm, hint: `今日${todayTerm}，愿你顺时而安` };
	}
	const monthTerms = SOLAR_TERMS.filter((t) => t.month === m);
	const term = d < 15 ? monthTerms[0] : monthTerms[1] || monthTerms[0];
	return {
		current: term ? term.name : "流年",
		hint: term ? `时值${term.name}时节` : "时光静好",
	};
}
