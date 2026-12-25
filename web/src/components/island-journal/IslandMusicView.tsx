import React, { useMemo, useRef, useState } from "react";
import { Button, Card, Input, NoData, Progress, Tag, Title } from "animal-island-ui";
import { IslandIcon } from "./IslandIcon";
import type { IslandMusicTrack } from "./types";

export interface IslandPlaylist {
	id: string;
	centerCardInstance?: string;
	title: string;
	description?: string;
	cover?: string;
	tracks: IslandMusicTrack[];
}

interface IslandMusicViewProps {
	title: string;
	playlists: IslandPlaylist[];
	designPreview?: boolean;
}

function fmtDur(sec?: number): string {
	if (!sec || !Number.isFinite(sec) || sec <= 0) return "0:00";
	const m = Math.floor(sec / 60);
	const s = Math.floor(sec % 60);
	return `${m}:${String(s).padStart(2, "0")}`;
}

type PlayMode = "order" | "single" | "shuffle";

const PLAY_MODE_LABELS: Record<PlayMode, string> = {
	order: "顺序循环",
	single: "单曲循环",
	shuffle: "随机漫游",
};

export const IslandMusicView: React.FC<IslandMusicViewProps> = ({ title, playlists, designPreview=false }) => {
	const [activePlaylistIdx, setActivePlaylistIdx] = useState(0);
	const [query, setQuery] = useState("");
	const [currentTrack, setCurrentTrack] = useState<IslandMusicTrack | null>(playlists[0]?.tracks?.[0] || null);
	const [playing, setPlaying] = useState(false);
	const [currentTime, setCurrentTime] = useState(0);
	const [duration, setDuration] = useState(0);
	const [volume, setVolume] = useState(0.85);
	const [muted, setMuted] = useState(false);
	const [playMode, setPlayMode] = useState<PlayMode>("order");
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
		if (playMode === "shuffle" && tracks.length > 1) {
			const currentIdx = tracks.findIndex((t) => t.id === currentTrack?.id);
			let nextIdx = currentIdx;
			while (nextIdx === currentIdx) {
				nextIdx = Math.floor(Math.random() * tracks.length);
			}
			playTrack(tracks[nextIdx]);
			return;
		}
		const idx = tracks.findIndex((t) => t.id === currentTrack?.id);
		const nextIdx = idx < 0 ? 0 : (idx + dir + tracks.length) % tracks.length;
		playTrack(tracks[nextIdx]);
	};

	const handleEnded = () => {
		if (playMode === "single") {
			const el = audioRef.current;
			if (el) {
				el.currentTime = 0;
				el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
			}
			return;
		}
		stepTrack(1);
	};

	const handleSeek = (nextSec: number) => {
		const el = audioRef.current;
		if (!el || !Number.isFinite(nextSec)) return;
		el.currentTime = nextSec;
		setCurrentTime(nextSec);
	};

	const handleVolumeChange = (nextVol: number) => {
		const v = Math.min(1, Math.max(0, nextVol));
		setVolume(v);
		setMuted(v === 0);
		if (audioRef.current) {
			audioRef.current.volume = v;
			audioRef.current.muted = v === 0;
		}
	};

	const toggleMute = () => {
		const nextMuted = !muted;
		setMuted(nextMuted);
		if (audioRef.current) {
			audioRef.current.muted = nextMuted;
		}
	};

	const cyclePlayMode = () => {
		setPlayMode((prev) => (prev === "order" ? "single" : prev === "single" ? "shuffle" : "order"));
	};

	const totalDuration = duration || currentTrack?.duration || 0;
	const pct = totalDuration > 0 ? Math.min(100, Math.round((currentTime / totalDuration) * 100)) : 0;

	return (
		<div style={{ display: "grid", gap: 20 }}>
			{/* Torn-paper Music Hall Header + Vinyl Player */}
			<div className="ij-tape-wrap">
				<span className="ij-washi-tape ij-washi-tape--amber" aria-hidden="true" />
				<div className="ij-torn-card" data-center-card="music-header" style={{ padding: "22px 24px" }}>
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

							<div style={{ display: "grid", gap: 6 }}>
								<Progress percent={pct} size="small" tone="mint" showInfo={false} wave={playing} animated={playing} />
								<input
									type="range"
									className="ij-range"
									min={0}
									max={Math.max(1, Math.floor(totalDuration))}
									step={1}
									value={Math.min(Math.floor(totalDuration || 0), Math.floor(currentTime))}
									disabled={!currentTrack || totalDuration <= 0}
									onChange={(e) => handleSeek(Number(e.target.value))}
									aria-label="拖动调整播放进度"
								/>
								<div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "var(--ij-ink-soft)", fontVariantNumeric: "tabular-nums" }}>
									<span>{fmtDur(currentTime)}</span>
									<span>{fmtDur(totalDuration)}</span>
								</div>
							</div>

							<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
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
									<Button size="small" type="default" onClick={cyclePlayMode}>
										{PLAY_MODE_LABELS[playMode]}
									</Button>
								</div>

								<div style={{ display: "inline-flex", alignItems: "center", gap: 8, minWidth: 132 }}>
									<button
										type="button"
										className="ij-icon-pill"
										style={{ height: 30, minWidth: 30, padding: "0 8px", fontSize: 11.5 }}
										onClick={toggleMute}
										aria-label={muted ? "取消静音" : "静音"}
									>
										{muted ? "静音" : `${Math.round(volume * 100)}%`}
									</button>
									<input
										type="range"
										className="ij-range"
										style={{ width: 82 }}
										min={0}
										max={1}
										step={0.05}
										value={muted ? 0 : volume}
										onChange={(e) => handleVolumeChange(Number(e.target.value))}
										aria-label="调整音量"
									/>
								</div>
							</div>
						</div>
					</div>
					{!designPreview && <audio
						ref={audioRef}
						src={currentTrack?.url || ""}
						preload="metadata"
						onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
						onLoadedMetadata={(e) => {
							setDuration(e.currentTarget.duration);
							e.currentTarget.volume = volume;
							e.currentTarget.muted = muted;
						}}
						onEnded={handleEnded}
						onPause={() => setPlaying(false)}
						onPlay={() => setPlaying(true)}
					/>}
				</div>
				<div className="ij-torn-edge" aria-hidden="true" />
			</div>

			{/* Playlist Switcher Pills */}
			{playlists.length > 0 && (
				<Card pattern="app-yellow" className="ij-widget-card" data-center-card="music-playlists">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="playlist" size={18} />
							<span>歌单切换 ({playlists.length})</span>
						</span>
					</div>
					<div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
						{playlists.map((pl, idx) => (
							<span key={pl.id || pl.title} data-center-card="music-playlist-card" data-center-card-instance={pl.centerCardInstance} style={{ display: "inline-flex", borderRadius: "999px" }}>
							<Tag
								size="medium"
								variant={activePlaylistIdx === idx ? "solid" : "soft"}
								color={activePlaylistIdx === idx ? "app-teal" : "app-orange"}
								onClick={() => setActivePlaylistIdx(idx)}
							>
								{pl.title} ({pl.tracks.length})
							</Tag>
							</span>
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
				<Card type="dashed" className="ij-widget-card" data-center-card="music-tracks">
					<NoData variant="default" size="small" title="当前歌单暂无曲目" />
				</Card>
			) : (
				<Card pattern="default" className="ij-widget-card" data-center-card="music-tracks" style={{ display: "grid", gap: 8 }}>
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
