---
name: recipe-illustration
description: Create native SVG illustrations of finished dishes for this recipe site. Use for newly added recipes, recipes missing artwork, or explicit requests to redraw.
---

# 食谱成品插画

读完食材、步骤和备注，选出成品最有辨识度的两三个特征，例如手拉粗面被筷子挑起、豆腐切块浸在红油里、饺子皮上的褶。用食材的形态、火候造成的色泽或上桌动作表现具体菜式。依照食谱使用配料和装饰。可选装饰可以画入，替代版本取食谱的默认做法。

采用统一的暖色背景、柔和阴影和克制的线条。用不规则轮廓、少量高光和叠放表现质感与前后关系。优先让菜式在手机封面尺寸就容易辨认，构图避免关键食材靠边。参考 `images/stir-fried-latiao.svg` 的细节层次，按菜式选合适的视角和餐具。

输出真正的矢量 SVG，使用 `viewBox="0 0 640 424"`，含中文标题和有意义的简短描述。保留可读源码，可用 `defs` 和本地 `use` 复用形状。只依赖文件内的图形，不嵌位图、脚本、外部字体或外部资源。合理使用纹理，控制节点数量。使用简短的英文连字符文件名，保存到 `images/`。

在对应食谱的元信息里写 `- 成品插画：[菜名成品示意](../images/dish-name.svg)`，并保留原有的「展示图标」供缺图或加载失败时使用。更新食谱时沿用已有插画和链接，只有用户明确要求重画时才重画。

在约 320 px 的预览中检查辨识度、边界和配料。确认 SVG 能独立加载，相对链接正确，首页和详情页都能显示。
