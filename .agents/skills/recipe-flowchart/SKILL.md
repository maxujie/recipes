---
name: recipe-flowchart
description: Turn a Markdown recipe into a Mermaid flowchart. Use when adding, refreshing, or reviewing a recipe’s 流程图 section.
---

# 食谱流程图

读取食谱的标题、元信息、食材表、编号步骤和可选备注。在步骤之后、备注之前添加或替换 `## 流程图`，其下放一个带 `mermaid` 标识的围栏代码块。输入只有粘贴文本时，返回该 Markdown 小节。保持食谱正文、用量、营养数据与最后修改时间原样。

## 画图

- 通常使用 `flowchart TD`。若独立的编号步骤分别处理主食和酱汁等，用 `subgraph` 分组并用 `flowchart LR`，在实际合并的步骤汇合。保留原步骤编号，在各分支内按原顺序连线。
- 食材表每行一个胶囊节点，如 `tomato(["🍅 番茄<br/>×2 / 约 300 g"])`。沿用食材图标；无图标时省略。可缩短用量的文字，保留数值、约数和可选条件。
- 每个编号步骤一个矩形节点，如 `s4["4. 炒番茄<br/>中火 · 4–5 分钟"]`。用原语言概括动作和影响结果的火力、时间或温度，只使用原文信息。
- 食材连向首次使用的步骤。顺序步骤使用实线。跨过一个或多个步骤后才用到的中间产物，用带产物名的虚线标出，如 `s1 -. "切好的番茄" .-> s4`。
- 末尾用六边形，如 `done{{"🍛 上桌"}}`。连入最后一步及仅在上桌时配用的成品主食。需要在步骤中煮制或拌入的主食按实际使用步骤连线。
- 若步骤明确使用了食材表中缺少的食材，在图中补节点并向用户指出；数量缺失时标「用量未注明」。同一食材的别名和步骤产生的中间产物沿用已有来源。
- ID 使用 ASCII 字母、数字或下划线，避开 `end`。所有节点、分组和边标签用双引号包住。标签内的字面双引号用 `#quot;`。只用 `<br/>` 换行。
- 用 `class` 为各节点应用下列三种样式。

```mermaid
flowchart TD
  tomato(["🍅 番茄<br/>×2"]) --> s1["1. 炒番茄<br/>中火"]
  s1 --> done{{"🍽️ 上桌"}}
  classDef ing fill:#f5ead3,stroke:#b69761,color:#282922
  classDef step fill:#e8efe2,stroke:#82966f,color:#282922
  classDef final fill:#3e5337,stroke:#3e5337,color:#fff
  class tomato ing
  class s1 step
  class done final
```

## 验证

核对所有食材、编号步骤、首次使用和跨步依赖。优先用 `mmdc -i in.mmd -o out.svg` 检查；没有 CLI 时用可用的 Mermaid 解析器或浏览器检查。报告修改的食谱路径和需要确认的假设。
