import React, { useEffect, useMemo, useState } from "react";
import { Button, Card, Chart, CountUp, Input, NoData, Notification, Tag, Title, type CardProps, type ChartSeries, type TagColor } from "animal-island-ui";
import { IslandCoverImage } from "./IslandCoverImage";
import { IslandIcon } from "./IslandIcon";
import type { CompassShelf } from "@/data/compass";
import type { TimelineItem } from "@/types/timelineConfig";
import type { ProjectItem } from "@/types/projectsConfig";
import type { PublicBillsPayload, PublicChangelogItem } from "@utils/sections";

const PATTERNS: NonNullable<CardProps["pattern"]>[] = ["default", "app-teal", "app-yellow", "app-pink", "app-green", "app-blue"];
const TAG_COLORS: TagColor[] = ["app-teal", "app-pink", "app-yellow", "app-green", "app-blue", "app-orange", "purple"];

/* ==================== 1. Compass (站点罗盘) ==================== */
export const IslandCompassView: React.FC<{
	title: string;
	description: string;
	shelves: CompassShelf[];
}> = ({ title, description, shelves }) => {
	const [query, setQuery] = useState("");

	const filteredShelves = useMemo(() => {
		const q = query.trim().toLowerCase();
		if (!q) return shelves;
		return shelves
			.map((sh) => ({
				...sh,
				entries: sh.entries.filter(
					(e) =>
						e.label.toLowerCase().includes(q) ||
						(e.note || "").toLowerCase().includes(q) ||
						e.href.toLowerCase().includes(q),
				),
			}))
			.filter((sh) => sh.entries.length > 0);
	}, [shelves, query]);

	return (
		<div style={{ display: "grid", gap: 20 }}>
			<div className="ij-tape-wrap">
				<span className="ij-washi-tape" aria-hidden="true" />
				<div className="ij-torn-card" style={{ padding: "22px 24px" }}>
					<h1 className="ij-welcome-title">
						<IslandIcon name="compass" size={24} />
						<span>{title}</span>
					</h1>
					<p className="ij-welcome-sub">{description || "常用网站与灵感工具收藏罗盘。"}</p>
				</div>
				<div className="ij-torn-edge" aria-hidden="true" />
			</div>

			<div className="ij-comment-inputs">
				<Input
					value={query}
					onChange={(e) => setQuery(e.target.value)}
					placeholder="搜索站点名称、说明或网址..."
					allowClear
					onClear={() => setQuery("")}
					prefix={<IslandIcon name="search" size={16} />}
				/>
			</div>

			{filteredShelves.length === 0 ? (
				<Card type="dashed" className="ij-widget-card">
					<NoData variant="search" size="small" title="没有找到匹配的站点" />
				</Card>
			) : (
				filteredShelves.map((shelf, sIdx) => (
					<Card key={shelf.key} pattern={PATTERNS[sIdx % PATTERNS.length]} className="ij-widget-card" style={{ display: "grid", gap: 14 }}>
						<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
							<Title variant="tab" size="small" color={TAG_COLORS[sIdx % TAG_COLORS.length]}>
								{shelf.name}
							</Title>
							<span style={{ fontSize: 12, color: "var(--ij-ink-soft)" }}>{shelf.blurb || `${shelf.entries.length} 个站点`}</span>
						</div>
						<div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 10 }}>
							{shelf.entries.map((entry) => (
								<a
									key={entry.href + entry.label}
									href={entry.href}
									target="_blank"
									rel="noopener noreferrer"
									style={{
										display: "grid",
										gap: 4,
										padding: "11px 13px",
										borderRadius: 16,
										border: "1.5px solid var(--ij-border)",
										background: "var(--ij-paper)",
										transition: "transform 0.16s ease, border-color 0.16s ease",
									}}
								>
									<div style={{ display: "flex", alignItems: "center", gap: 8 }}>
										{entry.image ? (
											<img src={entry.image} alt="" referrerPolicy="no-referrer" style={{ width: 22, height: 22, borderRadius: 6, objectFit: "cover" }} />
										) : (
											<IslandIcon name="globe" size={16} />
										)}
										<strong style={{ fontSize: 13.5, color: "var(--ij-ink-strong)" }} className="ij-marker-link">
											{entry.label}
										</strong>
									</div>
									<span style={{ fontSize: 11.5, color: "var(--ij-ink-soft)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
										{entry.note || entry.href.replace(/^https?:\/\//, "")}
									</span>
								</a>
							))}
						</div>
					</Card>
				))
			)}
		</div>
	);
};

/* ==================== 2. Timeline (时间轴) ==================== */
export const IslandTimelineView: React.FC<{
	title: string;
	description: string;
	items: TimelineItem[];
}> = ({ title, description, items }) => {
	const [cat, setCat] = useState("all");
	const cats = useMemo(() => Array.from(new Set(items.map((i) => i.category || "里程碑"))), [items]);
	const filtered = cat === "all" ? items : items.filter((i) => (i.category || "里程碑") === cat);

	return (
		<div style={{ display: "grid", gap: 20 }}>
			<div className="ij-tape-wrap">
				<span className="ij-washi-tape ij-washi-tape--amber" aria-hidden="true" />
				<div className="ij-torn-card" style={{ padding: "22px 24px" }}>
					<h1 className="ij-welcome-title">
						<IslandIcon name="timeline" size={24} />
						<span>{title}</span>
					</h1>
					<p className="ij-welcome-sub">{description || `共记录 ${items.length} 个时光节点。`}</p>
				</div>
				<div className="ij-torn-edge" aria-hidden="true" />
			</div>

			{cats.length > 1 && (
				<div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
					<Tag size="small" variant={cat === "all" ? "solid" : "outlined"} color="app-teal" onClick={() => setCat("all")}>
						全部 ({items.length})
					</Tag>
					{cats.map((c, idx) => (
						<Tag key={c} size="small" variant={cat === c ? "solid" : "soft"} color={TAG_COLORS[idx % TAG_COLORS.length]} onClick={() => setCat(cat === c ? "all" : c)}>
							{c}
						</Tag>
					))}
				</div>
			)}

			{filtered.length === 0 ? (
				<Card type="dashed" className="ij-widget-card">
					<NoData variant="default" size="small" title="暂无时间轴记录" />
				</Card>
			) : (
				<div style={{ display: "grid", gap: 16 }}>
					{filtered.map((item, idx) => (
						<Card key={item.title + idx} pattern={PATTERNS[idx % PATTERNS.length]} className="ij-widget-card" style={{ display: "grid", gap: 8 }}>
							<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
								<div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
									<Tag size="small" variant="solid" color="app-teal">{item.date}</Tag>
									{item.category && <Tag size="small" variant="soft" color="app-yellow">{item.category}</Tag>}
									{item.featured && <Tag size="small" variant="solid" color="app-orange">重点节点</Tag>}
								</div>
								{item.location && <span style={{ fontSize: 12, color: "var(--ij-ink-soft)" }}>{item.location}</span>}
							</div>
							<h3 style={{ margin: 0, fontSize: 17, fontWeight: 900, color: "var(--ij-ink-strong)" }}>{item.title}</h3>
							{item.subtitle && <div style={{ fontSize: 13, fontWeight: 700, color: "var(--ij-mint)" }}>{item.subtitle}</div>}
							{item.description && <p style={{ margin: 0, fontSize: 13.5, color: "var(--ij-ink)", lineHeight: 1.7 }}>{item.description}</p>}
							{item.highlights && item.highlights.length > 0 && (
								<ul style={{ margin: "4px 0 0", paddingLeft: 18, fontSize: 13, color: "var(--ij-ink-soft)", display: "grid", gap: 4 }}>
									{item.highlights.map((h, hi) => <li key={hi}>{h}</li>)}
								</ul>
							)}
							{item.tags && item.tags.length > 0 && (
								<div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
									{item.tags.map((t) => <Tag key={t} size="small" variant="outlined" color="brown">#{t}</Tag>)}
								</div>
							)}
						</Card>
					))}
				</div>
			)}
		</div>
	);
};

/* ==================== 3. Projects (项目集) ==================== */
export const IslandProjectsView: React.FC<{
	title: string;
	description: string;
	items: ProjectItem[];
}> = ({ title, description, items }) => {
	const [cat, setCat] = useState("all");
	const cats = useMemo(() => Array.from(new Set(items.map((i) => i.category || "项目"))), [items]);
	const filtered = cat === "all" ? items : items.filter((i) => (i.category || "项目") === cat);
	const phaseMap: Record<string, { label: string; color: TagColor }> = {
		shipped: { label: "已发布", color: "app-green" },
		building: { label: "开发中", color: "app-orange" },
		exploring: { label: "探索中", color: "purple" },
	};

	return (
		<div style={{ display: "grid", gap: 20 }}>
			<div className="ij-tape-wrap">
				<span className="ij-washi-tape" aria-hidden="true" />
				<div className="ij-torn-card" style={{ padding: "22px 24px" }}>
					<h1 className="ij-welcome-title">
						<IslandIcon name="projects" size={24} />
						<span>{title}</span>
					</h1>
					<p className="ij-welcome-sub">{description || `共展示 ${items.length} 个自研与折腾作品。`}</p>
				</div>
				<div className="ij-torn-edge" aria-hidden="true" />
			</div>

			{cats.length > 1 && (
				<div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
					<Tag size="small" variant={cat === "all" ? "solid" : "outlined"} color="app-teal" onClick={() => setCat("all")}>
						全部 ({items.length})
					</Tag>
					{cats.map((c, idx) => (
						<Tag key={c} size="small" variant={cat === c ? "solid" : "soft"} color={TAG_COLORS[idx % TAG_COLORS.length]} onClick={() => setCat(cat === c ? "all" : c)}>
							{c}
						</Tag>
					))}
				</div>
			)}

			{filtered.length === 0 ? (
				<Card type="dashed" className="ij-widget-card">
					<NoData variant="default" size="small" title="暂无项目" />
				</Card>
			) : (
				<div className="ij-post-grid">
					{filtered.map((p, idx) => {
						const ph = phaseMap[p.phase] || phaseMap.shipped;
						return (
							<Card key={p.key || p.title + idx} pattern={PATTERNS[idx % PATTERNS.length]} hoverable className="ij-post-card">
								{p.cover && (
									<div className="ij-post-cover-wrap ij-media-cover">
										<IslandCoverImage src={p.cover} alt={p.title} icon="code"/>
									</div>
								)}
								<div className="ij-post-meta-top">
									<div style={{ display: "flex", gap: 6 }}>
										<Tag size="small" variant="solid" color={ph.color}>{ph.label}</Tag>
										{p.category && <Tag size="small" variant="soft" color="app-teal">{p.category}</Tag>}
									</div>
									{p.year && <span style={{ fontSize: 12, color: "var(--ij-ink-soft)" }}>{p.year}</span>}
								</div>
								<h3 className="ij-post-title">{p.title}</h3>
								<p className="ij-post-excerpt">{p.summary}</p>
								<div className="ij-post-footer">
									<div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
										{(p.technologies || []).slice(0, 3).map((t) => (
											<Tag key={t} size="small" variant="outlined" color="brown">{t}</Tag>
										))}
									</div>
									<div style={{ display: "flex", gap: 8 }}>
										{p.website && (
											<a href={p.website} target="_blank" rel="noopener noreferrer" style={{ color: "var(--ij-mint)", fontWeight: 800 }}>
												访问
											</a>
										)}
										{p.repository && (
											<a href={p.repository} target="_blank" rel="noopener noreferrer" style={{ color: "var(--ij-ink-strong)", fontWeight: 800 }}>
												源码
											</a>
										)}
									</div>
								</div>
							</Card>
						);
					})}
				</div>
			)}
		</div>
	);
};

/* ==================== 4. Changelog (更新日志) ==================== */
export const IslandChangelogView: React.FC<{
	items: (PublicChangelogItem & { html?: string })[];
	siteStartDate: string;
}> = ({ items, siteStartDate }) => {
	const [cat, setCat] = useState("all");
	const catMap: Record<string, { label: string; color: TagColor }> = {
		milestone: { label: "里程碑", color: "app-orange" },
		feat: { label: "新功能", color: "app-teal" },
		design: { label: "视觉设计", color: "app-pink" },
		fix: { label: "修复优化", color: "app-green" },
	};
	const filtered = cat === "all" ? items : items.filter((i) => i.category === cat);

	return (
		<div style={{ display: "grid", gap: 20 }}>
			<div className="ij-tape-wrap">
				<span className="ij-washi-tape ij-washi-tape--peach" aria-hidden="true" />
				<div className="ij-torn-card" style={{ padding: "22px 24px" }}>
					<h1 className="ij-welcome-title">
						<IslandIcon name="changelog" size={24} />
						<span>海岛建站更新日志</span>
					</h1>
					<p className="ij-welcome-sub">
						启航于 {siteStartDate} · 共记录 {items.length} 次版本演进与打磨。
					</p>
				</div>
				<div className="ij-torn-edge" aria-hidden="true" />
			</div>

			<div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
				<Tag size="small" variant={cat === "all" ? "solid" : "outlined"} color="app-teal" onClick={() => setCat("all")}>
					全部 ({items.length})
				</Tag>
				{Object.entries(catMap).map(([k, v]) => (
					<Tag key={k} size="small" variant={cat === k ? "solid" : "soft"} color={v.color} onClick={() => setCat(cat === k ? "all" : k)}>
						{v.label}
					</Tag>
				))}
			</div>

			{filtered.length === 0 ? (
				<Card type="dashed" className="ij-widget-card">
					<NoData variant="default" size="small" title="暂无更新日志" />
				</Card>
			) : (
				<div style={{ display: "grid", gap: 16 }}>
					{filtered.map((item, idx) => {
						const cm = catMap[item.category] || catMap.feat;
						return (
							<Card key={item.id || idx} pattern={PATTERNS[idx % PATTERNS.length]} className="ij-widget-card" style={{ display: "grid", gap: 10 }}>
								<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
									<div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
										<Tag size="small" variant="solid" color={cm.color}>{item.version}</Tag>
										<Tag size="small" variant="soft" color={cm.color}>{cm.label}</Tag>
										{item.is_pinned && <Tag size="small" variant="solid" color="app-yellow">置顶</Tag>}
									</div>
									<span style={{ fontSize: 12, color: "var(--ij-ink-soft)" }}>{item.release_date}</span>
								</div>
								<h3 style={{ margin: 0, fontSize: 17, fontWeight: 900, color: "var(--ij-ink-strong)" }}>{item.title}</h3>
								{item.html ? (
									<div className="ij-prose custom-md" style={{ fontSize: 14 }} dangerouslySetInnerHTML={{ __html: item.html }} />
								) : (
									<p style={{ margin: 0, fontSize: 13.5, color: "var(--ij-ink)" }}>{item.content}</p>
								)}
							</Card>
						);
					})}
				</div>
			)}
		</div>
	);
};

/* ==================== 5. Bills (建站账单) ==================== */
export const IslandBillsView: React.FC<{ payload: PublicBillsPayload }> = ({ payload }) => {
	const [mounted, setMounted] = useState(false);
	useEffect(() => {
		setMounted(true);
	}, []);
	const { items, summary } = payload;
	const cycleLabel: Record<string, string> = { yearly: "按年续费", monthly: "按月续费", one_time: "一次性投入" };
	const chartSeries: ChartSeries[] = [
		{
			name: "费用构成",
			data: summary.categories.map((c) => ({ name: c.label || c.category, value: Number(c.amount.toFixed(2)) })),
		},
	];

	return (
		<div className="ij-bills-root" style={{ display: "grid", gap: 20 }}>
			<div className="ij-tape-wrap">
				<span className="ij-washi-tape ij-washi-tape--amber" aria-hidden="true" />
				<div className="ij-torn-card" style={{ padding: "22px 24px" }}>
					<h1 className="ij-welcome-title">
						<IslandIcon name="bills" size={24} />
						<span>海岛透明账本</span>
					</h1>
					<p className="ij-welcome-sub">把小站的域名、服务器与图床开销都清晰记在手账里。</p>
				</div>
				<div className="ij-torn-edge" aria-hidden="true" />
			</div>

			<div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 14 }}>
				<Card pattern="app-yellow" className="ij-widget-card" style={{ textAlign: "center" }}>
					<CountUp end={Math.round(summary.yearly_recurring)} isCounting duration={1} variant="island" size="middle" prefix="¥" />
					<div className="ij-stat-label">年化固定运维</div>
				</Card>
				<Card pattern="app-teal" className="ij-widget-card" style={{ textAlign: "center" }}>
					<CountUp end={Math.round(summary.monthly_avg)} isCounting duration={1.1} variant="island" size="middle" prefix="¥" />
					<div className="ij-stat-label">折合月均开销</div>
				</Card>
				<Card pattern="app-pink" className="ij-widget-card" style={{ textAlign: "center" }}>
					<CountUp end={Math.round(summary.one_time_total)} isCounting duration={1.1} variant="island" size="middle" prefix="¥" />
					<div className="ij-stat-label">一次性投入</div>
				</Card>
				<Card pattern="app-green" className="ij-widget-card" style={{ textAlign: "center" }}>
					<CountUp end={summary.count} isCounting duration={1} variant="island" size="middle" suffix="项" />
					<div className="ij-stat-label">公开账目</div>
				</Card>
			</div>

			{mounted && summary.categories.length > 0 && (
				<Card pattern="default" className="ij-widget-card">
					<div style={{ marginBottom: 10 }}>
						<Title variant="tab" size="small" color="app-teal">
							开销类别占比
						</Title>
					</div>
					<Chart type="ring" height={240} series={chartSeries} showLabels={true} />
				</Card>
			)}

			<Title variant="ribbon" size="small" color="app-yellow">
				账目明细 ({items.length})
			</Title>

			{items.length === 0 ? (
				<Card type="dashed" className="ij-widget-card">
					<NoData variant="default" size="small" title="暂无公开账单" />
				</Card>
			) : (
				<div className="ij-post-grid">
					{items.map((b, idx) => (
						<Card key={b.id || idx} pattern={PATTERNS[idx % PATTERNS.length]} className="ij-widget-card" style={{ display: "grid", gap: 6 }}>
							<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
								<strong style={{ fontSize: 15, color: "var(--ij-ink-strong)" }}>{b.name}</strong>
								<Tag size="small" variant="solid" color="app-orange">
									{b.currency || "¥"} {b.amount.toFixed(2)}
								</Tag>
							</div>
							<div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
								<Tag size="small" variant="soft" color="app-teal">{b.category_label || b.category}</Tag>
								<Tag size="small" variant="outlined" color="brown">{cycleLabel[b.billing_cycle] || b.billing_cycle}</Tag>
							</div>
							{b.provider && <div style={{ fontSize: 12, color: "var(--ij-ink-soft)" }}>服务商：{b.provider}</div>}
							{b.note && <div style={{ fontSize: 12.5, color: "var(--ij-ink)" }}>{b.note}</div>}
						</Card>
					))}
				</div>
			)}
		</div>
	);
};

/* ==================== 6. Sponsors (赞助鸣谢) ==================== */
export const IslandSponsorsView: React.FC<{ items: { name: string; message: string }[] }> = ({ items }) => (
	<div style={{ display: "grid", gap: 20 }}>
		<div className="ij-tape-wrap">
			<span className="ij-washi-tape ij-washi-tape--peach" aria-hidden="true" />
			<div className="ij-torn-card" style={{ padding: "22px 24px" }}>
				<h1 className="ij-welcome-title">
					<IslandIcon name="sponsors" size={24} />
					<span>赞助与温暖鸣谢</span>
				</h1>
				<p className="ij-welcome-sub">感谢每一位为这座小岛送上咖啡与鼓励的朋友。</p>
			</div>
			<div className="ij-torn-edge" aria-hidden="true" />
		</div>
		{items.length === 0 ? (
			<Card type="dashed" className="ij-widget-card">
				<NoData variant="default" size="small" title="暂无公开鸣谢记录" />
			</Card>
		) : (
			<div className="ij-post-grid">
				{items.map((item, idx) => (
					<Card key={item.name + idx} pattern={PATTERNS[idx % PATTERNS.length]} className="ij-widget-card" style={{ display: "grid", gap: 6 }}>
						<div style={{ display: "flex", alignItems: "center", gap: 8 }}>
							<IslandIcon name="heart" size={18} />
							<strong style={{ fontSize: 15.5, color: "var(--ij-ink-strong)" }}>{item.name}</strong>
						</div>
						<p style={{ margin: 0, fontSize: 13.5, color: "var(--ij-ink-soft)" }}>{item.message || "谢谢你的暖心支持"}</p>
					</Card>
				))}
			</div>
		)}
	</div>
);

/* ==================== 7. RSS / Atom Feed Guide ==================== */
export const IslandFeedView: React.FC<{ type: "rss" | "atom"; feedUrl: string }> = ({ type, feedUrl }) => {
	const copyUrl = async () => {
		try {
			await navigator.clipboard.writeText(feedUrl);
			Notification.success({ message: "订阅地址已复制", description: "粘贴到任意 RSS 阅读器即可订阅" });
		} catch {
			Notification.info({ message: "请手动复制下方地址" });
		}
	};
	return (
		<div style={{ display: "grid", gap: 20 }}>
			<div className="ij-tape-wrap">
				<span className="ij-washi-tape" aria-hidden="true" />
				<div className="ij-torn-card" style={{ padding: "24px 26px" }}>
					<h1 className="ij-welcome-title">
						<IslandIcon name="rss" size={24} />
						<span>{type === "rss" ? "RSS 订阅指南" : "Atom 订阅指南"}</span>
					</h1>
					<p className="ij-welcome-sub">使用 Follow、Inoreader、NetNewsWire 或任意阅读器订阅本站最新文章。</p>
				</div>
				<div className="ij-torn-edge" aria-hidden="true" />
			</div>

			<Card pattern="app-yellow" className="ij-widget-card" style={{ display: "grid", gap: 14 }}>
				<Title variant="tab" size="small" color="app-yellow">
					订阅源地址
				</Title>
				<div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
					<code style={{ padding: "8px 14px", borderRadius: 12, background: "var(--ij-paper)", border: "1.5px solid var(--ij-border)", fontSize: 13.5, flex: 1 }}>
						{feedUrl}
					</code>
					<Button type="primary" size="small" onClick={copyUrl} icon={<IslandIcon name="copy" size={15} />}>
						复制地址
					</Button>
					<a href={feedUrl} target="_blank" rel="noopener noreferrer">
						<Button type="default" size="small" icon={<IslandIcon name="link" size={15} />}>
							直接打开 XML
						</Button>
					</a>
				</div>
			</Card>
		</div>
	);
};
