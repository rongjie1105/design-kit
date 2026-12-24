# Design Kit · Default

V1.0.0 ｜ 通用工作区 ｜ React + TypeScript + shadcn/ui

界面需要让人快速找到对象、看清状态、完成操作。保留安静的灰色外壳，用浅色工作面承载内容。高频动作保持紧凑，长文和编辑区保留留白。此设计受用户提供的 Linear 界面启发，是独立实现，无官方隶属关系。

## 进入任务

先读同目录的 `manifest.json` 和 `overrides/project.md`。再按下面的任务选择材料。本文中的路径都相对资产包根目录。

|任务|先读|需要时再读|
|---|---|---|
|Design|`patterns/index.md`、`foundations/layout.md`、`components/registry.json`|选中的页面模式、字体、图标和参考记录|
|Build|`foundations/tokens.json`、`components/guidelines.md`、注册表、交互规范|引入两份主题样式，查看对应 Showcase 源码|
|Review|`review/rules.json`、`review/checklist.md`、变量、组件和交互规范|对照本次实际截图和 `references/index.md`，记录未验证项|

## 约束等级与冲突处理

- **MUST** 使用注册表中的现有公共组件和 shadcn/ui 源码。颜色走语义变量。公共主题变更从 tokens 开始，重新生成 CSS 并验收两种模式。未经确认不引入替代组件库，不修改全局基准。
- **MUST** 关键状态有文字或形状提示，图标按钮有可访问名称。不可逆操作用 AlertDialog 明确对象与后果，默认聚焦取消。保持键盘路径和窄屏可用性。
- **SHOULD** 每一处操作上下文只强调一个主动作。先用对齐、间距、字重和分隔线组织内容。卡片适用于可独立选择的对象，避免多层容器和装饰性渐变。
- **MAY** 根据任务启用属性列、阅读模式、紧凑行高或分屏。不要仅因模板中存在某个区域就强制展示。

处理冲突时先检查已明确批准且范围匹配的 MUST 例外，再执行其余 MUST。项目覆盖优先于 SHOULD 和 MAY。同等级具体约束优先。无法消除的冲突应报告，不凭截图推翻结构化约束。

## 资产边界

L1 由本文定义。L2 的最终值取自 `foundations/tokens.json`，使用方法见 `foundations/typography.md`、`foundations/layout.md`、`foundations/icons.md`。`theme/globals.css` 和 `theme/tailwind.css` 是生成物。L3 由 `components/registry.json` 和 `components/guidelines.md` 定义，确切 API 以实际导出为准。L4 见 `patterns/page-patterns.md` 和 `patterns/interaction-patterns.md`。L5 以 `review/rules.json` 为准。参考图只用于解释出处，证据等级见 `references/observations.json`。

版本分别记录。schemaVersion 管资产协议，version 管本系统，designKitVersion 记录捆绑的 Design Kit Skill 版本（与包根 `VERSION` 一致）；仅在独立分发资产且未捆绑 Skill 时允许为 null。
