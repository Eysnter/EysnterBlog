import './FontPreviewCard.css';

type Typography={baseFontSize:number;articleLineHeight:number;headingWeight:number;cardTitleSize:number;codeFontSize:number};
export function FontPreviewCard({theme='shirone',fonts,sansFamily,headingFamily,monoFamily}:{theme?:'shirone'|'island-journal';fonts:Typography;sansFamily:string;headingFamily:string;monoFamily:string}){
 return <section className="font-preview-card" data-font-preview-theme={theme} aria-label="实时排版预览">
  <header className="font-preview-header"><strong>实时排版预览</strong><span><i/> {theme==='island-journal'?'海岛手账':'Shirone'}</span></header>
  <div className="font-preview-paper" style={{fontFamily:sansFamily,fontSize:fonts.baseFontSize,lineHeight:fonts.articleLineHeight,fontSynthesis:'weight style'}}>
    <div className="font-preview-nav"><span>Eysnter Blog</span><span>首页 · 日记 · 关于</span></div>
    <article className="font-preview-article">
      <div className="font-preview-meta"><span>生活笔记</span><span>2026.12.26 · 3 分钟阅读</span></div>
      <h3 style={{fontFamily:headingFamily,fontSize:fonts.cardTitleSize,fontWeight:fonts.headingWeight,lineHeight:1.35}}>在平凡日子里寻找一点快乐</h3>
      <p>午后的阳光落在书桌上，泡一杯茶，把今天想做的事慢慢写下来。生活不必急着赶路，偶尔也可以停下来，看看身边的小事。</p>
      <p><strong>Keep a little space for joy.</strong> 0123456789</p>
      <div className="font-preview-code"><div>JavaScript <span>示例</span></div><pre style={{fontFamily:monoFamily,fontSize:fonts.codeFontSize}}><code style={{fontFamily:'inherit',fontSize:'inherit'}}><span className="font-preview-keyword">const</span> journal = <span className="font-preview-string">"Hello, world!"</span>;{'\n'}console.log(journal);</code></pre></div>
    </article>
  </div>
  <footer className="font-preview-footer"><span>正文 {fonts.baseFontSize}px · 行高 {fonts.articleLineHeight.toFixed(2)}</span><span>标题 {fonts.cardTitleSize}px · 字重 {fonts.headingWeight}</span><span>代码 {fonts.codeFontSize}px</span></footer>
  <p className="font-preview-note">字体加载完成后显示实际字形；未能加载时使用系统备用字体。</p>
 </section>;
}