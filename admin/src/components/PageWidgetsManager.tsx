import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Award,
  BarChart3,
  BookOpen,
  Brain,
  Calendar,
  Check,
  Clock,
  CloudSun,
  Compass,
  Copy,
  Database,
  Disc3,
  Flame,
  FolderOpen,
  GitBranch,
  GripVertical,
  IdCard,
  Layers,
  ListTree,
  Megaphone,
  MessageSquareText,
  Music2,
  PieChart,
  PlayCircle,
  Plus,
  Radio,
  RotateCcw,
  Rss,
  Search,
  Settings2,
  Sparkles,
  Tag,
  TrendingUp,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  BUILTIN_LAYOUT_PRESETS,
  DEFAULT_PAGE_WIDGETS,
  PAGE_SCOPE_LIST,
  WIDGET_CATALOG_MAP,
  WIDGET_CATALOG,
  getAvailableWidgetsForScope,
  normalizeAdminPageWidgets,
  type CustomWidgetDef,
  type PageWidgetId,
  type PageWidgetItem,
  type PageWidgetScope,
  type PageWidgetsConfig,
} from '../utils/pageWidgetsCatalog';
import WidgetStudio, { type StudioProps } from './WidgetStudio';
import { useAppearanceConfirmation } from './AppearanceSafeguard';
import './PageWidgetsManager.css';

interface PageWidgetsManagerProps {
  value: PageWidgetsConfig;
  customWidgets?: CustomWidgetDef[];
  onCustomWidgetsChange?: (next: CustomWidgetDef[]) => void;
  centerConfig?: StudioProps['centerConfig'];
  fullscreenActions?:StudioProps['fullscreenActions'];
  appearance:StudioProps['appearance'];
  island?:StudioProps['island'];
  onChangeIsland?:StudioProps['onChangeIsland'];
  renderQuick:StudioProps['renderQuick'];
  renderContext:StudioProps['renderContext'];
  onConfigure: (id: PageWidgetId, scope: PageWidgetScope, col: "left" | "right") => void;
  onChange: (next: PageWidgetsConfig) => void;
  onNotify?: (msg: string) => void;
}

function renderWidgetIcon(key: string, size = 16) {
  switch (key) {
    case 'user': return <User size={size} />;
    case 'megaphone': return <Megaphone size={size} />;
    case 'music': return <Music2 size={size} />;
    case 'folder': return <FolderOpen size={size} />;
    case 'book':
    case 'book-open': return <BookOpen size={size} />;
    case 'tag':
    case 'tags': return <Tag size={size} />;
    case 'bar-chart': return <BarChart3 size={size} />;
    case 'calendar': return <Calendar size={size} />;
    case 'list': return <ListTree size={size} />;
    case 'id-card': return <IdCard size={size} />;
    case 'compass': return <Compass size={size} />;
    case 'rss': return <Rss size={size} />;
    case 'search': return <Search size={size} />;
    case 'pie-chart': return <PieChart size={size} />;
    case 'users': return <Users size={size} />;
    case 'flame': return <Flame size={size} />;
    case 'radio': return <Radio size={size} />;
    case 'disc': return <Disc3 size={size} />;
    case 'play-circle': return <PlayCircle size={size} />;
    case 'list-music': return <Music2 size={size} />;
    case 'clock': return <Clock size={size} />;
    case 'brain': return <Brain size={size} />;
    case 'award': return <Award size={size} />;
    case 'layers': return <Layers size={size} />;
    case 'git-branch': return <GitBranch size={size} />;
    case 'activity': return <Activity size={size} />;
    case 'database': return <Database size={size} />;
    case 'trending-up': return <TrendingUp size={size} />;
    case 'moments': return <MessageSquareText size={size} />;
    case 'weather': return <CloudSun size={size} />;
    case 'quote': return <Sparkles size={size} />;
    default: return <Layers size={size} />;
  }
}

export default function PageWidgetsManager({
  value,
  customWidgets = [],
  onCustomWidgetsChange,
  centerConfig,
  appearance, island, onChangeIsland, renderQuick, renderContext, fullscreenActions,
  onConfigure,
  onChange,
  onNotify,
}: PageWidgetsManagerProps) {
  const confirmation=useAppearanceConfirmation();
  const [mode,setMode]=useState<'visual'|'list'>('visual');
  const [activeScope, setActiveScope] = useState<PageWidgetScope>('home');
  const [pickerCol, setPickerCol] = useState<'left' | 'right' | null>(null);
  const [pickerFilter, setPickerFilter] = useState<'all' | 'dedicated' | 'global'>('all');
  const [pickerQuery, setPickerQuery] = useState('');
  const [dragState, setDragState] = useState<{ id: PageWidgetId; fromCol: 'left' | 'right' } | null>(null);
  const [dropCol, setDropCol] = useState<'left' | 'right' | null>(null);
  const [dropTarget, setDropTarget] = useState<{ col: 'left' | 'right'; index: number } | null>(null);

  const scopeMeta = useMemo(
    () => PAGE_SCOPE_LIST.find((s) => s.key === activeScope) || PAGE_SCOPE_LIST[0],
    [activeScope],
  );
  const currentLayout = value[activeScope] || DEFAULT_PAGE_WIDGETS[activeScope];

  useEffect(() => {
    if (!pickerCol) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPickerCol(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pickerCol]);

  const updateCurrentLayout = (updater: (prev: { left: PageWidgetItem[]; right: PageWidgetItem[] }) => { left: PageWidgetItem[]; right: PageWidgetItem[] }) => {
    const nextScopeLayout = updater({
      left: currentLayout.left.map((x) => ({ ...x, ...(x.cardBg ? { cardBg: { ...x.cardBg } } : {}) })),
      right: currentLayout.right.map((x) => ({ ...x, ...(x.cardBg ? { cardBg: { ...x.cardBg } } : {}) })),
    });
    onChange({
      ...value,
      [activeScope]: nextScopeLayout,
    });
  };

  const openPicker = (col: 'left' | 'right') => {
    setPickerCol(col);
    setPickerQuery('');
    setPickerFilter('all');
  };

  const handleAddOrToggleFromPicker = (widgetId: PageWidgetId) => {
    if (!pickerCol) return;
    const otherCol = pickerCol === 'left' ? 'right' : 'left';
    const meta = WIDGET_CATALOG_MAP[widgetId];
    const inTarget = currentLayout[pickerCol].some((w) => w.id === widgetId);
    const inOther = currentLayout[otherCol].some((w) => w.id === widgetId);

    updateCurrentLayout((prev) => {
      if (inTarget) {
        prev[pickerCol] = prev[pickerCol].filter((w) => w.id !== widgetId);
        return prev;
      }
      if (inOther) {
        const moved = prev[otherCol].find((w) => w.id === widgetId);
        prev[otherCol] = prev[otherCol].filter((w) => w.id !== widgetId);
        if (moved) prev[pickerCol].push(moved);
        return prev;
      }
      const nextItem: PageWidgetItem = {
        id: widgetId,
        slot: widgetId === 'toc' ? 'sticky' : 'top',
        ...(meta?.collapsible && meta.defaultCollapseAfter
          ? { collapseAfter: meta.defaultCollapseAfter }
          : {}),
      };
      prev[pickerCol].push(nextItem);
      return prev;
    });
  };

  const handleRemove = (col: 'left' | 'right', id: PageWidgetId) => {
    updateCurrentLayout((prev) => {
      prev[col] = prev[col].filter((w) => w.id !== id);
      return prev;
    });
  };

  const handleSwapCol = (fromCol: 'left' | 'right', id: PageWidgetId) => {
    const toCol = fromCol === 'left' ? 'right' : 'left';
    updateCurrentLayout((prev) => {
      const item = prev[fromCol].find((w) => w.id === id);
      if (!item) return prev;
      prev[fromCol] = prev[fromCol].filter((w) => w.id !== id);
      prev[toCol].push(item);
      return prev;
    });
  };

  const handleMoveInCol = (col: 'left' | 'right', index: number, delta: -1 | 1) => {
    const target = index + delta;
    updateCurrentLayout((prev) => {
      const arr = prev[col];
      if (target < 0 || target >= arr.length) return prev;
      const [moved] = arr.splice(index, 1);
      arr.splice(target, 0, moved);
      return prev;
    });
  };

  const handleSetSlot = (col: 'left' | 'right', id: PageWidgetId, nextSlot: 'top' | 'sticky') => {
    updateCurrentLayout((prev) => {
      prev[col] = prev[col].map((w) => (w.id === id ? { ...w, slot: nextSlot } : w));
      return prev;
    });
  };


  const handleResetScope = async () => {
    // Restore membership, column, order and docking; keep retained widgets' own settings.
    const existing=new Map([...currentLayout.left,...currentLayout.right].map(it=>[it.id,it]));
    const restoreItem=(factory:PageWidgetItem):PageWidgetItem=>{
      const old=existing.get(factory.id);
      return old ? {...old, id:factory.id, slot:factory.slot} : {...factory};
    };
    const next={
      left: DEFAULT_PAGE_WIDGETS[activeScope].left.map(restoreItem),
      right: DEFAULT_PAGE_WIDGETS[activeScope].right.map(restoreItem),
    };
    if(JSON.stringify(next)===JSON.stringify(currentLayout)){onNotify?.(`「${scopeMeta.label}」已是默认布局`);return;}
    if(!await confirmation.request({
      title:'恢复当前页默认布局？',
      message:`将仅恢复「${scopeMeta.label}」的默认组件列表、左右位置、顺序和停靠。保留组件的专属设置不变，其他页面和全站设置也不会改变。`,
      detail:'这只是本次编辑草稿，可以撤销，点击保存后才会生效。',
      confirmText:'恢复默认',cancelText:'保留现状',danger:true,
    }))return;
    onChange({...value,[activeScope]:next});
    onNotify?.(`已恢复「${scopeMeta.label}」默认布局草稿，保存后生效`);
  };

  const handleCopyFromScope = async (sourceScope: PageWidgetScope) => {
    if (!sourceScope || sourceScope === activeScope) return;
    const allowed = new Set(getAvailableWidgetsForScope(activeScope).map((w) => w.id));
    const src = value[sourceScope] || DEFAULT_PAGE_WIDGETS[sourceScope];
    const seen = new Set<string>();
    const copyList = (arr: PageWidgetItem[]) =>
      arr
        .filter((w) => allowed.has(w.id) && !seen.has(w.id) && (seen.add(w.id), true))
        .map((w) => ({ ...w }));
    const next={left:copyList(src.left),right:copyList(src.right)};
    const srcLabel = PAGE_SCOPE_LIST.find((s) => s.key === sourceScope)?.label || sourceScope;
    if(JSON.stringify(next)===JSON.stringify(currentLayout)){onNotify?.('两个页面的兼容组件布局已一致');return;}
    const retained=next.left.length+next.right.length,skipped=src.left.length+src.right.length-retained;
    if(!await confirmation.request({
      title:'复制页面布局？',
      message:`将「${srcLabel}」的 ${retained} 个兼容组件复制到「${scopeMeta.label}」，并替换当前页面的组件位置和顺序。`,
      detail:(skipped>0?`其中 ${skipped} 个不适用于目标页面的组件将跳过。`:'')+'这只是本次编辑草稿，可以撤销，保存后才会生效。',
      confirmText:'复制并替换',cancelText:'保留现状',danger:true,
    }))return;
    onChange({...value,[activeScope]:next});
    onNotify?.(`已复制「${srcLabel}」的兼容组件草稿，保存后生效`);
  };

  const handleDropToPosition = (toCol: 'left' | 'right', toIndex: number) => {
    if (!dragState) return;
    const { id, fromCol } = dragState;
    updateCurrentLayout((prev) => {
      const fromIdx = prev[fromCol].findIndex((w) => w.id === id);
      if (fromIdx === -1) return prev;
      const [item] = prev[fromCol].splice(fromIdx, 1);
      let insertAt = toIndex;
      if (fromCol === toCol && fromIdx < insertAt) {
        insertAt = Math.max(0, insertAt - 1);
      }
      insertAt = Math.max(0, Math.min(prev[toCol].length, insertAt));
      prev[toCol].splice(insertAt, 0, item);
      return prev;
    });
    setDragState(null);
    setDropCol(null);
    setDropTarget(null);
  };

  const availableForPicker = useMemo(() => {
    const list = WIDGET_CATALOG;
    const kw = pickerQuery.trim().toLowerCase();
    return list
      .filter((entry) => {
        if (pickerFilter === 'dedicated' && entry.category === 'global') return false;
        if (pickerFilter === 'global' && entry.category !== 'global') return false;
        if (kw) {
          const hay = `${entry.name} ${entry.desc} ${entry.categoryLabel} ${entry.id}`.toLowerCase();
          if (!hay.includes(kw)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aDed = a.category === activeScope ? 0 : a.category === 'global' ? 1 : 2;
        const bDed = b.category === activeScope ? 0 : b.category === 'global' ? 1 : 2;
        return aDed - bDed;
      });
  }, [activeScope, pickerFilter, pickerQuery]);

  const handleApplyPreset = async (presetId: string) => {
    const preset = BUILTIN_LAYOUT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    if (!await confirmation.request({
      title: `应用布局方案「${preset.name}」？`,
      message: preset.desc,
      detail: '将更新各页面的组件编排草稿（支持撤销），点击保存配置后才正式生效。',
      confirmText: '应用方案',
      cancelText: '取消',
    })) return;
    onChange(preset.build());
    onNotify?.(`已应用「${preset.name}」布局方案草稿`);
  };

  const handleExportWidgetsJson = () => {
    const blob = new Blob([JSON.stringify({ pageWidgets: value, customWidgets }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `eysnter-page-widgets-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.('已导出页面组件布局 JSON');
  };

  const handleImportWidgetsJson = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as Record<string, unknown>;
      const rawPw = parsed.pageWidgets || parsed;
      onChange(normalizeAdminPageWidgets(rawPw));
      if (Array.isArray(parsed.customWidgets) && onCustomWidgetsChange) {
        onCustomWidgetsChange(parsed.customWidgets as CustomWidgetDef[]);
      }
      onNotify?.('已导入页面组件布局草稿，点击保存后生效');
    } catch {
      onNotify?.('导入失败：JSON 文件格式无效');
    }
  };

  const handleSyncStyleToAllPages = (widgetId: PageWidgetId, sourceItem: PageWidgetItem) => {
    const next = {} as PageWidgetsConfig;
    let touched = 0;
    for (const s of PAGE_SCOPE_LIST) {
      const lay = value[s.key] || DEFAULT_PAGE_WIDGETS[s.key];
      const syncArr = (arr: PageWidgetItem[]) =>
        arr.map((w) => {
          if (w.id !== widgetId) return { ...w };
          touched++;
          const updated: PageWidgetItem = { ...w };
          if (sourceItem.cardBg) updated.cardBg = { ...sourceItem.cardBg };
          else delete updated.cardBg;
          if (sourceItem.surfaceStyle) updated.surfaceStyle = sourceItem.surfaceStyle;
          else delete updated.surfaceStyle;
          return updated;
        });
      next[s.key] = { left: syncArr(lay.left), right: syncArr(lay.right) };
    }
    onChange(next);
    onNotify?.(`已将该卡片的背景与质感同步到全站 ${touched} 处同名组件`);
  };

  const handleApplyBgToScope = async (cardBg: PageWidgetItem['cardBg']) => {
    if(!await confirmation.request({title:'应用到本页全部左右栏？',message:'仅复制当前侧栏卡片的背景到本页其他左右栏组件，中央主栏不会改变。',confirmText:'确认应用左右栏',cancelText:'取消'}))return;
    const applyArr = (arr: PageWidgetItem[]) =>
      arr.map((w) => {
        const nextItem: PageWidgetItem = { ...w };
        if (cardBg) nextItem.cardBg = { ...cardBg };
        else delete nextItem.cardBg;
        return nextItem;
      });
    onChange({
      ...value,
      [activeScope]: {
        left: applyArr(currentLayout.left),
        right: applyArr(currentLayout.right),
      },
    });
    onNotify?.(`已将当前背景风格批量应用到「${scopeMeta.label}」全部左右栏卡片`);
  };

  const navigation = (
    <div className="pwm-navigation">
      <label className="pwm-scope-select-wrap" title={scopeMeta.routeHint}>
        <Layers size={15} aria-hidden="true" />
        <select className="pwm-scope-select" aria-label="页面组件作用域" value={activeScope}
          onChange={e=>{setActiveScope(e.target.value as PageWidgetScope);setPickerCol(null);setDragState(null);setDropCol(null);setDropTarget(null)}}>
          {PAGE_SCOPE_LIST.map(scope=><option key={scope.key} value={scope.key}>{scope.label}</option>)}
        </select>
      </label>
      <div className="ws-modes pwm-mode-toggle" aria-label="编辑方式">
        <button type="button" aria-pressed={mode==='visual'} onClick={()=>setMode('visual')}>可视画布</button>
        <button type="button" aria-pressed={mode==='list'} onClick={()=>setMode('list')}>列表编排</button>
      </div>
      <details className="pwm-layout-menu">
        <summary aria-label="布局选项" title="布局选项"><Settings2 size={15} aria-hidden="true"/><span>布局</span></summary>
        <div className="pwm-layout-popup">
          <strong>当前页面布局</strong>
          <small>{scopeMeta.label} · 左{currentLayout.left.length} · 右{currentLayout.right.length}</small>
          <label className="pwm-copy-wrap">
            <Copy size={13} aria-hidden="true" />
            <select className="pwm-copy-select" value="" aria-label="复制其他页面布局"
              onChange={e=>{
                if(e.target.value)void handleCopyFromScope(e.target.value as PageWidgetScope);
                e.currentTarget.closest('details')?.removeAttribute('open');
              }}>
              <option value="">复制其他页面...</option>
              {PAGE_SCOPE_LIST.filter(s=>s.key!==activeScope).map(s=>
                <option key={s.key} value={s.key}>复制「{s.label}」</option>
              )}
            </select>
          </label>
          <label className="pwm-copy-wrap">
            <Sparkles size={13} aria-hidden="true" />
            <select className="pwm-copy-select" value="" aria-label="一键切换布局预设方案"
              onChange={e=>{
                if(e.target.value)void handleApplyPreset(e.target.value);
                e.currentTarget.closest('details')?.removeAttribute('open');
              }}>
              <option value="">切换布局方案预设...</option>
              {BUILTIN_LAYOUT_PRESETS.map(p=>
                <option key={p.id} value={p.id}>{p.name}</option>
              )}
            </select>
          </label>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:6}}>
            <button type="button" className="wc-btn wc-btn-secondary pwm-reset-btn" onClick={handleExportWidgetsJson}>导出布局</button>
            <label className="wc-btn wc-btn-secondary pwm-reset-btn" style={{cursor:'pointer',justifyContent:'center'}}>
              导入布局
              <input type="file" accept=".json,application/json" style={{display:'none'}} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void handleImportWidgetsJson(f);e.currentTarget.closest('details')?.removeAttribute('open')}}/>
            </label>
          </div>
          <button type="button" className="wc-btn wc-btn-secondary pwm-reset-btn"
            onClick={e=>{void handleResetScope();e.currentTarget.closest('details')?.removeAttribute('open')}}>
            <RotateCcw size={13} aria-hidden="true"/> 恢复本页布局
          </button>
        </div>
      </details>
    </div>
  );

  return (
    <div className="pwm-root">
      {confirmation.dialog}
      {mode==='list' && <div className="pwm-list-navigation">{navigation}</div>}
      {/* 3. 左栏 | 右栏 宽敞双栏拖拽编排画布 */}
      {mode==='visual' ? <WidgetStudio fullscreenActions={fullscreenActions} navigation={navigation} scope={activeScope} layout={currentLayout} customWidgets={customWidgets} onCustomWidgetsChange={onCustomWidgetsChange} onSyncStyleToAllPages={handleSyncStyleToAllPages} onApplyBgToScope={handleApplyBgToScope} centerConfig={centerConfig} appearance={appearance} island={island} onChangeIsland={onChangeIsland} renderQuick={renderQuick} renderContext={renderContext} icon={renderWidgetIcon} onConfigure={onConfigure} onLayout={layout=>onChange({...value,[activeScope]:layout})}/> : <div className="pwm-board">
        {(['left', 'right'] as const).map((colKey) => {
          const items = currentLayout[colKey] || [];
          const isLeft = colKey === 'left';
          return (
            <div key={colKey} className={`pwm-col-shell ${isLeft ? 'pwm-col-left' : 'pwm-col-right'}`}>
              <div
                className={`pwm-column ${dropCol === colKey ? 'is-drop-col' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropCol(colKey);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setDropCol((prev) => (prev === colKey ? null : prev));
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dropTarget && dropTarget.col === colKey) {
                    handleDropToPosition(colKey, dropTarget.index);
                  } else {
                    handleDropToPosition(colKey, items.length);
                  }
                }}
              >
                <div className="pwm-col-head">
                  <strong>{isLeft ? '左栏' : '右栏'}</strong>
                  <span className="pwm-col-badge">{items.length} 个</span>
                </div>

                <div className="pwm-col-list">
                  {items.length === 0 ? (
                    <div className="pwm-col-empty">暂无组件（清空后自动隐藏）</div>
                  ) : (
                    items.map((item, idx) => {
                      const meta = WIDGET_CATALOG_MAP[item.id];
                      const isDedicated = meta && meta.category !== 'global';
                      const isDragging = dragState?.id === item.id;
                      const isDropBefore =
                        dropTarget?.col === colKey && dropTarget.index === idx;
                      return (
                        <div
                          key={item.id}
                          draggable
                          title={meta?.desc || undefined}
                          onDragStart={(e) => {
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', item.id);
                            setDragState({ id: item.id, fromCol: colKey });
                          }}
                          onDragEnd={() => {
                            setDragState(null);
                            setDropCol(null);
                            setDropTarget(null);
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const rect = e.currentTarget.getBoundingClientRect();
                            const after = e.clientY > rect.top + rect.height / 2;
                            setDropCol(colKey);
                            setDropTarget({ col: colKey, index: after ? idx + 1 : idx });
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const rect = e.currentTarget.getBoundingClientRect();
                            const after = e.clientY > rect.top + rect.height / 2;
                            handleDropToPosition(colKey, after ? idx + 1 : idx);
                          }}
                          className={`pwm-card pwm-card-compact ${isDragging ? 'is-dragging' : ''} ${isDropBefore ? 'drop-before' : ''}`}
                        >
                          <div className="pwm-compact-left">
                            <span className="pwm-grip" title="按住拖拽排序">
                              <GripVertical size={14} />
                            </span>
                            <span className={`pwm-icon-box ${isDedicated ? 'is-ded' : ''}`}>
                              {renderWidgetIcon(meta?.iconKey || 'layers', 14)}
                            </span>
                            <strong className="pwm-compact-name">{meta?.name || item.id}</strong>
                            {isDedicated && <span className="pwm-tag pwm-tag-ded">{meta?.categoryLabel}</span>}
                            {item.cardBg && item.cardBg.mode !== 'default' && (
                              <span className="pwm-tag" title="已配置独立卡片背景">背景</span>
                            )}
                          </div>

                          <div className="pwm-compact-right">
                            {(meta?.collapsible || ['profile','tags','announcement','toc'].includes(item.id)) && (
                              <button type="button" className="pwm-mini-btn pwm-widget-settings" title={`设置：${meta.name}`} aria-label={`设置：${meta.name}`} onClick={()=>onConfigure(item.id,activeScope,colKey)}>
                                <Settings2 size={14}/><span>设置</span>
                              </button>
                            )}
                            <div className="pwm-slot-seg" role="group" aria-label="停靠方式">
                              <button
                                type="button"
                                className={`pwm-slot-seg-btn ${item.slot !== 'sticky' ? 'is-active' : ''}`}
                                onClick={() => handleSetSlot(colKey, item.id, 'top')}
                                title="固定在页面顶部区域，不随屏幕滚动"
                              >
                                吸顶
                              </button>
                              <button
                                type="button"
                                className={`pwm-slot-seg-btn ${item.slot === 'sticky' ? 'is-active is-follow' : ''}`}
                                onClick={() => handleSetSlot(colKey, item.id, 'sticky')}
                                title="向下滚动时吸附在顶栏下方一直跟随"
                              >
                                跟随
                              </button>
                            </div>
                            <button
                              type="button"
                              className="pwm-mini-btn"
                              title={isLeft ? '移至右栏' : '移至左栏'}
                              onClick={() => handleSwapCol(colKey, item.id)}
                            >
                              <ArrowLeftRight size={13} />
                            </button>
                            <button
                              type="button"
                              className="pwm-mini-btn"
                              title="上移"
                              disabled={idx === 0}
                              onClick={() => handleMoveInCol(colKey, idx, -1)}
                            >
                              <ArrowUp size={13} />
                            </button>
                            <button
                              type="button"
                              className="pwm-mini-btn"
                              title="下移"
                              disabled={idx === items.length - 1}
                              onClick={() => handleMoveInCol(colKey, idx, 1)}
                            >
                              <ArrowDown size={13} />
                            </button>
                            <button
                              type="button"
                              className="pwm-remove-btn"
                              title="移除"
                              onClick={() => handleRemove(colKey, item.id)}
                            >
                              <X size={13} />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <button
                  type="button"
                  className="pwm-add-btn"
                  data-pwm-add={colKey}
                  onClick={() => openPicker(colKey)}
                >
                  <Plus size={15} />
                  <span>添加{isLeft ? '左栏' : '右栏'}组件</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      }
      {/* 4. 二级对话框：全站/本页组件库（通过 Portal 挂载到 body，避免被毛玻璃容器裁切溢出） */}
      {pickerCol &&
        createPortal(
          <div
            className="pwm-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="添加页面组件"
            onClick={(e) => {
              if (e.target === e.currentTarget) setPickerCol(null);
            }}
          >
            <div className="pwm-modal">
              <div className="pwm-modal-head">
                <div>
                  <h3>
                    添加组件 · {scopeMeta.label}{pickerCol === 'left' ? '左栏' : '右栏'}
                  </h3>
                  <p>点击组件即可加入或移入当前栏，支持连续多选</p>
                </div>
                <button
                  type="button"
                  className="pwm-modal-close"
                  onClick={() => setPickerCol(null)}
                  aria-label="关闭组件库"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="pwm-modal-toolbar">
                <div className="pwm-modal-search">
                  <Search size={15} className="pwm-modal-search-ico" />
                  <input
                    type="search"
                    value={pickerQuery}
                    onChange={(e) => setPickerQuery(e.target.value)}
                    placeholder="搜索组件名称或功能介绍..."
                    autoFocus
                  />
                </div>
                <div className="pwm-modal-filters">
                  {(
                    <button
                      type="button"
                      className={`pwm-filter-pill ${pickerFilter === 'dedicated' ? 'active' : ''}`}
                      onClick={() => setPickerFilter('dedicated')}
                    >
                      页面特色
                    </button>
                  )}
                  <button
                    type="button"
                    className={`pwm-filter-pill ${pickerFilter === 'global' ? 'active' : ''}`}
                    onClick={() => setPickerFilter('global')}
                  >
                    全站通用
                  </button>
                  <button
                    type="button"
                    className={`pwm-filter-pill ${pickerFilter === 'all' ? 'active' : ''}`}
                    onClick={() => setPickerFilter('all')}
                  >
                    全部组件
                  </button>
                </div>
              </div>

              <div className="pwm-modal-grid">
                {availableForPicker.length === 0 ? (
                  <div className="pwm-modal-empty">没有找到匹配的组件，换个关键词或切换分类试试</div>
                ) : (
                  availableForPicker.map((entry) => {
                    const otherCol = pickerCol === 'left' ? 'right' : 'left';
                    const inTarget = currentLayout[pickerCol].some((w) => w.id === entry.id);
                    const inOther = currentLayout[otherCol].some((w) => w.id === entry.id);
                    const isDedicated = entry.category !== 'global';
                    const blocked = !!entry.onlyScopes && !entry.onlyScopes.includes(activeScope);
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        data-picker-widget={entry.id}
                        disabled={blocked}
                        data-picker-status={blocked?'context-required':inTarget?'added':'available'}
                        className={`pwm-pick-card ${inTarget ? 'is-added' : inOther ? 'is-other' : ''}`}
                        onClick={() => handleAddOrToggleFromPicker(entry.id)}
                      >
                        <div className="pwm-pick-top">
                          <span className={`pwm-pick-ico ${isDedicated ? 'is-ded' : ''}`}>
                            {renderWidgetIcon(entry.iconKey, 18)}
                          </span>
                          <div className="pwm-pick-title-wrap">
                            <div className="pwm-pick-title-row">
                              <strong>{entry.name}</strong>
                              <span className={`pwm-tag ${isDedicated ? 'pwm-tag-ded' : 'pwm-tag-global'}`}>
                                {entry.categoryLabel}
                              </span>
                            </div>
                            <span className={`pwm-pick-status ${inTarget ? 'added' : inOther ? 'other' : ''}`}>
                              {blocked ? <>需要当前文章正文</> : inTarget ? (
                                <>
                                  <Check size={12} /> 已在{pickerCol === 'left' ? '左栏' : '右栏'}（点击移除）
                                </>
                              ) : inOther ? (
                                <>已在{otherCol === 'left' ? '左栏' : '右栏'} · 点击移至此处</>
                              ) : (
                                <>
                                  <Plus size={12} /> 点击添加
                                </>
                              )}
                            </span>
                          </div>
                        </div>
                        <p className="pwm-pick-desc">{entry.desc}</p>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="pwm-modal-foot">
                <span className="pwm-modal-summary">
                  当前「{scopeMeta.label}」：左栏 {currentLayout.left.length} 个 · 右栏 {currentLayout.right.length} 个
                </span>
                <button type="button" className="wc-btn wc-btn-primary" onClick={() => setPickerCol(null)}>
                  完成添加
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
