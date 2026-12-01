# 自定义主题

主题是一份 JSON：覆盖编辑器的一批**语义颜色 token**（CSS 变量 `--color-*`）。切换后整个界面（顶栏、面板、列表、控件、菜单、对话框）立即变色，选中项会记进偏好设置，下次启动保持。

内置主题：**默认（深色）**、**浅色**、**GitHub 深色**。也可以导入自己的主题。

## 导入

1. 打开 **设置 → 外观 → 导入主题…**
2. 选择一个 `.json` 文件
3. 通过校验后立即应用并选中

内置主题的 id 不能被覆盖：`default`、`light`、`github-dark`。导入失败会在设置面板下方提示原因（JSON 语法 / 校验失败 / id 冲突 / 写入失败）。

## 文件格式

```json
{
  "id": "my-theme",
  "name": { "zh-CN": "我的主题", "en": "My Theme" },
  "colors": {
    "--color-surface-app": "#0b0b0f",
    "--color-surface-panel": "#121218",
    "--color-text": "236 233 226",
    "--color-accent": "#4f8cff"
  }
}
```

规则：

- `id`：`^[a-z0-9][a-z0-9-]{0,63}$`（小写字母 / 数字 / 连字符）。
- `name`：字符串，或「语言 → 名字」的映射。展示时按当前语言 → `zh-CN` → `en` → 第一个值回退。
- `colors`：键必须匹配 `--color-[a-z0-9-]+`；不以 `--color-` 开头、或不是合法 token 的键会被忽略。不能覆盖原始色板 `--palette-*`。
- 值支持 `R G B` 三元组（0–255，空格分隔）或 `#rgb` / `#rrggbb`。**不支持 alpha**——透明度由组件按需要叠加（例如 `bg-panel/60`），主题只定义 RGB。
- 导入时会把值归一为三元组并重新落盘，所以磁盘上的文件可能与你写的不完全一样。

## 可用 token

下面列出全部 token、默认（深色主题）值与用途。没写的 token 会回落到默认值。

### 表面

| Token | 默认 | 用途 |
| --- | --- | --- |
| `--color-surface-app` | `#080808` | 窗口底 / 舞台 |
| `--color-surface-panel` | `#151515` | 浮层面板：顶栏、左右栏、对话框 |
| `--color-surface-elevated` | `#1c1c1c` | 行悬停、分段控件底 |
| `--color-surface-sunken` | `#101010` | 输入框、滑轨槽、棋盘格底 |
| `--color-selection` | `#262626` | 列表 / 工具栏 / 侧栏的选中行 |

### 描边

| Token | 默认 | 用途 |
| --- | --- | --- |
| `--color-line` | `#2b2b2b` | 分隔线、分区线 |
| `--color-line-soft` | `#232323` | 控件外框、滚动条 |
| `--color-border` | `#2b2b2b` | `line` 的旧别名 |
| `--color-border-subtle` | `#232323` | 弱描边 |
| `--color-border-strong` | `#080808` | 强描边 |

### 轨道

| Token | 默认 | 用途 |
| --- | --- | --- |
| `--color-track` | `#222222` | 滑轨未滑过部分 |
| `--color-track-fill` | `#4a4a4a` | 滑轨已滑过部分 |

### 文字

| Token | 默认 | 用途 |
| --- | --- | --- |
| `--color-text` | `#f1efeb` | 主文字、图标 |
| `--color-text-muted` | `#949494` | 标签、次级文字 |
| `--color-text-disabled` | `#6d6d6d` | 禁用、占位 |
| `--color-text-on-accent` | `#ffffff` | 主题色底上的文字 |

### 强调色

| Token | 默认 | 用途 |
| --- | --- | --- |
| `--color-accent` | `#742ffc` | 主按钮、开关、选中态标记 |
| `--color-accent-hover` | `#8f5cff` | 悬停 |
| `--color-accent-active` | `#5e1fd6` | 按下 |
| `--color-accent-soft` | `#3c2668` | 开关开态底、提示条 |
| `--color-focus` | `#742ffc` | 焦点环 |

### 状态

| Token | 默认 | 用途 |
| --- | --- | --- |
| `--color-success` | `#1fbf83` | 保存成功点 |
| `--color-warning` | `#e0a030` | 警示 |
| `--color-danger` | `#e66a6a` | 删除、错误 |

### 稀有度

| Token | 默认 | 用途 |
| --- | --- | --- |
| `--color-rarity-common` | `#a1a1a6` | 普通 |
| `--color-rarity-rare` | `#5ac8fa` | 稀有 |
| `--color-rarity-epic` | `#bf5af2` | 史诗 |
| `--color-rarity-legendary` | `#ffd700` | 传说 |

> 稀有度默认与小程序 / 卡册共用同一套识别色。自定义主题可以覆盖，浅色主题就是为了对比度做了加深。

### 其他

| Token | 默认 | 用途 |
| --- | --- | --- |
| `--color-scrim` | `#000000` | 对话框遮罩 |
| `--color-checker-a` | `#2b2b2b` | 棋盘格 A |
| `--color-checker-b` | `#333333` | 棋盘格 B |

## 完整示例

一个偏暖的深色主题（覆盖了全部主要 token）：

```json
{
  "id": "warm-dark",
  "name": { "zh-CN": "暖夜", "en": "Warm Night" },
  "colors": {
    "--color-surface-app": "#0f0d0b",
    "--color-surface-panel": "#1a1714",
    "--color-surface-elevated": "#24201c",
    "--color-surface-sunken": "#131110",
    "--color-selection": "#2c2723",
    "--color-line": "#332d28",
    "--color-line-soft": "#2a2521",
    "--color-border": "#332d28",
    "--color-border-subtle": "#2a2521",
    "--color-border-strong": "#0f0d0b",
    "--color-track": "#2a2521",
    "--color-track-fill": "#5c5650",
    "--color-text": "#f2ece4",
    "--color-text-muted": "#a09588",
    "--color-text-disabled": "#6f665d",
    "--color-text-on-accent": "#ffffff",
    "--color-accent": "#e08a3c",
    "--color-accent-hover": "#f0a04f",
    "--color-accent-active": "#c47429",
    "--color-accent-soft": "#4a2f1a",
    "--color-focus": "#e08a3c",
    "--color-success": "#3fb17a",
    "--color-warning": "#e0a030",
    "--color-danger": "#e06666",
    "--color-scrim": "#000000",
    "--color-checker-a": "#332d28",
    "--color-checker-b": "#3d3630"
  }
}
```

## 建议与排错

- **至少覆盖** 4 个 `surface-*`、5 个 `line/border-*`、4 个 `text-*` 和 5 个 `accent-*`；只改几个会和默认深色混搭，容易出现「浅底配浅字」。
- 校验失败时，设置面板会显示具体原因，例如 `色值非法：--color-accent = red`；颜色请用三元组或 `#rgb` / `#rrggbb`。
- 主题只改颜色，不改布局、圆角、字体；导出 / 卡面渲染的颜色属于卡片数据，不受主题影响。
- 参考内置主题：`apps/desktop/src/themes/builtin/light.json`、`github-dark.json`；token 的默认值与注释在 `apps/desktop/src/styles/tokens.css`。
