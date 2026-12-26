export type AccountChangePayload={current_password:string;username?:string;new_password?:string};
type BuildResult={ok:true;payload:AccountChangePayload}|{ok:false;error:string};
const validString=(s:string,max:number)=>Array.from(s).length<=max&&!/[\p{Cc}\p{Cs}]/u.test(s);
/** Secrets are sent only after local validation; no storage, logging, or URL parameters. */
export function buildAccountChange(original:string,username:string,currentPassword:string,newPassword:string,confirmPassword:string):BuildResult{
 const invalid=(error:string):BuildResult=>({ok:false,error});
 if(!currentPassword||!validString(currentPassword,1024))return invalid('请输入当前密码。');
 if(username!==original&&!/^[\p{L}\p{N}_.-]{3,50}$/u.test(username))return invalid('用户名须为 3–50 个字符，仅支持字母、数字、下划线、点和连字符。');
 if(newPassword||confirmPassword){
  if(!newPassword||Array.from(newPassword).length<12||!validString(newPassword,128)||!newPassword.trim())return invalid('新密码须为 12–128 个字符。');
  if(newPassword!==confirmPassword)return invalid('两次输入的新密码不一致。');
  if(newPassword===currentPassword)return invalid('新密码不能与当前密码相同。');
 }
 if(username===original&&!newPassword)return invalid('请先修改用户名或密码。');
 return {ok:true,payload:{current_password:currentPassword,...(username!==original?{username}:{}),...(newPassword?{new_password:newPassword}:{})}};
}
