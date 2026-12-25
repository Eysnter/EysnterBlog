import React, { useEffect, useState } from "react";
import { Button, Card, Chart, CountUp, Divider, NoData, Tag, Title, type ChartSeries } from "animal-island-ui";
import { IslandIcon } from "./IslandIcon";
import type { DashboardDays, DashboardState } from "@utils/public-analytics-dashboard";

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
	tags: { name: string; count: number }[];
}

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
	categories,
	tags,
}) => {
	const [mounted, setMounted] = useState(false);
	useEffect(() => {
		setMounted(true);
	}, []);

	const hasReport = state.kind === "ready" || state.kind === "demo";
	const report = hasReport ? state.report : null;

	const trendCategories = report
		? report.trend.map((item) => item.date.slice(5))
		: [];
	const trendSeries: ChartSeries[] = report
		? [
				{ name: "页面浏览 (PV)", data: report.trend.map((r) => r.pageviews), color: "#19c8b9" },
				{ name: "独立访客 (UV)", data: report.trend.map((r) => r.visitors), color: "#f59e0b" },
			]
		: [];

	const categorySeries: ChartSeries[] = [
		{
			name: "文章数",
			data: categories.slice(0, 8).map((c) => ({ name: c.name, value: c.count })),
			color: "#82d5bb",
		},
	];

	const deviceSeries: ChartSeries[] = report
		? [
				{
					name: "设备分布",
					data: report.devices.slice(0, 6).map((d) => ({ name: d.name, value: d.count })),
				},
			]
		: [];

	const browserSeries: ChartSeries[] = report
		? [
				{
					name: "浏览器分布",
					data: report.browsers.slice(0, 6).map((b) => ({ name: b.name, value: b.count })),
				},
			]
		: [];

	const tagWordSeries: ChartSeries[] = [
		{
			name: "标签热度",
			data: tags.slice(0, 12).map((t) => ({ name: t.name, value: t.count })),
		},
	];

	return (
		<div style={{ display: "grid", gap: 20 }}>
			{/* Torn-paper Telemetry Header */}
			<div className="ij-tape-wrap">
				<span className="ij-washi-tape" aria-hidden="true" />
				<Card pattern="app-teal" className="ij-welcome-card">
					<div className="ij-welcome-row">
						<div>
							<h1 className="ij-welcome-title">
								<IslandIcon name="compass" size={24} />
								<span>{siteName} · 海岛观测站</span>
							</h1>
							<p className="ij-welcome-sub">
								公开匿名统计与内容创作脉搏，采用 animal-island-ui 手绘图表实时呈现。
							</p>
						</div>
						<div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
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

			{/* Hero KPI Cards with CountUp */}
			<div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 14 }}>
				<Card pattern="app-yellow" className="ij-widget-card" style={{ textAlign: "center" }}>
					<div style={{ display: "flex", justifyContent: "center", marginBottom: 6 }}>
						<IslandIcon name="sparkle" size={22} />
					</div>
					<CountUp
						end={report ? report.allTimePageviews : articleCount}
						isCounting={true}
						duration={1.1}
						variant="island"
						size="middle"
						thousandsSeparator=","
					/>
					<div className="ij-stat-label">{report ? "累计页面浏览" : "公开文章总数"}</div>
				</Card>

				<Card pattern="app-pink" className="ij-widget-card" style={{ textAlign: "center" }}>
					<div style={{ display: "flex", justifyContent: "center", marginBottom: 6 }}>
						<IslandIcon name="friends" size={22} />
					</div>
					<CountUp
						end={report ? report.allTimeVisitors : diaryCount}
						isCounting={true}
						duration={1.2}
						variant="island"
						size="middle"
						thousandsSeparator=","
					/>
					<div className="ij-stat-label">{report ? "累计独立访客" : "岛屿日记篇数"}</div>
				</Card>

				<Card pattern="app-green" className="ij-widget-card" style={{ textAlign: "center" }}>
					<div style={{ display: "flex", justifyContent: "center", marginBottom: 6 }}>
						<IslandIcon name="sailboat" size={22} />
					</div>
					<CountUp
						end={Math.max(1, uptimeDays)}
						isCounting={true}
						duration={1.15}
						variant="island"
						size="middle"
					/>
					<div className="ij-stat-label">稳定航行天数</div>
				</Card>

				<Card pattern="app-blue" className="ij-widget-card" style={{ textAlign: "center" }}>
					<div style={{ display: "flex", justifyContent: "center", marginBottom: 6 }}>
						<IslandIcon name="feather" size={22} />
					</div>
					<CountUp
						end={Math.max(1, Math.round(totalWords / 1000))}
						isCounting={true}
						duration={1.25}
						variant="island"
						size="middle"
						suffix="k"
					/>
					<div className="ij-stat-label">累计创作字数</div>
				</Card>
			</div>

			{/* Period Summary Strip */}
			<Card pattern="default" className="ij-widget-card">
				<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
					<div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
						<Tag size="small" variant="soft" color="app-teal">
							公开文章 {articleCount} 篇
						</Tag>
						<Tag size="small" variant="soft" color="app-pink">
							生活日记 {diaryCount} 条
						</Tag>
						<Tag size="small" variant="soft" color="app-yellow">
							光影相册 {albumCount} 本 · {photoCount} 张
						</Tag>
						{report && report.online !== null && (
							<Tag size="small" variant="solid" color="app-green">
								当前在线 {report.online} 人
							</Tag>
						)}
					</div>
					{report && (
						<span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--ij-ink-soft)" }}>
							近 {days} 天浏览 {report.pageviews} · 访客 {report.visitors} · 均停留 {Math.round(report.averageDuration)}s
						</span>
					)}
				</div>
			</Card>

			{/* Visit Trend Area Chart */}
			{report && mounted && (
				<Card pattern="default" className="ij-widget-card">
					<div style={{ marginBottom: 12 }}>
						<Title variant="ribbon" size="small" color="app-teal">
							近 {days} 天海岛访问脉冲
						</Title>
					</div>
					<Chart
						type="area"
						smooth={true}
						height={270}
						categories={trendCategories}
						series={trendSeries}
						description="支持点击图例开关系列、悬停或点击节点锁定读数"
					/>
				</Card>
			)}

			{!report && (
				<Card type="dashed" className="ij-widget-card">
					<NoData
						variant="default"
						size="small"
						title={state.kind === "disabled" ? "站长未开启公开访客统计" : "访客趋势数据暂不可用"}
						description="下方依然为你展示本站文章分类与标签生态统计。"
					/>
				</Card>
			)}

			{/* 2-Column Hand-Drawn Charts: Category Bar + Device Ring / Tag Distribution */}
			{mounted && (
				<div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 18 }}>
					<Card pattern="app-green" className="ij-widget-card">
						<div style={{ marginBottom: 10 }}>
							<Title variant="tab" size="small" color="app-green">
								手账分类分布
							</Title>
						</div>
						{categories.length > 0 ? (
							<Chart
								type="column"
								height={240}
								categories={categories.slice(0, 8).map((c) => c.name)}
								series={categorySeries}
								legend={false}
							/>
						) : (
							<NoData variant="simple" size="small" title="暂无分类统计" />
						)}
					</Card>

					<Card pattern="app-pink" className="ij-widget-card">
						<div style={{ marginBottom: 10 }}>
							<Title variant="tab" size="small" color="app-pink">
								{deviceSeries[0]?.data?.length ? "访客设备构成" : "热门标签构成"}
							</Title>
						</div>
						{deviceSeries[0]?.data?.length ? (
							<Chart type="ring" height={240} series={deviceSeries} showLabels={true} />
						) : tagWordSeries[0]?.data?.length ? (
							<Chart type="rose" height={240} series={tagWordSeries} showLabels={true} />
						) : (
							<NoData variant="simple" size="small" title="暂无占比数据" />
						)}
					</Card>
				</div>
			)}

			{/* Browser Ring & Hot Articles/Pages Rank */}
			{report && (
				<>
					<Divider type="ocean-wave" />
					<div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 18 }}>
						{mounted && browserSeries[0]?.data?.length > 0 && (
							<Card pattern="app-yellow" className="ij-widget-card">
								<div style={{ marginBottom: 10 }}>
									<Title variant="tab" size="small" color="app-yellow">
										浏览器偏好
									</Title>
								</div>
								<Chart type="pie" height={230} series={browserSeries} showLabels={true} />
							</Card>
						)}

						<Card pattern="app-blue" className="ij-widget-card">
							<div className="ij-widget-head">
								<span className="ij-widget-head-title">
									<IslandIcon name="star" size={18} />
									<span>热门页面与来路排行</span>
								</span>
							</div>
							{report.pages.length === 0 ? (
								<NoData variant="simple" size="small" title="暂无排行记录" />
							) : (
								<div className="ij-cat-list">
									{report.pages.slice(0, 8).map((p, i) => (
										<a key={p.name + i} href={p.name.startsWith("/") ? p.name : "/"} className="ij-cat-item">
											<span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
												#{i + 1} {p.name}
											</span>
											<Tag size="small" variant="soft" color="app-blue">
												{p.count} 次
											</Tag>
										</a>
									))}
								</div>
							)}
						</Card>
					</div>
				</>
			)}
		</div>
	);
};
