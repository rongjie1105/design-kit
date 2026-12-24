# Init · 继承默认系统

先通过 init 阶段的项目发现确定唯一应用根目录 APP。检查项目的包管理器、主题、组件库、指令和上级设计系统。用户已经选择默认包时沿用，未确定来源时先明确来源。自建或继承上级系统的应用不自动落盘第二份默认包。截图建库及资产升级另行处理。

## 资产接入

```sh
node "$KIT/scripts/init-project.mjs" "$APP" --agent claude
node "$KIT/scripts/init-project.mjs" "$APP" --agent claude --apply
node "$KIT/scripts/validate-assets.mjs" "$APP/design-system"
```

`design-system/` 的哈希基线只覆盖包内受管源文件（`project.json.files`）。`overrides/project.md` 是官方可变覆盖入口，不纳入源哈希：按模板填写项目覆盖后，`validate-assets.mjs` 仍返回 `status: "valid"`（退出码 0），并通过 `projectOverrides.customized: true` 标明项目定制已生效，重复运行 `init-project` 或 `connect-app` 也不会因此冲突。包内受管文件（含 `DESIGN.md`、`theme/`、`components/registry.json`）被修改时才返回 `status: "changed"`（退出码 2）。项目新增已安装公共组件统一登记到 `design-system/project.json` 的 `components` 字段（路径、导出名与导入路径），不要手改包内 `components/registry.json`；避免同时维护两处清单。

选择 codex 写 AGENTS.md，claude 写 CLAUDE.md，both 同时维护两者。纯 Claude Code 环境用 `--agent claude` 避免多写 `AGENTS.md`；纯 Codex 环境用 `--agent codex`；需要同时兼容两者时才用 `--agent both`（默认值为 both，按需显式指定）。第一条只预览。核对拟写入的位置、来源和指令，用户授权初始化且无冲突时才执行第二条。只要方案时到预览为止。脚本保留现有指令区块外内容，完整继承默认系统并记录来源、Skill 协议版本（`source.designKitVersion`）与文件摘要。重复执行未变更时无需写入。显式传入 `$APP` 时应用根固定在该目录，不会把上级非前端目录的 `package.json` 当作目标应用；含 `.claude` 等点开头的工具目录或 `.zip` 归档的新目录仍视为 `empty`。遇到冲突或校验失败时保留现场，报告 `target`、`resolvedApplication`、差异和修复建议（`remediation`），转入只读检查。初始化失败时检查回滚信息，保留提示的恢复目录。

## 应用接入

明确选用默认 React、TypeScript、Vite、Tailwind CSS 4、shadcn/ui 和 npm 的空项目执行下列步骤。已有应用跳过脚手架。

```sh
node "$KIT/scripts/connect-app.mjs" "$APP"
node "$KIT/scripts/connect-app.mjs" "$APP" --apply
cd "$APP"
npm ci
npm run build
npm run preview
```

也可以把资产初始化与脚手架合并为一条幂等命令：`node "$KIT/scripts/init-project.mjs" "$APP" --agent claude --with-app --apply`（不加 `--apply` 时预览资产；首次预览尚未生成 `design-system` 时脚手架部分返回 `pending_init`，落盘后可单独运行 `connect-app.mjs` 预览）。脚本也导出 `planConnect(root)` / `applyConnect(root)`（`connect-app.mjs`）与 `init(root, agent, apply, withApp)`（`init-project.mjs`）、`detect(target, stage, system)`（`detect-project.mjs`），可直接 import 调用而无需起子进程。

预览后核实基础依赖与授权再落盘。脚手架生成的 `package.json` 保留 `dev`、`check`、`build` 和 `preview`（不写入依赖 showcase 目录的 `test` 脚本）。`connect-app` 允许目录中已存在 `.claude`、`.agents`、`.codex`、`.vscode` 等工具目录和 `*.zip` 归档；若已存在 `package.json`，当其依赖版本与脚手架锁文件一致且未改写脚手架脚本时会合并 `scripts` 并幂等覆盖生成（预览中 `packageJsonMerged: true`），否则仍返回 `existing_project` 拒绝覆盖；若与 `package.json` 有关，`packageJsonConflicts` 会列出具体不匹配的依赖版本或脚本字段，`remediation` 给出处理建议。组件复制到业务源码，样式引用本地 design-system，保留许可。脚手架已存在不表示当前应用可运行。依赖安装失败时保留生成结果，报告可重试命令。

已有工程用 inspect-components.mjs 核对实际导入与别名。沿用原组件、主题和包管理器，按授权仅补齐业务所需组件、依赖与样式。检查工作区、TypeScript、Lint 和样式扫描范围，排除继承的 Showcase。未经批准不替换现有主题或库。将已核实的路径记录到 project.json 的 theme 和 components，保留原有 files 和 source。

### 构建前置检查

运行 `npm run build`、`npm run check` 或 `tsc` 前，先检查目标应用的依赖安装状态（如 `node_modules/.bin/tsc`、`node_modules/.bin/vite` 是否存在，以及主题样式所依赖的包是否已安装）。缺失时先在 `$APP` 内按项目包管理器与锁文件安装：npm 工程有 `package-lock.json` 用 `npm ci`，无锁文件用 `npm install`（离线环境可加 `--offline` 复用缓存），其他包管理器按其锁文件对应命令执行。禁止在 `node_modules` 缺失时直接运行构建后把 `tsc/vite: command not found` 当作工程失败。

新版 npm 若输出 `npm warn allow-scripts ... esbuild ... install scripts not yet covered by allowScripts`，先直接运行 `npm run build` 验证：macOS arm64 等平台可能已通过 optional 平台二进制工作。只有构建确实失败时，才按 npm 提示批准 esbuild 的安装脚本（或复用缓存/离线回退方案），不要把这条警告直接判定为工程源码失败。

若用户不允许安装依赖或安装本身失败，保留现场并如实报告原因与可重试命令，工程构建与页面渲染标记为未验证（`not_verified`），不把未执行说成通过或源码缺陷。

## 交付

分别说明资产校验、工程构建与实际页面验证结果。新工程用 Playwright 检查工作台标题、深色模式切换和键盘焦点。已有项目先确认依赖已安装并完成构建，再选择真实路由验证。未采集到证据的项目保留未验证状态。
