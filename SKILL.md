---
name: design-kit
description: >-
  Discover the target web app and its project design system, then select design
  assets and workflow steps for UI design, frontend implementation, visual or
  interaction review, and design system initialization or update planning.
  适用于页面设计、UI 开发与调整、界面评审、项目设计系统接入或更新检查。
  Skip backend-only, infrastructure and unrelated coding tasks.
---

# Design Kit

先识别用户要求的交付物和允许的修改范围。对纯后端、基础设施或无关任务直接退出，不运行发现脚本，不加载设计资产。混合任务仅对 UI 部分使用以下流程。

## 选择执行路径

| 用户目标 | 执行顺序 |
| --- | --- |
| 初始化或继承项目设计系统 | Init |
| 只要方案、交互设计或先做评估 | Design · Full，交付方案后停止 |
| 实现新页面或多页面流程 | Design → Build → Review |
| 调整已有页面、控件或样式 | Build → 局部 Review |
| 只评审 UI | Review，保留源码 |
| 评审并修复 | Review → Build → Review，复查原失败项和受影响路径 |
| 检查或更新设计资产 | Update，只读比较 |

明确要求先出方案、只读或不改代码时保留该边界。实现任务已有明确模式时采用 Quick，在上下文完成决策。复杂流程采用 Full，说明页面关系和关键取舍。已授权实现且没有待决冲突时继续。若同时要求初始化和开发，先检查接入状态。

## 获取当前阶段的上下文

1. 读取[工作流协议](references/workflows/protocol.md)中的当前阶段。将本文件所在目录作为 `KIT`，将用户指定的应用目录或变更文件作为 `TARGET`。未指定时使用业务工作目录。不要在 Skill 目录中寻找目标应用。
2. 从业务工作目录执行下列只读命令。将 `STAGE` 设为当前阶段的小写名。项目明确指定设计系统目录时追加 `--system "绝对目录"`。遵循[资产加载策略](references/policies/asset-loading.md)处理结果。

   ```sh
   node "$KIT/scripts/detect-project.mjs" "$TARGET" --stage "$STAGE"
   ```
3. 按顺序读取本阶段返回的规范，转阶段时只补充新内容。发生路径、清单或文件变更时重新发现。不要把参考组件、示例安装状态或历史验收当作当前应用的事实。
4. 在任何可能修改文件或数据的阶段，先检查[修改边界](references/policies/modification-policy.md)。评审优先使用 Playwright，按实际能力记录证据。

当前版本提供只读发现、阶段选择和上下文解析。使用宿主已有的编码与验证能力完成授权任务。Init 和 Update 目前只做检查与计划，不承诺自动接入或升级。交付时简述已完成内容、实际变更、已验证项和未解决项。仅执行发现时明确说明尚未接入或验收。
