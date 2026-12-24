> 这篇文章仅用于后台设计预览，不会公开发布、写入数据库或进入 RSS。所有示例均为原创演示。

Markdown 不需要复杂工具，简单的字符就能组织一篇有层次的文章。这份手册演示博客中常用的格式，让你同时看到字体、标题、代码、引用、卡片和目录的最终效果。

## 一、标题与排版

### 三级标题
#### 四级标题
##### 五级标题
###### 六级标题

普通段落可以使用 **粗体**、*斜体*、~~删除线~~ 和 `inlineCode`；也可以用 ==重点标记==、==成功提示=={.tip} 与 ==需要注意=={.error}。

> 引用是记录发现、读书摘记和总结经验的好办法。
>
> > 也可以在引用中继续使用嵌套引用。

---

## 二、列表与任务

- 写下想法
- 拆分主题
  - 收集素材
  - 完成草稿
- 补充结语

1. 创建文章
2. 查看预览
3. 校对格式

- [x] 基础排版
- [ ] 动手实践
- [ ] 最后检查

## 三、链接、图片与表格

[回到标题与排版](#一标题与排版) 是一个文章内部链接。脚注可补充说明[^note]。

[^note]: 这是一条仅在预览中展示的脚注。

![原创几何插图](/images/design-preview-cover.svg)

:::grid
![示例图片一](/images/design-preview-cover.svg)
![示例图片二](/images/design-preview-cover.svg)
![示例图片三](/images/design-preview-cover.svg)
:::

| 项目 | 作用 | 当前状态 |
| :--- | :--- | :---: |
| 标题 | 梳理结构 | 完成 |
| 列表 | 罗列事项 | 完成 |
| 代码 | 展示技术 | 待练习 |

## 四、代码与数学公式

行内代码适合展示文件名或变量，例如 `index.ts`。较长的代码使用围栏代码块：

```ts
type Note = { title: string; done: boolean }
const notes: Note[] = [
  { title: '记录灵感', done: true },
  { title: '整理文章', done: false }
]
console.log(notes.filter(note => !note.done))
```

```bash
mkdir writing-demo
cd writing-demo
echo "Hello Markdown"
```

行内公式 $a^2+b^2=c^2$ 适合短表达式；独立公式适合复杂推导：

$$
\sum_{k=1}^{n} k = \frac{n(n+1)}{2}
$$

## 五、提醒与折叠

::: note[笔记]
把重要的背景信息放在提示块中，读者更容易理解。
:::

::: tip[小技巧]
使用短段落和清晰的小标题，可以提高可读性。
:::

::: important[关键点]
发布前务必检查目录、代码高亮和移动端排版。
:::

::: warning[注意]
避免把个人密钥或未公开图片放入文章。
:::

::: caution[谨慎]
编辑前请保存备份。
:::

::: details[展开补充说明]
折叠区适合承载较长的补充资料。
:::

## 六、选项卡与文件结构

::: tabs
@tab Windows

```powershell
Get-ChildItem
```

@tab Linux

```bash
ls -la
```
:::

:::file-tree{title="示例目录"}
- blog/
  - src/
    - **index.md**
    - styles.css
  - README.md
:::

:::steps{title="写作步骤"}

1. 建立内容框架。

2. 增加图片与代码。

3. 调整格式并确认预览。

:::

## 七、扩展显示

带标记的行内内容：==灵感需要记录=={.secondary}。这里还有一处内容注释[+idea]。

[+idea]: 内容注释适合解释一个术语，而不打断阅读节奏。

```mermaid
flowchart TD
    A[收集灵感] --> B[编写草稿]
    B --> C[检查预览]
    C --> D[完成文章]
```

媒体嵌入、外部仓库卡片、文件包含等扩展在正式文章中可按站点规则使用；预览示例只解释用法，不会联网加载外部播放器、请求仓库或读取本机文件。

:::info[说明]
选项卡与折叠内容展示真实组件的静态初始状态。
:::

::: collapse expand
- 写作建议

  每一节围绕一个明确的主题。

- :- 补充说明

  把不常使用的说明收进折叠区域。
:::

::::field-group
:::field{name="title"}

@type string

@required

文章标题，建议简洁明确。

:::
:::field{name="description"}

@type string

@optional

摘要可以帮助读者快速了解主题。

:::
::::

:::code-tree{title="文章项目演示" height="320px" entry="src/note.ts"}
```ts title="src/note.ts"
export const title = '我的写作笔记'
```

```json title="package.json"
{ "name": "writing-demo" }
```
:::

*[SSR]: 服务端渲染

SSR 让读者看到直接渲染好的文章内容。隐藏提示：:spoiler[**答案是保持好奇心。**]


## 八、结语

保持结构清晰、内容真实，适当地使用扩展格式，便能让文章既好看又易读。此页面的源文与样例仅存在于设计预览上下文中。
