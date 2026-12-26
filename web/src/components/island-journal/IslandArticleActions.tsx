import React from "react";
import { Button, Card, Divider, Notification, Tag } from "animal-island-ui";
import { IslandIcon } from "./IslandIcon";
import ChatPublicShareLink from "../chat/ChatPublicShareLink";
import type { ChatShareDraft } from "../chat/chat-share";

interface NavTarget {
	title: string;
	url: string;
}

export const IslandArticleHeaderActions: React.FC<{
	showCommentsAnchor?: boolean;
	showShare?: boolean;
 chatShare?: ChatShareDraft;
}> = ({ showCommentsAnchor = true, showShare = true, chatShare }) => {
	const [reading, setReading] = React.useState(false);
	React.useEffect(() => {
		if (!reading) return;
		const exit = (event: KeyboardEvent) => {
			if (event.key === "Escape" && !event.defaultPrevented) setReading(false);
		};
		window.addEventListener("keydown", exit);
		return () => window.removeEventListener("keydown", exit);
	}, [reading]);

	const copyLink = async () => {
		try {
			await navigator.clipboard.writeText(window.location.href);
			Notification.success({
				message: "文章链接已复制到剪贴板",
				description: "可以分享给身边的朋友啦",
			});
		} catch {
			Notification.info({ message: "请直接从浏览器地址栏复制链接" });
		}
	};

	return (
		<div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
			<button type="button" className="ij-reading-toggle" aria-pressed={reading} onClick={() => setReading(!reading)}>
				<IslandIcon name="book" size={15} />
				{reading ? "退出专注" : "专注阅读"}
			</button>
			{showCommentsAnchor && (
				<a href="#island-comments">
					<Button type="default" size="small" icon={<IslandIcon name="comment" size={15} />}>
						直达评论
					</Button>
				</a>
			)}
			{chatShare&&<ChatPublicShareLink {...chatShare}/>}
   {showShare && (
				<Button type="default" size="small" onClick={copyLink} icon={<IslandIcon name="copy" size={15} />}>
					复制链接
				</Button>
			)}
		</div>
	);
};

export const IslandArticleNav: React.FC<{
	prev?: NavTarget | null;
	next?: NavTarget | null;
}> = ({ prev, next }) => {
	if (!prev && !next) return null;
	return (
		<>
			<Divider type="ocean-wave" />
			<div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
				{prev ? (
					<a href={prev.url}>
						<Card pattern="app-teal" hoverable className="ij-widget-card">
							<div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 800, marginBottom: 6 }}>
								<IslandIcon name="arrow-left" size={15} />
								<Tag size="small" variant="soft" color="app-teal">
									上一篇手账
								</Tag>
							</div>
							<div style={{ fontSize: 14.5, fontWeight: 800, color: "var(--ij-ink-strong)" }}>{prev.title}</div>
						</Card>
					</a>
				) : (
					<div />
				)}
				{next && (
					<a href={next.url}>
						<Card pattern="app-yellow" hoverable className="ij-widget-card" style={{ textAlign: "right" }}>
							<div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 6, fontSize: 12, fontWeight: 800, marginBottom: 6 }}>
								<Tag size="small" variant="soft" color="app-yellow">
									下一篇手账
								</Tag>
								<IslandIcon name="arrow-right" size={15} />
							</div>
							<div style={{ fontSize: 14.5, fontWeight: 800, color: "var(--ij-ink-strong)" }}>{next.title}</div>
						</Card>
					</a>
				)}
			</div>
		</>
	);
};
