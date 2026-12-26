import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Loader2, ShieldCheck, UserRound } from 'lucide-react';
import { changeCurrentAccount, getCurrentUser } from '../utils/auth';
import { buildAccountChange } from '../utils/accountSecurity';
import { requestError } from '../utils/requestError';
import './AccountSettings.css';

export default function AccountSettings(){
  const [original,setOriginal]=useState<string|null>(null);
  const [username,setUsername]=useState('');
  const [currentPassword,setCurrentPassword]=useState('');
  const [newPassword,setNewPassword]=useState('');
  const [confirmPassword,setConfirmPassword]=useState('');
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>{
    let active=true;
    getCurrentUser().then(user=>{
      if(active){setOriginal(user.username);setUsername(user.username);}
    }).catch(()=>{if(active)setError('无法读取当前账号，请重新登录后重试。');})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[]);
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(original===null||saving)return;
    setError('');
    const result=buildAccountChange(original,username,currentPassword,newPassword,confirmPassword);
    if(!result.ok){setError(result.error);return;}
    setSaving(true);
    try{
      await changeCurrentAccount(result.payload);
      setCurrentPassword('');setNewPassword('');setConfirmPassword('');
      // Server has already revoked all sessions and cleared refresh cookie.
      window.location.replace('/login');
    }catch(cause){
      const failure=requestError(cause);
      if(failure.status===403)setError('当前密码错误，请重新输入。');
      else if(failure.status===409)setError('用户名已被使用，请换一个。');
      else if(failure.status===429)setError('尝试次数过多，请稍后重试。');
      else if(failure.status===422)setError('请检查用户名或新密码。新密码不能与当前密码相同。');
      else setError('修改失败，请确认网络与登录状态后重试。');
      setCurrentPassword('');
    }finally{setSaving(false);}
  }
  const changed=original!==null&&(username!==original||newPassword!==''||confirmPassword!=='');
  return <div className="wc-page account-security-page">
    <header className="wc-page-header">
      <div className="wc-page-heading"><span className="wc-accent-bar"/><div><h1 className="wc-page-title">账号安全</h1></div></div>
    </header>
    {loading?<div className="wc-loading account-security-loading"><Loader2 size={18} className="wc-spinner"/>读取账号中...</div>:
      <form className="wc-form" onSubmit={submit} noValidate aria-label="修改登录账号密码">
        {error&&<div role="alert" className="wc-alert wc-alert-error">{error}</div>}
        <div className="wc-card wc-card-pad account-security-card">
          <h2><UserRound size={19}/> 登录账号</h2>
          <div className="wc-field"><label className="wc-label" htmlFor="account-current-name">当前用户名</label><output id="account-current-name" className="account-current-name">{original??'无法读取'}</output></div>
          <div className="wc-field"><label htmlFor="account-username" className="wc-label">新用户名</label><input id="account-username" className="wc-input" value={username} onChange={e=>setUsername(e.target.value)} autoComplete="username" maxLength={50} disabled={saving||original===null} spellCheck={false}/><small>不修改用户名时保留原值即可。</small></div>
        </div>
        <div className="wc-card wc-card-pad account-security-card">
          <h2><KeyRound size={19}/> 登录密码</h2>
          <div className="wc-field"><label htmlFor="account-new-password" className="wc-label">新密码</label><input id="account-new-password" className="wc-input" type="password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} autoComplete="new-password" placeholder="不修改请留空" maxLength={128} disabled={saving||original===null}/><small>使用 12–128 个字符，建议使用独立、难猜的长密码。</small></div>
          <div className="wc-field"><label htmlFor="account-confirm-password" className="wc-label">确认新密码</label><input id="account-confirm-password" className="wc-input" type="password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} autoComplete="new-password" maxLength={128} disabled={saving||original===null}/></div>
        </div>
        <div className="wc-card wc-card-pad account-security-card">
          <h2><ShieldCheck size={19}/> 身份验证</h2>
          <div className="wc-field"><label htmlFor="account-current-password" className="wc-label">当前密码<span className="wc-required">*</span></label><input id="account-current-password" className="wc-input" type="password" value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)} autoComplete="current-password" required maxLength={1024} disabled={saving||original===null}/></div>
          <p className="account-security-notice">保存成功后，所有设备上的现有登录都会失效。请使用更新后的账号重新登录。</p>
          <div className="wc-form-actions"><button className="wc-btn wc-btn-primary" type="submit" disabled={saving||!changed||!currentPassword}>{saving?'验证并保存中…':'保存并重新登录'}</button></div>
        </div>
      </form>}
  </div>
}
