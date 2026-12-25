import React, { useEffect, useMemo, useState } from "react";
import { Button, Card, Input, Modal, NoData, Tag, Title, type CardProps } from "animal-island-ui";
import { IslandIcon } from "./IslandIcon";
import type { AlbumGroup, AlbumIndexItem } from "@/types/album";

const PATTERNS: NonNullable<CardProps["pattern"]>[] = ["default", "app-pink", "app-teal", "app-yellow", "app-green", "app-orange"];

export const IslandAlbumsIndexView: React.FC<{
	title: string;
	description: string;
	albums: AlbumIndexItem[];
}> = ({ title, description, albums }) => {
	const [query, setQuery] = useState("");
	const filtered = useMemo(() => {
		const q = query.trim().toLowerCase();
		if (!q) return albums;
		return albums.filter(
			(a) =>
				a.title.toLowerCase().includes(q) ||
				(a.description || "").toLowerCase().includes(q) ||
				(a.location || "").toLowerCase().includes(q) ||
				(a.tags || []).some((t) => t.toLowerCase().includes(q)),
		);
	}, [albums, query]);

	return (
		<div style={{ display: "grid", gap: 20 }}>
			<div className="ij-tape-wrap">
				<span className="ij-washi-tape ij-washi-tape--peach" aria-hidden="true" />
				<div className="ij-torn-card" style={{ padding: "22px 24px" }}>
					<div className="ij-welcome-row">
						<div>
							<h1 className="ij-welcome-title">
								<IslandIcon name="albums" size={24} />
								<span>{title}</span>
							</h1>
							<p className="ij-welcome-sub">{description || `共珍藏 ${albums.length} 本光影拍立得相册。`}</p>
						</div>
						<Tag size="medium" variant="soft" color="app-pink">
							{albums.length} 本相册
						</Tag>
					</div>
				</div>
				<div className="ij-torn-edge" aria-hidden="true" />
			</div>

			<div className="ij-comment-inputs">
				<Input
					value={query}
					onChange={(e) => setQuery(e.target.value)}
					placeholder="搜索相册名称、地点或标签..."
					allowClear
					onClear={() => setQuery("")}
					prefix={<IslandIcon name="search" size={16} />}
				/>
			</div>

			{filtered.length === 0 ? (
				<Card type="dashed" className="ij-widget-card">
					<NoData variant="default" size="small" title="暂无相册" />
				</Card>
			) : (
				<div className="ij-post-grid">
					{filtered.map((alb, idx) => (
						<a key={alb.id} href={`/albums/${alb.id}/`} style={{ display: "block" }}>
							<Card pattern={PATTERNS[idx % PATTERNS.length]} hoverable className="ij-post-card">
								{alb.cover && (
									<div className="ij-post-cover-wrap">
										<img src={alb.cover} alt={alb.title} loading="lazy" referrerPolicy="no-referrer" />
									</div>
								)}
								<div className="ij-post-meta-top">
									<Tag size="small" variant="soft" color="app-teal">
										{alb.photoCount} 张照片
									</Tag>
									<span className="ij-post-date">
										<IslandIcon name="calendar" size={13} />
										<span>{alb.date}</span>
									</span>
								</div>
								<h3 className="ij-post-title">
									<span className="ij-marker-link">{alb.title}</span>
								</h3>
								{alb.description && <p className="ij-post-excerpt">{alb.description}</p>}
								<div className="ij-post-footer">
									<span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
										<IslandIcon name="map-pin" size={13} />
										<span>{alb.location || "海岛光影"}</span>
									</span>
									<div style={{ display: "flex", gap: 5 }}>
										{(alb.tags || []).slice(0, 2).map((t) => (
											<Tag key={t} size="small" variant="outlined" color="brown">
												#{t}
											</Tag>
										))}
									</div>
								</div>
							</Card>
						</a>
					))}
				</div>
			)}
		</div>
	);
};

export const IslandAlbumDetailView: React.FC<{ album: AlbumGroup }> = ({ album }) => {
	const [mounted, setMounted] = useState(false);
	const [activePhoto, setActivePhoto] = useState<{ src: string; title?: string; description?: string } | null>(null);

	useEffect(() => {
		setMounted(true);
	}, []);

	return (
		<div style={{ display: "grid", gap: 20 }}>
			<div className="ij-tape-wrap">
				<span className="ij-washi-tape" aria-hidden="true" />
				<div className="ij-torn-card" style={{ padding: "22px 24px" }}>
					<div className="ij-welcome-row">
						<div>
							<h1 className="ij-welcome-title">
								<IslandIcon name="albums" size={24} />
								<span>{album.title}</span>
							</h1>
							<p className="ij-welcome-sub">
								{album.description || "光影定格的温暖瞬间。"} · {album.date}
								{album.location ? ` · ${album.location}` : ""}
							</p>
						</div>
						<a href="/albums/">
							<Button type="default" size="small" icon={<IslandIcon name="arrow-left" size={15} />}>
								返回相册列表
							</Button>
						</a>
					</div>
				</div>
				<div className="ij-torn-edge" aria-hidden="true" />
			</div>

			<Title variant="ribbon" size="small" color="app-pink">
				拍立得照片墙 ({album.photos.length})
			</Title>

			{album.photos.length === 0 ? (
				<Card type="dashed" className="ij-widget-card">
					<NoData variant="default" size="small" title="这本相册里还没有照片" />
				</Card>
			) : (
				<div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 16 }}>
					{album.photos.map((photo, idx) => (
						<button
							key={photo.id || idx}
							type="button"
							className="ij-polaroid"
							style={{ textAlign: "left", cursor: "zoom-in" }}
							onClick={() => setActivePhoto({ src: photo.src, title: photo.title || photo.alt, description: photo.description })}
						>
							<img
								src={photo.thumbnail || photo.src}
								alt={photo.alt || photo.title || album.title}
								loading="lazy"
								referrerPolicy="no-referrer"
								style={{ width: "100%", height: 180, objectFit: "cover", borderRadius: 12, display: "block", marginBottom: 8 }}
							/>
							<div style={{ fontSize: 13, fontWeight: 800, color: "var(--ij-ink-strong)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
								{photo.title || photo.alt || `照片 #${idx + 1}`}
							</div>
							{photo.description && (
								<div style={{ fontSize: 11.5, color: "var(--ij-ink-soft)", marginTop: 2 }}>
									{photo.description.slice(0, 48)}
								</div>
							)}
						</button>
					))}
				</div>
			)}

			{mounted && (
				<Modal
					open={Boolean(activePhoto)}
					width={820}
					title={activePhoto?.title || "照片预览"}
					footer={null}
					onClose={() => setActivePhoto(null)}
				>
					{activePhoto && (
						<div style={{ display: "grid", gap: 10 }}>
							<img
								src={activePhoto.src}
								alt={activePhoto.title || ""}
								referrerPolicy="no-referrer"
								style={{ width: "100%", maxHeight: "72vh", objectFit: "contain", borderRadius: 14, display: "block" }}
							/>
							{activePhoto.description && (
								<p style={{ margin: 0, fontSize: 13.5, color: "var(--ij-ink-soft)" }}>{activePhoto.description}</p>
							)}
						</div>
					)}
				</Modal>
			)}
		</div>
	);
};
