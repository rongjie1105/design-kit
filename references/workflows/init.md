# Init · 继承默认系统

先通过 init 阶段的项目发现确定唯一应用根目录 APP。检查项目的包管理器、主题、组件库、指令和上级设计系统。用户已经选择默认包时沿用，未确定来源时先明确来源。自建或继承上级系统的应用不自动落盘第二份默认包。截图建库及资产升级另行处理。

## 资产接入

```sh
node "$KIT/scripts/init-project.mjs" "$APP" --agent both
node "$KIT/scripts/init-project.mjs" "$APP" --agent both --apply
node "$KIT/scripts/validate-assets.mjs" "$APP/design-system"
```

选择 codex 写 AGENTS.md，claude 写 CLAUDE.md，both 同时维护两者。第一条只预览。核对拟写入的位置、来源和指令，用户授权初始化且无冲突时才执行第二条。只要方案时到预览为止。脚本保留现有指令区块外内容，完整继承默认系统并记录来源与文件摘要。重复执行未变更时无需写入。遇到冲突或校验失败时保留现场，报告受影响路径和差异，转入只读检查。初始化失败时检查回滚信息，保留提示的恢复目录。

## 应用接入

明确选用默认 React、TypeScript、Vite、Tailwind CSS 4、shadcn/ui 和 npm 的空项目执行下列步骤。已有应用跳过脚手架。

```sh
node "$KIT/scripts/connect-app.mjs" "$APP"
node "$KIT/scripts/connect-app.mjs" "$APP" --apply
cd "$APP"
npm ci
npm run build
```

预览后核实基础依赖与授权再落盘。组件复制到业务源码，样式引用本地 design-system，保留许可。脚手架已存在不表示当前应用可运行。依赖安装失败时保留生成结果，报告可重试命令。

已有工程用 inspect-components.mjs 核对实际导入与别名。沿用原组件、主题和包管理器，按授权仅补齐业务所需组件、依赖与样式。检查工作区、TypeScript、Lint 和样式扫描范围，排除继承的 Showcase。未经批准不替换现有主题或库。将已核实的路径记录到 project.json 的 theme 和 components，保留原有 files 和 source。

### 构建前置检查

运行 `npm run build`、`npm run check` 或 `tsc` 前，先检查目标应用的依赖安装状态（如 `node_modules/.bin/tsc`、`node_modules/.bin/vite` 是否存在，以及主题样式所依赖的包是否已安装）。缺失时先在 `$APP` 内按项目包管理器与锁文件安装：npm 工程有 `package-lock.json` 用 `npm ci`，无锁文件用 `npm install`（离线环境可加 `--offline` 复用缓存），其他包管理器按其锁文件对应命令执行。禁止在 `node_modules` 缺失时直接运行构建后把 `tsc/vite: command not found` 当作工程失败。

若用户不允许安装依赖或安装本身失败，保留现场并如实报告原因与可重试命令，工程构建与页面渲染标记为未验证（`not_verified`），不把未执行说成通过或源码缺陷。

## 交付

分别说明资产校验、工程构建与实际页面验证结果。新工程用 Playwright 检查工作台标题、深色模式切换和键盘焦点。已有项目先确认依赖已安装并完成构建，再选择真实路由验证。未采集到证据的项目保留未验证状态。
