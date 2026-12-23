# 页面模式

每项均说明用途、结构、组件、交互、状态、约束与实例。Loading / Error 是面向真实数据接入时的要求。离线示例使用内存数据，可在 Components → State preview 独立切换基础状态。

## P00 · 模式库

- **用途与结构** 从一组可复用起点中选择。顶栏、胶囊标签、居中标题、分类与搜索、两列卡片。
- **组件与交互** Tabs、Input、DropdownMenu、PageHeader。切换分类与关键词取交集，Grid / List 只改变排列。
- **状态与约束** 加载时保留卡位，无结果显示 Clear filters，失败重试保留关键词。每张卡片只有一个入口，窄屏单列。
- **实例** [Patterns](../references/screenshots/01-patterns.png) · 参考 R01。缩略结构图是本版设计。

## P01 · 资源列表

- **用途与结构** 横向比较多条记录。标题和新建、搜索与状态过滤、表头与数据行。
- **组件与交互** PageHeader、Button、Input、Select、Table、StatusBadge、EmptyState。点击名称进详情，筛选后根据当前集合更新行。
- **状态与约束** 空库提供新建，无结果清除条件，加载保留列宽，失败可重试。名称与状态必须在小屏保留。进度同时显示数字。
- **实例** [Projects](../references/screenshots/02-projects.png) · 由 R08 列表抽象扩展，列和进度条是设计决策。

## P02 · 记录详情

- **用途与结构** 阅读与更新一个对象。返回路径、对象名、描述、活动区，右侧为属性和危险操作。
- **组件与交互** Textarea、Select、Button、Separator、AlertDialog。编辑后才启用保存，删除按 I04 处理。
- **状态与约束** 无对象引导创建，加载占位，失败保留草稿。短宽度时属性落在正文后面。名称允许换行。活动区只展示本地示例反馈。
- **实例** [Record detail](../references/screenshots/04-detail.png) · 参考 R02。

## P03 · 文档编辑器

- **用途与结构** 专注写作。阅读列、标题、用途提示、正文和上下文菜单。
- **组件与交互** PageHeader、Textarea、带选中项的命令列表。行首输入 /，↑↓ 选择，Enter 插入，Esc 保留原文。
- **状态与约束** 空文档显示提示。加载禁写，保存失败须保留正文。示例仅插入 Markdown 文本，不解析富文本或上传附件。菜单放在输入区下方。
- **实例** [Document](../references/screenshots/05-document.png) · 参考 R03。

## P04 · 收件箱

- **用途与结构** 列表内连续阅读。左边是摘要列表，右边是当前内容与下一步。
- **组件与交互** Button、PageHeader。选中项保留背景和 aria-pressed，点击更新阅读区。窄屏上下堆叠。
- **状态与约束** 空列表说明暂无消息，详情加载只影响阅读区，失败可单独重试。摘要可截断，正文保持完整。
- **实例** [Inbox](../references/screenshots/06-inbox.png) · 参考 R04。示例仅用虚构消息，不加载外部视频。

## P05 · 分栏工作台

- **用途与结构** 对照资料记录想法。主区顶部切换、记录区、底部输入框，参考区按需打开。
- **组件与交互** Textarea、Button、StatusBadge。空白禁止发送，关闭或重开参考不清空当前记录。小屏上下排列。
- **状态与约束** 空态提供下一步。接入后端时显示提交中，失败恢复输入。示例只在当前页保存笔记，离开即清空，界面有提示。
- **实例** [Workbench](../references/screenshots/07-workbench.png) · 参考 R05、R07。快速创建另见 I03，参考 R06。

## P06 · 全局搜索

- **用途与结构** 跨类型定位对象。保留全局轨道，收起侧栏，查询框、类型胶囊、结果行依次排列。
- **组件与交互** Input、Button、EmptyState。搜索类型与标题，切换分类不清空关键词。Enter 打开首项，Esc 返回来源页面。
- **状态与约束** 空查询展示全部，零结果可重置。远程搜索要取消过时请求，错误保留查询。窄屏分类可换行。
- **实例** [Search](../references/screenshots/08-search.png) · 参考 R08。
