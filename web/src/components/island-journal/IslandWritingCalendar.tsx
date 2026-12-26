import React, { useEffect, useMemo, useState } from "react";
import { Card } from "animal-island-ui";
import { IslandIcon } from "./IslandIcon";
import { translateIsland, type IslandLanguage } from "./island-locale";

export interface IslandCalendarPostEvent {
	title: string;
	date: string;
	url: string;
}

interface IslandWritingCalendarProps {
	events: IslandCalendarPostEvent[];
	title?: string;
	isPreview?: boolean;
	initialLanguage?: IslandLanguage;
}

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];
const DOT_TONES = ["#18b8a6", "#f59e0b", "#ec6d7c", "#6366f1", "#22a06b"];

function pad2(n: number): string {
	return n < 10 ? `0${n}` : `${n}`;
}

function formatYmd(year: number, monthIndex: number, day: number): string {
	return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

function formatYm(year: number, monthIndex: number): string {
	return `${year}-${pad2(monthIndex + 1)}`;
}

function parseYm(ym: string): { year: number; month: number } | null {
	const m = /^(\d{4})-(\d{2})$/.exec(ym);
	if (!m) return null;
	const year = Number(m[1]);
	const month = Number(m[2]) - 1;
	if (!Number.isFinite(year) || month < 0 || month > 11) return null;
	return { year, month };
}

function getLocalToday(): { year: number; month: number; key: string } {
	const now = new Date();
	const year = now.getFullYear();
	const month = now.getMonth();
	const day = now.getDate();
	return { year, month, key: formatYmd(year, month, day) };
}

interface DayCell {
	key: string;
	year: number;
	month: number;
	day: number;
	outside: boolean;
}

function buildMonthGrid(year: number, month: number): DayCell[] {
	const firstDay = new Date(year, month, 1);
	const startOffset = firstDay.getDay(); // 0 = Sun
	const daysInMonth = new Date(year, month + 1, 0).getDate();
	const prevMonthDate = new Date(year, month, 0);
	const prevYear = prevMonthDate.getFullYear();
	const prevMonth = prevMonthDate.getMonth();
	const daysInPrev = prevMonthDate.getDate();
	const nextMonthDate = new Date(year, month + 1, 1);
	const nextYear = nextMonthDate.getFullYear();
	const nextMonth = nextMonthDate.getMonth();

	const cells: DayCell[] = [];
	for (let i = startOffset - 1; i >= 0; i -= 1) {
		const day = daysInPrev - i;
		cells.push({
			key: formatYmd(prevYear, prevMonth, day),
			year: prevYear,
			month: prevMonth,
			day,
			outside: true,
		});
	}
	for (let day = 1; day <= daysInMonth; day += 1) {
		cells.push({
			key: formatYmd(year, month, day),
			year,
			month,
			day,
			outside: false,
		});
	}
	let nextDay = 1;
	while (cells.length < 42) {
		cells.push({
			key: formatYmd(nextYear, nextMonth, nextDay),
			year: nextYear,
			month: nextMonth,
			day: nextDay,
			outside: true,
		});
		nextDay += 1;
	}
	return cells;
}

export const IslandWritingCalendar: React.FC<IslandWritingCalendarProps> = ({
	events,
	title,
	isPreview = false,
	initialLanguage = "zh-CN",
}) => {
	const language=initialLanguage;const t=(text:string)=>translateIsland(text,language);
	const ymLabel=(year:number,month:number)=>language==="en"?new Intl.DateTimeFormat("en",{month:"short",year:"numeric"}).format(new Date(year,month,1)):`${year}年${month+1}月`;
	const monthLabel=(month:number)=>language==="en"?new Intl.DateTimeFormat("en",{month:"short"}).format(new Date(2026,month,1)):`${month+1}月`;
	const weekdays=language==="en"?WEEKDAYS.map((_,i)=>new Intl.DateTimeFormat("en",{weekday:"short"}).format(new Date(2023,0,1+i))):language==="ja"?["日","月","火","水","木","金","土"]:WEEKDAYS;

	const initialToday = useMemo(() => getLocalToday(), []);
	const [today, setToday] = useState(initialToday);
	const [viewYear, setViewYear] = useState(initialToday.year);
	const [viewMonth, setViewMonth] = useState(initialToday.month);
	const [selectedDate, setSelectedDate] = useState<string>(initialToday.key);
	const [pickerOpen, setPickerOpen] = useState(false);
	const [pickerYear, setPickerYear] = useState(initialToday.year);

	useEffect(() => {
		const fresh = getLocalToday();
		setToday(fresh);
		if (fresh.key !== initialToday.key) {
			setViewYear(fresh.year);
			setViewMonth(fresh.month);
			setPickerYear(fresh.year);
			setSelectedDate(fresh.key);
		}
	}, [initialToday.key]);

	const { byDate, byMonth, activeMonths } = useMemo(() => {
		const dateMap = new Map<string, IslandCalendarPostEvent[]>();
		const monthMap = new Map<string, IslandCalendarPostEvent[]>();
		for (const ev of events) {
			const dateKey = (ev.date || "").slice(0, 10);
			if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
			const monthKey = dateKey.slice(0, 7);
			const dList = dateMap.get(dateKey);
			if (dList) dList.push(ev);
			else dateMap.set(dateKey, [ev]);
			const mList = monthMap.get(monthKey);
			if (mList) mList.push(ev);
			else monthMap.set(monthKey, [ev]);
		}
		const months = Array.from(monthMap.entries())
			.map(([ym, list]) => ({
				ym,
				count: list.length,
				latestDate: list.reduce((best, item) => (item.date > best ? item.date : best), list[0]?.date || ""),
			}))
			.sort((a, b) => b.ym.localeCompare(a.ym));
		return { byDate: dateMap, byMonth: monthMap, activeMonths: months };
	}, [events]);

	const currentYm = formatYm(viewYear, viewMonth);
	const todayYm = formatYm(today.year, today.month);
	const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);
	const monthPosts = byMonth.get(currentYm) || [];
	const selectedInCurrentMonth = selectedDate.startsWith(`${currentYm}-`) ? selectedDate : "";
	const selectedPosts = selectedInCurrentMonth ? byDate.get(selectedInCurrentMonth) || [] : [];

	const navigateToMonth = (year: number, month: number, explicitDate?: string) => {
		const normalized = new Date(year, month, 1);
		const ny = normalized.getFullYear();
		const nm = normalized.getMonth();
		const ym = formatYm(ny, nm);
		setViewYear(ny);
		setViewMonth(nm);
		setPickerYear(ny);
		setPickerOpen(false);

		if (explicitDate) {
			setSelectedDate(explicitDate);
			return;
		}
		if (ym === todayYm) {
			setSelectedDate(today.key);
			return;
		}
		const postsInTarget = byMonth.get(ym);
		if (postsInTarget && postsInTarget.length > 0) {
			const latest = postsInTarget.reduce((best, item) => (item.date > best ? item.date : best), postsInTarget[0].date);
			setSelectedDate(latest.slice(0, 10));
		} else {
			setSelectedDate("");
		}
	};

	const jumpToActiveMonth = (ym: string, latestDate?: string) => {
		const parsed = parseYm(ym);
		if (!parsed) return;
		navigateToMonth(parsed.year, parsed.month, latestDate ? latestDate.slice(0, 10) : undefined);
	};

	const handleJumpToday = () => {
		navigateToMonth(today.year, today.month, today.key);
	};

	const handleCellClick = (cell: DayCell) => {
		if (cell.outside) {
			navigateToMonth(cell.year, cell.month, cell.key);
		} else {
			setSelectedDate(cell.key);
		}
	};

	const isAtToday = currentYm === todayYm && selectedInCurrentMonth === today.key;
	const latestActive = activeMonths[0];

	return (
		<Card pattern="default" className="ij-widget-card ij-compact-calendar">
			<div className="ij-widget-head">
				<span className="ij-widget-head-title">
					<IslandIcon name="calendar" size={18} />
					<span>{title || t("创作日历")}</span>
				</span>
				{monthPosts.length > 0 ? (
					<span className="ij-cal-head-badge ij-cal-head-badge--active">{t("本月 {count} 篇").replace("{count}",String(monthPosts.length))}</span>
				) : latestActive ? (
					<button
						type="button"
						className="ij-cal-head-badge ij-cal-head-badge--jump"
						onClick={() => jumpToActiveMonth(latestActive.ym, latestActive.latestDate)}
						title={t("跳转到最近更新月份 {date}").replace("{date}",latestActive.ym)}
					>
						{t("共 {count} 篇").replace("{count}",String(events.length))}
					</button>
				) : (
					<span className="ij-cal-head-badge">{t("0 篇")}</span>
				)}
			</div>

			<div className="ij-cal-nav" role="toolbar" aria-label={t("日历月份切换")}>
				<button
					type="button"
					className="ij-cal-nav-btn"
					onClick={() => (pickerOpen ? setPickerYear((y) => y - 1) : navigateToMonth(viewYear, viewMonth - 1))}
					aria-label={t(pickerOpen ? "上一年" : "上个月")}
					title={t(pickerOpen ? "上一年" : "上个月")}
				>
					‹
				</button>
				<button
					type="button"
					className={`ij-cal-month-btn ${pickerOpen ? "is-open" : ""}`}
					onClick={() => {
						setPickerYear(viewYear);
						setPickerOpen((v) => !v);
					}}
					aria-expanded={pickerOpen}
					title={t("点击快速选择年月")}
				>
					<span>{pickerOpen ? (language==="en"?String(pickerYear):`${pickerYear}年`) : ymLabel(viewYear,viewMonth)}</span>
					<span className="ij-cal-caret" aria-hidden="true">▾</span>
				</button>
				<button
					type="button"
					className="ij-cal-nav-btn"
					onClick={() => (pickerOpen ? setPickerYear((y) => y + 1) : navigateToMonth(viewYear, viewMonth + 1))}
					aria-label={t(pickerOpen ? "下一年" : "下个月")}
					title={t(pickerOpen ? "下一年" : "下个月")}
				>
					›
				</button>
				<button
					type="button"
					className={`ij-cal-today-btn ${isAtToday ? "is-current" : ""}`}
					onClick={handleJumpToday}
					title={t("回到今天 ({date})").replace("{date}",today.key)}
				>
					{t("今天")}
				</button>
			</div>

			<div className="ij-cal-sheet">
				{pickerOpen ? (
					<div className="ij-cal-picker" role="grid" aria-label={t("{year}年月份快速选择").replace("{year}",String(pickerYear))}>
						{Array.from({ length: 12 }, (_, mIdx) => {
							const ym = formatYm(pickerYear, mIdx);
							const count = byMonth.get(ym)?.length || 0;
							const isCurrent = pickerYear === viewYear && mIdx === viewMonth;
							const isTodayMonth = ym === todayYm;
							return (
								<button
									key={ym}
									type="button"
									className={[
										"ij-cal-month-tile",
										isCurrent && "is-selected",
										count > 0 && "has-posts",
										isTodayMonth && "is-today",
									]
										.filter(Boolean)
										.join(" ")}
									onClick={() => navigateToMonth(pickerYear, mIdx)}
								>
									<span className="ij-cal-month-tile__name">{monthLabel(mIdx)}</span>
									{count > 0 && <span className="ij-cal-month-tile__cnt">{count}</span>}
								</button>
							);
						})}
					</div>
				) : (
					<>
						<div className="ij-cal-weekdays" aria-hidden="true">
							{weekdays.map((w, idx) => (
								<span key={w} className={idx === 0 || idx === 6 ? "is-weekend" : ""}>
									{w}
								</span>
							))}
						</div>
						<div className="ij-cal-grid" role="grid" aria-label={t("{date}创作日历").replace("{date}",ymLabel(viewYear,viewMonth))}>
							{cells.map((cell) => {
								const dayPosts = byDate.get(cell.key) || [];
								const count = dayPosts.length;
								const isSelected = !cell.outside && cell.key === selectedInCurrentMonth;
								const isToday = cell.key === today.key;
								const dotCount = Math.min(3, count);
								const tip =
									count > 0
										? `${cell.key} · ${t("{count} 篇文章：").replace("{count}",String(count))}${dayPosts
												.slice(0, 3)
												.map((p) => p.title)
												.join(" / ")}${count > 3 ? t(" 等") : ""}`
										: cell.key;

								return (
									<button
										key={cell.key}
										type="button"
										role="gridcell"
										aria-selected={isSelected}
										aria-label={tip}
										title={tip}
										data-date={cell.key}
										onClick={() => handleCellClick(cell)}
										className={[
											"ij-cal-cell",
											cell.outside && "is-outside",
											isToday && "is-today",
											count > 0 && "has-posts",
											count >= 3 && "is-busy",
											isSelected && "is-selected",
										]
											.filter(Boolean)
											.join(" ")}
									>
										<span className="ij-cal-num">{cell.day}</span>
										<span className="ij-cal-dots" aria-hidden="true">
											{dotCount > 0 &&
												Array.from({ length: dotCount }, (_, i) => (
													<i
														key={i}
														className="ij-cal-dot"
														style={isSelected ? undefined : { background: DOT_TONES[i % DOT_TONES.length] }}
													/>
												))}
											{count > 3 && <span className="ij-cal-plus">+</span>}
										</span>
									</button>
								);
							})}
						</div>
					</>
				)}
			</div>

			<div className="ij-cal-footer">
				{selectedInCurrentMonth ? (
					selectedPosts.length > 0 ? (
						<>
							<div className="ij-cal-footer-head">
								<strong>{selectedInCurrentMonth}</strong>
								<span className="ij-cal-footer-pill">{t("{count} 篇创作").replace("{count}",String(selectedPosts.length))}</span>
							</div>
							<div className="ij-cal-post-list">
								{selectedPosts.map((p, idx) => (
									<a
										key={`${p.url}-${idx}`}
										href={isPreview ? undefined : p.url}
										className="ij-cal-post-item"
										onClick={isPreview ? (e) => e.preventDefault() : undefined}
									>
										<i className="ij-cal-post-dot" style={{ background: DOT_TONES[idx % DOT_TONES.length] }} />
										<span className="ij-cal-post-title">{p.title}</span>
										<span className="ij-cal-post-go" aria-hidden="true">›</span>
									</a>
								))}
							</div>
						</>
					) : (
						<>
							<div className="ij-cal-footer-head">
								<strong>{selectedInCurrentMonth}</strong>
								<span className="ij-cal-footer-note">{t("暂无文章")}</span>
							</div>
							{monthPosts.length > 0 ? (
								<div className="ij-cal-month-hint">
									<div className="ij-cal-sub-label">{t("本月创作（点击查看）")}</div>
									<div className="ij-cal-post-list">
										{monthPosts.slice(0, 3).map((p, idx) => (
											<a
												key={`${p.url}-${idx}`}
												href={isPreview ? undefined : p.url}
												className="ij-cal-post-item"
												onClick={(e) => {
													if (isPreview) e.preventDefault();
													setSelectedDate(p.date.slice(0, 10));
												}}
											>
												<span className="ij-cal-day-tag">{p.date.slice(8,10)}{language==="en"?"":"日"}</span>
												<span className="ij-cal-post-title">{p.title}</span>
											</a>
										))}
									</div>
								</div>
							) : activeMonths.length > 0 ? (
								<div className="ij-cal-month-hint">
									<div className="ij-cal-sub-label">{t("本月暂无文章 · 跳转到活跃月份")}</div>
									<div className="ij-cal-jump-chips">
										{activeMonths.slice(0, 4).map((m) => (
											<button
												key={m.ym}
												type="button"
												className="ij-cal-jump-chip"
												onClick={() => jumpToActiveMonth(m.ym, m.latestDate)}
											>
												<span>{m.ym}</span>
												<b>{m.count}</b>
											</button>
										))}
									</div>
								</div>
							) : (
								<div className="ij-cal-empty-note">{t("还没有发布过文章，适合写下第一篇日记。")}</div>
							)}
						</>
					)
				) : (
					<>
						<div className="ij-cal-footer-head">
							<strong>{ymLabel(viewYear,viewMonth)}</strong>
							<span className="ij-cal-footer-note">{t("本月暂无记录")}</span>
						</div>
						{activeMonths.length > 0 && (
							<div className="ij-cal-jump-chips">
								{activeMonths.slice(0, 4).map((m) => (
									<button
										key={m.ym}
										type="button"
										className="ij-cal-jump-chip"
										onClick={() => jumpToActiveMonth(m.ym, m.latestDate)}
									>
										<span>{m.ym}</span>
										<b>{m.count}</b>
									</button>
								))}
							</div>
						)}
					</>
				)}
			</div>
		</Card>
	);
};
