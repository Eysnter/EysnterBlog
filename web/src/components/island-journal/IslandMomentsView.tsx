import React, { useEffect, useMemo, useState } from "react";
import { Avatar, Card, Input, Modal, NoData, Pagination, Tag, Title, type CardProps } from "animal-island-ui";
import { IslandIcon } from "./IslandIcon";

export interface IslandMomentItem {
	id: string | number;
	date: string;
	html: string;
	markdown?: string;
	images?: string[];
	tags?: string[];
	location?: string;
	mood?: string;
}

interface IslandMomentsViewProps {
	title: string;
	description: string;
	authorName: string;
	authorAvatar?: string;
	moments: IslandMomentItem[];
}

const PATTERNS: NonNullable<CardProps["pattern"]>[] = [
	"default",
	"app-yellow",
	"app-teal",
	"app-pink",
	"app-green",
	"app-orange",
];

const PAGE_SIZE = 10;

export const IslandMomentsView: React.FC<IslandMomentsViewProps> = ({
	title,
	description,
	authorName,
	authorAvatar,
	moments,
}) => {
	const [mounted, setMounted] = useState(false);
	const [query, setQuery] = useState("");
	const [page, setPage] = useState(1);
	const [previewImg, setPreviewImg] = useState<string | null>(null);
	const [failedImgs, setFailedImgs] = useState<Record<string, boolean>>({});

	useEffect(() => {
		setMounted(true);
	}, []);

	const filtered = useMemo(() => {
		const q = query.trim().toLowerCase();
		if (!q) return moments;
		return moments.filter((m) => {
			return (
				(m.markdown || "").toLowerCase().includes(q) ||
				(m.html || "").toLowerCase().includes(q) ||
				(m.date || "").toLowerCase().includes(q) ||
				(m.tags || []).some((t) => t.toLowerCase().includes(q))
			);
		});
	}, [moments, query]);

	const paged = useMemo(() => {
		const start = (page - 1) * PAGE_SIZE;
		return filtered.slice(start, start + PAGE_SIZE);
	}, [filtered, page]);

	return (
		<div style={{ display: "grid", gap: 20 }}>
			{/* Torn-paper Diary Header */}
			<div className="ij-tape-wrap">
				<span className="ij-washi-tape ij-washi-tape--peach" aria-hidden="true" />
				<div className="ij-torn-card" style={{ padding: "22px 24px" }}>
					<div className="ij-welcome-row">
						<div>
							<h1 className="ij-welcome-title">
								<IslandIcon name="notebook" size={24} />
								<span>{title}</span>
							</h1>
							<p className="ij-welcome-sub">
								{description || `共记录 ${moments.length} 篇生活碎片与海岛随想。`}
							</p>
						</div>
						<Tag size="medium" variant="soft" color="app-pink">
							共 {moments.length} 条日记
						</Tag>
					</div>
				</div>
				<div className="ij-torn-edge" aria-hidden="true" />
			</div>

			<div className="ij-comment-inputs">
				<Input
					value={query}
					onChange={(e) => {
						setQuery(e.target.value);
						setPage(1);
					}}
					placeholder="检索日记文字、日期或标签..."
					allowClear
					onClear={() => {
						setQuery("");
						setPage(1);
					}}
					prefix={<IslandIcon name="search" size={16} />}
				/>
			</div>

			<Title variant="ribbon" size="small" color="app-pink">
				手账时间线 ({filtered.length})
			</Title>

			{paged.length === 0 ? (
				<Card type="dashed" className="ij-widget-card">
					<NoData variant="default" size="small" title="暂时还没有日记记录" />
				</Card>
			) : (
				<div style={{ display: "grid", gap: 18 }}>
					{paged.map((item, idx) => (
						<div key={item.id} className="ij-tape-wrap">
							{idx % 2 === 0 && <span className="ij-washi-tape ij-washi-tape--amber" aria-hidden="true" />}
							<Card pattern={PATTERNS[idx % PATTERNS.length]} className="ij-widget-card" style={{ padding: "20px 22px" }}>
								<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
									<div style={{ display: "flex", alignItems: "center", gap: 10 }}>
										<Avatar size={38} src={authorAvatar || undefined} alt={authorName}>
											{authorName.slice(0, 1)}
										</Avatar>
										<div>
											<div style={{ fontSize: 14, fontWeight: 800, color: "var(--ij-ink-strong)" }}>{authorName}</div>
											<div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--ij-ink-soft)" }}>
												<IslandIcon name="clock" size={13} />
												<span>{item.date}</span>
												{item.location && <span>· {item.location}</span>}
											</div>
										</div>
									</div>
									{item.tags && item.tags.length > 0 && (
										<div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
											{item.tags.map((t) => (
												<Tag key={t} size="small" variant="soft" color="app-teal">
													#{t}
												</Tag>
											))}
										</div>
									)}
								</div>

								{item.html && (
									<div
										className="ij-prose custom-md"
										style={{ fontSize: 14.5 }}
										dangerouslySetInnerHTML={{ __html: item.html }}
									/>
								)}

								{item.images && item.images.length > 0 && (
									<div
										style={{
											display: "grid",
											gridTemplateColumns: item.images.length === 1 ? "minmax(0, 360px)" : "repeat(auto-fill, minmax(150px, 1fr))",
											gap: 10,
											marginTop: 14,
										}}
									>
										{item.images.map((img, i) => {
											const key = `${item.id}-${i}-${img}`;
											const broken = Boolean(failedImgs[key]);
											if (broken) {
												return (
													<div key={key} className="ij-polaroid" style={{ padding: 6 }}>
														<div className="ij-broken-img-box">
															<IslandIcon name="albums" size={22} />
															<span>图片暂时无法加载</span>
														</div>
													</div>
												);
											}
											return (
												<button
													key={key}
													type="button"
													className="ij-polaroid"
													style={{ padding: 6, cursor: "zoom-in", textAlign: "left" }}
													onClick={() => setPreviewImg(img)}
												>
													<img
														src={img}
														alt={`日记配图 ${i + 1}`}
														loading="lazy"
														referrerPolicy="no-referrer"
														onError={() => setFailedImgs((prev) => ({ ...prev, [key]: true }))}
														style={{
															width: "100%",
															height: item.images && item.images.length === 1 ? "auto" : 140,
															maxHeight: 320,
															objectFit: "cover",
															borderRadius: 10,
															display: "block",
														}}
													/>
												</button>
											);
										})}
									</div>
								)}
							</Card>
						</div>
					))}
				</div>
			)}

			{filtered.length > PAGE_SIZE && (
				<div style={{ display: "flex", justifyContent: "center" }}>
					<Pagination
						total={filtered.length}
						current={page}
						pageSize={PAGE_SIZE}
						variant="teal"
						showTotal={true}
						onChange={(p) => setPage(p)}
					/>
				</div>
			)}

			{mounted && (
				<Modal
					open={Boolean(previewImg)}
					width={760}
					title="日记原图预览"
					footer={null}
					onClose={() => setPreviewImg(null)}
				>
					{previewImg && (
						<img
							src={previewImg}
							alt="日记配图预览"
							referrerPolicy="no-referrer"
							style={{ width: "100%", maxHeight: "72vh", objectFit: "contain", borderRadius: 14, display: "block" }}
						/>
					)}
				</Modal>
			)}
		</div>
	);
};
