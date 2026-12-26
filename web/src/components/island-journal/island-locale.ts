import { useEffect, useState } from "react";
import { readIslandDisplayPrefs } from "./island-display-prefs";
export const ISLAND_LANGUAGES = [
 {value:"zh-CN",label:"简体中文"}, {value:"zh-TW",label:"繁體中文"},
 {value:"en",label:"English"}, {value:"ja",label:"日本語"},
] as const;
export type IslandLanguage = typeof ISLAND_LANGUAGES[number]["value"];
const dictionary:Record<string,Record<Exclude<IslandLanguage,"zh-CN">,string>>={
 "聊天室":{"zh-TW":"聊天室","en":"Chat room","ja":"チャットルーム"},
 "页面变色样式":{"zh-TW":"頁面變色樣式","en":"Page color scheme","ja":"ページ配色"},
 "原生暖纸":{"zh-TW":"原生暖紙","en":"Original warm paper","ja":"元の暖紙"},
 "柔和协调":{"zh-TW":"柔和協調","en":"Tonal Spot","ja":"トーナルスポット"},
 "鲜艳活力":{"zh-TW":"鮮豔活力","en":"Vibrant","ja":"ビビッド"},
 "内容忠实":{"zh-TW":"內容忠實","en":"Content","ja":"コンテンツ"},
 "表现力撞色":{"zh-TW":"表現力撞色","en":"Expressive","ja":"エクスプレッシブ"},
 "彩虹多彩":{"zh-TW":"彩虹多彩","en":"Rainbow","ja":"レインボー"},
 "果味双拼":{"zh-TW":"果味雙拼","en":"Fruit Salad","ja":"フルーツサラダ"},
 "极简黑白":{"zh-TW":"極簡黑白","en":"Monochrome","ja":"モノクローム"},
 "克制中性":{"zh-TW":"克制中性","en":"Neutral","ja":"ニュートラル"},
 "高保真主色":{"zh-TW":"高保真主色","en":"Fidelity","ja":"フィデリティ"},
 "背景纹理":{"zh-TW":"背景紋理","en":"Background texture","ja":"背景テクスチャ"},
 "背景纹理浓度":{"zh-TW":"背景紋理濃度","en":"Texture opacity","ja":"テクスチャ濃度"},
 "纹理动画":{"zh-TW":"紋理動畫","en":"Texture motion","ja":"テクスチャの動き"},
 "点阵手账纸":{"zh-TW":"點陣手帳紙","en":"Dotted journal","ja":"ドット手帳"},
 "方格笔记本":{"zh-TW":"方格筆記本","en":"Grid notebook","ja":"方眼ノート"},
 "原纸细纹":{"zh-TW":"原紙細紋","en":"Paper grain","ja":"紙の風合い"},
 "信纸横线":{"zh-TW":"信紙橫線","en":"Ruled stationery","ja":"横罫便箋"},
 "手账十字格":{"zh-TW":"手帳十字格","en":"Crosshair grid","ja":"十字グリッド"},
 "彩色糖屑":{"zh-TW":"彩色糖屑","en":"Sprinkles","ja":"スプリンクル"},
 "纯净暖白":{"zh-TW":"純淨暖白","en":"Plain paper","ja":"無地の紙"},
 "星芒光斑":{"zh-TW":"星芒光斑","en":"Starlight","ja":"星のきらめき"},
 "极客点阵":{"zh-TW":"極客點陣","en":"Cyber dots","ja":"サイバードット"},
 "流光等高线":{"zh-TW":"流光等高線","en":"Topography","ja":"等高線"},
 "几何晶体":{"zh-TW":"幾何晶體","en":"Geometric","ja":"幾何学"},
 "落樱微瓣":{"zh-TW":"落櫻微瓣","en":"Sakura petals","ja":"桜の花びら"},
 "手机精简首屏":{"zh-TW":"手機精簡首頁","en":"Compact mobile hero","ja":"スマホの表紙を簡潔に"},
 "仅缩短手机壁纸高度":{"zh-TW":"僅縮短手機桌布高度","en":"Shorter wallpaper on mobile only","ja":"スマホのみ壁紙を短く"},
 "精选文章不重复":{"zh-TW":"精選文章不重複","en":"Hide duplicated featured posts","ja":"おすすめ記事の重複を省く"},
 "精选已展示的文章不再出现在首页列表":{"zh-TW":"精選已展示的文章不再出現於首頁清單","en":"Show featured articles only once on the home page","ja":"表紙のおすすめを一度だけ表示"},
 "手机首屏":{"zh-TW":"手機首頁","en":"Mobile hero","ja":"スマホの表紙"},
 "友人账概览": {"zh-TW":"友人帳概覽","en":"Friend passport","ja":"フレンド手帳"},
 "海岛友人": {"zh-TW":"海島友人","en":"Island friends","ja":"島の友人"},
 "RSS 订阅覆盖": {"zh-TW":"RSS 訂閱覆蓋","en":"RSS coverage","ja":"RSS登録率"},
 "已配置订阅": {"zh-TW":"已設定訂閱","en":"Feeds configured","ja":"登録済み"},
 "推荐": {"zh-TW":"推薦","en":"Featured","ja":"おすすめ"},
 "已订阅": {"zh-TW":"已訂閱","en":"Subscribed","ja":"購読済み"},
 "待订阅": {"zh-TW":"待訂閱","en":"No feed","ja":"未登録"},
 "在线": {"zh-TW":"在線","en":"Online","ja":"オンライン"},
 "较慢": {"zh-TW":"較慢","en":"Slow","ja":"低速"},
 "离线": {"zh-TW":"離線","en":"Offline","ja":"オフライン"},
 "未检测": {"zh-TW":"未檢測","en":"Unchecked","ja":"未確認"},
 "友链连通健康度": {"zh-TW":"友鏈連通健康度","en":"Link health","ja":"リンク状態"},
 "连通率": {"zh-TW":"連通率","en":"Reachable","ja":"接続率"},
 "已检测可达": {"zh-TW":"已檢測可達","en":"reachable","ja":"接続可能"},
 "等待测速": {"zh-TW":"等待測速","en":"Not checked yet","ja":"確認待ち"},
 "检测中…": {"zh-TW":"檢測中…","en":"Checking…","ja":"確認中…"},
 "检测连通性": {"zh-TW":"檢測連通性","en":"Check links","ja":"接続を確認"},
 "检测暂不可用，请稍后重试。": {"zh-TW":"檢測暫不可用，請稍後重試。","en":"Check unavailable. Try again later.","ja":"確認できません。後でもう一度お試しください。"},
 "检测于": {"zh-TW":"檢測於","en":"Checked at","ja":"確認時刻"},
 "示例检测结果": {"zh-TW":"示例檢測結果","en":"Sample check","ja":"サンプル結果"},
 "按需测速，不影响页面加载": {"zh-TW":"按需測速，不影響頁面載入","en":"Check on demand","ja":"必要なときに確認"},
 "友圈最新动态": {"zh-TW":"友圈最新動態","en":"Latest letters","ja":"友人の最新記事"},
 "暂无友圈更新": {"zh-TW":"暫無友圈更新","en":"No new letters","ja":"新着記事はありません"},
 "上一页": {"zh-TW":"上一頁","en":"Previous","ja":"前へ"},
 "下一页": {"zh-TW":"下一頁","en":"Next","ja":"次へ"},
 "封来信": {"zh-TW":"封來信","en":"letters","ja":"通の便り"},
 "进入友圈": {"zh-TW":"進入友圈","en":"Visit feed","ja":"友人の記事へ"},
 "外观": {
  "zh-TW": "外觀",
  "en": "Appearance",
  "ja": "外観"
 },
 "壁纸": {
  "zh-TW": "壁紙",
  "en": "Wallpaper",
  "ja": "壁紙"
 },
 "偏好": {
  "zh-TW": "偏好",
  "en": "Preferences",
  "ja": "設定"
 },
 "海岛手账外观设置": {
  "zh-TW": "海島手帳外觀設定",
  "en": "Island Journal appearance settings",
  "ja": "島の日記帳の外観設定"
 },
 "海岛手账": {
  "zh-TW": "海島手帳",
  "en": "Island Journal",
  "ja": "島の日記帳"
 },
 "Eysnter · 岛屿偏好": {
  "zh-TW": "Eysnter · 島嶼偏好",
  "en": "Eysnter · Island preferences",
  "ja": "Eysnter · 島の設定"
 },
 "关闭外观设置": {
  "zh-TW": "關閉外觀設定",
  "en": "Close appearance settings",
  "ja": "外観設定を閉じる"
 },
 "外观设置分类": {
  "zh-TW": "外觀設定分類",
  "en": "Appearance settings categories",
  "ja": "外観設定の分類"
 },
 "站点主题": {
  "zh-TW": "網站主題",
  "en": "Site theme",
  "ja": "サイトテーマ"
 },
 "壁纸 · 卡片 · 侧栏": {
  "zh-TW": "壁紙 · 卡片 · 側欄",
  "en": "Wallpaper · cards · sidebar",
  "ja": "壁紙・カード・サイドバー"
 },
 "清新通透": {
  "zh-TW": "原版部落格風格",
  "en": "Original blog theme",
  "ja": "オリジナルブログテーマ"
 },
 "站主未开放切换": {
  "zh-TW": "站主未開放切換",
  "en": "Theme switching disabled",
  "ja": "テーマ切替は無効です"
 },
 "语言": {
  "zh-TW": "語言",
  "en": "Language",
  "ja": "言語"
 },
 "界面语言": {
  "zh-TW": "介面語言",
  "en": "Interface language",
  "ja": "表示言語"
 },
 "仅切换界面文案，文章原文保持不变。": {
  "zh-TW": "僅切換介面文字，文章原文保持不變。",
  "en": "Changes interface text only; articles stay in their original language.",
  "ja": "表示文言のみ切り替えます。記事本文は原文のままです。"
 },
 "首页卡片": {
  "zh-TW": "首頁卡片",
  "en": "Home card",
  "ja": "ホームカード"
 },
 "海岛登船票": {
  "zh-TW": "海島登船票",
  "en": "Island ferry pass",
  "ja": "島の乗船券"
 },
 "登岛阅览": {
  "zh-TW": "登島閱覽",
  "en": "Board & Read",
  "ja": "島へ上陸する"
 },
 "原创海岛 · 星夜灯塔": {
  "zh-TW": "原創海島 · 星夜燈塔",
  "en": "Original · Twilight Lighthouse",
  "ja": "オリジナル・星夜の灯台"
 },
 "原创海岛 · 森林茶会": {
  "zh-TW": "原創海島 · 森林茶會",
  "en": "Original · Meadow Tea Party",
  "ja": "オリジナル・森のお茶会"
 },
 "手账风格": {
  "zh-TW": "手帳風格",
  "en": "Journal style",
  "ja": "手帳スタイル"
 },
 "夏日信笺": {
  "zh-TW": "夏日信箋",
  "en": "Summer postcard",
  "ja": "夏の便箋"
 },
 "岛屿寄来一封信": {
  "zh-TW": "島嶼寄來一封信",
  "en": "A letter from the island",
  "ja": "島からの便り"
 },
 "透明玻璃": {
  "zh-TW": "透明玻璃",
  "en": "Frosted glass",
  "ja": "透明ガラス"
 },
 "字体样式": {
  "zh-TW": "字體樣式",
  "en": "Font style",
  "ja": "フォント"
 },
 "默认字体": {
  "zh-TW": "預設字體",
  "en": "Default font",
  "ja": "既定フォント"
 },
 "霞鹜文楷": {
  "zh-TW": "霞鶩文楷",
  "en": "LXGW WenKai",
  "ja": "霞鶩文楷"
 },
 "主题色相": {
  "zh-TW": "主題色相",
  "en": "Theme hue",
  "ja": "テーマの色相"
 },
 "自定义色相": {
  "zh-TW": "自訂色相",
  "en": "Custom hue",
  "ja": "カスタム色相"
 },
 "推荐配色": {
  "zh-TW": "推薦配色",
  "en": "Recommended colors",
  "ja": "おすすめ配色"
 },
 "薄荷青": {
  "zh-TW": "薄荷青",
  "en": "Mint",
  "ja": "ミント"
 },
 "蜜桃粉": {
  "zh-TW": "蜜桃粉",
  "en": "Peach",
  "ja": "ピーチ"
 },
 "奶油黄": {
  "zh-TW": "奶油黃",
  "en": "Cream yellow",
  "ja": "クリームイエロー"
 },
 "抹茶绿": {
  "zh-TW": "抹茶綠",
  "en": "Matcha",
  "ja": "抹茶"
 },
 "薰衣草": {
  "zh-TW": "薰衣草",
  "en": "Lavender",
  "ja": "ラベンダー"
 },
 "听雨蓝": {
  "zh-TW": "聽雨藍",
  "en": "Rain blue",
  "ja": "雨色ブルー"
 },
 "卡片装饰": {
  "zh-TW": "卡片裝飾",
  "en": "Card decoration",
  "ja": "カード装飾"
 },
 "柔和色调": {
  "zh-TW": "柔和色調",
  "en": "Soft colors",
  "ja": "やさしい色調"
 },
 "淡色描边与阴影": {
  "zh-TW": "淡色描邊與陰影",
  "en": "Subtle border and shadow",
  "ja": "淡い縁取りと影"
 },
 "轻薄边框": {
  "zh-TW": "輕薄邊框",
  "en": "Thin border",
  "ja": "細い枠線"
 },
 "浅色边框，不加阴影": {
  "zh-TW": "淺色邊框，不加陰影",
  "en": "Light border, no shadow",
  "ja": "淡い枠線・影なし"
 },
 "导航栏": {
  "zh-TW": "導覽列",
  "en": "Navigation bar",
  "ja": "ナビゲーション"
 },
 "缩小导航，不隐藏菜单": {"zh-TW":"縮小導覽，不隱藏選單","en":"Compact without hiding menus","ja":"メニューを残して縮小"},
 "壁纸悬浮": {"zh-TW":"壁紙懸浮","en":"Wallpaper floating","ja":"壁紙フローティング"},
 "首页顶部悬浮，滚动即回归纸卡": {"zh-TW":"首頁頂部懸浮，捲動即回歸紙卡","en":"Float at the top; scroll to return to paper bar","ja":"ホーム上部で浮遊、スクロールで紙カードへ"},
 "右图列表": {"zh-TW":"右圖列表","en":"Right-cover list","ja":"右画像リスト"},
 "正文在左，封面在右": {"zh-TW":"正文在左，封面在右","en":"Text left, cover right","ja":"本文は左、画像は右"},
 "滚动收缩": {
  "zh-TW": "捲動收縮",
  "en": "Collapse on scroll",
  "ja": "スクロールで収納"
 },
 "下滚收缩，上滚展开": {
  "zh-TW": "向下收縮，向上展開",
  "en": "Hide down, show up",
  "ja": "下で収納、上で展開"
 },
 "始终展开": {
  "zh-TW": "始終展開",
  "en": "Always expanded",
  "ja": "常に展開"
 },
 "保留完整导航": {
  "zh-TW": "保留完整導覽",
  "en": "Keep full navigation",
  "ja": "ナビを常に表示"
 },
 "壁纸上方": {
  "zh-TW": "壁紙上方",
  "en": "Above wallpaper",
  "ja": "壁紙の上"
 },
 "悬浮导航": {
  "zh-TW": "懸浮導覽",
  "en": "Floating navigation",
  "ja": "フローティングナビ"
 },
 "文章上方": {
  "zh-TW": "文章上方",
  "en": "Above articles",
  "ja": "記事の上"
 },
 "纸卡导航": {
  "zh-TW": "紙卡導覽",
  "en": "Paper card navigation",
  "ja": "紙カードナビ"
 },
 "壁纸模式": {
  "zh-TW": "壁紙模式",
  "en": "Wallpaper mode",
  "ja": "壁紙モード"
 },
 "横幅壁纸": {
  "zh-TW": "橫幅壁紙",
  "en": "Banner wallpaper",
  "ja": "バナー壁紙"
 },
 "全屏壁纸": {
  "zh-TW": "全螢幕壁紙",
  "en": "Fullscreen wallpaper",
  "ja": "全画面壁紙"
 },
 "全屏透明": {
  "zh-TW": "全螢幕透明",
  "en": "Transparent fullscreen",
  "ja": "全画面透過"
 },
 "纯色背景": {
  "zh-TW": "純色背景",
  "en": "Solid background",
  "ja": "単色背景"
 },
 "内置壁纸": {
  "zh-TW": "內建壁紙",
  "en": "Built-in wallpapers",
  "ja": "内蔵壁紙"
 },
 "参考壁纸": {
  "zh-TW": "參考壁紙",
  "en": "Reference wallpaper",
  "ja": "参考壁紙"
 },
 "我的壁纸": {
  "zh-TW": "我的壁紙",
  "en": "My wallpaper",
  "ja": "マイ壁紙"
 },
 "点选一张壁纸会关闭自动轮播。": {
  "zh-TW": "選擇一張壁紙會關閉自動輪播。",
  "en": "Selecting a wallpaper stops automatic rotation.",
  "ja": "壁紙を選ぶと自動切替が停止します。"
 },
 "壁纸设置": {
  "zh-TW": "壁紙設定",
  "en": "Wallpaper settings",
  "ja": "壁紙設定"
 },
 "首页壁纸标题": {
  "zh-TW": "首頁壁紙標題",
  "en": "Home wallpaper title",
  "ja": "ホーム壁紙タイトル"
 },
 "壁纸轮播": {
  "zh-TW": "壁紙輪播",
  "en": "Wallpaper rotation",
  "ja": "壁紙の自動切替"
 },
 "水波纹动画": {
  "zh-TW": "水波紋動畫",
  "en": "Water waves",
  "ja": "波のアニメーション"
 },
 "渐变过渡": {
  "zh-TW": "漸層過渡",
  "en": "Gradient transition",
  "ja": "グラデーション"
 },
 "透明效果": {
  "zh-TW": "透明效果",
  "en": "Transparency",
  "ja": "透明効果"
 },
 "壁纸遮罩": {
  "zh-TW": "壁紙遮罩",
  "en": "Wallpaper overlay",
  "ja": "壁紙のオーバーレイ"
 },
 "壁纸遮罩暗度": {
  "zh-TW": "壁紙遮罩暗度",
  "en": "Wallpaper dimming",
  "ja": "壁紙の暗さ"
 },
 "背景模糊度": {
  "zh-TW": "背景模糊度",
  "en": "Background blur",
  "ja": "背景のぼかし"
 },
 "卡片不透明度": {
  "zh-TW": "卡片不透明度",
  "en": "Card opacity",
  "ja": "カードの不透明度"
 },
 "开屏动画": {
  "zh-TW": "開屏動畫",
  "en": "Opening animation",
  "ja": "オープニング演出"
 },
 "进入首页时播放": {
  "zh-TW": "進入首頁時播放",
  "en": "Play on home entry",
  "ja": "ホーム表示時に再生"
 },
 "首页卡片入场动效": {
  "zh-TW": "首頁卡片進場動畫",
  "en": "Home card entrance",
  "ja": "ホームカードの登場演出"
 },
 "在首页切换角色或横幅会立即播放预览": {
  "zh-TW": "在首頁切換角色或橫幅會立即播放預覽",
  "en": "Changing characters or banners on home previews the animation.",
  "ja": "ホームでキャラやバナーを変更するとプレビューします。"
 },
 "开启卡片分阶段入场效果": {
  "zh-TW": "啟用卡片分階段進場效果",
  "en": "Animate cards into view in stages.",
  "ja": "カードを段階的に表示します。"
 },
 "每个标签页首次打开首页播放一次": {
  "zh-TW": "每個分頁首次開啟首頁播放一次",
  "en": "Plays once per tab on the first home visit.",
  "ja": "タブごとに初回のホーム表示で一度再生。"
 },
 "立即预览": {
  "zh-TW": "立即預覽",
  "en": "Preview now",
  "ja": "今すぐプレビュー"
 },
 "选择开屏角色": {
  "zh-TW": "選擇開屏角色",
  "en": "Select opening character",
  "ja": "オープニングキャラ選択"
 },
 "开屏角色": {
  "zh-TW": "開屏角色",
  "en": "Opening character",
  "ja": "オープニングキャラ"
 },
 "上半幅横幅": {
  "zh-TW": "上半幅橫幅",
  "en": "Upper banner",
  "ja": "上側バナー"
 },
 "下半幅横幅": {
  "zh-TW": "下半幅橫幅",
  "en": "Lower banner",
  "ja": "下側バナー"
 },
 "手机自动使用适配竖屏的横幅资源。": {
  "zh-TW": "手機自動使用適配直向螢幕的橫幅資源。",
  "en": "Mobile uses portrait banner assets automatically.",
  "ja": "スマホでは縦長バナーを自動で使用します。"
 },
 "特效设置": {
  "zh-TW": "特效設定",
  "en": "Effects",
  "ja": "エフェクト"
 },
 "樱花特效": {
  "zh-TW": "櫻花特效",
  "en": "Sakura effect",
  "ja": "桜エフェクト"
 },
 "轻盈的飘落花瓣": {
  "zh-TW": "輕盈的飄落花瓣",
  "en": "Gently falling petals",
  "ja": "舞い落ちる花びら"
 },
 "文章布局": {
  "zh-TW": "文章版面",
  "en": "Article layout",
  "ja": "記事レイアウト"
 },
 "列表": {
  "zh-TW": "清單",
  "en": "List",
  "ja": "リスト"
 },
 "网格": {
  "zh-TW": "網格",
  "en": "Grid",
  "ja": "グリッド"
 },
 "只影响此浏览器的显示偏好": {
  "zh-TW": "只影響此瀏覽器的顯示偏好",
  "en": "Only applies to this browser.",
  "ja": "このブラウザの表示設定のみ変更します。"
 },
 "恢复默认": {
  "zh-TW": "恢復預設",
  "en": "Reset defaults",
  "ja": "既定値に戻す"
 },
 "恢复{title}默认设置": {
  "zh-TW": "恢復{title}預設",
  "en": "Reset {title}",
  "ja": "{title}を既定値に戻す"
 },
 "开启": {
  "zh-TW": "開啟",
  "en": "On",
  "ja": "オン"
 },
 "关闭": {
  "zh-TW": "關閉",
  "en": "Off",
  "ja": "オフ"
 },
 "海岛手账主导航": {
  "zh-TW": "海島手帳主導覽",
  "en": "Island Journal navigation",
  "ja": "島の日記帳ナビ"
 },
 "首页": {
  "zh-TW": "首頁",
  "en": "Home",
  "ja": "ホーム"
 },
 "主页": {
  "zh-TW": "首頁",
  "en": "Home",
  "ja": "ホーム"
 },
 "归档": {
  "zh-TW": "歸檔",
  "en": "Archive",
  "ja": "アーカイブ"
 },
 "友链": {
  "zh-TW": "友鏈",
  "en": "Friends",
  "ja": "友達リンク"
 },
 "友人账": {
  "zh-TW": "友人帳",
  "en": "Friends",
  "ja": "友達リンク"
 },
 "朋友圈": {
  "zh-TW": "朋友圈",
  "en": "Circle",
  "ja": "フレンド日記"
 },
 "动态": {
  "zh-TW": "動態",
  "en": "Life",
  "ja": "日常"
 },
 "日记": {
  "zh-TW": "日記",
  "en": "Diary",
  "ja": "日記"
 },
 "追番": {
  "zh-TW": "追番",
  "en": "Anime",
  "ja": "アニメ"
 },
 "番剧": {
  "zh-TW": "番劇",
  "en": "Anime",
  "ja": "アニメ"
 },
 "音乐馆": {
  "zh-TW": "音樂館",
  "en": "Music",
  "ja": "音楽室"
 },
 "站点罗盘": {
  "zh-TW": "網站羅盤",
  "en": "Links",
  "ja": "サイト羅針盤"
 },
 "相册": {
  "zh-TW": "相簿",
  "en": "Albums",
  "ja": "アルバム"
 },
 "留言板": {
  "zh-TW": "留言板",
  "en": "Guestbook",
  "ja": "ゲストブック"
 },
 "仪表盘": {
  "zh-TW": "儀表板",
  "en": "Dashboard",
  "ja": "ダッシュボード"
 },
 "站点仪表盘": {
  "zh-TW": "網站儀表板",
  "en": "Site dashboard",
  "ja": "サイト統計"
 },
 "技能": {
  "zh-TW": "技能",
  "en": "Skills",
  "ja": "スキル"
 },
 "技能树": {
  "zh-TW": "技能樹",
  "en": "Skills",
  "ja": "スキルツリー"
 },
 "时间轴": {
  "zh-TW": "時間軸",
  "en": "Timeline",
  "ja": "タイムライン"
 },
 "关于": {
  "zh-TW": "關於",
  "en": "About",
  "ja": "このサイトについて"
 },
 "更多": {
  "zh-TW": "更多",
  "en": "More",
  "ja": "その他"
 },
 "项目": {
  "zh-TW": "專案",
  "en": "Projects",
  "ja": "プロジェクト"
 },
 "设备": {
  "zh-TW": "裝置",
  "en": "Devices",
  "ja": "デバイス"
 },
 "游戏": {
  "zh-TW": "遊戲",
  "en": "Games",
  "ja": "ゲーム"
 },
 "分类": {
  "zh-TW": "分類",
  "en": "Categories",
  "ja": "カテゴリ"
 },
 "标签": {
  "zh-TW": "標籤",
  "en": "Tags",
  "ja": "タグ"
 },
 "系列": {
  "zh-TW": "系列",
  "en": "Series",
  "ja": "シリーズ"
 },
 "更新日志": {
  "zh-TW": "更新日誌",
  "en": "Changelog",
  "ja": "更新履歴"
 },
 "建站账单": {
  "zh-TW": "建站帳單",
  "en": "Site costs",
  "ja": "運営費"
 },
 "赞助鸣谢": {
  "zh-TW": "贊助鳴謝",
  "en": "Sponsors",
  "ja": "スポンサー"
 },
 "订阅": {
  "zh-TW": "訂閱",
  "en": "Subscribe",
  "ja": "購読"
 },
 "RSS 订阅": {
  "zh-TW": "RSS 訂閱",
  "en": "RSS subscribe",
  "ja": "RSS購読"
 },
 "站内搜索": {
  "zh-TW": "站內搜尋",
  "en": "Site search",
  "ja": "サイト内検索"
 },
 "站内搜索 (Ctrl+K)": {
  "zh-TW": "站內搜尋 (Ctrl+K)",
  "en": "Site search (Ctrl+K)",
  "ja": "サイト内検索 (Ctrl+K)"
 },
 "搜索": {
  "zh-TW": "搜尋",
  "en": "Search",
  "ja": "検索"
 },
 "切换暖纸日间模式": {
  "zh-TW": "切換暖紙日間模式",
  "en": "Switch to light mode",
  "ja": "ライトモードへ"
 },
 "切换暖炭暗夜模式": {
  "zh-TW": "切換暖炭暗夜模式",
  "en": "Switch to dark mode",
  "ja": "ダークモードへ"
 },
 "外观设置": {
  "zh-TW": "外觀設定",
  "en": "Appearance settings",
  "ja": "外観設定"
 },
 "清新风": {"zh-TW": "清新風", "en": "Classic", "ja": "クラシック"},
 "切换回清新风": {
  "zh-TW": "切換回清新風",
  "en": "Switch to Classic",
  "ja": "クラシックテーマに切り替え"
 },
 "打开岛屿便携导航": {
  "zh-TW": "開啟島嶼便攜導覽",
  "en": "Open island quick menu",
  "ja": "島のクイックメニューを開く"
 },
 "岛屿便携导航": {
  "zh-TW": "島嶼便攜導覽",
  "en": "Island quick menu",
  "ja": "島のクイックメニュー"
 },
 "在海岛手账中检索文章": {
  "zh-TW": "在海島手帳中搜尋文章",
  "en": "Search Island Journal articles",
  "ja": "島の日記帳の記事を検索"
 },
 "输入标题、摘要、分类或标签关键词...": {
  "zh-TW": "輸入標題、摘要、分類或標籤關鍵字...",
  "en": "Search titles, summaries, categories or tags…",
  "ja": "タイトル・概要・カテゴリ・タグで検索…"
 },
 "没有翻到相关手账页": {
  "zh-TW": "沒有找到相關手帳頁",
  "en": "No matching journal pages",
  "ja": "一致する日記ページがありません"
 },
 "换个关键词试试吧": {
  "zh-TW": "換個關鍵字試試吧",
  "en": "Try another keyword.",
  "ja": "別のキーワードで検索してみてください。"
 },
 "岛屿便携手册": {
  "zh-TW": "島嶼便攜手冊",
  "en": "Island pocket guide",
  "ja": "島のポケットガイド"
 },
 "快速前往博客各个功能角落，或一键切换页面风格与明暗主题。": {
  "zh-TW": "快速前往部落格各個功能角落，或一鍵切換頁面風格與明暗主題。",
  "en": "Quickly explore the blog or switch themes and light/dark mode.",
  "ja": "ブログの各ページへ移動したり、テーマや明暗モードを切り替えたりできます。"
 },
 "切换日间暖纸": {
  "zh-TW": "切換日間暖紙",
  "en": "Light mode",
  "ja": "ライトモード"
 },
 "切换暗夜木炭": {
  "zh-TW": "切換暗夜木炭",
  "en": "Dark mode",
  "ja": "ダークモード"
 },
 "切回清新风": {
  "zh-TW": "切回清新風",
  "en": "Switch to Classic",
  "ja": "クラシックテーマに切り替え"
 },
 "{siteName} 已在温暖海岛上稳定航行 {days} 天": {
  "zh-TW": "{siteName} 已在溫暖海島上穩定航行 {days} 天",
  "en": "{siteName} has sailed these warm islands for {days} days",
  "ja": "{siteName} はこの暖かな島で {days} 日間航海しています"
 },
 "Island Journal Edition": {
  "zh-TW": "海島手帳版",
  "en": "Island Journal Edition",
  "ja": "島の日記帳版"
 },
 "开始阅读": {
  "zh-TW": "開始閱讀",
  "en": "Start reading",
  "ja": "読み始める"
 },
 "纯享模式": {
  "zh-TW": "純享模式",
  "en": "Wallpaper view",
  "ja": "壁紙鑑賞"
 },
 "退出纯享模式": {
  "zh-TW": "退出純享模式",
  "en": "Exit wallpaper view",
  "ja": "壁紙鑑賞を終了"
 },
 "欢迎访问": {
  "zh-TW": "歡迎造訪",
  "en": "Welcome",
  "ja": "ようこそ"
 },
 "下一张壁纸": {
  "zh-TW": "下一張壁紙",
  "en": "Next wallpaper",
  "ja": "次の壁紙"
 },
 "上一张壁纸": {
  "zh-TW": "上一張壁紙",
  "en": "Previous wallpaper",
  "ja": "前の壁紙"
 },
 "文章": {
  "zh-TW": "文章",
  "en": "Posts",
  "ja": "記事"
 },
 "返回顶部": {
  "zh-TW": "回到頂端",
  "en": "Back to top",
  "ja": "ページ上部へ"
 },
 "欢迎登岛": {
  "zh-TW": "歡迎登島",
  "en": "Welcome to the island",
  "ja": "島へようこそ"
 },
 "欢迎登岛 ✦": {
  "zh-TW": "歡迎登島 ✦",
  "en": "Welcome to the island ✦",
  "ja": "島へようこそ ✦"
 },
 "按住拖动贴纸": {
  "zh-TW": "按住拖曳貼紙",
  "en": "Hold and drag the sticker",
  "ja": "押したままステッカーをドラッグ"
 },
 "下滑查看博客内容": {
  "zh-TW": "向下捲動查看部落格內容",
  "en": "Scroll down to explore",
  "ja": "下へスクロールしてブログを見る"
 },
 "进入纯享模式": {
  "zh-TW": "進入純享模式",
  "en": "Enter wallpaper view",
  "ja": "壁紙鑑賞を開始"
 },
 "退出纯享": {
  "zh-TW": "退出純享",
  "en": "Exit wallpaper view",
  "ja": "壁紙鑑賞を終了"
 },
 "快捷入口": {
  "zh-TW": "捷徑入口",
  "en": "Quick links",
  "ja": "クイックリンク"
 },
 "快速导航": {
  "zh-TW": "快速導覽",
  "en": "Quick navigation",
  "ja": "クイックナビ"
 },
 "翻开今日手账": {
  "zh-TW": "翻開今日手帳",
  "en": "Open today's journal",
  "ja": "今日の日記帳を開く"
 },
 "翻看日记": {
  "zh-TW": "翻閱日記",
  "en": "Read the diary",
  "ja": "日記を読む"
 },
 "写张留言": {
  "zh-TW": "寫張留言",
  "en": "Leave a note",
  "ja": "メッセージを書く"
 },
 "全部本页": {
  "zh-TW": "本頁全部",
  "en": "All on this page",
  "ja": "このページのすべて"
 },
 "当前筛选下还没有手账": {
  "zh-TW": "目前篩選條件下還沒有手帳",
  "en": "No journal entries match this filter",
  "ja": "条件に合う日記がありません"
 },
 "切换其他分类标签，或点击查看本页全部文章": {
  "zh-TW": "切換其他分類標籤，或點擊查看本頁全部文章",
  "en": "Try another category or tag, or view all posts on this page.",
  "ja": "別のカテゴリやタグを選ぶか、このページの記事をすべて表示します。"
 },
 "显示本页全部": {
  "zh-TW": "顯示本頁全部",
  "en": "Show all on this page",
  "ja": "このページのすべてを表示"
 },
 "最新文章": {
  "zh-TW": "最新文章",
  "en": "Latest posts",
  "ja": "最新記事"
 },
 "阅读全文": {
  "zh-TW": "閱讀全文",
  "en": "Read more",
  "ja": "続きを読む"
 },
 "预计阅读": {
  "zh-TW": "預估閱讀",
  "en": "Estimated reading time",
  "ja": "読了目安"
 },
 "首页开屏动画": {
  "zh-TW": "首頁開屏動畫",
  "en": "Home opening animation",
  "ja": "ホームオープニング演出"
 },
 "跳过 · Esc": {
  "zh-TW": "略過 · Esc",
  "en": "Skip · Esc",
  "ja": "スキップ · Esc"
 },
 "切换下一张壁纸": {
  "zh-TW": "切換下一張壁紙",
  "en": "Next wallpaper",
  "ja": "次の壁紙に切り替え"
 },
 "最近更新": {
  "zh-TW": "最近更新",
  "en": "Recently updated",
  "ja": "最近の更新"
 },
 "精选文章": {
  "zh-TW": "精選文章",
  "en": "Featured posts",
  "ja": "おすすめ記事"
 },
 "文章分类": {
  "zh-TW": "文章分類",
  "en": "Post categories",
  "ja": "記事カテゴリ"
 },
 "访客统计": {
  "zh-TW": "訪客統計",
  "en": "Visitor statistics",
  "ja": "訪問者統計"
 },
 "站点信息": {
  "zh-TW": "網站資訊",
  "en": "Site information",
  "ja": "サイト情報"
 },
 "项目作品": {
  "zh-TW": "專案作品",
  "en": "Projects",
  "ja": "プロジェクト"
 },
 "岛主置顶手账": {
  "zh-TW": "島主置頂手帳",
  "en": "Pinned journal",
  "ja": "島主の固定記事"
 },
 "近期精选": {
  "zh-TW": "近期精選",
  "en": "Recent highlights",
  "ja": "最近のおすすめ"
 },
 "展开阅读": {
  "zh-TW": "展開閱讀",
  "en": "Read more",
  "ja": "続きを読む"
 },
 "本页筛选": {
  "zh-TW": "本頁篩選",
  "en": "Page filter",
  "ja": "このページの絞り込み"
 },
 "最新海岛手账": {
  "zh-TW": "最新海島手帳",
  "en": "Latest island journal",
  "ja": "新着島の日記帳"
 },
 "置顶": {
  "zh-TW": "置頂",
  "en": "Pinned",
  "ja": "固定"
 },
 "点击展开这篇海岛手账，阅读完整笔记与代码示例。": {
  "zh-TW": "點擊展開這篇海島手帳，閱讀完整筆記與程式碼範例。",
  "en": "Open this journal entry to read the full notes and code examples.",
  "ja": "この日記を開いて、ノート全文やコード例をご覧ください。"
 },
 "分钟": {
  "zh-TW": "分鐘",
  "en": "min",
  "ja": "分"
 },
 "浏览": {
  "zh-TW": "瀏覽",
  "en": "views",
  "ja": "閲覧"
 },
 "字": {
  "zh-TW": "字",
  "en": "characters",
  "ja": "文字"
 },
 "页": {
  "zh-TW": "頁",
  "en": "pages",
  "ja": "ページ"
 },
 "篇公开手账": {
  "zh-TW": "篇公開手帳",
  "en": "public journal entries",
  "ja": "件の公開日記"
 },
 "共收录": {
  "zh-TW": "共收錄",
  "en": "Total",
  "ja": "合計"
 },
 "航行": {
  "zh-TW": "航行",
  "en": "Sailing",
  "ja": "航海"
 },
 "天": {
  "zh-TW": "天",
  "en": "days",
  "ja": "日"
 },
 "篇笔记": {
  "zh-TW": "篇筆記",
  "en": "notes",
  "ja": "件のノート"
 },
 "首页壁纸扉页": {
  "zh-TW": "首頁壁紙扉頁",
  "en": "Home wallpaper cover",
  "ja": "ホーム壁紙扉"
 },
 "海岛随身听": {
  "zh-TW": "海島隨身聽",
  "en": "Island music",
  "ja": "島の音楽プレーヤー"
 },
 "音乐馆暂无曲目": {
  "zh-TW": "音樂館暫無曲目",
  "en": "No tracks yet",
  "ja": "曲がまだありません"
 },
 "未知歌手": {
  "zh-TW": "未知歌手",
  "en": "Unknown artist",
  "ja": "不明なアーティスト"
 },
 "上一曲": {
  "zh-TW": "上一曲",
  "en": "Previous track",
  "ja": "前の曲"
 },
 "下一曲": {
  "zh-TW": "下一曲",
  "en": "Next track",
  "ja": "次の曲"
 },
 "暂停": {
  "zh-TW": "暫停",
  "en": "Pause",
  "ja": "一時停止"
 },
 "播放": {
  "zh-TW": "播放",
  "en": "Play",
  "ja": "再生"
 },
 "岛屿晴雨表": {
  "zh-TW": "島嶼晴雨表",
  "en": "Island weather",
  "ja": "島の天気"
 },
 "海岛晴空": {
  "zh-TW": "海島晴空",
  "en": "Clear island skies",
  "ja": "島の晴れ空"
 },
 "晴朗微风": {
  "zh-TW": "晴朗微風",
  "en": "Sunny and breezy",
  "ja": "晴れ、そよ風"
 },
 "暖晴": {
  "zh-TW": "暖晴",
  "en": "Sunny",
  "ja": "晴れ"
 },
 "微风轻拂 · 适宜写字看书": {
  "zh-TW": "微風輕拂 · 適合寫字看書",
  "en": "A gentle breeze · perfect for reading and writing",
  "ja": "そよ風・読書や執筆日和"
 },
 "今日一言": {
  "zh-TW": "今日一言",
  "en": "Daily quote",
  "ja": "今日のひとこと"
 },
 "换一句": {
  "zh-TW": "換一句",
  "en": "Another quote",
  "ja": "次のひとこと"
 },
 "时光沙漏进度": {
  "zh-TW": "時光沙漏進度",
  "en": "Time progress",
  "ja": "時間の進捗"
 },
 "今日已过": {
  "zh-TW": "今日已過",
  "en": "Today",
  "ja": "今日"
 },
 "本周进度": {
  "zh-TW": "本週進度",
  "en": "This week",
  "ja": "今週"
 },
 "本月进度": {
  "zh-TW": "本月進度",
  "en": "This month",
  "ja": "今月"
 },
 "今年进度": {
  "zh-TW": "今年進度",
  "en": "This year",
  "ja": "今年"
 },
 "距离 {date}": {
  "zh-TW": "距離 {date}",
  "en": "Until {date}",
  "ja": "{date} まで"
 },
 "已过 {date}": {
  "zh-TW": "已過 {date}",
  "en": "Since {date}",
  "ja": "{date} から"
 },
 "前往查看": {
  "zh-TW": "前往查看",
  "en": "View",
  "ja": "表示"
 },
 "{count} 篇手账": {
  "zh-TW": "{count} 篇手帳",
  "en": "{count} posts",
  "ja": "記事 {count} 件"
 },
 "{count} 个标签": {
  "zh-TW": "{count} 個標籤",
  "en": "{count} tags",
  "ja": "タグ {count} 件"
 },
 "运行 {count} 天": {
  "zh-TW": "運行 {count} 天",
  "en": "{count} days online",
  "ja": "運営 {count} 日"
 },
 "海岛公告贴士": {
  "zh-TW": "海島公告貼士",
  "en": "Island notices",
  "ja": "島のお知らせ"
 },
 "夜深了，早点休息": {
  "zh-TW": "夜深了，早點休息",
  "en": "It's late; rest well",
  "ja": "夜も更けました。おやすみなさい"
 },
 "早安，海风正轻": {
  "zh-TW": "早安，海風正輕",
  "en": "Good morning, gentle sea breeze",
  "ja": "おはよう、海風が心地いい朝"
 },
 "午安，喝杯热茶": {
  "zh-TW": "午安，喝杯熱茶",
  "en": "Good afternoon, enjoy some tea",
  "ja": "こんにちは、温かいお茶をどうぞ"
 },
 "晚安，岛屿灯火已亮": {
  "zh-TW": "晚安，島嶼燈火已亮",
  "en": "Good evening, island lights glow",
  "ja": "こんばんは、島に明かりが灯りました"
 },
 "岛屿时刻": {
  "zh-TW": "島嶼時刻",
  "en": "Island clock",
  "ja": "島の時計"
 },
 "海岛实时手账时刻": {
  "zh-TW": "海島即時手帳時刻",
  "en": "Island time",
  "ja": "島の現在時刻"
 },
 "岛屿报时同步中...": {
  "zh-TW": "島嶼報時同步中...",
  "en": "Syncing island time…",
  "ja": "島の時刻を同期中…"
 },
 "本文目录索引": {
  "zh-TW": "本文目錄索引",
  "en": "Contents",
  "ja": "この記事の目次"
 },
 "文章目录": {
  "zh-TW": "文章目錄",
  "en": "Table of contents",
  "ja": "記事の目次"
 },
 "手账分类夹": {
  "zh-TW": "手帳分類夾",
  "en": "Categories",
  "ja": "カテゴリ"
 },
 "全部": {
  "zh-TW": "全部",
  "en": "All",
  "ja": "すべて"
 },
 "专栏合集": {
  "zh-TW": "專欄合集",
  "en": "Series",
  "ja": "シリーズ"
 },
 "贴纸标签墙": {
  "zh-TW": "貼紙標籤牆",
  "en": "Tags",
  "ja": "タグ"
 },
 "海岛日志统计": {
  "zh-TW": "海島日誌統計",
  "en": "Journal stats",
  "ja": "日記帳の統計"
 },
 "公开文章": {
  "zh-TW": "公開文章",
  "en": "Posts",
  "ja": "公開記事"
 },
 "航行天数": {
  "zh-TW": "航行天數",
  "en": "Days online",
  "ja": "運営日数"
 },
 "累计字数": {
  "zh-TW": "累計字數",
  "en": "Characters",
  "ja": "累計文字数"
 },
 "手账标签": {
  "zh-TW": "手帳標籤",
  "en": "Tags",
  "ja": "タグ"
 },
 "创作日历": {
  "zh-TW": "創作日曆",
  "en": "Writing calendar",
  "ja": "執筆カレンダー"
 },
 "最新岛屿日记": {
  "zh-TW": "最新島嶼日記",
  "en": "Latest diary",
  "ja": "最新の日記"
 },
 "暂无日记": {
  "zh-TW": "暫無日記",
  "en": "No diary entries yet",
  "ja": "日記がまだありません"
 },
 "岛民近来留言": {
  "zh-TW": "島民近來留言",
  "en": "Recent comments",
  "ja": "最近のコメント"
 },
 "还没有新留言": {
  "zh-TW": "還沒有新留言",
  "en": "No recent comments",
  "ja": "新しいコメントはありません"
 },
 "海岛访问脉搏": {
  "zh-TW": "海島造訪脈搏",
  "en": "Visitor statistics",
  "ja": "アクセス統計"
 },
 "观测站 →": {
  "zh-TW": "觀測站 →",
  "en": "Dashboard →",
  "ja": "統計 → "
 },
 "匿名统计待开启": {
  "zh-TW": "匿名統計待啟用",
  "en": "Visitor tracking is off",
  "ja": "アクセス統計は無効です"
 },
 "开启公开统计后展示实时访客曲线": {
  "zh-TW": "啟用公開統計後顯示即時訪客曲線",
  "en": "Enable public stats to show the live visitor trend.",
  "ja": "公開統計を有効にすると訪問者推移を表示します。"
 },
 "ALL-TIME PV": {
  "zh-TW": "累計瀏覽量",
  "en": "ALL-TIME PV",
  "ja": "累計PV"
 },
 "TODAY": {
  "zh-TW": "今日",
  "en": "TODAY",
  "ja": "本日"
 },
 "累计访客": {
  "zh-TW": "累計訪客",
  "en": "Total visitors",
  "ja": "累計訪問者"
 },
 "今日访客": {
  "zh-TW": "今日訪客",
  "en": "Today's visitors",
  "ja": "本日の訪問者"
 },
 "本月 {count} 篇": {
  "zh-TW": "本月 {count} 篇",
  "en": "{count} this month",
  "ja": "今月 {count} 件"
 },
 "共 {count} 篇": {
  "zh-TW": "共 {count} 篇",
  "en": "{count} posts",
  "ja": "全 {count} 件"
 },
 "0 篇": {
  "zh-TW": "0 篇",
  "en": "0 posts",
  "ja": "0 件"
 },
 "跳转到最近更新月份 {date}": {
  "zh-TW": "跳轉到最近更新月份 {date}",
  "en": "Go to latest active month {date}",
  "ja": "最新更新月 {date} へ"
 },
 "日历月份切换": {
  "zh-TW": "日曆月份切換",
  "en": "Calendar month navigation",
  "ja": "カレンダーの月移動"
 },
 "上一年": {
  "zh-TW": "上一年",
  "en": "Previous year",
  "ja": "前年"
 },
 "上个月": {
  "zh-TW": "上個月",
  "en": "Previous month",
  "ja": "前月"
 },
 "下一年": {
  "zh-TW": "下一年",
  "en": "Next year",
  "ja": "翌年"
 },
 "下个月": {
  "zh-TW": "下個月",
  "en": "Next month",
  "ja": "翌月"
 },
 "点击快速选择年月": {
  "zh-TW": "點擊快速選擇年月",
  "en": "Select year and month",
  "ja": "年月を選択"
 },
 "回到今天 ({date})": {
  "zh-TW": "回到今天 ({date})",
  "en": "Back to today ({date})",
  "ja": "今日に戻る ({date})"
 },
 "今天": {
  "zh-TW": "今天",
  "en": "Today",
  "ja": "今日"
 },
 "{year}年月份快速选择": {
  "zh-TW": "{year}年月分快速選擇",
  "en": "Pick a month in {year}",
  "ja": "{year}年の月選択"
 },
 "{date}创作日历": {
  "zh-TW": "{date}創作日曆",
  "en": "Writing calendar for {date}",
  "ja": "{date}の執筆カレンダー"
 },
 "{count} 篇文章：": {
  "zh-TW": "{count} 篇文章：",
  "en": "{count} posts: ",
  "ja": "{count} 件の記事："
 },
 " 等": {
  "zh-TW": " 等",
  "en": " and more",
  "ja": " ほか"
 },
 "{count} 篇创作": {
  "zh-TW": "{count} 篇創作",
  "en": "{count} posts",
  "ja": "{count} 件の投稿"
 },
 "暂无文章": {
  "zh-TW": "暫無文章",
  "en": "No posts",
  "ja": "記事なし"
 },
 "本月创作（点击查看）": {
  "zh-TW": "本月創作（點擊查看）",
  "en": "This month's posts",
  "ja": "今月の投稿（クリックで表示）"
 },
 "本月暂无文章 · 跳转到活跃月份": {
  "zh-TW": "本月暫無文章 · 跳轉到活躍月份",
  "en": "No posts this month · choose an active month",
  "ja": "今月の投稿なし · 更新月を選ぶ"
 },
 "还没有发布过文章，适合写下第一篇日记。": {
  "zh-TW": "還沒有發布過文章，適合寫下第一篇日記。",
  "en": "No posts yet. Time for the first journal entry.",
  "ja": "まだ記事がありません。最初の日記を書いてみましょう。"
 },
 "本月暂无记录": {
  "zh-TW": "本月暫無紀錄",
  "en": "No entries this month",
  "ja": "今月の記録なし"
 }
};
export function normalizeIslandLanguage(value:unknown):IslandLanguage | undefined {
 return ISLAND_LANGUAGES.some(l=>l.value===value)?value as IslandLanguage:undefined;
}
export function translateIsland(text:string,language:IslandLanguage="zh-CN"):string {
 if(language==="zh-CN")return text;
 if(Object.hasOwn(dictionary,text))return dictionary[text][language]||text;
 // User-authored names remain unchanged; only these generated labels include numeric suffixes.
 const generated=text.match(/^(参考壁纸|我的壁纸|内置壁纸)\s+(\d+)$/);
 if(generated)return translateIsland(generated[1],language)+" "+generated[2];
 return text;
}
export function useIslandLanguage(initialLanguage:IslandLanguage="zh-CN"):IslandLanguage {
 const [language,setLanguage]=useState<IslandLanguage>(()=>normalizeIslandLanguage(initialLanguage)||"zh-CN");
 useEffect(()=>{
  const fallback=normalizeIslandLanguage(initialLanguage)||"zh-CN";
  const get=()=>normalizeIslandLanguage(document.documentElement.dataset.ijLanguage)||normalizeIslandLanguage(readIslandDisplayPrefs().language)||fallback;
  setLanguage(get());
  const change=(event:Event)=>setLanguage(normalizeIslandLanguage((event as CustomEvent<{language?:IslandLanguage}>).detail?.language)||get());
  window.addEventListener("island-display-change",change);
  return()=>window.removeEventListener("island-display-change",change);
 },[initialLanguage]);
 return language;
}
const navNames:Record<string,readonly string[]> = {
 "/": ["首页","主页"], "/archive":["归档"], "/friends":["友链","友人账"], "/circle":["朋友圈"], "/chat":["聊天室"], "/moments":["动态","日记"],
 "/anime":["番剧","追番"], "/music":["音乐馆"], "/compass":["站点罗盘"], "/albums":["相册"], "/guestbook":["留言板"], "/dashboard":["仪表盘","站点仪表盘"],
 "/skills":["技能","技能树"], "/timeline":["时间轴"], "/about":["关于"], "/projects":["项目","项目作品"], "/devices":["设备"], "/games":["游戏"],
 "/categories":["分类"], "/tags":["标签"], "/series":["系列"], "/changelog":["更新日志"], "/bills":["建站账单"], "/sponsors":["赞助鸣谢"], "/rss":["订阅","RSS 订阅"], "/atom":["订阅","RSS 订阅"],
};
export function translateIslandNav(name:string,language:IslandLanguage,pageKey?:string,url?:string,group=false):string {
 if(group&&["友链","动态","更多"].includes(name))return translateIsland(name,language);
 // A renamed route or a link to a custom URL must not acquire a system label.
 const path=url?.startsWith("/")?url.split(/[?#]/)[0].replace(/\/$/,"")||"/":undefined;
 const fallback=pageKey?"/"+pageKey:undefined;
 if((path&&navNames[path]?.includes(name))||(!url&&fallback&&navNames[fallback]?.includes(name)))return translateIsland(name,language);
 return name;
}
