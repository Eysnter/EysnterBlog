import type { TrackDescriptor } from "@/types/musicConfig";

/** 用户本机的默认曲目。音频和原始内嵌封面均为本地素材，不纳入 Git 或发行包。 */
export const musicTracks: readonly TrackDescriptor[] = [
	{ id: "flower", title: "花绽放", artist: "smile丶轩", cover: "/assets/music/local-default/flower.jpg", source: "/assets/music/local-default/flower.mp3", duration: 194 },
	{ id: "goodbye-future", title: "未来再见", artist: "陶典、hanser、花玲、爆裂菊是也、林簌、Mace", cover: "/assets/music/local-default/goodbye-future.jpg", source: "/assets/music/local-default/goodbye-future.mp3", duration: 164 },
	{ id: "at-the-edge", title: "At The Edge", artist: "千坂", cover: "/assets/music/local-default/at-the-edge.png", source: "/assets/music/local-default/at-the-edge.mp3", duration: 201 },
	{ id: "innocent-treasures", title: "童祭 ～ Innocent Treasures", artist: "上海アリス幻樂団", cover: "/assets/music/local-default/innocent-treasures.jpg", source: "/assets/music/local-default/innocent-treasures.mp3", duration: 309 },
	{ id: "usagi-flap", title: "Usagi Flap", artist: "Nor", cover: "/assets/music/local-default/usagi-flap.jpg", source: "/assets/music/local-default/usagi-flap.mp3", duration: 128 },
	{ id: "flowering-night", title: "フラワリングナイト", artist: "上海アリス幻樂団", cover: "/assets/music/local-default/flowering-night.jpg", source: "/assets/music/local-default/flowering-night.mp3", duration: 276 },
];