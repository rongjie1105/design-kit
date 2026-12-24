# Update · 本地资产只读比较

## 目标与边界

回答“哪个文件由谁改动、哪些存在冲突、下一次需要复验什么”。比较初始化基线 B、当前项目文件 L 和本地候选文件 C，分别报告版本关系与内容差异。Skill 执行协议、项目 Design System 和业务组件依赖分开管理；本流程不升级其中任何一项。

只读检查不得修改 `project.json`、用户指令、业务源码、主题、组件或锁文件，不得下载、合并、安装依赖或运行项目和候选包脚本。普通 UI 设计、开发和评审请求不得自动进入升级；即使用户问“有没有更新”，本流程也只比较，不落盘。

## 前置条件与入口

先通过 Update 阶段发现唯一业务应用，确认使用哪个项目设计系统。多应用无法消歧时只询问目标应用，不猜测候选。发现阶段若因当前清单或入口被删除而返回 `invalid`，不得回退到其他系统；仍可在已经明确的同一应用根目录运行下面的只读比较，以保留删除证据。以 Skill 所在目录为 `KIT`、唯一应用根目录为 `APP`：

```sh
node "$KIT/scripts/detect-project.mjs" "$APP" --stage update
node "$KIT/scripts/check-update.mjs" "$APP"
node "$KIT/scripts/check-update.mjs" "$APP" --candidate "/path/to/local/design-system"
```

`TARGET` 必须是业务应用根目录。脚本沿用项目发现的范围，在 Git 仓库、工作区或最近的项目标记处停止向上查找。只检查最近的 `design-system/`，缺少接入记录时不会转用上级系统。显式候选必须是本地设计系统目录，候选根目录本身也不能是符号链接。

- 只有 `source.name` 为 `default` 的继承项目，省略 `--candidate` 时才使用当前 Skill 自带的默认包。
- 自建系统必须明确提供候选；否则只报告当前版本、文件数和可确定的本地差异，不套用默认包升级建议。
- 基线来自项目 `project.json` 的 `schemaVersion`、`source.name`、`source.version` 和 `files`。候选版本来自候选 `manifest.json`，当前清单版本单独报告。
- 候选按协议 1.0.0 静态校验名称、版本、加载键、引用、JSON 和文件摘要。项目与候选脚本均不执行。
- 忽略接入记录 `project.json` 自身；沿用资产校验的过滤范围。越界路径、非规范相对路径、符号链接和非 SHA-256 摘要会被拒绝，不能根据不可信基线路径读取其他文件。

## 三方判定

缺失文件是独立状态，不能与空内容或未知摘要混同。对三方路径并集逐文件按下表顺序判定；双方删除也算双方同改。

| 条件 | 分类 | 含义 |
| --- | --- | --- |
| B = L = C | `unchanged` | 三方一致 |
| L = C 且不同于 B | `identical_change` | 双方同改或双方删除，无冲突 |
| B = C | `local_only` | 仅本地新增、修改或删除 |
| B = L | `candidate_only` | 仅候选新增、修改或删除 |
| 其他 | `conflict` | 双方不同改，或一端删除另一端修改等 |

输出分别列出 `localChanges` 和 `candidateChanges` 的新增、修改、删除，按相对路径排序并汇总分类数量。版本使用 SemVer 优先级判断 `newer / same / older / unknown`，不比较版本字符串大小；版本相同不代表内容相同，版本未知也不抹掉已能确定的文件差异。没有远端查询，不得声称候选或当前版本是“最新版”。

## 冲突与证据不足

- `conflict` 只暂停受影响文件的后续升级讨论，不自动选择本端或候选端。列出本地与候选各自的变更类型、原因和影响范围。
- `overrides/project.md` 等项目覆盖始终保留；发生差异时列入 `manualReview`，由维护者核对已批准例外。业务组件和指令区块不在资产合并范围内。
- 缺少 `project.json`、`files` 摘要表为空或表中没有初始化时的 `manifest.json` 摘要时，报告 `missing_baseline`，退出 3，不判断文件归属。基线完整时，即使当前清单被删除也能比较。
- 自建系统缺候选报告 `candidate_required_for_custom_system`；候选身份与基线来源不一致报告 `candidate_identity_mismatch`。
- 缺设计系统、缺基线、缺必要候选或身份不匹配退出 3。非法参数、无效摘要、路径越界、符号链接或候选校验失败退出 1，保留现场。

## 输出与复验

JSON 仅写标准输出。以下为省略文件明细后的结构示例；`compared` 表示完成比较，不表示建议立即升级：

```json
{
  "status": "conflicts",
  "source": { "name": "default", "version": "1.0.0" },
  "versions": {
    "baseline": "1.0.0",
    "local": "1.0.0",
    "candidate": "1.1.0",
    "relation": "newer"
  },
  "comparison": {
    "status": "complete",
    "summary": { "total": 73, "unchanged": 69, "identical_change": 1, "local_only": 0, "candidate_only": 2, "conflict": 1 },
    "localChanges": { "added": [], "modified": ["components/guidelines.md"], "deleted": [] },
    "candidateChanges": { "added": ["new-note.md"], "modified": ["components/guidelines.md", "manifest.json"], "deleted": [] }
  },
  "conflicts": [
    { "path": "components/guidelines.md", "reason": "modified_locally_and_modified_in_candidate", "affectedScope": "components" }
  ],
  "remote": { "queried": false, "latestKnown": false },
  "writes": 0
}
```

缺少 `project.json` 时输出保持证据不足，而不是生成空差异：

```json
{
  "status": "insufficient_evidence",
  "reason": "missing_baseline",
  "comparison": { "status": "unavailable", "reason": "missing_baseline" },
  "remote": { "queried": false, "latestKnown": false },
  "writes": 0
}
```

| 退出码 | 含义 |
| --- | --- |
| 0 | 三方内容比较完整且无冲突；可能仍有本地或候选差异，也可能版本关系未知 |
| 2 | 比较完整，存在至少一个冲突 |
| 3 | 证据不足，无法完成三方比较 |
| 1 | 参数、路径、摘要、JSON 或候选资产等输入非法 |

按实际变更路径给出下一次复验，不对未涉及页面作通过声明：

- 局部文档、模式或组件约束：只建议对应页面、组件使用者和交互路径复验。
- 主题、token 或共享组件变化：增加代表性跨页面、桌面/窄屏及浅色/深色验证。
- 交互变化：重放键盘、焦点、表单校验、反馈和恢复路径。
- 评审规则变化：重跑受影响规则；项目覆盖变化先人工核对例外，再确定复验范围。

## 完成条件

交付来源与当前/候选版本、差异归属、冲突原因、人工核对项、影响范围和复验建议，明确 `writes: 0` 与未验证项。本次检查完成不代表升级完成，也不代表真实业务页面已经通过复验。
