# Design Kit

让 Coding Agent 依据目标项目的设计系统完成页面设计、实现和评审。

当前 **M1** 提供[任务入口](SKILL.md)、[工作流协议](references/workflows/protocol.md)及只读的项目发现脚本。浏览器验收首选 Playwright。默认包位于 [assets/design-systems/default](assets/design-systems/default/README.md)，其 Showcase 仅用于参考和资产自测。

## 在业务项目上试用

从本仓库根目录运行，替换示例路径。使用 Node.js 20.19+ 的 20 系列或 22.12 及以上版本，无需安装 npm 依赖。

```sh
node scripts/detect-project.mjs /path/to/app --stage design
node scripts/detect-project.mjs /path/to/app/src/Page.tsx --stage review
node scripts/detect-project.mjs /path/to/app --stage build --system /path/to/app/brand
```

可以直接让 Coding Agent 读取本仓库的 SKILL.md，指定业务目录与任务。自然语言路由由 Agent 完成。命令行接受 init、design、build、review、update 五个阶段，默认 design。输出 JSON 给出工程线索、设计系统状态和阶段文件路径，不写入目标工程。

- 退出码 0 表示已完成发现，仍需查看设计资产是否存在。
- 退出码 2 表示目标有歧义、属于排除范围或资产解析失败。
- 退出码 1 表示参数、文件读取或工程配置错误。

详见[资产加载策略](references/policies/asset-loading.md)。M1 不自动安装 Skill、初始化工程、升级资产或运行浏览器。后续范围见[开发方案](docs/skill-development-plan.md)。

## 验证

```sh
node --test evals/discovery.test.mjs
node assets/design-systems/default/scripts/validate.mjs
```

自然语言路由试跑及判定方式见[验收说明](evals/rubric.md)。
