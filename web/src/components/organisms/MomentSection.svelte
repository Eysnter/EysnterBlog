<script lang="ts">
/**
 * 动态页主体（有机体）：页头 + 搜索/标签筛选 + 动态流 + 加载更多。
 * 数据由页面层构建期渲染后以 props 传入（零运行时请求）；
 * 筛选状态同步 URL（?q= / ?tag=），与友链页同一交互语言。
 */
import {openChatShare,chatItemAnchor,chatItemUrl,chatItemTarget,scrollToChatItem} from "@components/chat/chat-share";
import "@components/chat/chat-public-share.css";
import Button from "@components/atoms/action/Button.svelte";
import Chips from "@components/atoms/action/Chips.svelte";
import Card from "@components/atoms/display/Card.svelte";
import Icon from "@components/atoms/display/Icon.svelte";
import LoadingIndicator from "@components/atoms/feedback/LoadingIndicator.svelte";
import TextField from "@components/atoms/input/TextField.svelte";
import MomentCard, {
	type MomentAuthor,
} from "@components/molecules/MomentCard.svelte";
import PageHeader from "@components/molecules/PageHeader.svelte";
import ProtectedMoment from "@components/organisms/ProtectedMoment.svelte";
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import type { MomentItem } from "@utils/content-utils";
import { initFancybox } from "@utils/fancybox-handler";
import { onMount } from "svelte";

let {
	moments = [] as MomentItem[],
	author = { name: "", avatar: "", url: "/about/" } as MomentAuthor,
	title = i18n(I18nKey.moments),
	subtitle = i18n(I18nKey.momentsBanner), shareEnabled=false,
}: {
	moments?: MomentItem[];
	author?: MomentAuthor;
	title?: string;
	subtitle?: string; shareEnabled?:boolean;
} = $props();

const MOMENTS_PAGE_SIZE = 10;

let query = $state("");
let shareDialog:HTMLDialogElement;let sharedMoment=$state("");
let selectedTag = $state("");
let shownCount = $state(MOMENTS_PAGE_SIZE);
let initialized = false;
/** 分类（标签）筛选过渡三段态：loading 展示指示器 → out 指示器淡出 → idle 列表 stagger 揭幕 */
type FilterPhase = "idle" | "loading" | "out";
let phase = $state<FilterPhase>("idle");
let phaseTimers: ReturnType<typeof setTimeout>[] = [];

const tagItems = $derived(
	Array.from(new Set(moments.flatMap((moment) => moment.filterTags)))
		.sort((a, b) => a.localeCompare(b))
		.map((tag) => ({ value: tag, label: tag })),
);

/** HTML → 纯文本（搜索用），构建一次避免每键重复解析 */
const searchTexts = $derived.by(() => {
	const map = new Map<string, string>();
	for (const moment of moments) {
		const plain = moment.html.replace(/<[^>]+>/g, " ");
		map.set(
			moment.id,
			[plain, moment.location, ...moment.tags].join(" ").toLowerCase(),
		);
	}
	return map;
});

const filtered = $derived.by(() => {
	const normalizedQuery = query.trim().toLowerCase();

	return moments.filter((moment) => {
		if (selectedTag && !moment.filterTags.includes(selectedTag)) return false;
		if (!normalizedQuery) return true;
		return (searchTexts.get(moment.id) ?? "").includes(normalizedQuery);
	});
});

const visibleMoments = $derived(filtered.slice(0, shownCount));
const hasMore = $derived(filtered.length > shownCount);

function countLabel(count: number) {
	return `${count} ${i18n(I18nKey.momentsCounts)}`;
}

/** 分类（标签）筛选：指示器展示 → 淡出 → 列表 stagger 揭幕 */
function onTagChange() {
	phaseTimers.forEach(clearTimeout);
	phase = "loading";
	phaseTimers = [
		setTimeout(() => (phase = "out"), 300),
		setTimeout(() => (phase = "idle"), 300 + 150),
	];
}

// 筛选变化时重置已加载数（读依赖注册在前，避免首次 return 后失联）
$effect(() => {
	const q = query;
	const t = selectedTag;
	if (!initialized) return;
	shownCount = MOMENTS_PAGE_SIZE;
});

// 筛选状态同步到 URL（?q= / ?tag=），刷新/分享/回退保留
$effect(() => {
	const q = query;
	const t = selectedTag;
	if (!initialized) return;
	const params = new URLSearchParams(window.location.search);
	params.delete("q");
	params.delete("tag");
	if (q) params.set("q", q);
	if (t) params.set("tag", t);
	const qs = params.toString();
	history.replaceState(
		history.state,
		"",
		(qs ? `?${qs}` : window.location.pathname)+location.hash,
	);
});

onMount(() => {
	const params = new URLSearchParams(window.location.search);
	query = params.get("q") || "";
	selectedTag = params.get("tag") || "";
	initialized = true;
 const target=shareEnabled?chatItemTarget("moment",location.hash):"";const idx=moments.findIndex(m=>!m.encrypted&&chatItemAnchor("moment",m.id)===target);if(idx>=0){query="";selectedTag="";setTimeout(()=>{shownCount=Math.max(MOMENTS_PAGE_SIZE,idx+1);requestAnimationFrame(()=>scrollToChatItem(target))},80);}
	// 图片灯箱：client:only 岛挂载晚于全局 init，此处确保 [data-fancybox] 已绑定
	initFancybox();
	return () => phaseTimers.forEach(clearTimeout);
});
</script>

<Card color="var(--card-bg)" radius="l" class="moment-section px-8 py-6">
	<PageHeader
		icon="material-symbols:auto-awesome-outline-rounded"
		{title}
		{subtitle}
	/>

	    {#if shareEnabled}<dialog bind:this={shareDialog} class="chat-public-picker" aria-label="分享到聊天室"><form onsubmit={e=>{e.preventDefault();const m=moments.find(x=>String(x.id)===sharedMoment&&!x.encrypted);openChatShare({kind:"moment",title:m?String(m.published).slice(0,10)+" 的动态":title,url:m?chatItemUrl("moment",m.id):"/moments/"})}}><h2>分享到聊天室</h2><p>选择公开动态，生成分享草稿。</p><select size="6" bind:value={sharedMoment} aria-label="选择动态"><option value="">整个动态页</option>{#each moments.filter(m=>!m.encrypted) as m}<option value={String(m.id)}>{String(m.published).slice(0,16)}</option>{/each}</select><footer><button type="button" class="chat-public-share" onclick={()=>shareDialog.close()}>取消</button><button type="submit" class="chat-public-share">打开分享草稿</button></footer></form></dialog>{/if}
    {#if moments.length > 0}
		<div class="moment-section__tools">
            {#if shareEnabled}<Button variant="tonal" size="small" icon="material-symbols:chat-outline-rounded" label="分享到聊天室" onclick={()=>{sharedMoment="";shareDialog?.showModal()}}/>{/if}
			<div class="moment-section__search">
				<TextField
					type="search"
					bind:value={query}
					placeholder={i18n(I18nKey.search)}
					label={i18n(I18nKey.search)}
					hideLabel
					variant="outlined"
					class="!rounded-(--shape-corner-l)"
				>
					<Icon slot="leading" icon="material-symbols:search-rounded" aria-hidden="true" />
				</TextField>
				{#if query}
					<button
						type="button"
						class="moment-section__search-clear"
						aria-label={i18n(I18nKey.clear)}
						onclick={() => (query = "")}
					>
						<Icon icon="material-symbols:close-rounded" aria-hidden="true" />
					</button>
				{/if}
			</div>

			{#if tagItems.length > 0}
				<div class="moment-section__chips">
					<Chips
						items={tagItems}
						variant="filter"
						bind:value={selectedTag}
						onchange={onTagChange}
					/>
				</div>
			{/if}
			{#if filtered.length > 1}
				<p class="moment-section__count">{countLabel(filtered.length)}</p>
			{/if}
		</div>
	{/if}

	{#if phase !== "idle"}
		<!-- 分类（标签）筛选过渡：contained 指示器展示后淡出，再由列表 stagger 揭幕 -->
		<div
			class="moment-section__loading"
			class:moment-section__loading--out={phase === "out"}
		>
			<LoadingIndicator contained size={64} />
		</div>
	{:else if visibleMoments.length > 0}
		{#key `${query}|${selectedTag}`}
			<div class="moment-section__list">
				{#each visibleMoments as moment, i (moment.id)}
					{#if moment.encrypted}
						<ProtectedMoment {moment} {author} delay={Math.min(i, 7) * 45} />
					{:else}
						<MomentCard {moment} {author} delay={Math.min(i, 7) * 45} />
					{/if}
				{/each}
			</div>
		{/key}
		{#if hasMore}
			<div class="moment-section__more">
				<Button
					variant="outlined"
					icon="material-symbols:expand-more-rounded"
					label={i18n(I18nKey.loadMore)}
					onclick={() => (shownCount += MOMENTS_PAGE_SIZE)}
				/>
			</div>
		{/if}
	{:else}
		<div class="moment-section__empty">
			<Icon icon="material-symbols:search-off-outline-rounded" aria-hidden="true" />
			<span>{i18n(I18nKey.momentsNoResults)}</span>
		</div>
	{/if}
</Card>

<style lang="stylus">
@import "../../styles/breakpoints.styl"

.moment-section
	display: block

	&__tools
		display: flex
		flex-direction: column
		gap: 0.875rem
		padding-bottom: 1.5rem
		border-bottom: 1px solid var(--outline-variant)

	&__search
		position: relative
		width: 100%
		max-width: 32rem

		:global(.m3-text-field)
			width: 100%

	&__search-clear
		position: absolute
		right: 0.5rem
		top: 50%
		transform: translateY(-50%)
		display: inline-flex
		flex-shrink: 0
		align-items: center
		justify-content: center
		width: 1.75rem
		height: 1.75rem
		padding: 0.25rem
		border: none
		background: none
		color: var(--on-surface-variant)
		cursor: pointer
		border-radius: var(--shape-corner-full)
		> :global(svg)
			width: 1.25rem
			height: 1.25rem
		&:hover
			background: unquote("color-mix(in oklab, var(--on-surface-variant) 8%, transparent)")

	&__chips
		width: 100%

	&__count
		margin: 0
		color: var(--on-surface-variant)
		font: var(--m3e-type-body-small)

	&__list
		display: grid
		/* 显式下限 0：长链接等不可断 token 的 min-content 不得撑宽网格轨道 */
		grid-template-columns: minmax(0, 1fr)
		gap: 1rem
		padding-top: 1.5rem

	/* 分类筛选过渡：区块位置的大号 contained LoadingIndicator（out = 淡出退场） */
	&__loading
		display: flex
		align-items: center
		justify-content: center
		min-height: 11rem
		padding-top: 1.5rem

		&--out
			animation: moment-loading-out var(--m3e-duration-short) var(--m3e-easing-emphasized-accelerate) both

	&__more
		display: flex
		justify-content: center
		margin-top: 1.25rem

	&__empty
		display: flex
		flex-direction: column
		align-items: center
		justify-content: center
		gap: 0.75rem
		min-height: 11rem
		padding-top: 1.5rem
		color: var(--on-surface-variant)
		font: var(--m3e-type-body-large)
		> :global(svg)
			width: 2.5rem
			height: 2.5rem

	@media (max-width: bp-sm - 1px)
		padding: 1rem 0.75rem

		&__list
			padding-top: 1.25rem

/* 指示器退场：淡出 + 轻微收拢（reduced-motion 由全局规则压至终态） */
@keyframes moment-loading-out
	from
		opacity: 1
		transform: none
	to
		opacity: 0
		transform: scale(0.96)
</style>
