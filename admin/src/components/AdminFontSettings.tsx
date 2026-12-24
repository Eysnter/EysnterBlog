import { useId, useSyncExternalStore } from 'react';
import { CheckCircle2, RotateCcw, Type } from 'lucide-react';
import {
  ADMIN_FONT_STACKS, DEFAULT_ADMIN_FONT,
  getAdminFontSnapshot, getDefaultAdminFontSnapshot, subscribeAdminFont,
  setAdminFont, resetAdminFont, type AdminFontPreference,
} from '../utils/adminTypography';
import './AdminFontSettings.css';

const OPTIONS:{value:AdminFontPreference;label:string;description:string}[]=[
  {value:'sans',label:'清晰黑体',description:'优先本机中文黑体，笔画清楚，适合日常管理。'},
  {value:'system',label:'系统界面',description:'使用操作系统默认界面字体，保持熟悉的感觉。'},
  {value:'serif',label:'阅读宋体',description:'采用本机中文衬线字体，给正文和长篇阅读更多书卷感。'},
];

export default function AdminFontSettings(){
  const id=useId();
  const {font,storageAvailable}=useSyncExternalStore(subscribeAdminFont,getAdminFontSnapshot,getDefaultAdminFontSnapshot);
  const current=OPTIONS.find(option=>option.value===font)??OPTIONS[0];
  return (
    <section className="wc-card admin-style-card admin-font-settings" aria-labelledby={id+'-title'}>
      <header className="admin-font-header">
        <div className="admin-font-heading">
          <h2 id={id+'-title'}><Type size={18} aria-hidden="true"/> 后台显示字体</h2>
          <span className="admin-font-device-tag">仅此浏览器</span>
        </div>
        <button type="button" className="wc-btn wc-btn-secondary admin-font-reset" onClick={resetAdminFont}>
          <RotateCcw size={14} aria-hidden="true"/> 恢复默认字体
        </button>
      </header>
      <p className="admin-font-hint">选择后立即生效，无需点击「保存样式」。只影响当前浏览器的后台界面，不会改变公开博客字体。</p>
      <fieldset className="admin-font-radio-group">
        <legend className="admin-font-sr-only">后台显示字体</legend>
        <div className="admin-font-options">
          {OPTIONS.map(option=>{
            const selected=font===option.value;
            const descriptionId=id+'-desc-'+option.value;
            return (
              <label className={'admin-font-option'+(selected?' is-selected':'')} key={option.value} data-admin-font-option={option.value}>
                <input className="admin-font-radio" type="radio" name={id+'-font'} value={option.value} checked={selected} onChange={()=>setAdminFont(option.value)} aria-label={option.label} aria-describedby={descriptionId}/>
                <div className="admin-font-option-top">
                  <strong>{option.label}</strong>
                  {option.value===DEFAULT_ADMIN_FONT&&<small className="admin-font-default">默认</small>}
                  <span className="admin-font-option-selected" aria-hidden="true">{selected?<CheckCircle2 size={17}/>:<span className="admin-font-option-circle"/>}</span>
                </div>
                <div className="admin-font-sample" data-font={option.value} style={{fontFamily:ADMIN_FONT_STACKS[option.value]}} aria-hidden="true">
                  <span className="admin-font-sample-title">你好，欢迎回来</span>
                  <span className="admin-font-sample-text">博客管理 · 文章与设置</span>
                  <span className="admin-font-sample-latin">Eysnter Aa 0123</span>
                </div>
                <span className="admin-font-option-description" id={descriptionId}>{option.description}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="admin-font-status" role="status" aria-live="polite">
        <span>当前字体：<strong>{current.label}</strong></span>
        {storageAvailable?<span>已在本机应用</span>:<span className="admin-font-storage-warning">浏览器无法保存偏好，刷新后可能恢复默认。</span>}
      </div>
    </section>
  );
}
