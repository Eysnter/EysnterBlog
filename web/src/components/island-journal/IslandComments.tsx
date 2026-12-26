import React, { useCallback, useEffect, useState } from "react";
import { Avatar, Button, Card, Divider, Input, NoData, Notification, Tag, Title } from "animal-island-ui";
import { IslandIcon, type IslandIconName } from "./IslandIcon";

interface CommentNode {
	id: number;
	page_key: string;
	parent_id: number | null;
	nickname: string;
	avatar?: string;
	website?: string;
	content: string;
	mood?: string;
	is_admin?: boolean;
	likes: number;
	created_at: string;
	replies?: CommentNode[];
}

interface IslandCommentsProps {
	pageKey: string;
	pageTitle: string;
	enabled?: boolean;
	requireModeration?: boolean;
}

const MOOD_OPTIONS: { key: string; label: string; icon: IslandIconName }[] = [
	{ key: "", label: "随心留言", icon: "sparkle" },
	{ key: "greeting", label: "登岛打卡", icon: "sailboat" },
	{ key: "thanks", label: "表达感谢", icon: "heart" },
	{ key: "question", label: "提问请教", icon: "compass" },
	{ key: "discuss", label: "交流讨论", icon: "comment" },
	{ key: "cheer", label: "为你加油", icon: "sunflower" },
];

const VISITOR_STORAGE_KEY = "eysnter_nc_visitor";

export const IslandComments: React.FC<IslandCommentsProps> = ({
	pageKey,
	pageTitle,
	enabled = true,
	requireModeration = false,
}) => {
	const guestbook = pageKey === "guestbook";
	const [items, setItems] = useState<CommentNode[]>([]);
	const [total, setTotal] = useState(0);
	const [loading, setLoading] = useState(true);
	const [submitting, setSubmitting] = useState(false);

	const [nickname, setNickname] = useState("");
	const [email, setEmail] = useState("");
	const [website, setWebsite] = useState("");
	const [content, setContent] = useState("");
	const [mood, setMood] = useState("");
	const [replyTo, setReplyTo] = useState<{ id: number; nickname: string } | null>(null);
	const [likedIds, setLikedIds] = useState<Record<number, boolean>>({});

	useEffect(() => {
		try {
			const saved = JSON.parse(localStorage.getItem(VISITOR_STORAGE_KEY) || "null");
			if (saved && typeof saved === "object") {
				if (typeof saved.nickname === "string") setNickname(saved.nickname);
				if (typeof saved.email === "string") setEmail(saved.email);
				if (typeof saved.website === "string") setWebsite(saved.website);
			}
		} catch {}
	}, []);

	const loadComments = useCallback(async () => {
		setLoading(true);
		try {
			const res = await fetch(`/api/comments/?page_key=${encodeURIComponent(pageKey)}`, {
				cache: "no-store",
			});
			if (!res.ok) throw new Error("Failed");
			const data = await res.json();
			setItems(Array.isArray(data.items) ? data.items : []);
			setTotal(Number(data.total || 0));
		} catch {
			setItems([]);
		} finally {
			setLoading(false);
		}
	}, [pageKey]);

	useEffect(() => {
		if (enabled) loadComments();
	}, [enabled, loadComments]);

	const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
		e.preventDefault();
		if (!nickname.trim()) {
			Notification.warning({ message: "请先填写你的称呼", description: "告诉岛主怎么称呼你吧" });
			return;
		}
		if (!content.trim()) {
			Notification.warning({ message: "评论内容不能为空", description: "写下你想说的一句话再发送吧" });
			return;
		}
		setSubmitting(true);
		try {
			try {
				localStorage.setItem(
					VISITOR_STORAGE_KEY,
					JSON.stringify({ nickname: nickname.trim(), email: email.trim(), website: website.trim() }),
				);
			} catch {}

			const res = await fetch("/api/comments/", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					page_key: pageKey,
					page_title: pageTitle,
					nickname: nickname.trim(),
					email: email.trim(),
					website: website.trim(),
					content: content.trim(),
					mood,
					parent_id: replyTo ? replyTo.id : null,
					hp: "",
				}),
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok) {
				Notification.error({
					message: "发送失败",
					description: typeof data.detail === "string" ? data.detail : "请稍后再试",
				});
				return;
			}
			setContent("");
			setReplyTo(null);
			Notification.success({
				message: requireModeration ? "留言已收到，等待岛主审核" : "留言成功投递到海岛邮筒",
				description: requireModeration ? "审核通过后将展示在下方" : "感谢你的温暖交流",
			});
			await loadComments();
		} catch {
			Notification.error({ message: "网络开了小差", description: "请检查连接后重试" });
		} finally {
			setSubmitting(false);
		}
	};

	const handleLike = async (id: number) => {
		if (likedIds[id]) return;
		try {
			const res = await fetch("/api/comments-like/", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ id }),
			});
			if (!res.ok) return;
			const data = await res.json().catch(() => null);
			setLikedIds((prev) => ({ ...prev, [id]: true }));
			const patchTree = (list: CommentNode[]): CommentNode[] =>
				list.map((node) => ({
					...node,
					likes: node.id === id && typeof data?.likes === "number" ? data.likes : node.likes,
					replies: node.replies ? patchTree(node.replies) : [],
				}));
			setItems((prev) => patchTree(prev));
		} catch {}
	};

	const renderNode = (node: CommentNode, depth = 0) => (
		<div
			key={node.id}
			style={{
				marginLeft: depth > 0 ? 22 : 0,
				padding: depth > 0 ? "12px 14px" : "16px 18px",
				borderRadius: 18,
				background: depth > 0 ? "var(--ij-paper)" : "var(--ij-paper-warm)",
				border: "1.5px solid var(--ij-border)",
				display: "grid",
				gap: 10,
			}}
		>
			<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
				<div style={{ display: "flex", alignItems: "center", gap: 10 }}>
					<Avatar size={36} src={node.avatar || undefined} alt={node.nickname}>
						{node.nickname.slice(0, 1)}
					</Avatar>
					<div>
						<div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
							<strong style={{ fontSize: 14, color: "var(--ij-ink-strong)" }}>{node.nickname}</strong>
							{node.is_admin && (
								<Tag size="small" variant="solid" color="app-teal">
									岛主
								</Tag>
							)}
						</div>
						<span style={{ fontSize: 11.5, color: "var(--ij-ink-soft)" }}>
							{(node.created_at || "").replace("T", " ").slice(0, 16)}
						</span>
					</div>
				</div>
				<div style={{ display: "flex", alignItems: "center", gap: 8 }}>
					<button
						type="button"
						className="ij-icon-pill"
						style={{ height: 30, fontSize: 12 }}
						onClick={() => handleLike(node.id)}
					>
						<IslandIcon name="thumbs-up" size={14} />
						<span>{node.likes || 0}</span>
					</button>
					<button
						type="button"
						className="ij-icon-pill"
						style={{ height: 30, fontSize: 12 }}
						onClick={() => {
							setReplyTo({ id: node.id, nickname: node.nickname });
							document.getElementById("ij-comment-textarea")?.focus();
						}}
					>
						<IslandIcon name="reply" size={14} />
						<span>回复</span>
					</button>
				</div>
			</div>
			<div style={{ fontSize: 14, lineHeight: 1.75, color: "var(--ij-ink)", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
				{node.content}
			</div>
			{node.replies && node.replies.length > 0 && (
				<div style={{ display: "grid", gap: 10, marginTop: 4 }}>
					{node.replies.map((child) => renderNode(child, depth + 1))}
				</div>
			)}
		</div>
	);

	return (
		<section id="island-comments">
			<Card pattern="default" className="ij-article-sheet" style={{ display: "grid", gap: 18 }}>
				<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
					<Title variant="ribbon" size="middle" color="app-pink">
						{guestbook ? "海岛来信" : "海岛漂流瓶评论区"} ({total})
					</Title>
					<span style={{ fontSize: 12.5, color: "var(--ij-ink-soft)", fontWeight: 700 }}>
						{requireModeration ? "岛主已开启先审后发" : "投递后即时展示"}
					</span>
				</div>

				{!enabled ? (
					<NoData variant="simple" title={guestbook ? "岛主暂时关闭了留言板" : "岛主暂时关闭了本文评论区"} />
				) : (
					<>
						<form onSubmit={handleSubmit} style={{ display: "grid", gap: 12 }}>
							{replyTo && (
								<div
									style={{
										display: "flex",
										alignItems: "center",
										justifyContent: "space-between",
										padding: "8px 14px",
										borderRadius: 14,
										background: "var(--ij-mint-soft)",
										fontSize: 13,
										fontWeight: 700,
									}}
								>
									<span>正在回复 @{replyTo.nickname}</span>
									<Button type="text" size="small" onClick={() => setReplyTo(null)}>
										取消回复
									</Button>
								</div>
							)}

							<div className="ij-comment-inputs" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
								<label className="ij-comment-field"><span>昵称（必填）</span><Input autoComplete="nickname" aria-required="true"
									value={nickname}
									onChange={(e) => setNickname(e.target.value)}
									placeholder="怎么称呼你"
									maxLength={40}
									prefix={<IslandIcon name="smile" size={16} />}
								/></label>
								<label className="ij-comment-field"><span>邮箱（选填）</span><Input autoComplete="email"
									type="email"
									value={email}
									onChange={(e) => setEmail(e.target.value)}
									placeholder="QQ 匹配头像"
									maxLength={100}
								/></label>
								<label className="ij-comment-field"><span>个人主页（选填）</span><Input autoComplete="url"
									type="url"
									value={website}
									onChange={(e) => setWebsite(e.target.value)}
									placeholder="https://"
									maxLength={200}
									prefix={<IslandIcon name="link" size={15} />}
								/></label>
							</div>

							<div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
								{MOOD_OPTIONS.map((m) => (
									<Tag
										key={m.key || "default"}
										size="small"
										variant={mood === m.key ? "solid" : "soft"}
										color={mood === m.key ? "app-teal" : "app-yellow"}
										onClick={() => setMood(m.key)}
									>
										<span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
											<IslandIcon name={m.icon} size={13} />
											<span>{m.label}</span>
										</span>
									</Tag>
								))}
							</div>

							<textarea
								id="ij-comment-textarea"
								aria-label="留言内容"
								aria-required="true"
								className={guestbook ? "ij-textarea ij-letter-paper" : "ij-textarea"}
								value={content}
								onChange={(e) => setContent(e.target.value)}
								maxLength={1500}
								placeholder={guestbook ? "写封信给岛主，聊聊最近的发现吧……" : "在温暖的手账页留下一句想法、提问或问候吧..."}
							/>

							<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
								<span style={{ fontSize: 12, color: "var(--ij-ink-soft)" }}>{content.length} / 1500</span>
								<Button
									type="primary"
									htmlType="submit"
									loading={submitting}
									icon={<IslandIcon name="send" size={16} />}
								>
									{guestbook ? "投递信件" : "投递评论"}
								</Button>
							</div>
						</form>

						<Divider type="dashed-brown" />

						{loading ? (
							<div style={{ textAlign: "center", padding: 20, fontSize: 13.5, color: "var(--ij-ink-soft)" }}>
								正在打捞岛民留言...
							</div>
						) : items.length === 0 ? (
							<NoData
								variant="default"
								size="small"
								title={guestbook ? "还没有收到来信" : "还没有第一条评论"}
								description={guestbook ? "来寄出第一封信吧" : "快来写下你的第一封海岛漂流瓶吧"}
							/>
						) : (
							<div style={{ display: "grid", gap: 12 }}>{items.map((node) => renderNode(node))}</div>
						)}
					</>
				)}
			</Card>
		</section>
	);
};
