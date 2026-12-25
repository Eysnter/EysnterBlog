import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Chart, NoData, Tag, type ChartProps, type ChartTooltipContext } from "animal-island-ui";
import type { ChartTooltipMode } from "@utils/page-widgets";
import { IslandIcon } from "./IslandIcon";
import type { IslandRankRow } from "./types";

const IslandChartModeContext = createContext<ChartTooltipMode>("docked");
export const IslandChartModeProvider = IslandChartModeContext.Provider;

export const ISLAND_PALETTE = [
	"#19c8b9",
	"#f59e0b",
	"#f472b6",
	"#60a5fa",
	"#5ec489",
	"#a78bfa",
	"#e59266",
	"#38bdf8",
] as const;

export const ISLAND_WARM_PALETTE = [
	"#f59e0b",
	"#e59266",
	"#f472b6",
	"#19c8b9",
	"#8ac68a",
	"#889df0",
] as const;

export const ISLAND_COOL_PALETTE = [
	"#19c8b9",
	"#60a5fa",
	"#a78bfa",
	"#5ec489",
	"#f59e0b",
	"#f472b6",
] as const;

export function formatCompactNum(n: number): string {
	if (!Number.isFinite(n)) return "0";
	if (Math.abs(n) >= 10000) return `${(n / 10000).toFixed(1)}w`;
	return Math.round(n).toLocaleString("zh-CN");
}

export const IslandQuietEmpty: React.FC<{
	title: string;
	hint?: string;
	sticker?: string;
}> = ({
	title,
	hint = "凑满 3 位访客后自动点亮，也可在后台开启「本地示例数据」预览",
	sticker = "/images/island-stickers/coffee-welcome.webp",
}) => (
	<div className="ij-quiet-empty">
		<img src={sticker} alt="" loading="lazy" decoding="async" aria-hidden="true" />
		<div>
			<strong>{title}</strong>
			<span>{hint}</span>
		</div>
	</div>
);

export const DeltaBadge: React.FC<{
	current: number;
	previous?: number;
	label?: string;
}> = ({ current, previous, label }) => {
	if (previous === undefined || previous === null) return null;
	if (previous === 0 && current === 0) {
		return <span className="ij-delta ij-delta--flat">{label ? `${label} 持平` : "持平"}</span>;
	}
	if (previous === 0) {
		return <span className="ij-delta ij-delta--up">↑ 新增 {formatCompactNum(current)}</span>;
	}
	const diff = ((current - previous) / previous) * 100;
	const abs = Math.abs(diff);
	if (abs < 0.5) {
		return <span className="ij-delta ij-delta--flat">{label ? `${label} 持平` : "持平"}</span>;
	}
	const isUp = diff > 0;
	return (
		<span className={`ij-delta ${isUp ? "ij-delta--up" : "ij-delta--down"}`}>
			{isUp ? "↑" : "↓"} {abs.toFixed(abs >= 10 ? 0 : 1)}%{label ? ` ${label}` : ""}
		</span>
	);
};

const TooltipBridge: React.FC<{
	ctx: ChartTooltipContext;
	onSync: (next: ChartTooltipContext | null) => void;
}> = ({ ctx, onSync }) => {
	const key = `${ctx.name}|${ctx.locked ? 1 : 0}|${ctx.items.map((i) => `${i.seriesName}:${i.formattedValue}:${i.percentage ?? ""}`).join(",")}`;
	useEffect(() => {
		onSync(ctx);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [key, onSync]);
	useEffect(() => () => onSync(null), [onSync]);
	return null;
};

export const IslandChartBox: React.FC<
	ChartProps & {
		compact?: boolean;
		isPreview?: boolean;
		tooltipMode?: ChartTooltipMode;
	}
> = ({ compact = false, isPreview = false, tooltipMode, colors = ISLAND_PALETTE, height, className, type = "column", ...rest }) => {
	const ctxMode = useContext(IslandChartModeContext);
	const activeMode: ChartTooltipMode = tooltipMode || ctxMode || "docked";

	const [activeCtx, setActiveCtx] = useState<ChartTooltipContext | null>(null);
	const [pointerQuad, setPointerQuad] = useState<{ x: "left" | "right"; y: "top" | "bottom" }>({
		x: "left",
		y: "top",
	});

	const handleSync = useCallback((next: ChartTooltipContext | null) => {
		setActiveCtx(next);
	}, []);

	const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
		const rect = e.currentTarget.getBoundingClientRect();
		if (rect.width <= 0 || rect.height <= 0) return;
		const rx = (e.clientX - rect.left) / rect.width;
		const ry = (e.clientY - rect.top) / rect.height;
		const nextX: "left" | "right" = rx < 0.5 ? "left" : "right";
		const nextY: "top" | "bottom" = ry < 0.5 ? "top" : "bottom";
		setPointerQuad((prev) => (prev.x === nextX && prev.y === nextY ? prev : { x: nextX, y: nextY }));
	}, []);

	const useCustomCompactTip = compact && !isPreview && rest.tooltip !== false;
	const resolvedHeight = Math.max(180, height ?? (compact ? 184 : 260));

	const resolvedTooltip = useMemo(() => {
		if (isPreview) return false;
		if (useCustomCompactTip) {
			return {
				trigger: "axis" as const,
				crosshair: true,
				showPercentage: true,
				render: (ctx: ChartTooltipContext) => <TooltipBridge ctx={ctx} onSync={handleSync} />,
			};
		}
		return rest.tooltip ?? true;
	}, [isPreview, useCustomCompactTip, handleSync, rest.tooltip]);

	const primaryItem = activeCtx?.items?.[0];
	const extraItems = activeCtx?.items?.slice(1, 3) ?? [];

	// Mode 2 (floating): opposite quadrant from mouse so it NEVER touches the cursor!
	const floatPosStyle: React.CSSProperties =
		pointerQuad.x === "left"
			? pointerQuad.y === "top"
				? { right: 6, bottom: 6 }
				: { right: 6, top: 6 }
			: pointerQuad.y === "top"
				? { left: 6, bottom: 6 }
				: { left: 6, top: 6 };

	// Mode 4 (smart): opposite top corner from mouse
	const smartPosStyle: React.CSSProperties =
		pointerQuad.x === "left" ? { right: 6, top: 6 } : { left: 6, top: 6 };

	return (
		<div
			className={`ij-chart-shell ${compact ? "is-compact" : ""} ${useCustomCompactTip ? "is-docked-tip" : ""} ${className || ""}`.trim()}
			data-chart-tooltip-mode={compact ? activeMode : "native"}
			onPointerMove={useCustomCompactTip && (activeMode === "floating" || activeMode === "smart") ? handlePointerMove : undefined}
		>
			<div className="ij-chart-stage">
				<Chart
					{...rest}
					type={type}
					colors={colors}
					height={resolvedHeight}
					animated={!isPreview}
					entryDuration={isPreview ? 0 : 700}
					tooltip={resolvedTooltip}
				/>

				{/* Mode 2: Original-style Floating Card, strictly avoiding mouse quadrant */}
				{useCustomCompactTip && activeMode === "floating" && activeCtx && primaryItem && (
					<div className={`ij-chart-float ${activeCtx.locked ? "is-locked" : ""}`} style={floatPosStyle} aria-live="polite">
						<div className="ij-chart-float__head">
							<strong>{activeCtx.name}</strong>
							{activeCtx.locked && <span className="ij-chart-readout__lock">已锁定</span>}
						</div>
						<div className="ij-chart-float__rows">
							{activeCtx.items.slice(0, 3).map((it) => (
								<div key={it.seriesName + it.dataIndex} className="ij-chart-float__row">
									<span className="ij-chart-float__lbl">
										<i className="ij-chart-readout__dot" style={{ background: it.color }} aria-hidden="true" />
										<span>{it.seriesName}</span>
									</span>
									<span className="ij-chart-float__val">
										<strong>{it.formattedValue}</strong>
										{it.percentage !== undefined && <small>{Math.round(it.percentage)}%</small>}
									</span>
								</div>
							))}
						</div>
					</div>
				)}

				{/* Mode 3: Top-right Mini Corner Pill on hover */}
				{useCustomCompactTip && activeMode === "corner" && activeCtx && primaryItem && (
					<div className="ij-chart-corner-pill" aria-live="polite">
						<i className="ij-chart-readout__dot" style={{ background: primaryItem.color }} aria-hidden="true" />
						<span>{activeCtx.name}</span>
						<strong>{primaryItem.formattedValue}</strong>
					</div>
				)}

				{/* Mode 4: Smart Opposite-Corner Slim Pill */}
				{useCustomCompactTip && activeMode === "smart" && activeCtx && primaryItem && (
					<div className={`ij-chart-smart-pill ${activeCtx.locked ? "is-locked" : ""}`} style={smartPosStyle} aria-live="polite">
						<i className="ij-chart-readout__dot" style={{ background: primaryItem.color }} aria-hidden="true" />
						<strong>{activeCtx.name}</strong>
						<span>{primaryItem.formattedValue}</span>
						{primaryItem.percentage !== undefined && <small>{Math.round(primaryItem.percentage)}%</small>}
					</div>
				)}
			</div>

			{/* Mode 1: Docked Readout Bar below chart */}
			{useCustomCompactTip && activeMode === "docked" && (
				<div className={`ij-chart-readout ${activeCtx ? "is-active" : ""} ${activeCtx?.locked ? "is-locked" : ""}`} aria-live="polite">
					{activeCtx && primaryItem ? (
						<>
							<span className="ij-chart-readout__left">
								<i className="ij-chart-readout__dot" style={{ background: primaryItem.color }} aria-hidden="true" />
								<strong className="ij-chart-readout__name">{activeCtx.name}</strong>
								{activeCtx.locked && <span className="ij-chart-readout__lock">已锁定</span>}
							</span>
							<span className="ij-chart-readout__vals">
								<strong>{primaryItem.formattedValue}</strong>
								{primaryItem.percentage !== undefined && <small>{Math.round(primaryItem.percentage)}%</small>}
								{extraItems.slice(0, 1).map((ex) => (
									<span key={ex.seriesName} className="ij-chart-readout__extra">
										<i className="ij-chart-readout__dot" style={{ background: ex.color }} aria-hidden="true" />
										<b>{ex.formattedValue}</b>
									</span>
								))}
							</span>
						</>
					) : (
						<span className="ij-chart-readout__idle">悬停图形查看明细 · 点击可锁定</span>
					)}
				</div>
			)}

			{/* Mode 3: Expanded Locked Drawer below chart ONLY when clicked */}
			{useCustomCompactTip && activeMode === "corner" && activeCtx?.locked && primaryItem && (
				<div className="ij-chart-corner-drawer" aria-live="polite">
					<div className="ij-chart-corner-drawer__head">
						<strong>已锁定：{activeCtx.name}</strong>
						<span>再点一次或按 Esc 解锁</span>
					</div>
					<div className="ij-chart-float__rows">
						{activeCtx.items.slice(0, 3).map((it) => (
							<div key={it.seriesName + it.dataIndex} className="ij-chart-float__row">
								<span className="ij-chart-float__lbl">
									<i className="ij-chart-readout__dot" style={{ background: it.color }} aria-hidden="true" />
									<span>{it.seriesName}</span>
								</span>
								<span className="ij-chart-float__val">
									<strong>{it.formattedValue}</strong>
									{it.percentage !== undefined && <small>{Math.round(it.percentage)}%</small>}
								</span>
							</div>
						))}
					</div>
				</div>
			)}
		</div>
	);
};

export const IslandColorLegend: React.FC<{
	rows: IslandRankRow[];
	palette?: readonly string[];
	limit?: number;
	showCount?: boolean;
}> = ({ rows, palette = ISLAND_PALETTE, limit = 5, showCount = false }) => {
	const items = rows.filter((r) => r.count > 0).slice(0, limit);
	const total = Math.max(1, items.reduce((s, r) => s + r.count, 0));
	if (items.length === 0) return null;
	return (
		<div className="ij-legend-list">
			{items.map((item, idx) => {
				const pct = Math.round((item.count / total) * 100);
				const color = palette[idx % palette.length];
				return (
					<div className="ij-legend-row" key={item.name + idx}>
						<span className="ij-legend-left">
							<i className="ij-legend-dot" style={{ background: color }} aria-hidden="true" />
							<span className="ij-legend-name">{item.name}</span>
						</span>
						<span className="ij-legend-val">
							{showCount ? `${item.count.toLocaleString("zh-CN")} · ` : ""}
							<strong>{pct}%</strong>
						</span>
					</div>
				);
			})}
		</div>
	);
};

/** Smooth inline sparkline SVG for compact KPI pulse cards (SSR + Preview safe) */
export const MiniSparkline: React.FC<{
	values: number[];
	secondary?: number[];
	color?: string;
	secondaryColor?: string;
	height?: number;
}> = ({ values, secondary, color = "#19c8b9", secondaryColor = "#f59e0b", height = 54 }) => {
	const pts = values.length >= 2 ? values : values.length === 1 ? [values[0], values[0]] : [0, 0];
	const w = 220;
	const h = height;
	const padX = 6;
	const padY = 8;
	const maxVal = Math.max(1, ...pts, ...(secondary || []));

	const toCoords = (arr: number[]) =>
		arr.map((v, i) => ({
			x: padX + (i / Math.max(1, arr.length - 1)) * (w - padX * 2),
			y: h - padY - (Math.max(0, v) / maxVal) * (h - padY * 2),
		}));

	const buildSmoothPath = (coords: { x: number; y: number }[]) => {
		if (coords.length < 2) return "";
		let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
		for (let i = 0; i < coords.length - 1; i++) {
			const p0 = coords[i];
			const p1 = coords[i + 1];
			const mx = ((p0.x + p1.x) / 2).toFixed(1);
			d += ` C ${mx} ${p0.y.toFixed(1)}, ${mx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
		}
		return d;
	};

	const mainCoords = toCoords(pts);
	const mainPath = buildSmoothPath(mainCoords);
	const areaPath = `${mainPath} L ${mainCoords[mainCoords.length - 1].x.toFixed(1)} ${(h - 2).toFixed(1)} L ${mainCoords[0].x.toFixed(1)} ${(h - 2).toFixed(1)} Z`;
	const secPath = secondary && secondary.length >= 2 ? buildSmoothPath(toCoords(secondary)) : "";
	const lastPt = mainCoords[mainCoords.length - 1];
	const gradId = `ij-spark-${color.replace(/[^a-z0-9]/gi, "")}-${height}`;

	return (
		<svg className="ij-sparkline" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
			<defs>
				<linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
					<stop offset="0%" stopColor={color} stopOpacity="0.34" />
					<stop offset="100%" stopColor={color} stopOpacity="0.02" />
				</linearGradient>
			</defs>
			<path d={areaPath} fill={`url(#${gradId})`} />
			{secPath && (
				<path
					d={secPath}
					fill="none"
					stroke={secondaryColor}
					strokeWidth="1.7"
					strokeDasharray="3.5 3"
					strokeLinecap="round"
					opacity="0.85"
				/>
			)}
			<path d={mainPath} fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
			<circle cx={lastPt.x} cy={lastPt.y} r="4.5" fill={color} opacity="0.22" />
			<circle cx={lastPt.x} cy={lastPt.y} r="2.6" fill={color} stroke="var(--ij-paper)" strokeWidth="1.2" />
		</svg>
	);
};

/* ============================================================
 * China Province SVG Map (Island Journal Restyle of Aemeath Map)
 * ============================================================ */
const PROVINCE_COORDS: Record<string, { code: string; xy: [number, number] }> = {
	北京: { code: "BJ", xy: [751, 309] },
	上海: { code: "SH", xy: [864, 565] },
	广东: { code: "GD", xy: [724, 768] },
	浙江: { code: "ZJ", xy: [842, 650] },
	江苏: { code: "JS", xy: [824, 531] },
	四川: { code: "SC", xy: [526, 561] },
	湖北: { code: "HB", xy: [689, 597] },
	山东: { code: "SD", xy: [805, 413] },
	福建: { code: "FJ", xy: [830, 741] },
	河南: { code: "HA", xy: [701, 508] },
	陕西: { code: "SN", xy: [616, 470] },
	湖南: { code: "HN", xy: [672, 685] },
	安徽: { code: "AH", xy: [770, 564] },
	重庆: { code: "CQ", xy: [652, 625] },
	天津: { code: "TJ", xy: [776, 328] },
	河北: { code: "HE", xy: [721, 356] },
	辽宁: { code: "LN", xy: [807, 278] },
	吉林: { code: "JL", xy: [850, 218] },
	黑龙江: { code: "HL", xy: [870, 158] },
	云南: { code: "YN", xy: [428, 705] },
	广西: { code: "GX", xy: [576, 750] },
	贵州: { code: "GZ", xy: [579, 666] },
	江西: { code: "JX", xy: [763, 694] },
	山西: { code: "SX", xy: [651, 400] },
	甘肃: { code: "GS", xy: [518, 380] },
	内蒙古: { code: "NM", xy: [662, 246] },
	新疆: { code: "XJ", xy: [108, 328] },
	西藏: { code: "XZ", xy: [302, 522] },
	青海: { code: "QH", xy: [424, 424] },
	宁夏: { code: "NX", xy: [593, 387] },
	海南: { code: "HI", xy: [661, 828] },
};

const ALL_PROVINCE_CODES = Object.values(PROVINCE_COORDS).map((v) => v.code);
const CHINA_MAP_SRC = "/images/analytics/china-blank-province-map.svg";

export const IslandChinaMap: React.FC<{
	items: IslandRankRow[];
	geoAvailable?: boolean;
	days?: number;
	limit?: number;
	compact?: boolean;
}> = ({ items, geoAvailable = true, days = 30, limit = 5, compact = false }) => {
	const [hovered, setHovered] = useState<string | null>(null);
	const positive = items.filter((r) => r.count > 0);
	const total = positive.reduce((s, r) => s + r.count, 0);
	const topRows = positive.slice(0, Math.max(1, Math.min(8, limit)));
	const maxCount = Math.max(1, ...topRows.map((r) => r.count));

	const hasChina = positive.some((r) =>
		/中国|china|cn|北京|上海|广东|浙江|江苏|四川|湖北|湖南|河南|山东|福建|陕西|安徽|重庆|天津|河北|辽宁|云南|广西|贵州|江西|山西|甘肃|内蒙古|新疆|西藏|青海|宁夏|海南/i.test(
			r.name,
		),
	);

	const matched = topRows
		.map((r, i) => {
			const key = Object.keys(PROVINCE_COORDS).find((k) => r.name.includes(k));
			return key ? { ...PROVINCE_COORDS[key], label: r.name, count: r.count, rank: i + 1 } : null;
		})
		.filter((x): x is NonNullable<typeof x> => Boolean(x));

	return (
		<div className={`ij-china-map ${compact ? "is-compact" : ""}`}>
			<div className="ij-china-map__stage" role="img" aria-label="访客地域分布轮廓图">
				<img className="ij-china-map__base" src={CHINA_MAP_SRC} alt="中国省级行政区地图" loading="lazy" decoding="async" />
				<svg className="ij-china-map__overlay" viewBox="0 0 1000 850" aria-hidden="true">
					<g>
						{ALL_PROVINCE_CODES.map((code) => (
							<use
								key={code}
								href={`${CHINA_MAP_SRC}#p${code}`}
								className={`ij-map-prov ${hasChina ? "is-lit" : ""}`}
							/>
						))}
					</g>
					<g>
						{matched.map((p) => {
							const active = hovered === p.label;
							return (
								<g key={p.code}>
									<use
										href={`${CHINA_MAP_SRC}#p${p.code}`}
										className={`ij-map-hot ${active ? "is-active" : ""}`}
									/>
									<circle cx={p.xy[0]} cy={p.xy[1]} r={active ? 22 : 16} className="ij-map-halo" />
									<circle cx={p.xy[0]} cy={p.xy[1]} r={active ? 11 : 8} className="ij-map-dot" />
								</g>
							);
						})}
					</g>
					{hasChina && matched.length === 0 && (
						<g className="ij-map-pulse-dots">
							<circle cx="751" cy="309" r="10" />
							<circle cx="864" cy="565" r="11" />
							<circle cx="724" cy="768" r="10" />
							<circle cx="526" cy="561" r="8" />
						</g>
					)}
				</svg>
			</div>

			<div className="ij-china-map__rank">
				<div className="ij-china-map__rank-head">
					<span>TOP {Math.min(limit, Math.max(topRows.length, 5))} 区域</span>
					<small>近 {days} 天</small>
				</div>
				{topRows.length === 0 ? (
					<div className="ij-map-empty-note">
						<IslandIcon name="map-pin" size={16} />
						<span>{geoAvailable ? "等待更多公开地域样本" : "未开启地域解析或暂无数据"}</span>
					</div>
				) : (
					<ol className="ij-map-list">
						{topRows.map((row, idx) => {
							const pct = ((row.count / Math.max(1, total)) * 100).toFixed(1);
							const barPct = Math.max(10, Math.round((row.count / maxCount) * 100));
							return (
								<li
									key={row.name + idx}
									className={`ij-map-item ${hovered === row.name ? "is-active" : ""}`}
									onMouseEnter={() => setHovered(row.name)}
									onMouseLeave={() => setHovered(null)}
								>
									<span className={`ij-rank-badge ${idx < 3 ? `is-top-${idx + 1}` : ""}`}>
										{String(idx + 1).padStart(2, "0")}
									</span>
									<div className="ij-map-item__body">
										<div className="ij-map-item__top">
											<span className="ij-map-item__name">{row.name}</span>
											<strong className="ij-map-item__pct">{pct}%</strong>
										</div>
										<div className="ij-mini-bar">
											<span style={{ width: `${barPct}%`, background: ISLAND_PALETTE[idx % ISLAND_PALETTE.length] }} />
										</div>
									</div>
								</li>
							);
						})}
					</ol>
				)}
			</div>
		</div>
	);
};

/* ============================================================
 * 7x24 Hourly Visitor Activity Heatmap (Full + Compact Sidebar)
 * ============================================================ */
const WEEKDAYS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"] as const;

export const IslandActivityHeatmap: React.FC<{
	activity: { day: number; hour: number; count: number }[];
	todayVisitors?: number;
	days?: number;
	compact?: boolean;
}> = ({ activity, todayVisitors = 0, days = 30, compact = false }) => {
	const [hoverDetail, setHoverDetail] = useState<string | null>(null);

	const stats = useMemo(() => {
		const map = new Map<string, number>();
		let highest = 1;
		let total = 0;
		let peak: { day: number; hour: number; count: number } | null = null;
		const dayTotals = [0, 0, 0, 0, 0, 0, 0];
		let night = 0;

		for (const row of activity) {
			map.set(`${row.day}:${row.hour}`, row.count);
			if (row.count > highest) highest = row.count;
			total += row.count;
			if (row.day >= 0 && row.day < 7) dayTotals[row.day] += row.count;
			if (row.hour >= 22 || row.hour <= 5) night += row.count;
			if (!peak || row.count > peak.count) peak = row;
		}

		// Compact mode aggregates into 12 two-hour slots so cells stay lush in narrow sidebars
		const compactMap = new Map<string, number>();
		let compactMax = 1;
		for (let d = 0; d < 7; d++) {
			for (let b = 0; b < 12; b++) {
				const sum = (map.get(`${d}:${b * 2}`) || 0) + (map.get(`${d}:${b * 2 + 1}`) || 0);
				compactMap.set(`${d}:${b}`, sum);
				if (sum > compactMax) compactMax = sum;
			}
		}

		const bestDayVal = Math.max(0, ...dayTotals);
		const bestDayIdx = bestDayVal > 0 ? dayTotals.indexOf(bestDayVal) : -1;
		const nightPct = total > 0 ? `${Math.round((night / total) * 100)}%` : "—";

		// Original Island Journal 4-period Day/Night Tide Breakdown (晨光/午后/黄昏/星夜)
		const buckets = [
			{ key: "morning", label: "晨光", range: "06-11h", color: "#f7cd67", count: 0 },
			{ key: "afternoon", label: "午后", range: "12-17h", color: "#19c8b9", count: 0 },
			{ key: "dusk", label: "黄昏", range: "18-21h", color: "#f8a6b2", count: 0 },
			{ key: "night", label: "星夜", range: "22-05h", color: "#889df0", count: 0 },
		];
		for (const row of activity) {
			if (row.hour >= 6 && row.hour <= 11) buckets[0].count += row.count;
			else if (row.hour >= 12 && row.hour <= 17) buckets[1].count += row.count;
			else if (row.hour >= 18 && row.hour <= 21) buckets[2].count += row.count;
			else buckets[3].count += row.count;
		}
		const tides = buckets.map((b) => ({
			...b,
			pct: total > 0 ? Math.round((b.count / total) * 100) : 25,
		}));
		const topTide = tides.reduce((best, cur) => (cur.count > best.count ? cur : best), tides[0]);
		const islandMood =
			topTide.key === "morning"
				? "晨光咖啡馆型小岛"
				: topTide.key === "afternoon"
					? "午后暖阳阅读型小岛"
					: topTide.key === "dusk"
						? "日落晚风散步型小岛"
						: "星夜树洞倾听型小岛";

		return { map, compactMap, highest, compactMax, total, peak, bestDayIdx, nightPct, tides, islandMood };
	}, [activity]);

	if (activity.length === 0) {
		return (
			<IslandQuietEmpty
				title="静候更多登岛足迹"
				sticker="/images/island-stickers/night-star.webp"
			/>
		);
	}

	const defaultNote = stats.peak && stats.peak.count > 0
		? `高峰：${WEEKDAYS[stats.peak.day]} ${String(stats.peak.hour).padStart(2, "0")}:00（${stats.peak.count} 次）`
		: "按北京时间聚合近周期访问分布 · 悬停查看时段";

	if (compact) {
		return (
			<div className="ij-act-compact">
				<div className="ij-act-compact__grid" role="grid" aria-label="访客周小时活跃热力图">
					<span className="ij-hm-corner" />
					{Array.from({ length: 12 }, (_, b) => (
						<span className="ij-hm-hour" key={b}>
							{b % 3 === 0 ? `${String(b * 2).padStart(2, "0")}` : ""}
						</span>
					))}
					{WEEKDAYS.map((dayName, d) => (
						<React.Fragment key={dayName}>
							<span className="ij-hm-day">{dayName.slice(1)}</span>
							{Array.from({ length: 12 }, (_, b) => {
								const n = stats.compactMap.get(`${d}:${b}`) || 0;
								const level = n > 0 ? Math.max(1, Math.min(5, Math.ceil((n / stats.compactMax) * 5))) : 0;
								const label = `${dayName} ${String(b * 2).padStart(2, "0")}:00-${String(b * 2 + 2).padStart(2, "0")}:00 · ${n} 次`;
								return (
									<button
										key={b}
										type="button"
										className="ij-hm-cell"
										data-level={level}
										title={label}
										aria-label={label}
										onMouseEnter={() => setHoverDetail(label)}
										onMouseLeave={() => setHoverDetail(null)}
									/>
								);
							})}
						</React.Fragment>
					))}
				</div>
				<div className="ij-hm-readout">{hoverDetail || defaultNote}</div>
				<div className="ij-hm-chips">
					<Tag size="small" variant="soft" color="app-teal">
						高峰 {stats.peak && stats.peak.count > 0 ? `${String(stats.peak.hour).padStart(2, "0")}:00` : "—"}
					</Tag>
					<Tag size="small" variant="soft" color="app-pink">
						夜猫子 {stats.nightPct}
					</Tag>
				</div>
			</div>
		);
	}

	return (
		<div className="ij-act-full">
			<div className="ij-act-full__body">
				<div className="ij-act-full__left">
					<div className="ij-hm-scroll">
						<div className="ij-act-full__grid" role="grid" aria-label={`近 ${days} 天访客活跃热力图`}>
							<span className="ij-hm-corner" />
							{Array.from({ length: 24 }, (_, h) => (
								<span className="ij-hm-hour" key={h}>
									{h % 2 === 0 ? `${String(h).padStart(2, "0")}时` : ""}
								</span>
							))}
							{WEEKDAYS.map((dayName, d) => (
								<React.Fragment key={dayName}>
									<span className="ij-hm-day">{dayName}</span>
									{Array.from({ length: 24 }, (_, h) => {
										const n = stats.map.get(`${d}:${h}`) || 0;
										const level = n > 0 ? Math.max(1, Math.min(5, Math.ceil((n / stats.highest) * 5))) : 0;
										const label = `${dayName} ${String(h).padStart(2, "0")}:00 · ${n > 0 ? `${n.toLocaleString("zh-CN")} 次浏览` : "暂无公开记录"}`;
										return (
											<button
												key={h}
												type="button"
												className="ij-hm-cell"
												data-level={level}
												title={label}
												aria-label={label}
												onMouseEnter={() => setHoverDetail(label)}
												onMouseLeave={() => setHoverDetail(null)}
											/>
										);
									})}
								</React.Fragment>
							))}
						</div>
					</div>
					<p className="ij-hm-readout">{hoverDetail || defaultNote}</p>
				</div>
				<div className="ij-dash-art ij-dash-art--sticker" aria-hidden="true">
					<span className="ij-dash-art__bubble">白昼与星夜，<br />都有脚步轻轻经过 ★</span>
					<img src="/images/island-stickers/night-star.webp" alt="" loading="lazy" decoding="async" />
					<span className="ij-mood-stamp">{stats.islandMood}</span>
				</div>
			</div>

			{/* Original Island Journal 4-Period Day/Night Tide Bar */}
			<div className="ij-tide-box" aria-label="海岛四时访客潮汐分布">
				<div className="ij-tide-box__head">
					<strong>海岛四时潮汐</strong>
					<span>晨光 · 午后 · 黄昏 · 星夜占比</span>
				</div>
				<div className="ij-tide-bar">
					{stats.tides.map((t) => (
						<span
							key={t.key}
							style={{ width: `${Math.max(6, t.pct)}%`, background: t.color }}
							title={`${t.label} (${t.range}): ${t.pct}%`}
						/>
					))}
				</div>
				<div className="ij-tide-legend">
					{stats.tides.map((t) => (
						<span key={t.key} className="ij-tide-pill">
							<i style={{ background: t.color }} />
							<b>{t.label}</b>
							<small>{t.pct}%</small>
						</span>
					))}
				</div>
			</div>

			<div className="ij-act-summary-row">
				<div className="ij-capsule-stat is-teal">
					<span className="ij-capsule-stat__ico"><IslandIcon name="clock" size={18} /></span>
					<div>
						<small>最活跃时间</small>
						<strong>{stats.peak && stats.peak.count > 0 ? `${String(stats.peak.hour).padStart(2, "0")}:00` : "—"}</strong>
					</div>
				</div>
				<div className="ij-capsule-stat is-pink">
					<span className="ij-capsule-stat__ico"><IslandIcon name="calendar" size={18} /></span>
					<div>
						<small>最活跃星期</small>
						<strong>{stats.bestDayIdx >= 0 ? WEEKDAYS[stats.bestDayIdx] : "—"}</strong>
					</div>
				</div>
				<div className="ij-capsule-stat is-green">
					<span className="ij-capsule-stat__ico"><IslandIcon name="moon" size={18} /></span>
					<div>
						<small>夜间访问占比</small>
						<strong>{stats.nightPct}</strong>
					</div>
				</div>
				<div className="ij-capsule-stat is-amber">
					<span className="ij-capsule-stat__ico"><IslandIcon name="friends" size={18} /></span>
					<div>
						<small>今日访客</small>
						<strong>{todayVisitors.toLocaleString("zh-CN")}</strong>
					</div>
				</div>
			</div>

			<div className="ij-hm-foot">
				<span>按北京时间聚合 · 仅保留匿名统计维度</span>
				<span className="ij-hm-legend">
					<span>少</span>
					{[0, 1, 2, 3, 4, 5].map((lv) => (
						<i key={lv} className="ij-hm-cell" data-level={lv} />
					))}
					<span>多</span>
				</span>
			</div>
		</div>
	);
};

/* ============================================================
 * Creation / Publishing Rhythm Heatmap (52-Week Full + 14-Week Compact)
 * ============================================================ */
function fmtDurationZh(sec: number): string {
	const mins = Math.max(1, Math.round(sec / 60));
	if (mins < 60) return `约 ${mins} 分钟`;
	const hrs = Math.round(mins / 60);
	if (hrs < 24) return `约 ${hrs} 小时`;
	const d = Math.floor(hrs / 24);
	const rem = hrs % 24;
	return rem ? `约 ${d} 天 ${rem} 时` : `约 ${d} 天`;
}

function dayKeyUtc(ms: number): string {
	const dt = new Date(ms + 8 * 3600 * 1000);
	const y = dt.getUTCFullYear();
	const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
	const d = String(dt.getUTCDate()).padStart(2, "0");
	return `${y}-${m}-${d}`;
}

export const IslandRhythmHeatmap: React.FC<{
	timestamps: string[];
	articleCount?: number;
	diaryCount?: number;
	compact?: boolean;
}> = ({ timestamps, articleCount = 0, diaryCount = 0, compact = false }) => {
	const [mode, setMode] = useState<"daily" | "weekly" | "cumulative">("daily");
	const [hoverCell, setHoverCell] = useState<string | null>(null);

	const computed = useMemo(() => {
		const sorted = timestamps
			.map((t) => new Date(t).getTime())
			.filter((n) => Number.isFinite(n))
			.sort((a, b) => b - a);

		const dayCounts = new Map<string, number>();
		for (const ms of sorted) {
			const k = dayKeyUtc(ms);
			dayCounts.set(k, (dayCounts.get(k) || 0) + 1);
		}

		const uniqueDays = [...dayCounts.keys()].sort();
		let streak = 0;
		if (uniqueDays.length > 0) {
			const cur = new Date(`${uniqueDays[uniqueDays.length - 1]}T12:00:00Z`);
			while (dayCounts.has(dayKeyUtc(cur.getTime()))) {
				streak += 1;
				cur.setUTCDate(cur.getUTCDate() - 1);
			}
		}

		const latestMs = sorted[0] ?? 0;
		const latestAge = latestMs ? Math.max(0, (Date.now() - latestMs) / 1000) : 0;
		const latestBadge = !latestMs ? "待记录" : latestAge < 60 ? "刚刚" : `${fmtDurationZh(latestAge)}前`;
		const latestDate = latestMs ? dayKeyUtc(latestMs) : "—";

		const intervals = sorted.slice(0, -1).map((v, i) => Math.max(60, (v - sorted[i + 1]) / 1000));
		const latestInterval = intervals.length ? fmtDurationZh(intervals[0]) : sorted.length === 1 ? "首次更新" : "—";
		const avgInterval = intervals.length
			? fmtDurationZh(intervals.reduce((s, x) => s + x, 0) / intervals.length)
			: "—";

		// Build week grid ending on today (Beijing time)
		const weeksCount = compact ? 14 : 44;
		const anchor = latestMs > Date.now() - 86400000 * 30 ? Date.now() : latestMs || Date.now();
		const todayKey = dayKeyUtc(anchor);
		const endDate = new Date(`${todayKey}T12:00:00Z`);
		const totalCells = weeksCount * 7;
		const startDate = new Date(endDate.getTime() - (totalCells - 1) * 86400000);

		const cells: { key: string; count: number; weekIdx: number; month: number }[] = [];
		let running = 0;
		for (let i = 0; i < totalCells; i++) {
			const d = new Date(startDate.getTime() + i * 86400000);
			const key = dayKeyUtc(d.getTime());
			const c = dayCounts.get(key) || 0;
			running += c;
			cells.push({ key, count: c, weekIdx: Math.floor(i / 7), month: d.getUTCMonth() + 1 });
		}

		const weekSums = Array.from({ length: weeksCount }, () => 0);
		for (const cell of cells) weekSums[cell.weekIdx] += cell.count;
		const maxDay = Math.max(1, ...cells.map((c) => c.count));
		const maxWeek = Math.max(1, ...weekSums);

		// Month labels along top/bottom
		const monthMarkers: { weekIdx: number; label: string }[] = [];
		let prevM = -1;
		for (let w = 0; w < weeksCount; w++) {
			const c = cells[w * 7];
			if (c && c.month !== prevM) {
				monthMarkers.push({ weekIdx: w, label: `${c.month}月` });
				prevM = c.month;
			}
		}

		return {
			totalUpdates: sorted.length,
			streak,
			latestBadge,
			latestDate,
			latestInterval,
			avgInterval,
			cells,
			weekSums,
			maxDay,
			maxWeek,
			weeksCount,
			monthMarkers,
			runningTotal: running,
		};
	}, [timestamps, compact]);

	const levelOf = (cell: { count: number; weekIdx: number }, idx: number) => {
		if (mode === "weekly") {
			const v = computed.weekSums[cell.weekIdx] || 0;
			return v > 0 ? Math.max(1, Math.min(4, Math.ceil((v / computed.maxWeek) * 4))) : 0;
		}
		if (mode === "cumulative") {
			const ratio = (idx + 1) / Math.max(1, computed.cells.length);
			if (computed.totalUpdates === 0) return 0;
			return cell.count > 0 ? 4 : Math.max(1, Math.min(3, Math.ceil(ratio * 3)));
		}
		return cell.count > 0 ? Math.max(1, Math.min(4, Math.ceil((cell.count / computed.maxDay) * 4))) : 0;
	};

	if (compact) {
		return (
			<div className="ij-rhythm-compact">
				<div className="ij-rhythm-compact__meta">
					<Tag size="small" variant="soft" color="app-teal">
						近期 {computed.totalUpdates} 次更新
					</Tag>
					<Tag size="small" variant="soft" color="app-orange">
						连续 {Math.max(1, computed.streak)} 天
					</Tag>
				</div>
				<div
					className="ij-rhythm-grid is-compact"
					style={{ gridTemplateColumns: `repeat(${computed.weeksCount}, minmax(0, 1fr))` }}
					role="grid"
					aria-label="近 14 周创作热力图"
				>
					{computed.cells.map((cell, i) => {
						const lv = cell.count > 0 ? Math.max(1, Math.min(4, Math.ceil((cell.count / computed.maxDay) * 4))) : 0;
						const tip = `${cell.key} · ${cell.count > 0 ? `${cell.count} 次创作记录` : "休整中"}`;
						return (
							<button
								key={cell.key + i}
								type="button"
								className="ij-rhythm-cell"
								data-level={lv}
								title={tip}
								aria-label={tip}
								onMouseEnter={() => setHoverCell(tip)}
								onMouseLeave={() => setHoverCell(null)}
							/>
						);
					})}
				</div>
				<div className="ij-hm-readout">
					{hoverCell || `最近更新 ${computed.latestDate}（${computed.latestBadge}）`}
				</div>
				<div className="ij-rhythm-compact__foot">
					<span>累计产出 <strong>{articleCount + diaryCount}</strong> 篇</span>
					<a href="/dashboard/">完整节奏 →</a>
				</div>
			</div>
		);
	}

	return (
		<div className="ij-rhythm-full">
			<div className="ij-rhythm-full__top">
				<div className="ij-rhythm-kpis">
					<div className="ij-capsule-stat is-teal">
						<span className="ij-capsule-stat__ico"><IslandIcon name="clock" size={18} /></span>
						<div>
							<small>最近一次更新</small>
							<strong>{computed.latestDate}</strong>
							<em>{computed.latestBadge}</em>
						</div>
					</div>
					<div className="ij-capsule-stat is-pink">
						<span className="ij-capsule-stat__ico"><IslandIcon name="calendar" size={18} /></span>
						<div>
							<small>最近间隔</small>
							<strong>{computed.latestInterval}</strong>
							<em>保持热爱 ✦</em>
						</div>
					</div>
					<div className="ij-capsule-stat is-blue">
						<span className="ij-capsule-stat__ico"><IslandIcon name="dashboard" size={18} /></span>
						<div>
							<small>平均节奏</small>
							<strong>{computed.avgInterval}</strong>
							<em>基于全部记录</em>
						</div>
					</div>
					<div className="ij-capsule-stat is-amber">
						<span className="ij-capsule-stat__ico"><IslandIcon name="sparkle" size={18} /></span>
						<div>
							<small>连续更新</small>
							<strong>{computed.streak ? `${computed.streak} 天` : "今日启程"}</strong>
							<em>文章 {articleCount} · 日记 {diaryCount}</em>
						</div>
					</div>
				</div>
				<div className="ij-dash-art ij-dash-art--sticker" aria-hidden="true">
					<span className="ij-dash-art__bubble">一笔一划，<br />把灵感折成纸飞机 ✈</span>
					<img src="/images/island-stickers/skills-coding.webp" alt="" loading="lazy" decoding="async" />
					<span className="ij-mood-stamp">已收集 {computed.totalUpdates} 枚创作印章</span>
				</div>
			</div>

			<div className="ij-rhythm-board">
				<div className="ij-rhythm-board__head">
					<span className="ij-rhythm-board__title">
						<IslandIcon name="feather" size={15} />
						<strong>手账集章日历</strong>
						<small>每格代表一天，色块越深代表落笔越勤</small>
					</span>
					<div className="ij-seg-tabs" role="group" aria-label="印章日历粒度">
						{(
							[
								["daily", "日印"],
								["weekly", "周印"],
								["cumulative", "累计"],
							] as const
						).map(([k, lbl]) => (
							<button
								key={k}
								type="button"
								className={`ij-seg-tab ${mode === k ? "is-active" : ""}`}
								aria-pressed={mode === k}
								onClick={() => setMode(k)}
							>
								{lbl}
							</button>
						))}
					</div>
				</div>

				<div className="ij-hm-scroll">
					<div
						className="ij-rhythm-grid"
						style={{ gridTemplateColumns: `repeat(${computed.weeksCount}, minmax(11px, 1fr))` }}
						role="grid"
						aria-label="近一年创作与更新热力图"
					>
						{computed.cells.map((cell, i) => {
							const lv = levelOf(cell, i);
							const tip = `${cell.key} · ${cell.count > 0 ? `${cell.count} 次创作更新` : "暂无更新"}`;
							return (
								<button
									key={cell.key + i}
									type="button"
									className="ij-rhythm-cell"
									data-level={lv}
									title={tip}
									aria-label={tip}
									onMouseEnter={() => setHoverCell(tip)}
									onMouseLeave={() => setHoverCell(null)}
								/>
							);
						})}
					</div>
					<div className="ij-rhythm-months" aria-hidden="true">
						{computed.monthMarkers.slice(0, 12).map((m) => (
							<span key={m.weekIdx + m.label}>{m.label}</span>
						))}
					</div>
				</div>

				<div className="ij-hm-foot">
					<span>{hoverCell || "「每一次记录，都是把微小的灵感留在海岛上的锚点。」"}</span>
					<span className="ij-hm-legend">
						<span>少</span>
						{[0, 1, 2, 3, 4].map((lv) => (
							<i key={lv} className="ij-rhythm-cell" data-level={lv} />
						))}
						<span>多</span>
						<strong style={{ marginLeft: 6, color: "var(--ij-ink-strong)" }}>近一年 {computed.totalUpdates} 次</strong>
					</span>
				</div>
			</div>
		</div>
	);
};
