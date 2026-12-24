# Design Kit

让 Coding Agent 理解并沿用项目的设计系统，完成 UI 设计、前端实现和页面评审。

Design Kit 是一套本地 Skill 与命令行工具：它会先发现业务工程、现有主题和真实组件，再按任务选择设计、开发、评审或更新检查流程。你可以直接接入已有项目，也可以选用内置的默认设计系统。

**当前版本：v1.0.0 · 许可：MIT · 运行环境：Node.js 20.19+（20 系列）或 22.12+**

![Design Kit 默认设计系统 Showcase](assets/design-systems/default/references/screenshots/01-patterns.png)

> 图为默认设计系统的 Showcase，用于浏览组件和页面模式；它不是业务项目的验收结果。

## 能做什么

| 能力 | 适用任务 | 默认修改行为 |
| --- | --- | --- |
| 项目发现 | 识别应用根目录、技术栈、主题、组件和设计系统状态 | 只读 |
| 设计系统初始化 | 在项目中继承默认设计系统，并接入 Claude Code 或 Codex 指令 | 先预览，`--apply` 后写入 |
| UI 设计 | 输出页面结构、组件选择、交互状态和验收路径 | 只读 |
| 前端实现 | 沿用业务项目的真实组件与样式完成页面或局部调整 | 按授权修改 |
| 页面评审 | 检查源码、布局、交互、截图和可访问性，保留证据 | 只读 |
| 更新检查 | 比较初始化基线、当前项目和本地候选，列出冲突与复验范围 | 只读，不执行升级 |

Design Kit 面向 Web UI 任务，不处理纯后端、基础设施或与界面无关的编码工作。它不是独立的页面生成器，而是为 Coding Agent 提供项目上下文、设计资产和可复验的工作流。

## 前置条件

- 一个能够读取本地 `SKILL.md` 并执行命令的 Coding Agent。
- Node.js 20.19+ 的 20 系列，或 22.12 及以上版本。
- 一个已有 Web 项目；如果要创建默认技术栈的新项目，也可以使用初始化脚手架。
- 如需浏览器评审，目标项目应已安装 Playwright 和 Chromium。Design Kit 不会自动安装浏览器或启动业务服务。

项目发现、资产初始化和更新检查不要求在 Design Kit 仓库根目录安装 npm 依赖。

## 安装

Design Kit 支持两种安装方式：只想在 Codex 或 Claude Code 中直接使用 Skill，选「方式一」；需要阅读源码、修改开发或运行测试，选「方式二」。

### 方式一：单独下载 Skill 包（推荐，无需克隆源码）

从 GitHub Release 下载打包好的 `design-kit.zip`（已包含 `SKILL.md`、`scripts/`、`references/`、`assets/` 等全部运行时文件，解压后即可用，无需 `npm install`）：

- 浏览器下载：打开 [最新 Release 页面](https://github.com/rongjie1105/design-kit/releases/latest)，下载附件 `design-kit.zip`。
- 命令行下载（需要本机已安装 GitHub CLI）：

  ```sh
  # 私有仓库需先执行 gh auth login 登录有权限的账号
  gh release download --repo rongjie1105/design-kit --pattern design-kit.zip
  ```

  仓库公开后也可以直接用 `curl -fL -o design-kit.zip https://github.com/rongjie1105/design-kit/releases/latest/download/design-kit.zip` 下载。

下载后解压，把顶层的 `design-kit/` 目录整体复制到对应客户端的全局 skills 目录：

```sh
unzip design-kit.zip

# Claude Code 全局 Skill（所有项目可用）
mkdir -p ~/.claude/skills
cp -R design-kit ~/.claude/skills/design-kit

# Codex 全局 Skill（所有项目可用）
mkdir -p ~/.agents/skills
cp -R design-kit ~/.agents/skills/design-kit
```

安装后确认路径为下面这样的两层结构（不要多套一层 `design-kit/design-kit/`，也不要只复制 `SKILL.md` 单文件）：

- Claude Code：`~/.claude/skills/design-kit/SKILL.md`
- Codex：`~/.agents/skills/design-kit/SKILL.md`（Codex 官方用户级目录；部分版本也会读取 `~/.codex/skills/design-kit`）

只需要其中一个客户端就只执行对应的 `cp` 命令。若只想在某个业务项目中启用，也可以改为复制到项目根目录的 `.claude/skills/design-kit` 或 `.agents/skills/design-kit`。

安装完成后重启 Claude Code 或 Codex 会话使其重新扫描 Skill。之后可以直接按名称调用：Claude Code 中输入 `/design-kit` 或在任务中说明「使用 design-kit skill」；Codex 中输入 `/skills` 确认已识别，或输入 `$design-kit` 显式调用。未手动指定时，匹配 UI 设计、前端实现和评审的 `description` 也会触发自动加载。

此方式下，将 `KIT` 记为全局安装路径（`~/.claude/skills/design-kit` 或 `~/.agents/skills/design-kit` 的展开绝对路径，例如 `$HOME/.claude/skills/design-kit`），业务项目的绝对路径记为 `APP`。下文命令中的 `/path/to/design-kit` 和 `/path/to/app` 均需替换为对应实际路径。

### 方式二：从源码安装（适合修改开发）

```sh
git clone https://github.com/rongjie1105/design-kit.git
cd design-kit
```

此方式下，将本仓库的绝对路径记为 `KIT`（即上面 `cd design-kit` 后的目录），业务项目的绝对路径记为 `APP`。源码方式默认通过绝对路径读取 `SKILL.md`（见下文快速开始）；如果也希望像方式一一样被客户端按 Skill 自动发现，可以把整个仓库目录复制或软链接到 `~/.claude/skills/design-kit` 或 `~/.agents/skills/design-kit`，软链接方式下 `KIT` 填写链接指向的仓库真实路径。

## 快速开始：在现有项目中完成页面

### 1. 让 Agent 加载 Design Kit

把下面这段任务说明交给 Coding Agent（将 `/path/to/design-kit/SKILL.md` 换成你的 `KIT` 路径加 `/SKILL.md`；已安装到全局 skills 目录时，也可以直接写「使用 design-kit skill（Codex 用 `$design-kit`）」而省略路径）：

```text
请读取 /path/to/design-kit/SKILL.md，并在 /path/to/app 中设计并实现项目列表页。
沿用项目现有组件和主题，覆盖加载、空结果、创建失败与成功状态。
完成后评审实际页面；不要替换现有组件库。
```

Agent 会识别任务阶段，运行只读发现，然后加载该阶段需要的工作流和设计资产。你不需要手动拼接提示词路由。

### 2. 根据需要限定交付边界

```text
# 只要设计方案，不改代码
使用 /path/to/design-kit/SKILL.md，为 /path/to/app 设计设置页。
先交付页面结构、交互状态和组件选择，不要修改文件。

# 调整已有页面
使用 /path/to/design-kit/SKILL.md，优化 /path/to/app 的项目列表窄屏布局。
保留现有功能，只修改相关页面并做局部复验。

# 只评审，不修复
使用 /path/to/design-kit/SKILL.md，评审 /path/to/app 的当前页面。
不要修改源码，报告问题、证据和未验证项。
```

“设计”任务默认停在方案交付；明确要求实现时才进入 Build。只读评审不会因为发现问题而自动修复。

### 3. 可选：手动检查项目发现结果

```sh
node /path/to/design-kit/scripts/detect-project.mjs /path/to/app --stage design
```

命令输出 JSON，包括工程线索、设计系统状态和当前阶段应读取的文件，不会写入目标项目。目标不唯一时需要先明确应用路径，不能靠目录名猜测。

## 可选：为项目接入默认设计系统

适用于希望统一设计资产的新项目，或明确决定继承默认系统的已有项目。已有项目不会因此被要求迁移组件库。

### 1. 预览并应用初始化

```sh
# 预览：检查目标、来源和拟写入内容
node /path/to/design-kit/scripts/init-project.mjs /path/to/app --agent both

# 确认预览结果后再写入
node /path/to/design-kit/scripts/init-project.mjs /path/to/app --agent both --apply

# 校验接入后的设计资产
node /path/to/design-kit/scripts/validate-assets.mjs /path/to/app/design-system
```

`--agent` 可选 `claude`、`codex` 或 `both`。初始化会写入 `design-system/` 和相应 Agent 指令，保留已有业务源码及指令区块外的自定义内容。项目级定制优先放在 `design-system/overrides/project.md`，不要直接修改受管资产来覆盖项目差异。

### 2. 仅在新空项目中生成默认应用

默认技术栈为 React、TypeScript、Vite、Tailwind CSS 4 和 shadcn/ui。已有业务工程跳过此步骤。

```sh
node /path/to/design-kit/scripts/connect-app.mjs /path/to/app
node /path/to/design-kit/scripts/connect-app.mjs /path/to/app --apply

cd /path/to/app
npm ci
npm run build
npm run preview
```

重复接入不会覆盖已编辑的页面。构建通过只说明工程可构建，实际页面仍需进行浏览器验证。

## 评审实际业务页面

先按目标项目的方式启动业务页面，再在任意目录通过 `KIT` 的绝对路径运行评审脚本：

```sh
node /path/to/design-kit/scripts/browser-review.mjs http://127.0.0.1:5173 \
  --project /path/to/app \
  --out /path/to/app/artifacts/design-kit/run-1
```

输出目录会保存报告和截图。每次复验使用新目录；需要与上次结果比较时追加 `--previous /path/to/app/artifacts/design-kit/run-1/report.json`。

自动脚本覆盖三项检查：

- `TOK-002`：业务源码中的硬编码颜色线索。
- `LAY-001`：页面与指定容器的布局溢出。
- `INT-002`：创建表单的空白提交、关闭和焦点恢复；需要提供页面选择器配置。

其余规则仍需结合实际页面补充人工检查。没有可用浏览器时，未执行的渲染和交互检查会标记为未验证，不会把构建成功当作页面验收通过。配置和复验方法见 [Review 工作流](references/workflows/review.md)。

## 检查本地设计系统更新

```sh
# 继承默认系统的项目：候选默认为当前 Design Kit 自带版本
node /path/to/design-kit/scripts/check-update.mjs /path/to/app

# 自建系统或指定本地上游
node /path/to/design-kit/scripts/check-update.mjs /path/to/app \
  --candidate /path/to/candidate/design-system
```

该命令只比较初始化基线、当前项目和本地候选，报告文件归属、内容差异、冲突和建议复验范围。它不联网、不合并、不升级，也不修改项目源码或锁文件。

## 默认设计系统

内置 `default@1.0.0` 提供主题变量、组件源码、页面模式、评审规则和离线 Showcase。它可以直接体验，也可以作为项目的继承起点。

- 打开 `assets/design-systems/default/showcase/dist/index.html` 可离线浏览 Showcase。
- 资产说明与源码运行方法见 [Default Design System](assets/design-systems/default/README.md)。
- Showcase 仅用于参考和资产自测，不应替代真实业务页面验收。

## 工作方式与安全边界

- **先发现，再执行**：Agent 先确认唯一业务应用和当前设计系统，不把示例资产当成项目事实。
- **默认只读或预览**：发现、设计、评审和更新检查不写业务源码；初始化与脚手架需显式 `--apply`。
- **沿用现有工程**：不因为默认包使用某个组件库，就要求已有项目迁移。
- **保留验证边界**：分别报告资产校验、工程构建和页面验证结果，未执行项明确标记为未验证。
- **更新不等于升级**：Update 只给出本地比较结果，不自动下载或应用变更。

## 文档导航

| 文档 | 内容 |
| --- | --- |
| [SKILL.md](SKILL.md) | Agent 任务入口与阶段路由 |
| [Init](references/workflows/init.md) | 设计系统初始化、应用接入与冲突处理 |
| [Design](references/workflows/design.md) | 页面方案、组件选择和交互状态 |
| [Build](references/workflows/build.md) | 前端实现与修改边界 |
| [Review](references/workflows/review.md) | 浏览器取证、规则判读与复验 |
| [Update](references/workflows/update.md) | 本地更新比较与冲突报告 |
| [资产加载策略](references/policies/asset-loading.md) | 设计资产的选择与加载顺序 |

## 开发与验证

以下命令面向维护者，不是使用 Design Kit 的前置步骤：

```sh
node --test evals/*.test.mjs
node scripts/validate-assets.mjs
node evals/integration.mjs --offline
git diff --check
```

开发计划、验证记录和双客户端评估已独立保存：

- [验收口径与评估方法](evals/rubric.md)
- [M1–M5 验证记录](docs/m1-m5-verification-20261223.md)
- [双客户端试跑记录](docs/m5-client-trials-20261224.md)

评估结果只代表对应提交、模型后端和运行环境中的证据，不应作为所有环境的统一效果承诺。

## License

[MIT](LICENSE) © 2026 RONGJIE YE
