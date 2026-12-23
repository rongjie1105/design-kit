# Design Kit · Default Design System 1.0.0

独立、通用的工作区设计资产包。默认 React 19、TypeScript、shadcn/ui 源码组件、Tailwind CSS 4 和 Vite。设计参考为本轮补传的 8 张 Linear 桌面界面截图。没有官方关联，不包含原图、私有品牌数据或远程服务。

**直接体验**　解压后用浏览器打开 `showcase/dist/index.html`。脚本、样式、拉丁字体和许可说明已内嵌。可离线使用。界面为英文，设计文档为中文。

![可交互页面模式库](references/screenshots/01-patterns.png)

## 三分钟走查

1. Patterns 选择 Data，进入 Resource list。选择状态，搜索一个不存在的名称再清除条件。点 New project 先提交空值，再输入名称创建。
2. 修改详情并保存。点 Delete project，分别试试取消和确认。示例只改本页内存数据。
3. Document 行首键入 /，用方向键和 Enter 插入 Markdown。Workbench 收起参考栏并添加一条笔记。⌘ K 或 Ctrl K 打开搜索。
4. Components 查看可操作控件、加载、空态和错误恢复，页面底部可查导入路径。Foundations 展示当前主题的真实颜色。左下角切换深浅色，Settings 调整项目行高。

数据刷新后复位。工作台笔记离页即清空，编辑器只生成文本。没有远程写入、生成式服务、身份验证或真实团队数据。

## 从源码运行

保留目录结构，Showcase 直接读取上级目录的主题和注册表。使用 Node.js 20.19+ 的 20 系列，或 22.12 及以上版本。交付测试使用 Node 24。首次安装需访问 npm，离线预览无需安装。

```sh
cd showcase
npm ci
npm run dev
```

从终端打印的本机地址打开。以下命令同样在 `showcase` 下运行。

|命令|结果|
|---|---|
|`npm run theme`|从唯一变量源再生成两份 CSS|
|`npm run check`|检查资产一致性与 TypeScript|
|`npm run build`|先检查，再生成内嵌离线页与第三方声明|
|`npx playwright install chromium`|仅首次运行浏览器测试且未安装对应浏览器时需要|
|`npm test`|用 Chromium 在本地文件上运行交互测试，截图进入 test-results|
|`DK_BROWSERS=chromium,firefox,webkit npm test`|macOS / Linux 可执行的三引擎测试，需先安装三种浏览器|
|`DK_CAPTURE=1 npm test`|用当前的 Chromium 渲染更新参考截图，先构建再执行|

## 资产入口与集成

|需要|读取|
|---|---|
|机器发现与版本|[manifest.json](manifest.json)|
|设计上下文和优先级|[DESIGN.md](DESIGN.md) 与 [覆盖文件](overrides/project.md)|
|变量、布局、字体、图标|[tokens](foundations/tokens.json) · [布局](foundations/layout.md) · [字体](foundations/typography.md) · [图标](foundations/icons.md)|
|组件源码与用法|[注册表](components/registry.json) · [组件规范](components/guidelines.md)|
|页面、交互和截图证据|[模式索引](patterns/index.md) · [参考索引](references/index.md)|
|验收|[规则](review/rules.json) · [清单](review/checklist.md) · [验证记录](review/verification.md)|

接入其他 React 工程时，先在独立分支或新目录中对照本包源码。按照 `showcase/src/styles.css` 的顺序引入 Tailwind、tw-animate-css、`theme/globals.css` 与 `theme/tailwind.css`。普通 CSS 工程只引入 globals 即可使用变量。为 `@/` 设置 src 别名，复制需要的 ui、common、lib/utils 及对应样式，按 package.json 安装依赖。合并已有基础样式前检查冲突。根元素加 `dark` 切换暗色。该包没有自动写入目标工程的安装器。

tokens 采用 DTCG 风格子集。颜色为 sRGB 对象，尺寸为 px，时长为 ms，别名使用花括号。semantic 是亮色，dark.color 覆盖颜色，component 复用语义引用。编译器只覆盖这里使用的有限类型，未做完整 DTCG 合规认证。修改 primitive 色彩时需同步 hex 和 components，依次执行 theme、build、test。资产检查可直接在包根目录用 `node scripts/validate.mjs` 运行，无需安装依赖。

## 来源与许可

shadcn/ui 代码来源随每一项 upstream 记录，遵循 [MIT 声明](showcase/LICENSE-shadcn.txt)。内嵌 Inter 字体的授权见 [OFL](showcase/LICENSE-Inter.txt)。构建依赖许可汇总位于 `showcase/dist/THIRD-PARTY.md`。复用时保留相应声明。
