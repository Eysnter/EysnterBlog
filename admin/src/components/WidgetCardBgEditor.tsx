import { useRef, useState, type ChangeEvent } from 'react';
import axios from 'axios';
import { Image as ImageIcon, Loader2, Palette, RotateCcw, Sparkles, Upload } from 'lucide-react';
import { getAuthToken } from '../config/api';
import { previewOrigin } from '../utils/appearanceLiveDocument';
import {
  WIDGET_BG_COLOR_PRESETS,
  WIDGET_BG_GRADIENT_PRESETS,
  WIDGET_BG_IMAGE_PRESETS,
  type WidgetCardBg,
  type CardBgPreset,
  type WidgetCardBgMode,
  type WidgetCardBgPosition,
} from '../utils/pageWidgetsCatalog';
import './WidgetCardBgEditor.css';

interface Props {
  value?: WidgetCardBg;
  dark?: boolean;
  onChange: (next?: WidgetCardBg) => void;
  central?: boolean;
  presets?: CardBgPreset[];
  onPresets?: (next:CardBgPreset[])=>void;
}

export function cardBgSummary(bg?: WidgetCardBg): string {
  if (!bg || bg.mode === 'default') return '跟随全局';
  if (bg.mode === 'inherit') return '跟随全局';
  if (bg.mode === 'transparent') return '透明';
  if (bg.mode === 'color') return '纯色';
  if (bg.mode === 'gradient') {
    const preset = WIDGET_BG_GRADIENT_PRESETS.find((p) => p.id === bg.gradient);
    return preset ? preset.label : '渐变';
  }
  return bg.imageUrl ? '插画图片' : '图片（未选）';
}

function resolveThumbSrc(raw?: string): string {
  const url = (raw || '').trim();
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith('/api/v1/proxy/oss/')) return url;
  if (url.startsWith('/')) return `${previewOrigin()}${url}`;
  return url;
}

export default function WidgetCardBgEditor({ value, dark = false, onChange, central=false, presets=[],onPresets }: Props) {
  const mode: WidgetCardBgMode = value?.mode || 'default';
  const [uploading, setUploading] = useState(false);
  const [presetName,setPresetName]=useState('');
  const [presetChoice,setPresetChoice]=useState('');
  const [uploadError, setUploadError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const selectMode = (nextMode: WidgetCardBgMode) => {
    setUploadError('');
    if (nextMode === 'default') {
      onChange(undefined);
      return;
    }
    if(nextMode==='inherit'||nextMode==='transparent'){onChange({mode:nextMode});return;}
    if (nextMode === 'color') {
      onChange({
        mode: 'color',
        color: value?.color || (dark ? '#2b2030' : '#fdf1f6'),
        opacity: value?.opacity ?? 92,
      });
      return;
    }
    if (nextMode === 'gradient') {
      onChange({
        mode: 'gradient',
        gradient: value?.gradient || 'sakura-mist',
        opacity: value?.opacity ?? 95,
      });
      return;
    }
    onChange({
      mode: 'image',
      imageUrl: value?.imageUrl || WIDGET_BG_IMAGE_PRESETS[0].url,
      imagePos: value?.imagePos || 'right',
      veilStrength: value?.veilStrength ?? 72,
      opacity: value?.opacity ?? 88,
    });
  };

  const patchBg = (patch: Partial<WidgetCardBg>) => {
    if (mode === 'default') return;
    onChange({
      mode,
      ...value,
      ...patch,
    });
  };

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setUploadError('');
    try {
      const token = getAuthToken();
      const form = new FormData();
      form.append('file', file);
      const res = await axios.post('/api/v1/site-config/appearance/upload-asset?kind=banner', form, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'Content-Type': 'multipart/form-data',
        },
      });
      if (res.data?.url) {
        onChange({
          mode: 'image',
          imageUrl: String(res.data.url),
          imagePos: value?.imagePos || 'right',
          veilStrength: value?.veilStrength ?? 72,
          opacity: value?.opacity ?? 88,
        });
      }
    } catch (err: unknown) {
      const detail = axios.isAxiosError(err) ? err.response?.data?.detail : '';
      setUploadError(detail || '上传失败，请检查登录状态或图片格式');
    } finally {
      setUploading(false);
    }
  };

  const modes: Array<{ key: WidgetCardBgMode; label: string }> = [
    { key: 'default', label: central?'原始样式':'默认' },
    ...(central?[{key:'inherit' as const,label:'跟随全局'}]:[]),
    {key:'transparent',label:'透明'},
    { key: 'color', label: '纯色' },
    { key: 'gradient', label: '渐变 / 纹理' },
    { key: 'image', label: '图片' },
  ];

  return (
    <div className="wbg-editor">

      {onPresets&&<details className="wbg-presets"><summary>背景预设库（{presets.length}）</summary><label className="wbg-select-field"><span>选取已有预设</span><select value={presetChoice} onChange={e=>{const n=e.target.value;setPresetChoice(n);const hit=presets.find(p=>p.name===n);if(hit)onChange({...hit.background})}}><option value="">选择背景预设</option>{presets.map(p=><option key={p.name} value={p.name}>{p.name}</option>)}</select></label>{presetChoice&&<button type="button" className="wbg-reset-btn" onClick={()=>{onPresets(presets.filter(p=>p.name!==presetChoice));setPresetChoice('')}}>删除所选预设</button>}<label className="wbg-url-field"><span>保存当前背景为新预设</span><input maxLength={32} value={presetName} onChange={e=>setPresetName(e.target.value)} placeholder="例如：樱粉手账"/></label><button type="button" className="wbg-upload-btn" disabled={!value||!presetName.trim()||presets.length>=24||presets.some(p=>p.name===presetName.trim())} onClick={()=>{if(value&&presetName.trim()){onPresets([...presets,{name:presetName.trim(),background:{...value}}]);setPresetChoice(presetName.trim());setPresetName('')}}}>保存预设</button></details>}
      <div className="wbg-modes" role="radiogroup" aria-label="卡片背景模式">
        {modes.map((m) => (
          <button
            key={m.key}
            type="button"
            role="radio"
            aria-checked={mode === m.key}
            className={mode === m.key ? 'is-active' : ''}
            onClick={() => selectMode(m.key)}
          >
            {m.label}
          </button>
        ))}
      </div>

      {mode === 'default' && (
        <p className="wbg-note">
          {central?'保留组件原始插画及底色。':'当前跟随全局卡片底色。'} 可独立设置纯色、渐变、纹理或柔雾插画。
        </p>
      )}

      {mode === 'color' && (
        <div className="wbg-section">
          <div className="wbg-label">
            <Palette size={12} /> 常用柔彩预设
          </div>
          <div className="wbg-swatches">
            {WIDGET_BG_COLOR_PRESETS.map((preset) => (
              <button
                key={preset.color}
                type="button"
                className={`wbg-swatch${value?.color?.toLowerCase() === preset.color.toLowerCase() ? ' is-active' : ''}`}
                style={{ backgroundColor: preset.color }}
                title={preset.label}
                aria-label={preset.label}
                onClick={() => patchBg({ color: preset.color })}
              />
            ))}
          </div>

          <div className="wbg-color-input-row">
            <input
              type="color"
              aria-label="自定义卡片背景色"
              value={/^#[0-9a-fA-F]{6}$/.test(value?.color || '') ? value!.color! : '#fdf1f6'}
              onChange={(e) => patchBg({ color: e.target.value })}
            />
            <input
              type="text"
              aria-label="背景色值"
              value={value?.color || '#fdf1f6'}
              onChange={(e) => patchBg({ color: e.target.value })}
              placeholder="#fdf1f6"
            />
          </div>

          <label className="wbg-slider">
            <div>
              <span>底色浓度</span>
              <output>{value?.opacity ?? 92}%</output>
            </div>
            <input
              type="range"
              min={15}
              max={100}
              value={value?.opacity ?? 92}
              onChange={(e) => patchBg({ opacity: Number(e.target.value) })}
            />
          </label>
        </div>
      )}

      {mode === 'gradient' && (
        <div className="wbg-section">
          <div className="wbg-label">
            <Sparkles size={12} /> 精选明暗自适应渐变与手绘纹理
          </div>
          <div className="wbg-grad-grid">
            {WIDGET_BG_GRADIENT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`wbg-grad-chip${(value?.gradient || 'sakura-mist') === preset.id ? ' is-active' : ''}`}
                style={{ background: dark ? preset.dark : preset.light }}
                onClick={() => patchBg({ gradient: preset.id })}
              >
                <span>{preset.label}</span>
              </button>
            ))}
          </div>

          <label className="wbg-slider">
            <div>
              <span>渐变浓度</span>
              <output>{value?.opacity ?? 95}%</output>
            </div>
            <input
              type="range"
              min={15}
              max={100}
              value={value?.opacity ?? 95}
              onChange={(e) => patchBg({ opacity: Number(e.target.value) })}
            />
          </label>
        </div>
      )}

      {mode === 'image' && (
        <div className="wbg-section">
          <div className="wbg-label">
            <ImageIcon size={12} /> 内置插画预设
          </div>
          <div className="wbg-preset-grid">
            {WIDGET_BG_IMAGE_PRESETS.map((preset) => {
              const active = value?.imageUrl === preset.url;
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={`wbg-preset-card${active ? ' is-active' : ''}`}
                  title={preset.label}
                  onClick={() => patchBg({ imageUrl: preset.url })}
                >
                  <img src={resolveThumbSrc(preset.url)} alt={preset.label} loading="lazy" />
                  <span>{preset.label.split(' · ')[0]}</span>
                </button>
              );
            })}
          </div>

          <div className="wbg-upload-row">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="wbg-file-hidden"
              onChange={handleUpload}
            />
            <button
              type="button"
              className="wbg-upload-btn"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
            >
              {uploading ? <Loader2 size={13} className="wbg-spin" /> : <Upload size={13} />}
              {uploading ? '上传中…' : '上传自定义背景图'}
            </button>
          </div>

          <label className="wbg-url-field">
            <span>图片链接（本站图片可实时预览，外链发布后显示）</span>
            <input
              type="text"
              value={value?.imageUrl || ''}
              onChange={(e) => patchBg({ imageUrl: e.target.value })}
              placeholder="/images/... 或 https://..."
            />
          </label>
          {uploadError && <p className="wbg-error">{uploadError}</p>}

          <label className="wbg-select-field">
            <span>构图方式</span>
            <select
              value={value?.imagePos || 'right'}
              onChange={(e) => patchBg({ imagePos: e.target.value as WidgetCardBgPosition, imageX:undefined,imageY:undefined })}
            >
              <option value="right">右插画 + 左雾面</option>
              <option value="left">左插画 + 右雾面</option>
              <option value="center">全幅居中 + 柔和护眼雾面</option>
              <option value="cover">整卡铺满（轻薄遮罩）</option>
            </select>
          </label>

          <label className="wbg-slider">
            <div>
              <span>文字可读雾面</span>
              <output>{value?.veilStrength ?? 72}%</output>
            </div>
            <input
              type="range"
              min={0}
              max={95}
              value={value?.veilStrength ?? 72}
              onChange={(e) => patchBg({ veilStrength: Number(e.target.value) })}
            />
          </label>

          <label className="wbg-slider">
            <div>
              <span>插画可见度</span>
              <output>{value?.opacity ?? 88}%</output>
            </div>
            <input
              type="range"
              min={20}
              max={100}
              value={value?.opacity ?? 88}
              onChange={(e) => patchBg({ opacity: Number(e.target.value) })}
            />
          </label>
        </div>
      )}

      {mode==='image'&&<details className="wbg-presets"><summary>图片精细构图</summary>
        {([['imageX','横向位置',0,100,value?.imagePos==='left'?0:value?.imagePos==='right'?100:50,'%'],['imageY','纵向位置',0,100,50,'%'],['scale','图片缩放',100,200,100,'%'],['blur','图片模糊',0,16,0,'px']] as const).map(([key,label,min,max,def,unit])=><label className="wbg-slider" key={key}><div><span>{label}</span><output>{value?.[key]??def}{unit}</output></div><input type="range" min={min} max={max} value={value?.[key]??def} onChange={e=>patchBg({[key]:Number(e.target.value)})}/><button type="button" className="wbg-reset-btn" onClick={()=>patchBg({[key]:undefined})}>恢复{label}</button></label>)}
        <label className="ws-ctx-check"><input type="checkbox" checked={!!value?.mobileHide} onChange={e=>patchBg({mobileHide:e.target.checked})}/>手机端隐藏插画</label>
      </details>}
      {mode !== 'default' && (
        <button type="button" className="wbg-reset-btn" onClick={() => onChange(undefined)}>
          <RotateCcw size={12} /> 恢复该卡片默认背景
        </button>
      )}
    </div>
  );
}
