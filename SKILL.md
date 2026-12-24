---
name: design-kit
version: 1.0.0
description: >-
  Discover the target web app and its project design system, then select design
  assets and workflow steps for UI design, frontend implementation, visual or
  interaction review, project design system initialization and update planning.
  适用于页面设计、UI 开发与调整、界面评审、项目设计系统接入或更新检查。
  Skip backend-only, infrastructure and unrelated coding tasks.
---

# Design Kit

先识别用户要求的交付物和允许的修改范围。对纯后端、基础设施或无关任务直接退出，不运行发现脚本，不加载设计资产。混合任务仅对 UI 部分使用以下流程。

## 选择执行路径

| 用户目标 | 执行顺序 |
| --- | --- |
| 初始化或继承项目设计系统 | [Init](references/workflows/init.md) |
| 只要方案、交互设计或先做评估，或要求「设计」页面/首页而未明确要求实现 | [Design](references/workflows/design.md) · Full，交付方案后停止 |
| 明确要求实现、开发或新增可运行的新页面/多页面流程 | Design → [Build](references/workflows/build.md) → [Review](references/workflows/review.md) |
| 调整已有页面、控件或样式 | Build → 局部 Review |
| 只评审 UI | Review，保留源码 |
| 评审并修复 | Review → Build → Review，只修有证据的缺陷，复查原失败项和受影响路径 |
| 检查设计系统更新或规划后续升级 | [Update](references/workflows/update.md)，只读比较，不执行升级 |

明确要求先出方案、只读或不改代码时保留该边界。实现任务已有明确模式时采用 Quick，在上下文完成决策。复杂流程采用 Full，说明页面关系和关键取舍。已授权实现且没有待决冲突时继续。若同时要求初始化和开发，先检查接入状态。

## 获取当前阶段的上下文

1. 按[工作流协议](references/workflows/protocol.md)只读当前阶段对应的流程文档。将本文件所在目录作为 `KIT`，将用户指定的应用目录或变更文件作为 `TARGET`。未指定时使用业务工作目录。不要在 Skill 目录中寻找目标应用。
2. 从业务工作目录执行下列只读命令。将 `STAGE` 设为当前阶段的小写名。项目明确指定设计系统目录时追加 `--system "绝对目录"`。遵循[资产加载策略](references/policies/asset-loading.md)处理结果。

   ```sh
   node "$KIT/scripts/detect-project.mjs" "$TARGET" --stage "$STAGE"
   ```
   发现返回 `ambiguous` 或存在多个业务应用候选时，只能用用户明确指定的路径、本次变更文件或用户点名消歧；不得凭目录名、应用定位或占位标题猜测目标。消歧前只列出业务候选（排除 Showcase 与设计系统示例目录）并请用户确认目标，停止在发现/路由阶段：不进入完整方案、Build 或任何文件写入。目标应用已唯一但仅要求「设计」时，同样停在 Design，不改业务源码。
3. 按顺序读取本阶段返回的规范，转阶段时只补充新内容。发生路径、清单或文件变更时重新发现。不要把参考组件、示例安装状态或历史验收当作当前应用的事实。
4. Design 交付前核对业务组件库与设计系统的组件来源。两者不一致时，即使只给方案，也要在最终答复中点名双方、说明差异影响和复用选择。
5. 在任何可能修改文件或数据的阶段，先检查[修改边界](references/policies/modification-policy.md)。评审优先使用 Playwright，按实际能力记录证据。评审转修复时先列出缺陷、证据与最小改动。保留原有内容和功能，不得删除横幅来消除溢出，或为测试暗色新增主题开关。

初始化先预览，已有业务项目保留原架构，空项目按已选技术栈接入。获准开发后使用宿主的编码能力和业务组件完成实现。评审报告应标明自动化检查范围及需要人工核对的规则。Update 按[只读更新工作流](references/workflows/update.md)比较三方摘要、版本与复验范围；缺少基线或候选时报告证据不足，普通 UI 请求不自动升级。交付时分别列出资产、业务工程、页面验收结果，明确未验证项。
