import { widgetType } from "@utils/island-center-layout";
import React from "react";
import { Button, Card, CountUp, NoData, Tag, Title, type ChartSeries } from "animal-island-ui";
import { IslandIcon } from "./IslandIcon";
import {IslandCenterAnalytics, IslandCenterTags, type CenterTag} from "./IslandCenterAnalytics";
import {resolveIslandCenterItems,type IslandCenterItem} from "@utils/island-center-layout";
import {
	DeltaBadge,
	ISLAND_COOL_PALETTE,
	ISLAND_PALETTE,
	ISLAND_WARM_PALETTE,
	IslandActivityHeatmap,
	IslandChartBox,
	IslandChartModeProvider,
	IslandChinaMap,
	IslandPolarChart,
	IslandQuietEmpty,
	IslandRhythmHeatmap,
	formatCompactNum,
} from "./IslandDataVisuals";
import type { ChartTooltipMode } from "@utils/page-widgets";
import type { DashboardDays, DashboardState, Rank } from "@utils/public-analytics-dashboard";
import type { DashboardSectionPref } from "@utils/appearance";

interface IslandDashboardViewProps {
	state: DashboardState;
	days: DashboardDays;
	siteName: string;
	uptimeDays: number;
	articleCount: number;
	diaryCount: number;
	totalWords: number;
	albumCount: number;
	photoCount: number;
	categories: { name: string; count: number }[];
	tags: CenterTag[];
	sections?: DashboardSectionPref[];
	centerItems?: readonly IslandCenterItem[];
	sideWidgetIds?: string[];
	contentActivity?: string[];
	designPreview?: boolean;
	chartTooltipMode?: ChartTooltipMode;
}

const DEFAULT_SECTIONS: DashboardSectionPref[] = [
	{ id: "metrics", visible: true },
	{ id: "trend", visible: true },
	{ id: "rhythm", visible: true },
	{ id: "activity", visible: true },
	{ id: "donuts", visible: true },
	{ id: "map", visible: true },
];

const SectionHeader: React.FC<{
	kicker: string;
	title: string;
	desc?: string;
	badge?: React.ReactNode;
}> = ({ kicker, title, desc, badge }) => (
	<div className="ij-dash-sec-head">
		<div>
			<div className="ij-dash-kicker">{kicker}</div>
			<div className="ij-dash-sec-title-row">
				<Title variant="tab" size="small" color="app-teal">
					{title}
				</Title>
				{badge}
			</div>
			{desc && <p className="ij-dash-sec-desc">{desc}</p>}
		</div>
	</div>
);

export const IslandDashboardView: React.FC<IslandDashboardViewProps> = ({
	state,
	days,
	siteName,
	uptimeDays,
	articleCount,
	diaryCount,
	totalWords,
	albumCount,
	photoCount,
	sections = DEFAULT_SECTIONS,
	centerItems,
	tags,
	sideWidgetIds = [],
	contentActivity = [],
	designPreview = false,
	chartTooltipMode = "docked",
}) => {
	const report = state.kind === "ready" || state.kind === "demo" ? state.report : null;
	const sideSet = new Set(sideWidgetIds);

	const todayRow = report?.trend.at(-1);
	const yesterdayRow = report?.trend.at(-2);
	const activeDays = report ? report.trend.filter((r) => r.pageviews > 0).length : 0;
	const peakPv = report ? Math.max(0, ...report.trend.map((r) => r.pageviews)) : 0;

	const summaryCards = report
		? [
				{
					id: "dashboard-visitors",
					stampNo: "№ 01",
					kicker: "ISLAND GUESTS",
					label: "登岛旅人",
					value: report.allTimeVisitors || report.visitors,
					note: `近 ${report.days} 天 ${formatCompactNum(report.visitors)} 位匿名旅人`,
					art: "/images/island-stickers/visitor-balloon.webp",
					tone: "blue",
				},
				{
					id: "dashboard-pageviews",
					stampNo: "№ 02",
					kicker: "TOTAL VOYAGE",
					label: "环岛漫游",
					value: report.allTimePageviews || report.pageviews,
					note: `近 ${report.days} 天 ${formatCompactNum(report.pageviews)} 次翻阅`,
					art: "/images/island-stickers/voyage-balloon.webp",
					tone: "teal",
				},
				{
					id: "dashboard-today-visitors",
					stampNo: "№ 03",
					kicker: "TODAY CAFE",
					label: "今日小憩",
					value: todayRow?.visitors ?? 0,
					note: yesterdayRow ? `昨日 ${yesterdayRow.visitors.toLocaleString("zh-CN")} 位来访` : "北京时间 00:00 起",
					art: "/images/island-stickers/coffee-welcome.webp",
					tone: "amber",
					prev: yesterdayRow?.visitors,
				},
				{
					id: "dashboard-today-pageviews",
					stampNo: "№ 04",
					kicker: "TODAY READS",
					label: "今日翻阅",
					value: todayRow?.pageviews ?? 0,
					note: yesterdayRow ? `昨日 ${yesterdayRow.pageviews.toLocaleString("zh-CN")} 次阅读` : "实时公开统计",
					art: "/images/island-stickers/writing-book.webp",
					tone: "pink",
					prev: yesterdayRow?.pageviews,
				},
			]
		: [
				{
					id: "dashboard-visitors",
					stampNo: "№ 01",
					kicker: "ARTICLES",
					label: "公开手账",
					value: articleCount,
					note: `累计约 ${formatCompactNum(totalWords)} 字`,
					art: "/images/island-stickers/writing-book.webp",
					tone: "blue",
				},
				{
					id: "dashboard-pageviews",
					stampNo: "№ 02",
					kicker: "DIARY",
					label: "海岛日记",
					value: diaryCount,
					note: `${albumCount} 本相册 · ${photoCount} 张照片`,
					art: "/images/island-stickers/coffee-welcome.webp",
					tone: "teal",
				},
				{
					id: "dashboard-today-visitors",
					stampNo: "№ 03",
					kicker: "VOYAGE",
					label: "航行天数",
					value: Math.max(1, uptimeDays),
					note: "自开岛起稳定记录",
					art: "/images/island-stickers/voyage-balloon.webp",
					tone: "amber",
				},
				{
					id: "dashboard-today-pageviews",
					stampNo: "№ 04",
					kicker: "WORDS",
					label: "笔耕字数",
					value: totalWords,
					note: "一笔一划留痕",
					art: "/images/island-stickers/skills-coding.webp",
					tone: "pink",
				},
			];

	const rhythmTimestamps =
		contentActivity.length > 0
			? contentActivity
			: (report?.trend ?? []).filter((r) => r.pageviews > 0).map((r) => `${r.date}T12:00:00Z`);

	const chartTrend: ChartSeries[] = report
		? [
				{ name: "页面浏览 (PV)", data: report.trend.map((r) => r.pageviews), color: "#19c8b9" },
				{ name: "独立访客 (UV)", data: report.trend.map((r) => r.visitors), color: "#f59e0b" },
			]
		: [];

	const topPages: Rank[] = report
		? report.pages.slice(0, 4).map((p) => ({ name: p.name, count: p.count, href: p.name.startsWith("/") ? p.name : undefined }))
		: [];

	const popularArticles: Rank[] = report
		? report.articlePublicEnabled && report.articles.length > 0
			? report.articles.slice(0, 6).map((a) => ({ name: a.title, count: a.pageviews, href: a.path }))
			: []
		: [];

	const showDevices = !sideSet.has("dash-devices");
	const showBrowsers = !sideSet.has("dash-browsers");
	const showSources = !sideSet.has("dash-sources");
	const showRegions = !sideSet.has("dash-regions");

	const renderDonutCard = (
		centerId: string,
		kicker: string,
		title: string,
		rows: Rank[],
		chartType: "ring" | "rose" | "pie",
		pattern: "app-pink" | "app-yellow" | "app-green",
		palette: readonly string[],
	) => {
		const valid = rows.filter((r) => r.count > 0).slice(0, 6);
		return (
			<Card key={centerId} data-center-card={centerId} pattern={pattern} className="ij-widget-card ij-dash-donut-card">
				<SectionHeader kicker={kicker} title={title} desc={`近 ${report?.days ?? days} 天构成占比`} />
				{valid.length === 0 ? (
					<IslandQuietEmpty title="暂无统计记录" />
				) : (
					<IslandPolarChart
						variant={chartType}
						rows={valid}
						palette={palette}
						centerTitle={title}
						unit="次"
						showFlowBar={chartType === "pie"}
						isPreview={designPreview}
					/>
				)}
			</Card>
		);
	};

	const renderSection = (id: DashboardSectionPref["id"]) => {
		switch (id) {
			case "metrics":
				return (
					<section key="metrics" className="ij-dash-kpi-grid" aria-label="海岛邮票概览">
						{summaryCards.map((m) => (
							<article
								key={m.label}
								data-center-card={m.id}
								className={`ij-dash-kpi ij-stamp-card ij-dash-kpi--${m.tone}`}
							>
								<div className="ij-stamp-card__top">
									<span className="ij-stamp-no">{m.stampNo}</span>
									<span className="ij-dash-kpi__kicker">{m.kicker}</span>
								</div>
								<div className="ij-dash-kpi__val">
									{designPreview ? (
										<strong>{m.value.toLocaleString("zh-CN")}</strong>
									) : (
										<strong className="ij-stamp-num">
											<CountUp end={m.value} isCounting duration={1.1} variant="default" thousandsSeparator="," />
										</strong>
									)}
									{"prev" in m && m.prev !== undefined && <DeltaBadge current={m.value} previous={m.prev} />}
								</div>
								<div className="ij-stamp-card__foot">
									<div className="ij-stamp-card__copy">
										<div className="ij-dash-kpi__label">{m.label}</div>
										<div className="ij-dash-kpi__note">{m.note}</div>
									</div>
									<img className="ij-stamp-sticker" src={m.art} alt="" loading="lazy" decoding="async" aria-hidden="true" />
								</div>
							</article>
						))}
					</section>
				);

			case "trend":
				if (!report) return null;
				return (
					<Card key="trend" pattern="default" className="ij-widget-card ij-dash-panel" data-center-card="dashboard-trend">
						<div className="ij-dash-panel__top">
							<SectionHeader
								kicker="ISLAND TIDE · PULSE"
								title="海岛潮汐脉冲"
								desc={`近 ${days} 天每日翻阅与登岛旅人曲线 · 按北京时间绘制`}
								badge={
									<Tag size="small" variant="soft" color="app-teal">
										近 {days} 天
									</Tag>
								}
							/>
						</div>

						<IslandChartBox
							type="area"
							smooth={true}
							height={268}
							isPreview={designPreview}
							categories={report.trend.map((r) => r.date.slice(5))}
							series={chartTrend}
							colors={["#19c8b9", "#f59e0b"]}
						/>

						<div className="ij-dash-trend-split">
							<div className="ij-dash-period-box">
								<div className="ij-dash-subhead">
									<strong>本周期数据</strong>
									<span>近 {days} 天汇总</span>
								</div>
								<div className="ij-dash-period-grid">
									<div className="ij-capsule-stat is-teal">
										<span className="ij-capsule-stat__ico"><IslandIcon name="dashboard" size={16} /></span>
										<div>
											<small>浏览量</small>
											<strong>{report.pageviews.toLocaleString("zh-CN")}</strong>
											<DeltaBadge current={report.pageviews} previous={report.previousPageviews} label="较上周期" />
										</div>
									</div>
									<div className="ij-capsule-stat is-pink">
										<span className="ij-capsule-stat__ico"><IslandIcon name="friends" size={16} /></span>
										<div>
											<small>访客数</small>
											<strong>{report.visitors.toLocaleString("zh-CN")}</strong>
											<DeltaBadge current={report.visitors} previous={report.previousVisitors} label="较上周期" />
										</div>
									</div>
									<div className="ij-capsule-stat is-green">
										<span className="ij-capsule-stat__ico"><IslandIcon name="calendar" size={16} /></span>
										<div>
											<small>活跃天数</small>
											<strong>{activeDays}/{days}</strong>
											<em>有访问记录的日期</em>
										</div>
									</div>
									<div className="ij-capsule-stat is-amber">
										<span className="ij-capsule-stat__ico"><IslandIcon name="star" size={16} /></span>
										<div>
											<small>单日峰值</small>
											<strong>{peakPv.toLocaleString("zh-CN")}</strong>
											<em>周期最高浏览量</em>
										</div>
									</div>
								</div>
							</div>

							<div className="ij-dash-pages-box">
								<div className="ij-dash-subhead">
									<strong>大家在看什么</strong>
									<span>热门入口 Top 4</span>
								</div>
								{topPages.length === 0 ? (
									<NoData variant="simple" size="small" title="暂无页面访问排行" />
								) : (
									<div className="ij-dash-pages-grid">
										{topPages.map((p, idx) => (
											<a
												key={p.name + idx}
												href={p.href || "#"}
												className="ij-dash-page-pill"
											>
												<span className={`ij-rank-badge is-top-${Math.min(4, idx + 1)}`}>
													{String(idx + 1).padStart(2, "0")}
												</span>
												<span className="ij-dash-page-pill__copy">
													<strong>{p.name === "/" ? "首页" : p.name}</strong>
													<small>{p.name}</small>
												</span>
												<b className="ij-dash-page-pill__num">{p.count.toLocaleString("zh-CN")}</b>
											</a>
										))}
									</div>
								)}
							</div>
						</div>
					</Card>
				);

			case "rhythm":
				return (
					<Card key="rhythm" pattern="app-green" className="ij-widget-card ij-dash-panel" data-center-card="dashboard-rhythm">
						<SectionHeader
							kicker="JOURNAL STAMP BOOK"
							title="小岛集章手账簿"
							desc="每写下一篇手账、日记或上传一组回忆，就在日历上盖一枚小绿章"
							badge={
								<Tag size="small" variant="solid" color="app-green">
									持续盖章中
								</Tag>
							}
						/>
						<IslandRhythmHeatmap
							timestamps={rhythmTimestamps}
							articleCount={articleCount}
							diaryCount={diaryCount}
						/>
					</Card>
				);

			case "activity":
				if (!report) return null;
				return (
					<Card key="activity" pattern="default" className="ij-widget-card ij-dash-panel" data-center-card="dashboard-activity">
						<SectionHeader
							kicker="DAY & NIGHT TIDE"
							title="海岛昼夜潮汐"
							desc="观察旅人们偏爱在晨光、午后、黄昏还是星夜登上这座小岛"
							badge={
								<Tag size="small" variant="soft" color="app-blue">
									近 {days} 天
								</Tag>
							}
						/>
						<IslandActivityHeatmap
							activity={report.activity}
							todayVisitors={todayRow?.visitors ?? 0}
							days={days}
						/>
					</Card>
				);

			case "donuts":
				if (!report || (!showDevices && !showBrowsers && !showSources)) return null;
				return (
					<div key="donuts" className="ij-dash-donut-grid">
						{showDevices &&
							renderDonutCard(
								"dashboard-devices",
								"VISITORS / DEVICES",
								"设备分布",
								report.devices,
								"ring",
								"app-pink",
								ISLAND_PALETTE,
							)}
						{showBrowsers &&
							renderDonutCard(
								"dashboard-browsers",
								"VISITORS / BROWSERS",
								"浏览器偏好",
								report.browsers,
								"rose",
								"app-yellow",
								ISLAND_WARM_PALETTE,
							)}
						{showSources &&
							renderDonutCard(
								"dashboard-sources",
								"TRAFFIC / SOURCES",
								"流量来源",
								report.sources,
								"pie",
								"app-green",
								ISLAND_COOL_PALETTE,
							)}
					</div>
				);

			case "map":
				if (!report || !showRegions) return null;
				return (
					<Card key="map" pattern="app-blue" className="ij-widget-card ij-dash-panel" data-center-card="dashboard-region">
						<SectionHeader
							kicker="VISITORS / MAP"
							title="访客地域分布"
							desc="粗粒度匿名统计 · 鼠标移入省区排行可联动点亮轮廓"
							badge={
								<Tag size="small" variant="soft" color="app-blue">
									近 {days} 天
								</Tag>
							}
						/>
						<IslandChinaMap
							items={report.countries}
							geoAvailable={report.geoAvailable}
							days={days}
							limit={5}
						/>
					</Card>
				);
		}
	};

	const hero=(<>
			<div className="ij-tape-wrap">
				<span className="ij-washi-tape" aria-hidden="true" />
				<Card pattern="app-teal" className="ij-welcome-card ij-dash-hero" data-center-card="dashboard-hero">
					<div className="ij-welcome-row">
						<div>
							<div className="ij-dash-kicker">EYSNTER / ISLAND TELEMETRY</div>
							<h1 className="ij-welcome-title">
								<IslandIcon name="compass" size={24} />
								<span>{siteName} · 海岛观测站</span>
							</h1>
							<p className="ij-welcome-sub">查看访客趋势、热门文章与访问来源。仅展示汇总数据。</p>
							<div className="ij-dash-hero-badges">
								<Tag size="small" variant="soft" color="app-teal">公开只读</Tag>
								<Tag size="small" variant="soft" color="app-green">北京时间汇总</Tag>
								{state.kind === "ready" && report && report.online !== null && (
									<Tag size="small" variant="solid" color="app-green">
										实时在线 {report.online} 人
									</Tag>
								)}
								{state.kind === "demo" && (
									<Tag size="small" variant="outlined" color="app-orange">
										设计示例 · 合成数据
									</Tag>
								)}
							</div>
						</div>
						<div className="ij-dash-range-bar">
							{([7, 30, 90] as DashboardDays[]).map((d) => (
								<a key={d} href={`/dashboard/?range=${d}`}>
									<Button type={days === d ? "primary" : "default"} size="small">
										近 {d} 天
									</Button>
								</a>
							))}
						</div>
					</div>
				</Card>
			</div>

	</>);
	const popular=(<>
			{popularArticles.length > 0 && (
				<Card pattern="app-pink" className="ij-widget-card ij-dash-panel" data-center-card="dashboard-popular">
					<SectionHeader
						kicker="POPULAR / READING"
						title="热门阅读文章"
						desc={`近 ${days} 天最受访客欢迎的公开文章`}
					/>
					<div className="ij-dash-pages-grid">
						{popularArticles.map((row, idx) => (
							<a key={row.name + idx} href={row.href || "#"} className="ij-dash-page-pill">
								<span className={`ij-rank-badge ${idx < 3 ? `is-top-${idx + 1}` : ""}`}>
									{String(idx + 1).padStart(2, "0")}
								</span>
								<span className="ij-dash-page-pill__copy">
									<strong>{row.name}</strong>
									<small>{row.href || "/posts/"}</small>
								</span>
								<b className="ij-dash-page-pill__num">{row.count.toLocaleString("zh-CN")}</b>
							</a>
						))}
					</div>
				</Card>
			)}

	</>);const empty=(<>
			{!report && (
				<Card pattern="default" className="ij-widget-card" data-center-card="dashboard-empty">
					<NoData
						variant="simple"
						size="small"
						title={
							state.kind === "disabled"
								? "站长暂未开启公开访客统计"
								: state.kind === "preview"
									? "实时预览模式不读取真实访客统计"
									: "访问统计接口暂时不可用"
						}
					/>
				</Card>
			)}

	</>);const footer=(<>
			<Card type="dashed" className="ij-widget-card ij-dash-footer-card" data-center-card="dashboard-footer">
				<div className="ij-dash-footer-row">
					<div>
						<div className="ij-dash-kicker">A SMALL ISLAND LOG</div>
						<strong className="ij-dash-footer-title">谢谢你来过，也谢谢你愿意在这里停留片刻。</strong>
						<p className="ij-dash-footer-note">
							{state.kind === "demo"
								? "当前为后台设计预览示例数据，不代表真实访客。"
								: "访客为按自然日去重的匿名统计，不采集任何个人身份信息。"}
						</p>
					</div>
					<a href="/about/">
						<Button type="default" size="small" icon={<IslandIcon name="compass" size={14} />}>
							关于这座小岛
						</Button>
					</a>
				</div>
			</Card>
	</>);
	const order=centerItems??resolveIslandCenterItems({left:[],right:[]},"dashboard",sections);
	const moduleSection:Record<string,DashboardSectionPref["id"]>={"center-dashboard-metrics":"metrics","center-dashboard-trend":"trend","center-dashboard-donuts":"donuts","center-dashboard-map":"map"};
	return <IslandChartModeProvider value={chartTooltipMode}><div className="ij-dash-root">{order.map(item=>{
		if(widgetType(item.id)==="tags")return <IslandCenterTags key={item.id} item={item} tags={tags}/>;
		if(item.id==="dash-activity"||widgetType(item.id)==="dash-rhythm")return <IslandCenterAnalytics key={item.id} item={item} data={{state,days,contentActivity:rhythmTimestamps,articleCount,diaryCount}}/>;
		const content=item.id==="center-dashboard-hero"?hero:item.id==="center-dashboard-popular"?popular:item.id==="center-dashboard-footer"?<>{empty}{footer}</>:moduleSection[item.id]?renderSection(moduleSection[item.id]):null;
		return <div key={item.id} data-island-center-module={item.id} style={{display:"contents"}}>{content}</div>;
	})}{!order.some(x=>x.id==="center-dashboard-footer")&&empty}</div></IslandChartModeProvider>;
};
