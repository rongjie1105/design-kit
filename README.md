# Design Kit

让 Coding Agent 依据目标项目的设计系统完成页面设计、实现和评审。

当前 **M1–M5 开发范围**提供[任务入口](SKILL.md)、[工作流协议](references/workflows/protocol.md)、只读项目发现与本地更新比较，以及双客户端离线评估工具。浏览器验收首选 Playwright。默认包位于 [assets/design-systems/default](assets/design-systems/default/README.md)，其 Showcase 仅用于参考和资产自测。真实 Codex 与 Claude Code 双客户端试跑尚未执行，不能据此声称发布验收通过。

## 在业务项目上试用

从本仓库根目录运行，替换示例路径。使用 Node.js 20.19+ 的 20 系列或 22.12 及以上版本，只读发现无需安装 npm 依赖。

```sh
node scripts/detect-project.mjs /path/to/app --stage design
node scripts/detect-project.mjs /path/to/app/src/Page.tsx --stage review
node scripts/detect-project.mjs /path/to/app --stage build --system /path/to/app/brand
```

可以直接让 Coding Agent 读取本仓库的 SKILL.md，指定业务目录与任务。自然语言路由由 Agent 完成。命令行接受 init、design、build、review、update 五个阶段，默认 design。输出 JSON 给出工程线索、设计系统状态和阶段文件路径，不写入目标工程。

- 退出码 0 表示已完成发现，仍需查看设计资产是否存在。
- 退出码 2 表示目标有歧义、属于排除范围或资产解析失败。
- 退出码 1 表示参数、文件读取或工程配置错误。

详见[资产加载策略](references/policies/asset-loading.md)。

## 初始化

在已存在的目标目录上操作。命令默认预览，确认目标和来源后再加 `--apply`。应用接入与资产继承分开执行。

```sh
node scripts/init-project.mjs /path/to/app --agent both
node scripts/init-project.mjs /path/to/app --agent both --apply
node scripts/validate-assets.mjs /path/to/app/design-system
```

[Init](references/workflows/init.md) 保留项目自定义内容。已选用默认技术栈的新项目可继续生成 React、TypeScript、Vite、Tailwind CSS 4 和 shadcn/ui 工程。目标目录已含业务源码、工程配置或其他非白名单文件时，脚本保留原工程，按现有技术栈接入。

```sh
node scripts/connect-app.mjs /path/to/app
node scripts/connect-app.mjs /path/to/app --apply
cd /path/to/app
npm ci
npm run build
```

生成工程中的组件导入使用本应用的 `src/`，主题直接引用继承包中的 CSS。构建后打开应用的 `dist/index.html`，检查深色模式与按钮。重复接入不会覆盖已编辑的页面。

## 设计、开发与评审

[Design](references/workflows/design.md) 和 [Build](references/workflows/build.md) 指导 Agent 选择模式、核实真实组件并完成代码改动。回到本仓库根目录执行以下检查。将示例 URL 换成已运行的业务页面，或使用目标项目中单文件构建产物的绝对 file URL。

```sh
node scripts/inspect-components.mjs /path/to/app
node scripts/browser-review.mjs http://127.0.0.1:5173 --project /path/to/app --out /path/to/app/artifacts/design-kit/run-1
```

[Review](references/workflows/review.md) 优先使用目标项目中的 Playwright 和 Chromium。自动检查覆盖 TOK-002、LAY-001 和 INT-002，分别检查源码颜色、布局溢出和创建交互。按页面提供 `--config` 选择器，参考[项目列表配置](evals/fixtures/projects/review.json)。其余适用规则按[报告模板](assets/templates/review-report.md)补充。退出码 2 表示存在错误，3 表示验证未完成。复验使用新目录，并通过 `--previous` 引用原报告。

## 本地更新检查

[Update](references/workflows/update.md) 只读比较初始化基线、当前项目与本地候选，输出文件归属、冲突、版本关系和复验范围。它不下载、合并或升级，不改 `project.json`、项目指令、业务源码或锁文件，也不执行项目与候选包脚本。

```sh
# 继承 default 的项目：候选默认为当前 Skill 自带版本
node scripts/check-update.mjs /path/to/app

# 自建系统或需要指定本地上游：显式提供设计系统目录
node scripts/check-update.mjs /path/to/app --candidate /path/to/candidate/design-system
```

退出码 0 表示完整比较且无冲突，2 表示存在冲突，3 表示缺少基线/候选或身份不匹配，1 表示参数或非法输入。自建系统没有明确候选时只报告现状。版本新旧与内容差异独立判断；没有远端查询，不声称已经是最新版。`overrides/project.md` 等覆盖项需要人工核对，主题或共享组件差异会增加跨页面和深浅色复验建议。

## 双客户端离线评估

保留原有 11 个基础用例，E09 展开为冲突和缺失基线两个任务。盲导出只包含原始任务和项目描述，不包含 `route`、`expect` 或评分细则：

```sh
node evals/export-cases.mjs
# 仅在受测 Skill 与当前提交一致时使用 HEAD
node evals/export-cases.mjs --skill-commit "$(git rev-parse HEAD)" --out /path/to/new-or-empty/export
node evals/score.mjs /path/to/RESULTS.json
```

导出时用 `--skill-commit` 指定实际受测的完整 Git SHA。省略此参数时，导出文件和仓库[结果模板](evals/results.template.json)中的提交号为占位符，评分器会阻止这些记录计分。未提交的改动不属于 HEAD。

维护者应在隔离空间分别运行 Codex 与 Claude Code，使用相同基线和每次独立的项目副本，至少覆盖 E03、E05、E07、E09 两个场景及 E10。自然触发与显式调用分开记录。评分器检查完整有序路由、证据、计数、工作区独立性及阻断项。测试模式结果只标为 `test_only`，不得冒充实测。字段与指标定义见[验收说明](evals/rubric.md)。

## 统一验证

```sh
node --test evals/*.test.mjs
node scripts/validate-assets.mjs
node evals/integration.mjs --offline
git diff --check
```

集成检查在独立临时目录里安装依赖、构建工作台和项目列表，注入颜色问题后修复并复验。可追加 `--offline` 复用 npm 缓存、`--keep` 保留临时目录。浏览器检查未完成时退出码为 3。真实双客户端验证缺失时只能报告开发完成，不能报告发布验收通过。自然语言试跑参见[验收说明](evals/rubric.md)，后续范围见[开发方案](docs/skill-development-plan.md)。
