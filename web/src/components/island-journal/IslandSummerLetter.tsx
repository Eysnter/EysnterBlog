import type { IslandIconName } from "./IslandIcon";
import { IslandIcon } from "./IslandIcon";
import { IslandSocialIcon } from "./IslandSocialIcon";
import type { IslandWallpaperSocialLink } from "./IslandWallpaperHero";
import "./island-summer-letter.css";

interface Props {
 siteName: string; heading: string; avatar?: string; typedText: string; longestLine: string; typing: boolean;
 days: string; postCount: number; showStickers: boolean;
 links: ReadonlyArray<{ label: string; href: string; icon: IslandIconName }>;
 socials: ReadonlyArray<IslandWallpaperSocialLink>;
 translate: (text: string) => string; onRead: () => void;
}

/** Original Island stationery; uses the site's own avatar and resident sticker. */
export function IslandSummerLetter({siteName,heading,avatar,typedText,longestLine,typing,days,postCount,showStickers,links,socials,translate:t,onRead}:Props) {
 return <article className="ij-hero-card ij-summer-letter" data-hero-card-style="summer-letter">
   <div className="ij-summer-letter__body">
     <div className="ij-summer-letter__message">
       <div className="ij-summer-letter__identity">
         {avatar?<img src={avatar} alt="" referrerPolicy="no-referrer" className="ij-summer-letter__avatar"/>:<span className="ij-summer-letter__avatar" aria-hidden="true"><IslandIcon name="sailboat" size={24}/></span>}
         <div><strong>{siteName}</strong>{days&&<small>{days}</small>}</div>
       </div>
       <h1 className="ij-summer-letter__title">{heading}</h1>
       <div className="ij-wp-typed-stack ij-summer-letter__bio">
         <span className="ij-wp-typed-ghost" aria-hidden="true">{longestLine}</span>
         <span className="ij-wp-typed-live">{typedText}{typing&&<i className="ij-wp-cursor" aria-hidden="true"/>}</span>
       </div>
       <div className="ij-summer-letter__signature"><IslandIcon name="notebook" size={15}/><span>{t("{count} 篇手账").replace("{count}",String(postCount))} · {t("岛屿寄来一封信")}</span></div>
       <button type="button" className="ij-summer-letter__open" onClick={onRead}>{t("下滑查看博客内容")}<IslandIcon name="arrow-right" size={16}/></button>
     </div>
     <div className="ij-summer-letter__picture" aria-hidden="true">
       <div className="ij-summer-letter__sky">
         <span className="ij-summer-letter__sun"/>
         <span className="ij-summer-letter__cloud"/>
         <span className="ij-summer-letter__sea"/>
         <span className="ij-summer-letter__shore"/>
         {showStickers&&<img src="/images/island-stickers/friends-buddies.webp" alt="" decoding="async" draggable={false}/>}
         {!showStickers&&<div className="ij-summer-letter__sail"><IslandIcon name="sailboat" size={54}/></div>}
       </div>
       <span className="ij-summer-letter__stamp"><IslandIcon name="sun" size={17}/><span>SEA<br/>MAIL</span></span>
       <span className="ij-summer-letter__postmark">SUMMER<br/>ISLAND</span>
       <span className="ij-summer-letter__caption">{t("夏日信笺")}</span>
     </div>
   </div>
   <nav className="ij-summer-letter__ribbons" aria-label={t("快捷入口")}>
     {links.map(link=><a key={link.href} href={link.href}><IslandIcon name={link.icon} size={16}/><span>{t(link.label)}</span></a>)}
   </nav>
   {socials.length>0&&<div className="ij-summer-letter__socials">
     {socials.map((soc,index)=><a key={soc.name+"-"+index} href={soc.url} target="_blank" rel="noopener noreferrer" title={soc.name} aria-label={soc.name}><IslandSocialIcon icon={soc.icon} name={soc.name}/></a>)}
   </div>}
 </article>;
}
