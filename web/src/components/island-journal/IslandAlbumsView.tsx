import React, { useEffect, useMemo, useState } from "react";
import { Button, Card, Input, Modal, NoData, Tag, Title, type CardProps } from "animal-island-ui";
import { IslandIcon } from "./IslandIcon";
import { decryptProtectedContent } from "@utils/password-protection";
import type { AlbumGroup, AlbumIndexItem, AlbumPhoto } from "@/types/album";
import type { ProtectedPayload } from "@/types/protectedContent";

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

interface IslandProtectedAlbumViewProps {
	album: Omit<AlbumGroup, "photos" | "layout" | "columns">;
	payload: ProtectedPayload;
	scope: string;
	hint?: string;
}

export const IslandProtectedAlbumView: React.FC<IslandProtectedAlbumViewProps> = ({
	album,
	payload,
	scope,
	hint,
}) => {
	const [password, setPassword] = useState("");
	const [error, setError] = useState("");
	const [unlocking, setUnlocking] = useState(false);
	const [photos, setPhotos] = useState<AlbumPhoto[] | null>(null);

	useEffect(() => {
		try {
			const cached = sessionStorage.getItem(`island_unlock:${scope}`);
			if (cached) {
				const parsed = JSON.parse(cached);
				if (Array.isArray(parsed)) setPhotos(parsed as AlbumPhoto[]);
			}
		} catch {}
	}, [scope]);

	const handleUnlock = async (e: React.SyntheticEvent) => {
		e.preventDefault();
		if (!password.trim()) {
			setError("请输入访问密码");
			return;
		}
		setUnlocking(true);
		setError("");
		try {
			const plaintext = await decryptProtectedContent(payload, password.trim(), scope);
			const parsed = JSON.parse(plaintext);
			if (!Array.isArray(parsed)) throw new Error("invalid");
			setPhotos(parsed as AlbumPhoto[]);
			try {
				sessionStorage.setItem(`island_unlock:${scope}`, plaintext);
			} catch {}
		} catch {
			setError("密码不正确，请再试一次");
		} finally {
			setUnlocking(false);
		}
	};

	if (photos) {
		return <IslandAlbumDetailView album={{ ...album, layout: "grid", columns: 3, photos }} />;
	}

	return (
		<div style={{ display: "grid", gap: 20 }}>
			<div className="ij-tape-wrap">
				<span className="ij-washi-tape ij-washi-tape--peach" aria-hidden="true" />
				<div className="ij-torn-card" style={{ padding: "24px 26px" }}>
					<div className="ij-welcome-row">
						<div>
							<h1 className="ij-welcome-title">
								<IslandIcon name="albums" size={24} />
								<span>{album.title}</span>
							</h1>
							<p className="ij-welcome-sub">
								{album.description || "这是一本加密私密相册，输入密码即可翻阅拍立得照片墙。"}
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

			<Card pattern="app-yellow" className="ij-widget-card" style={{ padding: "28px 24px", maxWidth: 520, margin: "0 auto", width: "100%" }}>
				<form onSubmit={handleUnlock} style={{ display: "grid", gap: 14 }}>
					<div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 16, fontWeight: 900, color: "var(--ij-ink-strong)" }}>
						<IslandIcon name="bookmark" size={20} />
						<span>输入口令解锁相册</span>
					</div>
					{hint && (
						<div style={{ fontSize: 13, color: "var(--ij-ink-soft)", padding: "8px 12px", borderRadius: 12, background: "var(--ij-paper)" }}>
							密码提示：{hint}
						</div>
					)}
					<div className="ij-comment-inputs">
						<Input
							type="password"
							value={password}
							onChange={(e) => setPassword(e.target.value)}
							placeholder="请输入相册访问密码..."
							allowClear
							onClear={() => setPassword("")}
						/>
					</div>
					{error && (
						<div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--error)" }}>{error}</div>
					)}
					<div style={{ display: "flex", justifyContent: "flex-end" }}>
						<Button type="primary" htmlType="submit" disabled={unlocking}>
							{unlocking ? "正在解锁..." : "解锁翻阅"}
						</Button>
					</div>
				</form>
			</Card>
		</div>
	);
};
