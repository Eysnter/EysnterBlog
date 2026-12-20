---
title: 增强笔记示例 · Java 里的 60 分算及格吗？
description: 用一个边界条件练习彩色批注、波浪线、对照表、代码行标记和折叠。每个例子都附 Markdown 写法。
published: 2026-12-19
author: Eysnter
category: JavaSE
tags: [JavaSE, Markdown, 学习笔记]
draft: false
---

把 `score > 60` 写进程序，59 分和 61 分都能得到正确的结果。偏偏只差一个等号，60 分就被判成了不及格。写这篇笔记时，我会先把最容易漏掉的那一分标出来。

## 一、用颜色区分规则和陷阱

<span style="color:#60a5fa;font-weight:700;">及格线是下界，60 分本身也包含在内。</span>

<span style="color:#34d399;font-weight:700;">推荐写法</span> `score >= 60`，读作“大于或等于 60”。

<span style="background-color:rgba(251,191,36,.20);color:#f59e0b;font-weight:700;">考试重点</span>　测试时至少取边界值和它左右相邻的值。

<span style="color:#f87171;font-weight:700;text-decoration:underline wavy #f87171;">易错点</span>　<span style="text-decoration:underline wavy #60a5fa;">只测 59 和 61，发现不了漏写等号的问题。</span>

### 复制这几种标注

```markdown title="标注写法.md"
<span style="color:#60a5fa;font-weight:700;">核心概念</span>
<span style="color:#34d399;font-weight:700;">推荐写法</span>
<span style="background-color:rgba(251,191,36,.20);color:#f59e0b;">考试重点</span>
<span style="color:#f87171;text-decoration:underline wavy #f87171;">易错点</span>
<span style="text-decoration:underline wavy #60a5fa;">蓝色波浪线</span>
```

## 二、用表格找出差异

| 测试分数 | `score > 60` | `score >= 60` | 预期结果 |
| ---: | :---: | :---: | :--- |
| 59 | false | false | 不及格 |
| **60** | <span style="color:#f87171;">false</span> | <span style="color:#34d399;">true</span> | **及格** |
| 61 | true | true | 及格 |

```markdown
| 分数 | 预期结果 |
| ---: | :--- |
| 59 | 不及格 |
| **60** | **及格** |
```

## 三、标出改动的代码行

下面是修改前后的对照。红色行删掉，绿色行保留。第 1 行标出方法入口。

```java title="PassCheck.java · 修改对照" {1} del={2} ins={3}
static boolean passed(int score) {
    return score > 60;
    return score >= 60;
}
```

把下面第一行放在代码围栏开头。用 `title` 写文件名，用 `{1}` 标出重点行。连续多行可以写成 `{2-4}`。

````markdown
```java title="PassCheck.java" {1} del={2} ins={3}
static boolean passed(int score) {
    return score > 60;
    return score >= 60;
}
```
````

### 完整可运行示例

代码超过 15 行时默认显示前 8 行。点击右上角的语言标记可以复制完整代码，保存为 `PassCheck.java`。在语言名后加 `expand` 就能默认全部展开。

```java title="PassCheck.java" {5,11-12}
public class PassCheck {
    private static final int PASS_LINE = 60;

    static boolean passed(int score) {
        return score >= PASS_LINE;
    }

    public static void main(String[] args) {
        int[] scores = {59, 60, 61};

        for (int score : scores) {
            String result = passed(score) ? "及格" : "不及格";
            System.out.println(score + " 分 " + result);
        }
    }
}
```

### 在终端运行

```bash
javac -encoding UTF-8 PassCheck.java
java PassCheck
```

```text title="控制台输出"
59 分 不及格
60 分 及格
61 分 及格
```

## 四、给复习时的自己留提示

> [!TIP] 如何挑测试数据
> 每次看到“大于等于”，先问自己恰好相等时应该走哪个分支。

> [!WARNING] 分数范围
> 这个方法假定输入是 0 到 100 的整数。若分数来自用户输入，先检查范围，再判断是否及格。

```markdown
> [!TIP] 自定义标题
> 这里可以写 **重点** 和 `行内代码`。

> [!WARNING] 注意
> 遇到边界值要单独测试。
```

另外还可以使用 `[!NOTE]`、`[!IMPORTANT]` 和 `[!CAUTION]`。

## 五、画出判断过程

```mermaid
flowchart TD
  A[读取有效分数] --> B{至少 60 分吗}
  B -->|是| C[及格]
  B -->|否| D[不及格]
```

用 `mermaid` 作为代码块语言即可绘图。点开图下方的「查看图表源码」能复制这张图的写法。

**留一道练习**　如果优秀的标准是“超过 90 分”，90 分本身算优秀吗？把 89、90、91 代入上面的表格，再决定用哪个运算符。
