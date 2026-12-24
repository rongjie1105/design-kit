# 组件选型与使用

优先顺序为项目公共组件 → 已安装的 shadcn/ui → 通过官方工具补装并登记 → 基于现有组件封装。包内 `components/registry.json` 是默认包的只读组件索引（受源文件哈希保护，请勿手改），不能作为 shadcn CLI 的远程安装清单。项目实际接入的组件清单记录在 `design-system/project.json` 的 `components` 字段。`installed` 表示包内有可导入源码，不代表使用者的其他工程已安装。

## 组件契约

|组件|选用与禁用边界|最小验收|
|---|---|---|
|PageHeader|页面标题、可选描述与主操作。工具栏另放。|长标题换行，窄屏动作仍可见。|
|StatusBadge / Badge|前者对应三种阶段枚举（`Planned` / `In progress` / `Completed`），决定图标与配色；默认渲染英文阶段文案，可传可选 `label` 显示本地化文案（如 `<StatusBadge stage="In progress" label="进行中" />`）。非三阶段的业务状态或需要独立语义映射时用 Badge + 图标封装。|状态文字不随颜色丢失。用按钮实现可点击筛选。|
|EmptyState|无数据或无结果，给出一个恢复动作。|无数据可新建，无结果可清除筛选。|
|Button|默认主动作，outline 次动作，ghost 轻量工具，destructive 最终危险确认。|检查 hover、focus-visible、disabled。异步提交期间锁定重复提交。|
|Label / Input / Textarea|短文本用 Input，长备注用 Textarea。字段有显式关联标签或可访问名称。|错误关联 aria-invalid 和说明，修正时清除错误，保留输入。|
|Select|单选有限枚举。选项有稳定值。|方向键选择、Enter 确认、Esc 取消，当前值可见。|
|Checkbox / Switch|前者表达勾选，后者表达立即生效的偏好。|Space 可切换。异步失败恢复原值并提示。|
|Table|具有同构字段、需横向比较的集合。|列头、名称入口和状态可辨。窄屏隐藏次要列。|
|Tabs|同级面板切换。筛选集合用 aria-pressed 按钮。|箭头可切换，选中项和面板语义关联。|
|DropdownMenu|互斥显示方式和次要命令。|菜单项可键盘定位，选择后关闭。|
|Dialog|集中完成短任务。长编辑优先独立页面。|有标题与描述，Esc 可取消，焦点返回触发器。|
|AlertDialog|不可逆操作确认，文案明确对象和影响。|取消为安全路径，确认前不得修改数据。|
|Tooltip|图标提示或快捷键。不要承载唯一说明。|悬浮和键盘焦点均可读。|
|Skeleton|可预测结构的加载占位。|显示期间区域标为忙碌，降低动态效果时仍可辨。|
|Separator|区分相邻分组。|装饰分隔不代替标题层级。|

## 接入示例

```tsx
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/common/page-header"

export function ProjectHeader({ onNew }: { onNew: () => void }) {
  return <PageHeader title="项目" action={<Button onClick={onNew}>新建项目</Button>} />
}
```

`@/` 映射到 `showcase/src/`。库组件源自 shadcn/ui 的 new-york-v4 注册项，逐项上游地址在 registry 的 upstream 中。已改成本地工具和组件导入路径，调整了默认按钮高度、危险操作前景色和遮罩。项目新增或移除已安装公共组件后，同步更新 `project.json` 的 `components` 字段（不要修改包内 `components/registry.json`），运行 `validate-assets.mjs`、TypeScript 检查和浏览器检查。公共组件的布局样式位于 `showcase/src/styles.css`，迁移时一起带入相关选择器。

### 业务组件目录与 COMP-001 核对口径

- 接入默认包并纳入组件清单的公共组件位于 `src/components/ui` 或 `src/components/common`，并在 `project.json.components`（项目接入记录）中声明路径、导出名和导入路径。
- 业务自有的领域组件或页面私有组件放在 `src/components/domain/`（跨模块领域组件）或 `src/features/`（功能内组件），不要放进 `src/components/ui` 以免混淆库组件边界；这类业务组件无需写入安装组件清单。
- `COMP-001` 采用**子集校验**：只要求清单/`project.json.components` 中声明的每个组件文件存在、命名导出匹配且源码未被篡改；`inspect-components.mjs` 在 `src/components` 下扫描到额外的业务组件属于正常情况（最多以 warning 提醒登记，不得因 TSX 文件集合不全等而判 error 失败）。
