# 图标

使用 lucide-react 线性图标。默认 16 px，描边约 1.85，紧凑状态 12–14 px，空态可用 24–28 px。图标跟随 currentColor，用于辨识类别的色彩来自语义变量。

- Search 用于搜索，SquarePen 用于新建，PanelLeft 用于切换侧栏，Trash2 用于移除。相同意思保持同一图形。
- 图标按钮需要 aria-label。Tooltip 提供补充说明，键盘焦点也能触发。装饰图标不参与朗读。
- 状态用图形和文字双编码。Planned 使用虚线圆，In progress 使用圆点，Completed 使用对勾。
- 模式卡片的小图由本包自绘 SVG 构成，随主题切换。不要从产品截图切取品牌图形或头像。
