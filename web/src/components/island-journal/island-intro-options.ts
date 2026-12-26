const root="/_reference-aemeath/assets/images/home-truncated/";
export type IslandIntroOption={id:string;label:string;src:string;thumbnail:string};
const option=(id:string,label:string,file:string):IslandIntroOption=>({id,label,src:root+file,thumbnail:root+"thumbs/"+file});
export const ISLAND_INTRO_OPTIONS={
 characters:[
  option("character-01","爱弥斯 · 幻彩","character-01.webp"),
  option("character-02","爱弥斯 · 蓝白","character-02.webp"),
  option("character-03","千咲（默认）","character-03.webp"),
  option("character-04","爱弥斯 · 粉色","character-04.webp"),
  option("character-original","菲比","b-1.webp"),
 ],
 top:[option("wuthering","千咲","intro-banner-top-wuthering.webp"),option("original","菲比","b-2.webp")],
 bottom:[option("wuthering","千咲爱弥斯菲比","intro-banner-bottom-wuthering.webp"),option("original","弗洛洛达妮娅菲比","b-3.webp")],
 mobileTop:option("wuthering","千咲","intro-banner-mobile-top-wuthering.webp"),
 mobileBottom:option("wuthering","千咲爱弥斯菲比","intro-banner-mobile-bottom-wuthering.webp"),
};
export type IslandIntroOptions=typeof ISLAND_INTRO_OPTIONS;
export const ISLAND_INTRO_SEEN="eysnter-island-portfolio-intro-seen-v1";
export const ISLAND_INTRO_PREVIEW="eysnter-island-portfolio-intro-preview";
