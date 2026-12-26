import React from 'react';
import {makeChatShareHref,type ChatShareDraft} from './chat-share';
import './chat-public-share.css';
/** Existing public page action; does not mount a WS or call any endpoint. */
export default function ChatPublicShareLink({kind,title,url,description,className='',label='分享到聊天室'}:ChatShareDraft&{className?:string;label?:string}){
 const href=makeChatShareHref({kind,title,url,description},'https://public-blog.invalid');
 return href?<a className={`chat-public-share ${className}`} href={href} data-no-swup title="在聊天室中打开分享草稿（不会自动发送）"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 10a7 7 0 0 1-7 7H8l-4 3 1.2-5.2A7 7 0 1 1 19 10Z"/><path d="M9 10h6m-3-3v6"/></svg><span>{label}</span></a>:null;
}
