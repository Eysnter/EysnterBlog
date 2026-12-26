import React, { useEffect, useMemo, useState } from "react";
import { Avatar, Button, Card, Divider, Input, Modal, NoData, Notification, Tag, Title, type CardProps, type TagColor } from "animal-island-ui";
import { IslandIcon } from "./IslandIcon";
import { orderIslandCenterModules, type IslandCenterModuleItem } from "./island-center-modules";
import "./island-friend-widgets.css";

export interface IslandFriendCardItem {
	id: number;
	centerCardInstance?: string;
	name: string;
	url: string;
	avatar?: string;
	description: string;
	tags: string[];
	rss_url?: string | null;
	rss_status?: string | null;
	is_recommended?: boolean;
	last_article_title?: string | null;
	last_article_at?: string | null;
}

export interface IslandSiteCardPayload {
	name: string;
	url: string;
	avatar: string;
	desc: string;
	rss: string;
}

interface IslandFriendsViewProps {
	friends: IslandFriendCardItem[];
	allTags: string[];
	siteCard: IslandSiteCardPayload;
	initialView?: string;
	initialTag?: string;
	centerItems?: readonly IslandCenterModuleItem[];
}

const PATTERNS: NonNullable<CardProps["pattern"]>[] = [
	"default",
	"app-teal",
	"app-yellow",
	"app-pink",
	"app-green",
	"app-blue",
];
const TAG_COLORS: TagColor[] = ["app-teal", "app-pink", "app-yellow", "app-green", "app-blue", "app-orange", "purple"];

export const IslandFriendsView: React.FC<IslandFriendsViewProps> = ({
	friends,
	allTags,
	siteCard,
	initialView = "all", initialTag = "", centerItems,
}) => {
	const [mounted, setMounted] = useState(false);
	const [search, setSearch] = useState("");
	const [activeTag, setActiveTag] = useState(allTags.includes(initialTag)?initialTag:"");
	const [activeView,setActiveView]=useState(["recommended","rss","unsubscribed"].includes(initialView)?initialView:"all");
	const [applyOpen, setApplyOpen] = useState(false);
	const [submitting, setSubmitting] = useState(false);

	// Apply form state
	const [name, setName] = useState("");
	const [siteUrl, setSiteUrl] = useState("");
	const [avatarUrl, setAvatarUrl] = useState("");
	const [rssUrl, setRssUrl] = useState("");
	const [email, setEmail] = useState("");
	const [tagsInput, setTagsInput] = useState("");
	const [desc, setDesc] = useState("");
	const [note, setNote] = useState("");

	// Status lookup
	const [statusUrl, setStatusUrl] = useState("");
	const [statusMsg, setStatusMsg] = useState("");

	useEffect(() => {
		setMounted(true);
	}, []);

	const filtered = useMemo(() => {
		const q = search.trim().toLowerCase();
		return friends.filter((f) => {
			if (activeTag && !f.tags.includes(activeTag)) return false;
			const hasRss=f.rss_status==="ok"||Boolean(f.rss_url);
			if(activeView==="recommended"&&!f.is_recommended)return false;
			if(activeView==="rss"&&!hasRss)return false;
			if(activeView==="unsubscribed"&&hasRss)return false;
			if (!q) return true;
			return (
				f.name.toLowerCase().includes(q) ||
				f.description.toLowerCase().includes(q) ||
				f.url.toLowerCase().includes(q) ||
				f.tags.some((t) => t.toLowerCase().includes(q))
			);
		});
	}, [friends, activeTag, search, activeView]);

	const copySiteInfo = async (fmt: "text" | "yaml" | "json") => {
		const content =
			fmt === "json"
				? JSON.stringify(siteCard, null, 2)
				: fmt === "yaml"
					? `name: ${siteCard.name}\nurl: ${siteCard.url}\navatar: ${siteCard.avatar}\ndesc: ${siteCard.desc}\nrss: ${siteCard.rss}`
					: `站点名称：${siteCard.name}\n站点地址：${siteCard.url}\n站点头像：${siteCard.avatar}\n站点简介：${siteCard.desc}\nRSS 地址：${siteCard.rss}`;
		try {
			await navigator.clipboard.writeText(content);
			Notification.success({ message: `已复制 ${fmt.toUpperCase()} 格式名片`, description: "欢迎交换友链" });
		} catch {
			Notification.info({ message: "复制失败，请手动选中复制" });
		}
	};

	const submitApply = async (e: React.SyntheticEvent<HTMLFormElement>) => {
		e.preventDefault();
		if (!name.trim() || !siteUrl.trim() || !desc.trim()) {
			Notification.warning({ message: "请填写完整必填项", description: "站点名称、链接与简介不能为空" });
			return;
		}
		setSubmitting(true);
		try {
			const resp = await fetch("/api/friends/apply/", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					apply_type: "new",
					name: name.trim(),
					url: siteUrl.trim(),
					avatar_url: avatarUrl.trim() || null,
					rss_url: rssUrl.trim() || null,
					email: email.trim() || null,
					tags: tagsInput.trim() || null,
					description: desc.trim(),
					note: note.trim() || null,
					website_hp: null,
				}),
			});
			const data = await resp.json().catch(() => ({}));
			if (!resp.ok) {
				Notification.error({ message: "提交失败", description: data.detail || data.message || "请检查输入格式" });
				return;
			}
			Notification.success({
				message: `申请已寄出（#${data.id || ""}）`,
				description: data.message || "站长审核通过后将展示在友人账",
			});
			setApplyOpen(false);
			setName("");
			setSiteUrl("");
			setAvatarUrl("");
			setRssUrl("");
			setDesc("");
			setNote("");
		} catch {
			Notification.error({ message: "网络异常", description: "请稍后重试" });
		} finally {
			setSubmitting(false);
		}
	};

	const checkStatus = async () => {
		const u = statusUrl.trim();
		if (!u) return;
		try {
			const resp = await fetch(`/api/friends/apply-status/?url=${encodeURIComponent(u)}`);
			const data = await resp.json();
			if (!data.found) {
				setStatusMsg(data.message || "未查询到该站点的申请记录");
				return;
			}
			const label =
				data.status === "approved"
					? "已通过并收录在友人账"
					: data.status === "rejected"
						? `未通过：${data.review_note || "请检查站点信息后重试"}`
						: "审核中（已送达站长后台）";
			setStatusMsg(`${data.name || u} · ${label}`);
		} catch {
			setStatusMsg("查询服务暂不可用");
		}
	};

	const orderedModules: Record<string, React.ReactNode> = {
		"center-friends-hero": (<>{/* Torn-paper Hero */}
			<div className="ij-tape-wrap">
				<span className="ij-washi-tape ij-washi-tape--amber" aria-hidden="true" />
				<div className="ij-torn-card" data-center-card="friends-hero" style={{ padding: "22px 24px" }}>
					<div className="ij-welcome-row">
						<div>
							<h1 className="ij-welcome-title">
								<IslandIcon name="friends" size={24} />
								<span>海岛友人账</span>
							</h1>
							<p className="ij-welcome-sub">
								收录 {friends.length} 位同行岛民的独立博客，欢迎寄来明信片申请交换友链。
							</p>
						</div>
						<div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
							<a href="/circle/">
								<Button type="default" size="small" icon={<IslandIcon name="circle" size={15} />}>
									逛朋友圈
								</Button>
							</a>
							<Button type="primary" size="small" onClick={() => setApplyOpen(true)} icon={<IslandIcon name="send" size={15} />}>
								申请加入友人账
							</Button>
						</div>
					</div>
				</div>
				<div className="ij-torn-edge" aria-hidden="true" />
			</div></>),
		"center-friends-site-card": (<>{/* Site Card Copy + Status Check */}
			<Card pattern="app-yellow" className="ij-widget-card">
				<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
					<span className="ij-widget-head-title" style={{ fontSize: 14, fontWeight: 800 }}>
						<IslandIcon name="bookmark" size={18} />
						<span>本站友链明信片</span>
					</span>
					<div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
						<Button size="small" type="default" onClick={() => copySiteInfo("text")} icon={<IslandIcon name="copy" size={14} />}>
							文本
						</Button>
						<Button size="small" type="default" onClick={() => copySiteInfo("yaml")}>
							YAML
						</Button>
						<Button size="small" type="default" onClick={() => copySiteInfo("json")}>
							JSON
						</Button>
					</div>
				</div>
				<div style={{ display: "grid", gap: 4, fontSize: 12.5, color: "var(--ij-ink-soft)" }}>
					<div><strong>名称：</strong>{siteCard.name} · <strong>地址：</strong>{siteCard.url}</div>
					<div><strong>简介：</strong>{siteCard.desc}</div>
					<div><strong>RSS：</strong>{siteCard.rss}</div>
				</div>
			</Card></>),
		"center-friends-filter": (<>{/* Search & Tag Filter */}
			<div id="ij-friend-results" data-center-card="friends-filter" style={{ display: "grid", gap: 10 }}>
				<div className="ij-comment-inputs">
					<Input
						value={search}
						onChange={(e) => setSearch(e.target.value)}
						placeholder="搜索友链名称、简介、域名或标签..."
						allowClear
						onClear={() => setSearch("")}
						prefix={<IslandIcon name="search" size={16} />}
					/>
				</div>
				<div className="ij-source-filter-group">
					{[["all","全部"],["recommended","推荐"],["rss","已订阅"],["unsubscribed","待订阅"]].map(([key,label])=><button className="ij-source-filter" key={key} type="button" aria-pressed={activeView===key} onClick={()=>setActiveView(key)}>{label}</button>)}
				</div>
				{allTags.length > 0 && (
					<div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
						<Tag
							size="small"
							variant={activeTag === "" ? "solid" : "outlined"}
							color="app-teal"
							onClick={() => setActiveTag("")}
						>
							全部 ({friends.length})
						</Tag>
						{allTags.map((t, i) => (
							<Tag
								key={t}
								size="small"
								variant={activeTag === t ? "solid" : "soft"}
								color={TAG_COLORS[i % TAG_COLORS.length]}
								onClick={() => setActiveTag(activeTag === t ? "" : t)}
							>
								#{t}
							</Tag>
						))}
					</div>
				)}
			</div></>),
		"center-friends-list": (<>{/* Friend Cards 2-Column Grid */}
			<Title variant="ribbon" size="small" color="app-teal">
				同行伙伴 ({filtered.length})
			</Title>

			{filtered.length === 0 ? (
				<Card type="dashed" className="ij-widget-card">
					<NoData variant="search" size="small" title="没有找到匹配的友链" />
				</Card>
			) : (
				<div className="ij-post-grid">
					{filtered.map((friend, idx) => (
						<a
							key={friend.id || friend.url}
							href={friend.url}
							target="_blank"
							rel="noopener noreferrer"
							style={{ display: "block" }}
						>
							<Card pattern={PATTERNS[idx % PATTERNS.length]} hoverable className="ij-post-card" data-center-card="friends-card" data-center-card-instance={friend.centerCardInstance}>
								<div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
									<Avatar size={50} src={friend.avatar || undefined} alt={friend.name}>
										{friend.name.slice(0, 1)}
									</Avatar>
									<div style={{ minWidth: 0, flex: 1 }}>
										<div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
											<strong style={{ fontSize: 15.5, color: "var(--ij-ink-strong)" }} className="ij-marker-link">
												{friend.name}
											</strong>
											{friend.is_recommended && (
												<Tag size="small" variant="solid" color="app-orange">
													推荐
												</Tag>
											)}
											{friend.rss_url && (
												<Tag size="small" variant="soft" color="app-teal">
													RSS
												</Tag>
											)}
										</div>
										<div style={{ fontSize: 11.5, color: "var(--ij-ink-soft)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
											{friend.url.replace(/^https?:\/\//, "")}
										</div>
									</div>
								</div>

								<p className="ij-post-excerpt" style={{ marginBottom: 10 }}>
									{friend.description || "一位热爱记录与分享的独立博主。"}
								</p>

								<div className="ij-post-footer">
									<div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
										{friend.tags.slice(0, 3).map((tag, ti) => (
											<Tag key={tag} size="small" variant="outlined" color={TAG_COLORS[(idx + ti) % TAG_COLORS.length]}>
												{tag}
											</Tag>
										))}
									</div>
									{friend.last_article_at && (
										<span style={{ fontSize: 11.5 }}>最近更新 {friend.last_article_at.slice(0, 10)}</span>
									)}
								</div>
							</Card>
						</a>
					))}
				</div>
			)}</>),
		"center-friends-apply": (<><Divider type="dashed-brown" />

			{/* Application Status Lookup */}
			<Card pattern="default" className="ij-widget-card" data-center-card="friends-apply">
				<div className="ij-widget-head">
					<span className="ij-widget-head-title">
						<IslandIcon name="search" size={17} />
						<span>查询友链申请进度</span>
					</span>
				</div>
				<div className="ij-comment-inputs" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
					<div style={{ flex: 1, minWidth: 220 }}>
						<Input
							value={statusUrl}
							onChange={(e) => setStatusUrl(e.target.value)}
							placeholder="输入申请时填写的站点网址，如 https://example.com"
						/>
					</div>
					<Button type="primary" size="small" onClick={checkStatus}>
						查询进度
					</Button>
				</div>
				{statusMsg && (
					<div style={{ marginTop: 10, fontSize: 13, fontWeight: 700, color: "var(--ij-mint)" }}>
						{statusMsg}
					</div>
				)}
			</Card></>),
	};
	return (
		<div style={{ display: "grid", gap: 20 }}>
			{orderIslandCenterModules(centerItems, Object.keys(orderedModules)).map(id=>(
				<div key={id} data-island-center-module={id} style={{display:"contents"}}>{orderedModules[id]}</div>
			))}
			{mounted && (
				<Modal
					open={applyOpen}
					variant="game"
					typewriter={false}
					width={560}
					title={
						<span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
							<IslandIcon name="send" size={20} />
							<span>申请交换海岛友链</span>
						</span>
					}
					footer={null}
					onClose={() => setApplyOpen(false)}
				>
					<form onSubmit={submitApply} className="ij-comment-inputs" style={{ display: "grid", gap: 10 }}>
						<Input value={name} onChange={(e) => setName(e.target.value)} placeholder="站点名称 *" required />
						<Input type="url" value={siteUrl} onChange={(e) => setSiteUrl(e.target.value)} placeholder="站点链接 https://... *" required />
						<Input type="url" value={avatarUrl} onChange={(e) => setAvatarUrl(e.target.value)} placeholder="站点头像 URL（选填）" />
						<Input type="url" value={rssUrl} onChange={(e) => setRssUrl(e.target.value)} placeholder="RSS 订阅地址（填写后自动加入朋友圈）" />
						<div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
							<Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="联系邮箱（选填）" />
							<Input value={tagsInput} onChange={(e) => setTagsInput(e.target.value)} placeholder="标签（逗号分隔）" />
						</div>
						<textarea
							className="ij-textarea"
							style={{ minHeight: 74 }}
							value={desc}
							onChange={(e) => setDesc(e.target.value)}
							placeholder="站点简介 *（一句话介绍你的博客）"
							required
						/>
						<Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="给站长的悄悄话（选填）" />
						<div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
							<Button type="default" size="small" onClick={() => setApplyOpen(false)}>
								取消
							</Button>
							<Button type="primary" size="small" htmlType="submit" loading={submitting}>
								寄出友链申请
							</Button>
						</div>
					</form>
				</Modal>
			)}
		</div>
	);
};
