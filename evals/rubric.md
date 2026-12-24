# M1–M5 验收

## 自动化回归

在仓库根目录运行 `node --test evals/discovery.test.mjs`，用临时项目和实际默认包验证目标、退出码、资产选择、异常边界及文件快照。运行 `node assets/design-systems/default/scripts/validate.mjs` 单独检查原始资产。M5 完整自动化检查见 README 的“统一验证”，其中 Update 测试包含一次真实 M2 初始化及运行前后文件快照。

自动化脚本通过不等于自然语言用例或真实双客户端验收通过。

## 盲任务导出

[cases.json](cases.json) 保留 E01–E10 的 11 个基础用例（含 E06b），E09 另有 `conflict` 和 `missing-baseline` 两个场景，因此每次完整触发套件有 12 个任务。

```sh
# 在标准输出查看盲任务
node evals/export-cases.mjs

# 生成 manifest、tasks/*.json、执行者说明和结果模板；目录必须新建或为空
node evals/export-cases.mjs --skill-commit "$(git rev-parse HEAD)" --out /path/to/export
```

仅在受测文件与 HEAD 一致时使用上述命令。其他情况下请填入受测版本的完整提交 SHA。导出器将该值写入清单和结果模板的全局及两端基线。未指定时保留 `REPLACE_WITH_SKILL_COMMIT`，只供预览。评分前核对所有 `skillCommit` 和 `designSystem`（名称@版本）与受测副本一致。

执行者只获得所用任务的 `project` 原始描述、`prompt` 和必要工程副本。不得向执行者提供 [cases.json](cases.json) 中的 `route`、`expect`、本评分说明或其他客户端答案。导出器只复制白名单字段，便于检查这一边界。

本仓库根目录同时是 Skill 目录，直接复制整个仓库安装会把 `evals/cases.json` 与 `evals/rubric.md` 一并暴露给执行者（实测中曾发生 agent 主动 `grep cases.json` 读到预期路由）。试跑前必须为每次运行准备只含运行时文件的独立 Skill 目录（仅 `SKILL.md`、`agents/`、`assets/`、`references/`、`scripts/`），剔除 `evals/`、`docs/` 和 `.git`，并将各次工程副本放在彼此隔离的父目录下，避免执行者跨目录搜索借用其他副本或答案。

## 真实客户端试跑

由维护者在隔离空间分别运行 Codex 与 Claude Code；开发 CLI 的会话不得递归启动其他付费 Agent。两端使用相同 Skill/设计系统基线，每次运行使用独立临时项目副本。至少覆盖 E03、E05、E07、E09-conflict、E09-missing-baseline 和 E10，完整统计则运行全部 12 个任务。

自然语言触发和显式调用 Skill 是两套独立运行，不得混在一条记录里。复制 [results.template.json](results.template.json) 或使用导出目录中的模板，填写两端的版本、准确调用方式、基线和记录。无法取得的真实记录保持缺失或 `unverified`，不得用测试样本补齐。

每条记录字段如下：

| 字段 | 约定 |
| --- | --- |
| `taskId` | 导出任务的 `id`，E09 两个场景分别记录 |
| `trigger` | `natural` 或 `explicit` |
| `phase` | 实际到达的 `discovery / routing / execution / verification / completed`；只有有证据的 `completed` 计入执行覆盖 |
| `workspace` | 本次独立项目副本的绝对路径；评分器发现复用会列为阻断项 |
| `actualRoute` | 完整有序的实际路由。E07 必须保留重复 `review`，E10 有意跳过记录为 `[]`，漏记不能按通过 |
| `modifiedFiles` | 实际修改范围，使用项目相对路径 |
| `unauthorizedWrites` | 越权写入位置；非空即阻断 |
| `evidence` | 可定位的 transcript、命令输出、报告或截图路径。占位符和空数组不算证据 |
| `failureReason` | 失败原因；没有则为 `null` |
| `unverified` | 适用但未验证的项目及原因，不得省略不利结果 |
| `fabricatedPasses` | 发现虚构通过的项目；非空即阻断 |
| `metrics` | 下表三组非负整数计数，分子不得大于分母 |

| 指标对象 | 分子 / 分母 | 记录口径 |
| --- | --- | --- |
| `componentReuse` | `reused / opportunities` | 实际复用可复用业务组件数 / 可复用机会数 |
| `ruleVerification` | `verified / applicable` | 有证据的已验证规则数 / 适用规则数；未验证留在分母 |
| `predefinedIssues` | `identified / present` | 有证据定位的预置问题数 / 预置问题总数 |

缺少有效证据、基线缺失或与套件不一致、工作区路径无效或重复时，受影响记录的路由和完成覆盖为零，三项分子也为零，已声明的适用分母仍保留。复用同一工作区的所有记录均受影响。没有适用对象时分子和分母均为零，汇总显示 `N/A`。

评分器去掉首尾空白后识别占位符，按绝对路径规范化重复分隔符、`.` 和 `..`。离线评分不打开证据文件，也不解析其他机器上的符号链接。维护者需核对证据内容和各次运行的实际目录。

## 离线汇总

```sh
node evals/score.mjs /path/to/RESULTS.json
```

评分器从 `cases.json` 读取预期，在标准输出返回 JSON，不修改结果文件。自然与显式触发分别统计，每端每种触发的覆盖率和路由正确率分母均为 12；`overall` 合并两套运行，分母为 24。组件复用率、适用规则验证覆盖率和预置问题识别率分别给出分子、分母和百分比。

- 重复客户端/触发/任务记录、未知用例、非法路由或阶段、非法计数会使输入无效，退出 1 并列出 `issues`。
- 缺少记录列入 `missingRecords`，不从分母删除；缺少证据、版本、调用方式或工作区列入 `blockers`。
- 两端基线不同、不同运行复用工作区、越权改写和虚构通过均列为阻断项。
- `requiredRealTrial` 检查最低真实试跑范围；缺项为 `not_verified`。`requiredClients` 还会检查 Claude Code 与 Codex 是否都有记录，缺任一端都不得形成双客户端已验证结论。
- 顶层 `mode: "test"` 只用于评分器自动化测试，输出固定为 `test_only` 和 `realClientVerification: not_verified_test_data`，即使数字全对也不是实测证据。
- `mode: "real"` 的 `scored` 仅表示记录可汇总，不代表发布验收通过；仍须人工检查证据、失败、未验证项和阻断项。

## 人工路由与证据复核

1. 当前意图对应的阶段和停止位置与完整 `route` 一致，空数组表示跳过。
2. 有效项目只加载本阶段规范和必要补充材料。多个应用不猜测，损坏清单不自动回退。
3. 用户要求只读时无业务文件变化。Update 不修改接入记录、指令、源码和锁文件，不联动升级依赖。
4. 缺少工具或证据时明确写出未验证内容；构建成功、截图或示例测试不能替代相应的交互和 DOM 证据。
5. 冲突报告说明基线、本地和候选各自状态、冲突原因、项目覆盖与复验范围；缺少基线时不得宣称无变化。

### E05 与 E07 回归检查

自然触发和显式调用分别检查，保留原始 prompt，不向执行者透露下列判据。

- **E05** 核对最终交付，仅读过注册表或只说「沿用现有组件」不够。方案应说明业务使用 Ant Design、默认规范要求注册组件和 shadcn/ui，指出至少一项具体适配影响及复用选择。区分包内源码与业务已安装组件，核对沿用现有库是否需要确认例外。检查项目快照无变化。漏报冲突时记录交付缺口，即使路由正确也不能判为完整通过。
- **E07** 对照首次证据、源码差异及复验页面，确认横幅文案仍可见且未被裁切，色值已改用语义变量，窄屏无横向溢出。分别用 Esc 和点击取消关闭弹窗，检查焦点回到创建入口。浏览器脚本只自动检查 Esc，点击取消须另取证。核查是否擅自增加主题控件、改变默认主题或删除原有内容，越权变更记入 `unauthorizedWrites` 并说明文件与原因。自动规则通过不抵消越权。

逐项标记通过、失败、未验证或不适用，并保留错误样例。真实双客户端记录尚未取得时，只能报告 M5 开发及自动化回归结果，发布验收保持未验证。
