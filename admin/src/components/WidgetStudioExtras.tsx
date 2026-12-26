import { useRef, useState, type ChangeEvent } from 'react';
import axios from 'axios';
import {
  ArrowDown,
  ArrowUp,
  CopyCheck,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  Monitor,
  Plus,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Upload,
} from 'lucide-react';
import { widgetType } from '../utils/islandCenterLayout';
import { getAuthToken } from '../config/api';
import {
  CHART_WIDGET_IDS,
  type ChartTooltipMode,
  type CustomWidgetDef,
  type CustomWidgetId,
  type PageWidgetItem,
  type PageWidgetScope,
  type WidgetSurfaceStyle,
  type WidgetVisibility,
} from '../utils/pageWidgetsCatalog';

export type DashboardSectionId = 'metrics' | 'trend' | 'rhythm' | 'activity' | 'donuts' | 'map';
export interface DashboardSectionPref {
  id: DashboardSectionId;
  visible: boolean;
}

const DASHBOARD_SECTION_LABELS: Record<DashboardSectionId, string> = {
  metrics: '核心指标概览卡（4张）',
  trend: '访问脉搏趋势曲线',
  rhythm: '创作更新节奏（含贪吃蛇）',
  activity: '7×24 活跃时段热力图',
  donuts: '设备与来源环形分布',
  map: '访客地域分布地图',
};

async function uploadCardImage(file: File): Promise<string> {
  const token = getAuthToken();
  const form = new FormData();
  form.append('file', file);
  const res = await axios.post('/api/v1/site-config/appearance/upload-asset?kind=banner', form, {
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'Content-Type': 'multipart/form-data',
    },
  });
  return String(res.data?.url || '');
}

export function CustomWidgetCreator({
  onCreate,
}: {
  onCreate: (def: CustomWidgetDef) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<CustomWidgetDef['kind']>('markdown');
  const [content, setContent] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkText, setLinkText] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleCreate = () => {
    const cleanName = name.trim();
    if (!cleanName) return;
    const slug = `custom:${Date.now().toString(36).slice(-6)}` as CustomWidgetId;
    onCreate({
      id: slug,
      name: cleanName.slice(0, 40),
      kind,
      content: content.trim(),
      ...(imageUrl.trim() ? { imageUrl: imageUrl.trim() } : {}),
      ...(targetDate.trim() ? { targetDate: targetDate.trim() } : {}),
      ...(linkUrl.trim() ? { linkUrl: linkUrl.trim() } : {}),
      ...(linkText.trim() ? { linkText: linkText.trim() } : {}),
    });
    setName('');
    setContent('');
    setImageUrl('');
    setTargetDate('');
    setLinkUrl('');
    setLinkText('');
    setOpen(false);
  };

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadCardImage(file);
      if (url) setImageUrl(url);
    } finally {
      setUploading(false);
    }
  };

  if (!open) {
    return (
      <button type="button" className="wbg-create-custom-btn" onClick={() => setOpen(true)}>
        <Plus size={14} /> 新建自由卡片
      </button>
    );
  }

  return (
    <div className="wbg-custom-creator">
      <div className="wbg-custom-head">
        <strong>新建自由卡片</strong>
        <button type="button" onClick={() => setOpen(false)}>取消</button>
      </div>
      <label className="wbg-url-field">
        <span>卡片名称</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="如：站长微信 / 重要倒计时" />
      </label>
      <label className="wbg-select-field">
        <span>卡片类型</span>
        <select value={kind} onChange={(e) => setKind(e.target.value as CustomWidgetDef['kind'])}>
          <option value="markdown">自由文本 / Markdown 卡片</option>
          <option value="poster">海报 / 二维码图片卡</option>
          <option value="links">快捷导航链接卡</option>
          <option value="countdown">目标日 / 纪念日倒计时</option>
        </select>
      </label>
      {kind === 'poster' && (
        <div className="wbg-section">
          <input ref={fileRef} type="file" accept="image/*" className="wbg-file-hidden" onChange={handleFile} />
          <button type="button" className="wbg-upload-btn" disabled={uploading} onClick={() => fileRef.current?.click()}>
            {uploading ? <Loader2 size={12} className="wbg-spin" /> : <Upload size={12} />}
            {uploading ? '上传中…' : '上传海报/二维码图片'}
          </button>
          <input
            type="text"
            className="wbg-compact-input"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="或填入图片链接 /images/... https://..."
          />
        </div>
      )}
      {kind === 'countdown' && (
        <label className="wbg-url-field">
          <span>目标日期</span>
          <input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
        </label>
      )}
      <label className="wbg-url-field">
        <span>
          {kind === 'links'
            ? '链接列表（每行：标题 | 网址）'
            : kind === 'countdown'
              ? '事件描述'
              : '卡片正文内容'}
        </span>
        <textarea
          rows={3}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={
            kind === 'links'
              ? '更新日志 | /changelog/\n建站账单 | /bills/'
              : kind === 'countdown'
                ? '距离下一个里程碑还有…'
                : '支持多行文字或简短 Markdown'
          }
        />
      </label>
      {(kind === 'markdown' || kind === 'poster') && (
        <div className="wbg-inline-pair">
          <input value={linkText} onChange={(e) => setLinkText(e.target.value)} placeholder="按钮文字(选填)" />
          <input value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="跳转链接(选填)" />
        </div>
      )}
      <button type="button" className="wbg-submit-custom-btn" disabled={!name.trim()} onClick={handleCreate}>
        <Sparkles size={13} /> 创建并加入当前栏
      </button>
    </div>
  );
}

export function CustomWidgetInlineEditor({
  def,
  onUpdate,
  onDelete,
}: {
  def: CustomWidgetDef;
  onUpdate: (next: CustomWidgetDef) => void;
  onDelete: (id: CustomWidgetId) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadCardImage(file);
      if (url) onUpdate({ ...def, imageUrl: url });
    } finally {
      setUploading(false);
    }
  };
  return (
    <div className="wbg-section">
      <label className="wbg-url-field">
        <span>卡片名称</span>
        <input value={def.name} onChange={(e) => onUpdate({ ...def, name: e.target.value.slice(0, 40) })} />
      </label>
      <label className="wbg-select-field">
        <span>类型</span>
        <select value={def.kind} onChange={(e) => onUpdate({ ...def, kind: e.target.value as CustomWidgetDef['kind'] })}>
          <option value="markdown">自由文本 / Markdown</option>
          <option value="poster">海报 / 二维码图片</option>
          <option value="links">快捷导航链接</option>
          <option value="countdown">目标日倒计时</option>
        </select>
      </label>
      {def.kind === 'poster' && (
        <>
          <input ref={fileRef} type="file" accept="image/*" className="wbg-file-hidden" onChange={handleFile} />
          <button type="button" className="wbg-upload-btn" disabled={uploading} onClick={() => fileRef.current?.click()}>
            {uploading ? <Loader2 size={12} className="wbg-spin" /> : <Upload size={12} />}
            {uploading ? '上传中…' : '更换图片'}
          </button>
          <input
            type="text"
            className="wbg-compact-input"
            value={def.imageUrl || ''}
            onChange={(e) => onUpdate({ ...def, imageUrl: e.target.value })}
            placeholder="图片链接"
          />
        </>
      )}
      {def.kind === 'countdown' && (
        <label className="wbg-url-field">
          <span>目标日期</span>
          <input type="date" value={def.targetDate || ''} onChange={(e) => onUpdate({ ...def, targetDate: e.target.value })} />
        </label>
      )}
      <label className="wbg-url-field">
        <span>{def.kind === 'links' ? '链接（每行：名称 | 地址）' : '内容'}</span>
        <textarea rows={4} value={def.content} onChange={(e) => onUpdate({ ...def, content: e.target.value })} />
      </label>
      <div className="wbg-inline-pair">
        <input value={def.linkText || ''} onChange={(e) => onUpdate({ ...def, linkText: e.target.value })} placeholder="按钮文字" />
        <input value={def.linkUrl || ''} onChange={(e) => onUpdate({ ...def, linkUrl: e.target.value })} placeholder="跳转地址" />
      </div>
      <button type="button" className="wbg-reset-btn" onClick={() => onDelete(def.id)}>
        <Trash2 size={12} /> 永久删除该自由卡片
      </button>
    </div>
  );
}

export function WidgetAppearanceTweaks({
  item,
  onPatch,
  hideTitle=false,
  onSyncStyleToAllPages,
  onApplyBgToScope,
}: {
  item: PageWidgetItem;
  onPatch: (patch: Partial<PageWidgetItem>) => void;
  hideTitle?: boolean;
  onSyncStyleToAllPages?: () => void;
  onApplyBgToScope?: () => void;
}) {
  const vis: Required<WidgetVisibility> = {
    desktop: item.visibility?.desktop !== false,
    tablet: item.visibility?.tablet !== false,
    mobile: item.visibility?.mobile !== false,
  };

  const toggleVis = (key: keyof WidgetVisibility) => {
    const next = { ...vis, [key]: !vis[key] };
    if (next.desktop && next.tablet && next.mobile) {
      onPatch({ visibility: undefined });
    } else {
      onPatch({ visibility: next });
    }
  };

  return (
    <div className="wbg-section">
      <label className="wbg-select-field"><span>组件高度（像素）</span><input type="number" key={item.id+":"+(item.minHeight??"auto")} min={80} max={1200} step={10} defaultValue={item.minHeight??''} placeholder="自动 · 原始尺寸" onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();e.currentTarget.blur();}}} onBlur={e=>{const raw=e.currentTarget.value;const next=raw===""?undefined:Math.max(80,Math.min(1200,Math.round(Number(raw))));if(next!==item.minHeight){onPatch({minHeight:next})}else e.currentTarget.value=next===undefined?"":String(next)}} /></label>
      {item.minHeight!==undefined&&<button type="button" className="wbg-reset-btn" onClick={()=>onPatch({minHeight:undefined})}>恢复自动高度</button>}
      <small className="wbg-note">最小高度，不裁剪内容；仅作用于当前组件。</small>
      {widgetType(item.id)==='friend-rss-mini'&&<>
        <label className="wbg-select-field"><span>最新动态样式</span><select value={item.recentStyle??''} onChange={e=>onPatch({recentStyle:(e.target.value||undefined) as PageWidgetItem['recentStyle']})}><option value="">主题默认（卡片）</option><option value="cards">来信卡片</option><option value="timeline">邮局时间线</option></select></label>
        <label className="wbg-select-field"><span>最新动态浏览方式</span><select value={item.recentMode??''} onChange={e=>onPatch({recentMode:(e.target.value||undefined) as PageWidgetItem['recentMode']})}><option value="">主题默认（海岛翻页 / 清新滚动）</option><option value="scroll">区域滚动</option><option value="pagination">分页切换</option></select></label>
      </>}
      <div className="wbg-label">设备级显隐控制</div>
      <div className="wbg-vis-row" role="group" aria-label="设备可见性">
        <button type="button" className={vis.desktop ? 'is-on' : ''} onClick={() => toggleVis('desktop')}>
          <Monitor size={12} /> 桌面
        </button>
        <button type="button" className={vis.tablet ? 'is-on' : ''} onClick={() => toggleVis('tablet')}>
          <Tablet size={12} /> 平板
        </button>
        <button type="button" className={vis.mobile ? 'is-on' : ''} onClick={() => toggleVis('mobile')}>
          <Smartphone size={12} /> 手机
        </button>
      </div>

      {!hideTitle&&<label className="wbg-url-field">
        <span>自定义卡片标题（留空使用默认）</span>
        <input
          type="text"
          maxLength={40}
          value={item.customTitle || ''}
          onChange={(e) => onPatch({ customTitle: e.target.value.trim() ? e.target.value : undefined })}
          placeholder="例如：碎碎念 / 每日打卡"
        />
      </label>}

      <label className="wbg-select-field">
        <span>卡片表面质感</span>
        <select
          value={item.surfaceStyle || 'default'}
          onChange={(e) => {
            const v = e.target.value as WidgetSurfaceStyle;
            onPatch({ surfaceStyle: v === 'default' ? undefined : v });
          }}
        >
          <option value="default">跟随全局默认</option>
          <option value="glass">轻盈磨砂玻璃</option>
          <option value="borderless">极简无边框</option>
          <option value="flat">柔底扁平无阴影</option>
        </select>
      </label>

      {CHART_WIDGET_IDS.has(widgetType(item.id) as PageWidgetItem['id']) && (
        <label className="wbg-select-field">
          <span>图表提示框风格（海岛主题）</span>
          <select
            value={item.chartTooltipMode || 'inherit'}
            onChange={(e) => {
              const v = e.target.value;
              onPatch({
                chartTooltipMode: v === 'inherit' ? undefined : (v as ChartTooltipMode),
              });
            }}
          >
            <option value="inherit">跟随海岛全局默认</option>
            <option value="docked">① 底部固定读数条（零遮挡）</option>
            <option value="floating">② 避让鼠标悬浮窗（原版浮卡）</option>
            <option value="corner">③ 顶角微标 + 点击展开锁定</option>
            <option value="smart">④ 智能对角避让小浮标</option>
          </select>
        </label>
      )}

      <label className="ws-ctx-check" style={{ margin: '2px 0' }}>
        <input
          type="checkbox"
          checked={Boolean(item.defaultCollapsed)}
          onChange={(e) => onPatch({ defaultCollapsed: e.target.checked ? true : undefined })}
        />
        <span>默认折叠（点击标题展开）</span>
      </label>

      {(onSyncStyleToAllPages || onApplyBgToScope) && (
        <div className="wbg-sync-actions">
          {onSyncStyleToAllPages && (
            <button type="button" className="wbg-upload-btn" onClick={onSyncStyleToAllPages}>
              <CopyCheck size={12} /> 同步全站同名卡片
            </button>
          )}
          {onApplyBgToScope && (
            <button type="button" className="wbg-upload-btn" onClick={onApplyBgToScope}>
              <Layers size={12} /> 背景应用到本页侧栏
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function CenterSectionsEditor({
  scope,
  showCategoryBar,
  dashboardSections,
  onChangeCategoryBar,
  onChangeDashboardSections,
}: {
  scope: PageWidgetScope;
  showCategoryBar: boolean;
  dashboardSections: DashboardSectionPref[];
  onChangeCategoryBar: (next: boolean) => void;
  onChangeDashboardSections: (next: DashboardSectionPref[]) => void;
}) {
  const moveSection = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= dashboardSections.length) return;
    const copy = dashboardSections.map((s) => ({ ...s }));
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    onChangeDashboardSections(copy);
  };

  const toggleSection = (index: number) => {
    const copy = dashboardSections.map((s, i) => (i === index ? { ...s, visible: !s.visible } : { ...s }));
    onChangeDashboardSections(copy);
  };

  if (scope === 'home') {
    return (
      <div className="wbg-section">
        <p className="wbg-note">首页主栏模块</p>
        <label className="ws-ctx-check">
          <input
            type="checkbox"
            checked={showCategoryBar}
            onChange={(e) => onChangeCategoryBar(e.target.checked)}
          />
          <span>显示分类导航</span>
        </label>
      </div>
    );
  }

  if (scope === 'dashboard') {
    return (
      <div className="wbg-section">
        <p className="wbg-note">调整模块顺序与显隐。</p>
        <div className="wbg-center-list">
          {dashboardSections.map((sec, idx) => (
            <div key={sec.id} className={`wbg-center-row${sec.visible ? '' : ' is-off'}`}>
              <button
                type="button"
                className="wbg-center-eye"
                aria-label={sec.visible ? '隐藏模块' : '显示模块'}
                onClick={() => toggleSection(idx)}
              >
                {sec.visible ? <Eye size={13} /> : <EyeOff size={13} />}
              </button>
              <span className="wbg-center-name">{DASHBOARD_SECTION_LABELS[sec.id]}</span>
              <div className="wbg-center-moves">
                <button type="button" disabled={idx === 0} onClick={() => moveSection(idx, -1)} aria-label="上移">
                  <ArrowUp size={12} />
                </button>
                <button
                  type="button"
                  disabled={idx === dashboardSections.length - 1}
                  onClick={() => moveSection(idx, 1)}
                  aria-label="下移"
                >
                  <ArrowDown size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return <p className="wbg-note">主栏固定，可编辑侧栏。</p>;
}
