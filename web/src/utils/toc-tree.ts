/**
 * Eysnter 自研 6 级折叠大纲目录 (TOC) — 移植自 my-blog-main 并深度优化
 *
 * 相比原版修复与增强：
 * 1. 修复全局单例事件锁 (window._tocDelegationBound) 导致双实例（侧栏 + 悬浮目录）及 Swup 路由切换失效的问题，改为每实例独立 AbortController 委托绑定与完整卸载清理。
 * 2. 修复 IntersectionObserver 长章节下坠回退误判（原 Math.abs 易高亮下方未读标题），改为按阅读基线选取当前所属章节 + 触底激活末项 + rAF 节流滚动同步。
 * 3. 修复容器内 scroll 监听未卸载及冗余重算，改为独立管理用户手动滚动保护。
 * 4. 修复 buildTOCGroups 树构建算法：采用祖先栈，即使首标题不是最浅层级（如 H3 出现在首个 H2 之前）或跨级跳跃（H2→H4）也绝不丢弃标题。
 * 5. 修复 CSS 选择器注入与 HTML 转义隐患：直接通过 DOM 引用映射与安全属性访问，标题含 `<T>`、引号、中文、纯数字 ID 均安全稳定。
 * 6. 移除折叠/展开时触发全局 window resize 事件的副作用，改为监听 .eysnter-toc-sub-wrapper 的 transitionend 重算合并高亮指示器，解决展开/折叠后高亮条错位。
 * 7. 补齐顶部阅读进度条/百分比与一键「全部展开 / 全部折叠」工具栏，支持 merged / single 两种高亮模式与 anchor 跳转防抖锁。
 */

export type TocStyle = "tree" | "shirone";
export type TocBadgeStyle = "layered" | "number" | "dot" | "minimal";
export type TocDefaultExpand = "all" | "first" | "collapsed";
export type TocIndicatorMode = "merged" | "single";

export interface TocHeadingInput {
	depth: number;
	text: string;
	slug: string;
}

export interface TocTreeNode {
	id: string;
	text: string;
	depth: number;
	/** 相对最浅层级的深度（0..5） */
	relDepth: number;
	/** 顶级序号（仅顶级分组为 1,2,3...，子项为 0） */
	topIndex: number;
	/** 分级数字编号（如 "1", "1.1", "1.1.2"） */
	numberPath: string;
	children: TocTreeNode[];
}

export function cleanHeadingText(raw: string): string {
	return (raw || "").replace(/#+\s*$/, "").trim();
}

/**
 * 构建 6 级递归目录树（祖先栈算法，绝不丢弃跨级/前置浅深错位标题）
 */
export function buildTocTree(
	headings: TocHeadingInput[],
	maxDepth = 4,
): { nodes: TocTreeNode[]; minDepth: number; hasGroups: boolean } {
	const safeMaxDepth = Math.min(6, Math.max(1, Math.round(maxDepth || 4)));
	const valid = headings
		.map((h) => ({
			depth: Math.min(6, Math.max(1, Number(h.depth) || 2)),
			text: cleanHeadingText(h.text) || h.slug || "Heading",
			slug: String(h.slug || "").trim(),
		}))
		.filter((h) => h.slug.length > 0);

	if (valid.length === 0) {
		return { nodes: [], minDepth: 2, hasGroups: false };
	}

	const minDepth = valid.reduce((min, h) => Math.min(min, h.depth), 6);
	const filtered = valid.filter((h) => h.depth < minDepth + safeMaxDepth);
	if (filtered.length === 0) {
		return { nodes: [], minDepth, hasGroups: false };
	}

	const roots: TocTreeNode[] = [];
	const stack: TocTreeNode[] = [];
	let topCounter = 0;

	for (const h of filtered) {
		const relDepth = Math.max(0, Math.min(5, h.depth - minDepth));
		while (stack.length > 0 && stack[stack.length - 1].depth >= h.depth) {
			stack.pop();
		}

		const parent = stack[stack.length - 1];
		const siblingIndex = parent ? parent.children.length + 1 : ++topCounter;
		const numberPath = parent
			? `${parent.numberPath}.${siblingIndex}`
			: String(siblingIndex);

		const node: TocTreeNode = {
			id: h.slug,
			text: h.text,
			depth: h.depth,
			relDepth,
			topIndex: parent ? 0 : topCounter,
			numberPath,
			children: [],
		};

		if (parent) {
			parent.children.push(node);
		} else {
			roots.push(node);
		}
		stack.push(node);
	}

	let hasGroups = false;
	const checkGroups = (list: TocTreeNode[]) => {
		for (const n of list) {
			if (n.children.length > 0) {
				hasGroups = true;
				checkGroups(n.children);
			}
		}
	};
	checkGroups(roots);

	return { nodes: roots, minDepth, hasGroups };
}

export function shouldNodeExpandInitially(
	node: TocTreeNode,
	defaultExpand: TocDefaultExpand,
): boolean {
	if (node.children.length === 0) return false;
	if (defaultExpand === "collapsed") return false;
	if (defaultExpand === "first") return node.relDepth === 0;
	return true;
}

export interface TreeTocOptions {
	rootEl: HTMLElement;
	scrollContainer?: HTMLElement | null;
	indicatorMode?: TocIndicatorMode;
	autoExpandActive?: boolean;
	scrollOffset?: number;
	/** 点击跳转后回调（例如悬浮目录可自动收起） */
	onNavigate?: () => void;
}

/**
 * 每实例独立、完整可清理的 6 级折叠大纲运行时控制器
 */
export class TreeTocController {
	private rootEl: HTMLElement;
	private scrollContainer: HTMLElement | null;
	private indicatorMode: TocIndicatorMode;
	private autoExpandActive: boolean;
	private scrollOffset: number;
	private onNavigate?: () => void;

	private abortController: AbortController | null = null;
	private observer: IntersectionObserver | null = null;
	private headingEls: HTMLElement[] = [];
	private wrapperById = new Map<string, HTMLElement>();
	private itemById = new Map<string, HTMLElement>();
	private indicatorEl: HTMLElement | null = null;
	private progressBarEl: HTMLElement | null = null;
	private progressTextEl: HTMLElement | null = null;

	private isUserScrollingTOC = false;
	private tocScrollResetTimer: number | null = null;
	private autoScrollTimer: number | null = null;
	private indicatorReflowTimer: number | null = null;
	private updateScheduled = false;

	private anchorNavId: string | null = null;
	private anchorLockTimer: number | null = null;

	constructor(options: TreeTocOptions) {
		this.rootEl = options.rootEl;
		this.scrollContainer =
			options.scrollContainer ??
			(options.rootEl.closest(".sidebar-toc__content, .eysnter-toc-scroll, .m3-floating-toc-panel__content") as HTMLElement | null);
		this.indicatorMode = options.indicatorMode ?? "merged";
		this.autoExpandActive = options.autoExpandActive ?? true;
		this.scrollOffset = options.scrollOffset ?? 84;
		this.onNavigate = options.onNavigate;
	}

	public init(): void {
		this.cleanup();
		this.abortController = new AbortController();
		const { signal } = this.abortController;

		this.collectDomRefs();
		this.bindEvents(signal);
		this.setupObserver();
		this.syncProgress();
		this.updateActiveState(false);
	}

	public cleanup(): void {
		if (this.abortController) {
			this.abortController.abort();
			this.abortController = null;
		}
		if (this.observer) {
			this.observer.disconnect();
			this.observer = null;
		}
		if (this.tocScrollResetTimer !== null) {
			window.clearTimeout(this.tocScrollResetTimer);
			this.tocScrollResetTimer = null;
		}
		if (this.autoScrollTimer !== null) {
			window.clearTimeout(this.autoScrollTimer);
			this.autoScrollTimer = null;
		}
		if (this.indicatorReflowTimer !== null) {
			window.clearTimeout(this.indicatorReflowTimer);
			this.indicatorReflowTimer = null;
		}
		if (this.anchorLockTimer !== null) {
			window.clearTimeout(this.anchorLockTimer);
			this.anchorLockTimer = null;
		}
		this.updateScheduled = false;
	}

	private collectDomRefs(): void {
		this.wrapperById.clear();
		this.itemById.clear();
		this.headingEls = [];

		this.indicatorEl = this.rootEl.querySelector<HTMLElement>(".eysnter-toc-indicator");
		this.progressBarEl = this.rootEl.querySelector<HTMLElement>("[data-toc-progress-bar]");
		this.progressTextEl = this.rootEl.querySelector<HTMLElement>("[data-toc-progress-text]");

		const items = this.rootEl.querySelectorAll<HTMLElement>(".eysnter-toc-item[data-heading-id]");
		items.forEach((item) => {
			const id = item.dataset.headingId;
			if (id) this.itemById.set(id, item);
		});

		const wrappers = this.rootEl.querySelectorAll<HTMLElement>(".eysnter-toc-row[data-target]");
		wrappers.forEach((wrapper) => {
			const id = wrapper.dataset.target;
			if (!id) return;
			this.wrapperById.set(id, wrapper);
			const heading = document.getElementById(id);
			if (heading instanceof HTMLElement) {
				this.headingEls.push(heading);
			}
		});
	}

	private bindEvents(signal: AbortSignal): void {
		// 1. 仅绑定在当前目录实例根节点，彻底消除多实例冲突
		this.rootEl.addEventListener(
			"click",
			(event) => {
				const target = event.target as HTMLElement | null;
				if (!target) return;

				// 工具栏按钮：全部展开 / 全部折叠
				const actionBtn = target.closest<HTMLElement>("[data-toc-action]");
				if (actionBtn) {
					event.preventDefault();
					event.stopPropagation();
					const action = actionBtn.dataset.tocAction;
					if (action === "expand-all") this.expandAll();
					else if (action === "collapse-all") this.collapseAll();
					return;
				}

				// 路径 A：点击折叠箭头
				const arrowBtn = target.closest<HTMLElement>(".eysnter-toc-arrow");
				if (arrowBtn) {
					event.preventDefault();
					event.stopPropagation();
					const collapseId = arrowBtn.dataset.collapseId;
					if (collapseId) this.toggleCollapse(collapseId);
					return;
				}

				// 路径 B：点击目录项链接行
				const row = target.closest<HTMLElement>(".eysnter-toc-row[data-target]");
				if (row) {
					const targetId = row.dataset.target;
					if (targetId) {
						event.preventDefault();
						event.stopPropagation();
						this.navigateToHeading(targetId);
					}
				}
			},
			{ signal },
		);

		// 2. 折叠动画完成后重算滑动指示器位置（无需触发全局 window resize）
		this.rootEl.addEventListener(
			"transitionend",
			(event) => {
				const target = event.target as HTMLElement | null;
				if (
					event.propertyName === "grid-template-rows" &&
					target?.classList.contains("eysnter-toc-sub-wrapper")
				) {
					this.refreshIndicatorOnly();
				}
			},
			{ signal },
		);

		// 3. 监听页面滚动（rAF 节流），同步高亮 + 阅读进度
		window.addEventListener(
			"scroll",
			() => {
				this.scheduleUpdate();
			},
			{ passive: true, signal },
		);

		// 4. 用户主动滚轮/触摸/按键立即解除点击跳转锁
		const releaseLock = () => {
			if (this.anchorNavId !== null) {
				this.anchorNavId = null;
				if (this.anchorLockTimer !== null) {
					window.clearTimeout(this.anchorLockTimer);
					this.anchorLockTimer = null;
				}
				this.scheduleUpdate();
			}
		};
		window.addEventListener("wheel", releaseLock, { passive: true, signal });
		window.addEventListener("touchstart", releaseLock, { passive: true, signal });
		window.addEventListener("keydown", releaseLock, { signal });

		// 5. 目录容器内用户手动滚动保护（仅标记状态，不再多余重算）
		if (this.scrollContainer) {
			this.scrollContainer.addEventListener(
				"scroll",
				() => {
					this.isUserScrollingTOC = true;
					if (this.tocScrollResetTimer !== null) {
						window.clearTimeout(this.tocScrollResetTimer);
					}
					this.tocScrollResetTimer = window.setTimeout(() => {
						this.isUserScrollingTOC = false;
					}, 320);
				},
				{ passive: true, signal },
			);
		}
	}

	private setupObserver(): void {
		if (this.headingEls.length === 0) return;
		this.observer = new IntersectionObserver(
			() => {
				this.scheduleUpdate();
			},
			{
				rootMargin: `-${this.scrollOffset}px 0px -10% 0px`,
				threshold: 0,
			},
		);
		for (const heading of this.headingEls) {
			this.observer.observe(heading);
		}
	}

	private scheduleUpdate(): void {
		if (this.updateScheduled) return;
		this.updateScheduled = true;
		requestAnimationFrame(() => {
			this.updateScheduled = false;
			this.syncProgress();
			this.updateActiveState(true);
		});
	}

	private syncProgress(): void {
		if (!this.progressBarEl && !this.progressTextEl) return;
		const articleEl =
			document.querySelector<HTMLElement>("article .custom-md") ||
			document.querySelector<HTMLElement>(".custom-md") ||
			document.documentElement;

		let pct = 0;
		if (articleEl && articleEl !== document.documentElement) {
			const rect = articleEl.getBoundingClientRect();
			const total = Math.max(1, articleEl.offsetHeight - window.innerHeight * 0.65);
			const passed = -rect.top + this.scrollOffset;
			pct = Math.round(Math.min(100, Math.max(0, (passed / total) * 100)));
		} else {
			const scrollable = Math.max(
				1,
				document.documentElement.scrollHeight - window.innerHeight,
			);
			pct = Math.round(Math.min(100, Math.max(0, (window.scrollY / scrollable) * 100)));
		}

		if (
			window.scrollY + window.innerHeight >=
			document.documentElement.scrollHeight - 4
		) {
			pct = 100;
		} else if (window.scrollY <= 8) {
			pct = 0;
		}

		if (this.progressBarEl) {
			this.progressBarEl.style.width = `${pct}%`;
		}
		if (this.progressTextEl) {
			this.progressTextEl.textContent = `${pct}%`;
		}
	}

	public toggleCollapse(id: string): void {
		const item = this.itemById.get(id);
		if (!item || !item.classList.contains("has-sub")) return;
		const willExpand = !item.classList.contains("expanded");
		item.classList.toggle("expanded", willExpand);
		const arrow = item.querySelector<HTMLButtonElement>(":scope > .eysnter-toc-row > .eysnter-toc-arrow");
		arrow?.setAttribute("aria-expanded", String(willExpand));
		this.scheduleIndicatorReflow();
	}

	public expandAll(): void {
		this.itemById.forEach((item) => {
			if (!item.classList.contains("has-sub")) return;
			item.classList.add("expanded");
			const arrow = item.querySelector<HTMLButtonElement>(":scope > .eysnter-toc-row > .eysnter-toc-arrow");
			arrow?.setAttribute("aria-expanded", "true");
		});
		this.scheduleIndicatorReflow();
	}

	public collapseAll(): void {
		this.itemById.forEach((item) => {
			if (!item.classList.contains("has-sub")) return;
			item.classList.remove("expanded");
			const arrow = item.querySelector<HTMLButtonElement>(":scope > .eysnter-toc-row > .eysnter-toc-arrow");
			arrow?.setAttribute("aria-expanded", "false");
		});
		this.scheduleIndicatorReflow();
	}

	private scheduleIndicatorReflow(): void {
		this.refreshIndicatorOnly();
		if (this.indicatorReflowTimer !== null) {
			window.clearTimeout(this.indicatorReflowTimer);
		}
		this.indicatorReflowTimer = window.setTimeout(() => {
			this.indicatorReflowTimer = null;
			this.refreshIndicatorOnly();
		}, 320);
	}

	private navigateToHeading(id: string): void {
		const target = document.getElementById(id);
		if (!target) return;

		this.anchorNavId = id;
		if (this.anchorLockTimer !== null) {
			window.clearTimeout(this.anchorLockTimer);
		}
		this.anchorLockTimer = window.setTimeout(() => {
			this.anchorNavId = null;
			this.anchorLockTimer = null;
			this.updateActiveState(false);
		}, 900);

		const top = Math.max(
			0,
			target.getBoundingClientRect().top + window.scrollY - this.scrollOffset,
		);
		try {
			history.replaceState(history.state, "", `#${encodeURIComponent(id)}`);
		} catch {
			// ignore history restrictions
		}
		window.scrollTo({ top, behavior: "smooth" });
		this.updateActiveState(false);
		this.onNavigate?.();
	}

	private resolveActiveIds(): string[] {
		if (this.headingEls.length === 0) return [];

		if (this.anchorNavId && this.wrapperById.has(this.anchorNavId)) {
			return [this.anchorNavId];
		}

		const atBottom =
			window.scrollY + window.innerHeight >=
			document.documentElement.scrollHeight - 4;
		if (atBottom) {
			const last = this.headingEls[this.headingEls.length - 1];
			return last?.id ? [last.id] : [];
		}

		const readingLine = Math.max(this.scrollOffset + 24, window.innerHeight * 0.24);

		if (this.indicatorMode === "single") {
			let currentId = this.headingEls[0]?.id || "";
			for (const heading of this.headingEls) {
				if (heading.getBoundingClientRect().top <= readingLine) {
					currentId = heading.id;
				} else {
					break;
				}
			}
			return currentId ? [currentId] : [];
		}

		// merged 模式（my-blog-main 经典多标题融合高亮 + 精准长章节回退）
		const visibleIds: string[] = [];
		const topBound = Math.max(0, this.scrollOffset - 16);
		const bottomBound = window.innerHeight - 24;

		for (const heading of this.headingEls) {
			const rect = heading.getBoundingClientRect();
			if (rect.top < bottomBound && rect.bottom > topBound && heading.id) {
				visibleIds.push(heading.id);
			}
		}

		if (visibleIds.length > 0) {
			return visibleIds;
		}

		// 精准回退：视口内无标题时，取阅读基线之上最近的一个标题（绝不误高亮下方未读章节）
		let currentId = this.headingEls[0]?.id || "";
		for (const heading of this.headingEls) {
			if (heading.getBoundingClientRect().top <= readingLine) {
				currentId = heading.id;
			} else {
				break;
			}
		}
		return currentId ? [currentId] : [];
	}

	public updateActiveState(allowAutoScroll = true): void {
		if (this.wrapperById.size === 0) return;

		const activeIds = this.resolveActiveIds();
		const activeSet = new Set(activeIds);
		const activeRows: HTMLElement[] = [];
		let expandedAny = false;

		this.wrapperById.forEach((row, id) => {
			const isActive = activeSet.has(id);
			row.classList.toggle("active", isActive);
			if (isActive) {
				activeRows.push(row);
				if (this.autoExpandActive) {
					expandedAny = this.ensureAncestorsExpanded(row) || expandedAny;
				}
			}
		});

		this.positionIndicator(activeRows);

		if (expandedAny) {
			this.scheduleIndicatorReflow();
		}

		if (allowAutoScroll && !this.isUserScrollingTOC && activeRows.length > 0) {
			this.scrollRowIntoView(activeRows[0]);
		}
	}

	private ensureAncestorsExpanded(row: HTMLElement): boolean {
		let expandedAny = false;
		let current = row.closest<HTMLElement>(".eysnter-toc-item");
		while (current) {
			const parentGroup = current.parentElement?.closest<HTMLElement>(
				".eysnter-toc-item.has-sub",
			);
			if (!parentGroup) break;
			if (!parentGroup.classList.contains("expanded")) {
				parentGroup.classList.add("expanded");
				const arrow = parentGroup.querySelector<HTMLButtonElement>(
					":scope > .eysnter-toc-row > .eysnter-toc-arrow",
				);
				arrow?.setAttribute("aria-expanded", "true");
				expandedAny = true;
			}
			current = parentGroup;
		}
		return expandedAny;
	}

	private isRowVisuallyVisible(row: HTMLElement): boolean {
		// 检查所有祖先 .eysnter-toc-item.has-sub 是否处于 expanded 状态
		let current = row.closest<HTMLElement>(".eysnter-toc-item");
		while (current) {
			const parentGroup = current.parentElement?.closest<HTMLElement>(
				".eysnter-toc-item.has-sub",
			);
			if (!parentGroup) break;
			if (!parentGroup.classList.contains("expanded")) return false;
			current = parentGroup;
		}
		return row.offsetHeight > 0;
	}

	private refreshIndicatorOnly(): void {
		const activeRows: HTMLElement[] = [];
		this.wrapperById.forEach((row) => {
			if (row.classList.contains("active")) activeRows.push(row);
		});
		this.positionIndicator(activeRows);
	}

	private positionIndicator(activeRows: HTMLElement[]): void {
		const indicator = this.indicatorEl;
		if (!indicator) return;

		// 过滤折叠隐藏的行；若全部在折叠态下，将高亮条回落到最近的可见父级行
		let visibleRows = activeRows.filter((row) => this.isRowVisuallyVisible(row));
		if (visibleRows.length === 0 && activeRows.length > 0) {
			const fallbackSet = new Set<HTMLElement>();
			for (const row of activeRows) {
				let item = row.closest<HTMLElement>(".eysnter-toc-item");
				let visibleAncestorRow: HTMLElement | null = null;
				while (item) {
					const r = item.querySelector<HTMLElement>(":scope > .eysnter-toc-row");
					if (r && this.isRowVisuallyVisible(r)) {
						visibleAncestorRow = r;
					}
					item = item.parentElement?.closest<HTMLElement>(".eysnter-toc-item") ?? null;
				}
				if (visibleAncestorRow) fallbackSet.add(visibleAncestorRow);
			}
			visibleRows = Array.from(fallbackSet);
		}

		if (visibleRows.length === 0) {
			indicator.style.opacity = "0";
			return;
		}

		const listRoot = indicator.offsetParent as HTMLElement | null;
		if (!listRoot) {
			indicator.style.opacity = "0";
			return;
		}

		const rootRect = listRoot.getBoundingClientRect();
		let minTop = Number.POSITIVE_INFINITY;
		let maxBottom = Number.NEGATIVE_INFINITY;

		for (const row of visibleRows) {
			const rect = row.getBoundingClientRect();
			if (rect.height <= 0) continue;
			minTop = Math.min(minTop, rect.top - rootRect.top);
			maxBottom = Math.max(maxBottom, rect.bottom - rootRect.top);
		}

		if (!Number.isFinite(minTop) || maxBottom <= minTop) {
			indicator.style.opacity = "0";
			return;
		}

		indicator.style.top = `${Math.round(minTop)}px`;
		indicator.style.height = `${Math.round(maxBottom - minTop)}px`;
		indicator.style.opacity = "1";
	}

	private scrollRowIntoView(row: HTMLElement): void {
		const container = this.scrollContainer;
		if (!container || !this.isRowVisuallyVisible(row)) return;

		if (this.autoScrollTimer !== null) {
			window.clearTimeout(this.autoScrollTimer);
		}

		this.autoScrollTimer = window.setTimeout(() => {
			this.autoScrollTimer = null;
			const containerRect = container.getBoundingClientRect();
			const rowRect = row.getBoundingClientRect();
			const padding = 20;

			if (
				rowRect.top >= containerRect.top + padding &&
				rowRect.bottom <= containerRect.bottom - padding
			) {
				return;
			}

			const delta =
				rowRect.top -
				containerRect.top -
				container.clientHeight / 2 +
				rowRect.height / 2;
			const targetTop = Math.max(
				0,
				Math.min(
					container.scrollHeight - container.clientHeight,
					container.scrollTop + delta,
				),
			);
			container.scrollTo({ top: targetTop, behavior: "smooth" });
		}, 80);
	}
}
