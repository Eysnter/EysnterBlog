import React, { useMemo, useRef, useState } from "react";
import { Button, Card, Input, NoData, Progress, Tag, Title } from "animal-island-ui";
import { IslandIcon } from "./IslandIcon";
import type { IslandMusicTrack } from "./types";

export interface IslandPlaylist {
	id: string;
	title: string;
	description?: string;
	cover?: string;
	tracks: IslandMusicTrack[];
}

interface IslandMusicViewProps {
	title: string;
	playlists: IslandPlaylist[];
}

function fmtDur(sec?: number): string {
	if (!sec || !Number.isFinite(sec) || sec <= 0) return "0:00";
	const m = Math.floor(sec / 60);
	const s = Math.floor(sec % 60);
	return `${m}:${String(s).padStart(2, "0")}`;
}

export const IslandMusicView: React.FC<IslandMusicViewProps> = ({ title, playlists }) => {
	const [activePlaylistIdx, setActivePlaylistIdx] = useState(0);
	const [query, setQuery] = useState("");
	const [currentTrack, setCurrentTrack] = useState<IslandMusicTrack | null>(playlists[0]?.tracks?.[0] || null);
	const [playing, setPlaying] = useState(false);
	const [currentTime, setCurrentTime] = useState(0);
	const [duration, setDuration] = useState(0);
	const audioRef = useRef<HTMLAudioElement | null>(null);

	const activePlaylist = playlists[activePlaylistIdx] || null;
	const tracks = activePlaylist?.tracks || [];

	const filteredTracks = useMemo(() => {
		const q = query.trim().toLowerCase();
		if (!q) return tracks;
		return tracks.filter(
			(t) =>
				t.title.toLowerCase().includes(q) ||
				t.artist.toLowerCase().includes(q) ||
				(t.album || "").toLowerCase().includes(q),
		);
	}, [tracks, query]);

	const playTrack = (track: IslandMusicTrack) => {
		setCurrentTrack(track);
		setCurrentTime(0);
		setTimeout(() => {
			const el = audioRef.current;
			if (!el) return;
			el.load();
			el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
		}, 30);
	};

	const togglePlay = () => {
		const el = audioRef.current;
		if (!el || !currentTrack?.url) return;
		if (playing) {
			el.pause();
			setPlaying(false);
		} else {
			el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
		}
	};

	const stepTrack = (dir: -1 | 1) => {
		if (!tracks.length) return;
		const idx = tracks.findIndex((t) => t.id === currentTrack?.id);
		const nextIdx = idx < 0 ? 0 : (idx + dir + tracks.length) % tracks.length;
		playTrack(tracks[nextIdx]);
	};

	const pct = duration > 0 ? Math.min(100, Math.round((currentTime / duration) * 100)) : 0;

	return (
		<div style={{ display: "grid", gap: 20 }}>
			{/* Torn-paper Music Hall Header + Vinyl Player */}
			<div className="ij-tape-wrap">
				<span className="ij-washi-tape ij-washi-tape--amber" aria-hidden="true" />
				<div className="ij-torn-card" style={{ padding: "22px 24px" }}>
					<div style={{ display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", gap: 20, alignItems: "center" }}>
						<div
							style={{
								width: 108,
								height: 108,
								borderRadius: "50%",
								border: "6px solid var(--ij-ink-strong)",
								background: "var(--ij-paper-deep)",
								overflow: "hidden",
								boxShadow: "var(--ij-shadow-hover)",
								display: "flex",
								alignItems: "center",
								justifyContent: "center",
								animation: playing ? "ij-spin 12s linear infinite" : "none",
							}}
						>
							{currentTrack?.cover ? (
								<img
									src={currentTrack.cover}
									alt={currentTrack.title}
									referrerPolicy="no-referrer"
									style={{ width: "100%", height: "100%", objectFit: "cover" }}
								/>
							) : (
								<IslandIcon name="vinyl" size={44} />
							)}
						</div>

						<div style={{ display: "grid", gap: 10, minWidth: 0 }}>
							<div>
								<div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 4 }}>
									<Tag size="small" variant="solid" color="app-orange">
										{title}
									</Tag>
									{currentTrack?.playlistTitle && (
										<Tag size="small" variant="soft" color="app-teal">
											{currentTrack.playlistTitle}
										</Tag>
									)}
								</div>
								<h1 style={{ margin: 0, fontSize: 22, fontWeight: 900, color: "var(--ij-ink-strong)" }}>
									{currentTrack ? currentTrack.title : "选择一首歌开始收听"}
								</h1>
								<div style={{ fontSize: 13.5, color: "var(--ij-ink-soft)" }}>
									{currentTrack ? `${currentTrack.artist}${currentTrack.album ? ` · ${currentTrack.album}` : ""}` : "海岛黑胶唱片机"}
								</div>
							</div>

							<div style={{ display: "grid", gap: 4 }}>
								<Progress percent={pct} size="small" tone="mint" showInfo={false} wave={playing} animated={playing} />
								<div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "var(--ij-ink-soft)", fontVariantNumeric: "tabular-nums" }}>
									<span>{fmtDur(currentTime)}</span>
									<span>{fmtDur(duration || currentTrack?.duration)}</span>
								</div>
							</div>

							<div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
								<Button size="small" type="default" onClick={() => stepTrack(-1)} icon={<IslandIcon name="skip-back" size={15} />}>
									上一首
								</Button>
								<Button size="small" type="primary" onClick={togglePlay} icon={<IslandIcon name={playing ? "pause" : "play"} size={15} />}>
									{playing ? "暂停播放" : "开始播放"}
								</Button>
								<Button size="small" type="default" onClick={() => stepTrack(1)} icon={<IslandIcon name="skip-forward" size={15} />}>
									下一首
								</Button>
							</div>
						</div>
					</div>
					<audio
						ref={audioRef}
						src={currentTrack?.url || ""}
						preload="metadata"
						onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
						onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
						onEnded={() => stepTrack(1)}
						onPause={() => setPlaying(false)}
						onPlay={() => setPlaying(true)}
					/>
				</div>
				<div className="ij-torn-edge" aria-hidden="true" />
			</div>

			{/* Playlist Switcher Pills */}
			{playlists.length > 0 && (
				<Card pattern="app-yellow" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="playlist" size={18} />
							<span>歌单切换 ({playlists.length})</span>
						</span>
					</div>
					<div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
						{playlists.map((pl, idx) => (
							<Tag
								key={pl.id || pl.title}
								size="medium"
								variant={activePlaylistIdx === idx ? "solid" : "soft"}
								color={activePlaylistIdx === idx ? "app-teal" : "app-orange"}
								onClick={() => setActivePlaylistIdx(idx)}
							>
								{pl.title} ({pl.tracks.length})
							</Tag>
						))}
					</div>
				</Card>
			)}

			<div className="ij-comment-inputs">
				<Input
					value={query}
					onChange={(e) => setQuery(e.target.value)}
					placeholder="搜索歌名、歌手或专辑..."
					allowClear
					onClear={() => setQuery("")}
					prefix={<IslandIcon name="search" size={16} />}
				/>
			</div>

			<Title variant="ribbon" size="small" color="app-orange">
				{activePlaylist ? `${activePlaylist.title} · 曲目单 (${filteredTracks.length})` : "曲目列表"}
			</Title>

			{filteredTracks.length === 0 ? (
				<Card type="dashed" className="ij-widget-card">
					<NoData variant="default" size="small" title="当前歌单暂无曲目" />
				</Card>
			) : (
				<Card pattern="default" className="ij-widget-card" style={{ display: "grid", gap: 8 }}>
					{filteredTracks.map((track, idx) => {
						const active = currentTrack?.id === track.id;
						return (
							<button
								key={track.id || idx}
								type="button"
								onClick={() => playTrack(track)}
								style={{
									display: "flex",
									alignItems: "center",
									justifyContent: "space-between",
									gap: 12,
									padding: "10px 14px",
									borderRadius: 16,
									border: active ? "2px solid var(--ij-mint)" : "1.5px solid var(--ij-border)",
									background: active ? "var(--ij-mint-soft)" : "var(--ij-paper)",
									cursor: "pointer",
									textAlign: "left",
									fontFamily: "inherit",
									color: "inherit",
								}}
							>
								<div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
									<span style={{ width: 22, fontSize: 12, fontWeight: 800, color: active ? "var(--ij-mint)" : "var(--ij-ink-soft)" }}>
										{String(idx + 1).padStart(2, "0")}
									</span>
									{track.cover && (
										<img
											src={track.cover}
											alt={track.title}
											loading="lazy"
											referrerPolicy="no-referrer"
											style={{ width: 40, height: 40, borderRadius: 10, objectFit: "cover", flexShrink: 0 }}
										/>
									)}
									<div style={{ minWidth: 0 }}>
										<div style={{ fontSize: 14, fontWeight: 800, color: "var(--ij-ink-strong)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
											{track.title}
										</div>
										<div style={{ fontSize: 12, color: "var(--ij-ink-soft)" }}>
											{track.artist}
											{track.album ? ` · ${track.album}` : ""}
										</div>
									</div>
								</div>
								<div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
									{active && (
										<Tag size="small" variant="solid" color="app-teal">
											{playing ? "播放中" : "已选中"}
										</Tag>
									)}
									<span style={{ fontSize: 12, color: "var(--ij-ink-soft)", fontVariantNumeric: "tabular-nums" }}>
										{fmtDur(track.duration)}
									</span>
								</div>
							</button>
						);
					})}
				</Card>
			)}
		</div>
	);
};
