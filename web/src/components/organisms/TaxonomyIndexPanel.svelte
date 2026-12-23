<script lang="ts">
import ArchiveList, {
	type ArchiveGroup,
	type ArchiveItem,
} from "@components/atoms/blog/ArchiveList.svelte";
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import Icon from "@iconify/svelte";
import { formatCalendarDate } from "@utils/content-date";
import { getPostUrlBySlug } from "@utils/url-utils";

interface PostInput {
	slug: string;
	url?: string;
	data: {
		title: string;
		tags: string[];
		category: string | null;
		published: Date | string;
	};
}

let {
	mode = "tag",
	posts = [],
}: {
	mode?: "category" | "tag";
	posts?: PostInput[];
} = $props();

let selectedKey = $state<string>("");
let expandedSorted = $state(false);

function formatDate(raw: Date | string) {
	const d = raw instanceof Date ? raw : new Date(raw);
	return formatCalendarDate(d).slice(5);
}

function toItem(post: PostInput): ArchiveItem {
	return {
		title: post.data.title,
		href: post.url ?? getPostUrlBySlug(post.slug),
		date: formatDate(post.data.published),
		category: post.data.category ?? undefined,
		tags: post.data.tags,
	};
}

function countLabel(count: number) {
	return `${count} ${i18n(count === 1 ? I18nKey.postCount : I18nKey.postsCount)}`;
}

const groups = $derived.by((): ArchiveGroup[] => {
	const buckets = new Map<string, ArchiveItem[]>();
	const add = (key: string, item: ArchiveItem) => {
		const list = buckets.get(key);
		if (list) list.push(item);
		else buckets.set(key, [item]);
	};

	for (const p of posts) {
		if (mode === "category") {
			const cat = p.data.category?.trim() || i18n(I18nKey.uncategorized);
			add(cat, toItem(p));
		} else {
			for (const t of p.data.tags || []) {
				const clean = t.trim();
				if (clean) add(clean, toItem(p));
			}
		}
	}

	return [...buckets.entries()]
		.map(([id, items]) => ({
			id,
			title: mode === "tag" ? `#${id}` : id,
			items,
		}))
		.sort((a, b) => a.id.toLowerCase().localeCompare(b.id.toLowerCase()));
});

const selectedGroup = $derived(
	selectedKey ? groups.find((g) => g.id === selectedKey) ?? null : null,
);

function selectChip(id: string) {
	selectedKey = selectedKey === id ? "" : id;
}
</script>

{#if groups.length === 0}
	<div class="tax-empty">
		<span>{i18n(I18nKey.noData)}</span>
	</div>
{:else}
	<!-- 统一紧凑小分类 / 小标签胶囊云 -->
	<div class="tax-cloud" role="list" aria-label={mode === "category" ? "全部分类" : "全部标签"}>
		{#each groups as g (g.id)}
			{@const isActive = selectedKey === g.id}
			<button
				type="button"
				class="tax-chip m3-state-layer"
				class:is-active={isActive}
				aria-pressed={isActive}
				onclick={() => selectChip(g.id)}
			>
				<span class="tax-chip__name">{mode === "tag" ? `# ${g.id}` : g.id}</span>
				<span class="tax-chip__count">{g.items.length}</span>
			</button>
		{/each}
	</div>

	<!-- 点选单个胶囊后的精准文章列表 -->
	{#if selectedGroup}
		<div class="tax-selected-panel">
			<div class="tax-selected-bar">
				<span class="tax-selected-label">
					当前筛选：<strong>{selectedGroup.title}</strong>（{countLabel(selectedGroup.items.length)}）
				</span>
				<button type="button" class="tax-clear-btn" onclick={() => (selectedKey = "")}>
					清除筛选
				</button>
			</div>
			<ArchiveList groups={[selectedGroup]} {countLabel} collapsedByDefault="none" />
		</div>
	{/if}

	<!-- 下拉按钮：点击后展开全部撑开排序的分类 / 标签列表 -->
	<div class="tax-dropdown-wrap">
		<button
			type="button"
			class="tax-dropdown-trigger m3-state-layer"
			aria-expanded={expandedSorted}
			onclick={() => (expandedSorted = !expandedSorted)}
		>
			<span class="tax-dropdown-left">
				<Icon icon="material-symbols:sort-rounded" class="w-4 h-4" />
				<span>
					{expandedSorted
						? `收起全部${mode === "category" ? "分类" : "标签"}排序列表`
						: `下拉展开全部 ${groups.length} 个${mode === "category" ? "分类" : "标签"}排序列表`}
				</span>
			</span>
			<span class="tax-dropdown-chevron" class:is-open={expandedSorted} aria-hidden="true">
				<Icon icon="material-symbols:keyboard-arrow-down-rounded" class="w-5 h-5" />
			</span>
		</button>

		{#if expandedSorted}
			<div class="tax-expanded-list">
				<ArchiveList {groups} {countLabel} collapsedByDefault="firstExpanded" />
			</div>
		{/if}
	</div>
{/if}

<style>
	.tax-empty {
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 11rem;
		color: var(--on-surface-variant);
		font: var(--m3e-type-body-large);
	}
	.tax-cloud {
		display: flex;
		flex-wrap: wrap;
		gap: 0.55rem 0.65rem;
	}
	.tax-chip {
		display: inline-flex;
		align-items: center;
		gap: 0.38rem;
		padding: 0.42rem 0.78rem;
		border-radius: 999px;
		border: 1px solid color-mix(in oklab, var(--primary) 16%, transparent);
		background: color-mix(in oklab, var(--primary) 8%, var(--surface-container-low));
		color: var(--on-surface);
		font-size: 0.875rem;
		font-weight: 500;
		cursor: pointer;
		transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease, transform 0.16s ease;
	}
	.tax-chip:hover {
		border-color: var(--primary);
		color: var(--primary);
		transform: translateY(-1px);
	}
	.tax-chip.is-active {
		background: var(--primary);
		border-color: var(--primary);
		color: var(--on-primary, #fff);
	}
	.tax-chip__count {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 1.35rem;
		height: 1.12rem;
		padding: 0 0.32rem;
		border-radius: 999px;
		background: color-mix(in oklab, var(--primary) 14%, transparent);
		color: var(--on-surface);
		font-size: 0.72rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	.tax-chip.is-active .tax-chip__count {
		background: rgba(255, 255, 255, 0.24);
		color: #fff;
	}
	.tax-selected-panel {
		margin-top: 1.15rem;
		padding-top: 1rem;
		border-top: 1px dashed color-mix(in oklab, var(--outline-variant) 75%, transparent);
	}
	.tax-selected-bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		margin-bottom: 0.65rem;
		font-size: 0.86rem;
		color: var(--on-surface-variant);
	}
	.tax-selected-bar strong {
		color: var(--primary);
	}
	.tax-clear-btn {
		padding: 0.22rem 0.65rem;
		border-radius: 999px;
		border: 1px solid var(--outline-variant);
		background: transparent;
		color: var(--on-surface-variant);
		font-size: 0.76rem;
		font-weight: 600;
		cursor: pointer;
	}
	.tax-clear-btn:hover {
		border-color: var(--primary);
		color: var(--primary);
	}
	.tax-dropdown-wrap {
		margin-top: 1.25rem;
		padding-top: 0.95rem;
		border-top: 1px solid color-mix(in oklab, var(--outline-variant) 60%, transparent);
	}
	.tax-dropdown-trigger {
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.68rem 1rem;
		border-radius: 0.85rem;
		border: 1px solid color-mix(in oklab, var(--primary) 20%, transparent);
		background: color-mix(in oklab, var(--primary) 6%, var(--surface-container-low));
		color: var(--on-surface);
		font-size: 0.88rem;
		font-weight: 600;
		cursor: pointer;
		transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
	}
	.tax-dropdown-trigger:hover {
		border-color: var(--primary);
		color: var(--primary);
	}
	.tax-dropdown-left {
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
	}
	.tax-dropdown-chevron {
		display: inline-flex;
		transition: transform 0.2s ease;
	}
	.tax-dropdown-chevron.is-open {
		transform: rotate(180deg);
	}
	.tax-expanded-list {
		margin-top: 1rem;
	}
</style>
