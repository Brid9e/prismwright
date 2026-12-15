# 卡面模板 — 设计

日期：2026-12-14
状态：待评审
分支：`feat/card-templates`
范围仓：`D:\Code\cardbara-editor`
关联：`docs/superpowers/plans/2026-12-14-card-templates.md`

## 1. 背景

做一套系列时，很多卡的图层结构、效果和版式是一样的，只有卡图和文字不同。现在每做一张新卡都要从零摆图层、配效果、重传图片。

需求：把一张卡**存成模板**，模板**存在本地**（不挂在某个系列里），新建空白卡时可以直接套用模板，套完继续正常编辑；模板跨系列可用。

「平爆 / NPR」等具体视觉不在本设计范围（已放弃）。

## 2. 目标

1. 任意卡片可以「存为模板」；模板保存在应用数据目录，换系列、重启后都还在。
2. 模板可在**新建卡片**时直接使用（选模板 → 建出一张新卡）。
3. 模板可**套用到已有卡**（尤其空白卡）：保留卡的身份字段，替换卡面内容，替换可撤销。
4. 模板保存卡面的全部视觉内容：底色、表面材质（`finish` / `glass*`）、圆角、图层树、效果、渐变、文字、图片及其素材。
5. 模板**不保存**卡名、备注、稀有度、编号——这些属于身份，套用时是新的空白身份。
6. 素材随模板自包含；套用时按内容去重拷入目标系列，必要时改存并重映射路径。
7. schema 升级后旧模板仍能读取（读取时走 `migrateCardFace`）。
8. 模板可以重命名、删除；模板列表显示缩略图（有则显示，没有则色块占位）。

已确认的取舍：

- 模板不带稀有度。
- 新建入口与已有卡套用入口**两个都做**。

## 3. 非目标

- 不做模板的导入 / 导出文件（`.card` 单卡包已有，模板本身只在本地用）。
- 不做模板的云端同步、版本历史。
- 不把模板当成一个可打开的「系列」来编辑；只能先套用成卡再编辑。
- 不保存卡背（卡背是系列级的对象）、不保存卡册 / 系列级设置。
- 不引入模板变量 / 占位符 / 条件字段。
- 不改 `Card` / `CardFace` 的 schema 字段，不升 `CURRENT_SCHEMA_VERSION`。

## 4. 方案

### 4.1 模板的落盘形态

```
<appData>/templates/
  <templateId>/
    template.json      # 元数据 + CardFace
    assets/...         # 与 face 内相对路径一致
    thumb.png          # 可选：存模板时的卡片预览
```

`template.json`：

```json
{
  "format": "prismwright-template",
  "version": 1,
  "id": "<uuid>",
  "name": "金色全息",
  "createdAt": "2026-12-14T08:00:00.000Z",
  "schemaVersion": 10,
  "face": { "baseColor": "...", "finish": "...", "glassStrength": 0.6, "glassRoughness": 0.15, "glassTint": "#ffffff", "cornerRadius": 0.06, "layers": [] }
}
```

- `id` 是 uuid v4，同时是目录名；读取时校验字符集 `[A-Za-z0-9-]`、长度 ≤ 64。
- `face` 只挑 `CardFaceSchema` 的字段并深拷贝；**不含** `id` / `num` / `name` / `notes` / `rarity`。
- `schemaVersion` 记录保存时的 `CURRENT_SCHEMA_VERSION`，仅作诊断与迁移依据。
- 缩略图：保存时若系列内 `.previews/<cardId>.png` 存在，就复制成 `thumb.png`；没有则不写。缩略图允许滞后一张预览（预览是异步生成的）。
- 模板名不要求唯一；trim 后非空，长度上限 60。

### 4.2 备选方案与取舍

| 方案 | 不选的原因 |
|---|---|
| 存成 `.card` bundle（zip） | 列表、重命名、缩略图、单独删除都要反复解包 / 打包；模板是高频读、低频写的本地数据，目录更直接 |
| 单文件内嵌 base64 素材 | 图片体积膨胀，且失去逐字节去重 |
| 存进系列内部 | 换系列就看不到，不符合「跨系列直接用」 |
| 用 `index.json` 维护列表 | 多一份可能失同步的状态；直接扫目录更稳 |

新增的 Rust 命令只有两个：`list_template_ids`（扫 `templates/` 的子目录名）与 `delete_template`（校验 id 后删除目录）；读写 JSON、复制素材全部复用现有 `packFs` 命令（绝对路径文本 / 字节读写、`copyAsset`）。

### 4.3 素材

- **保存模板**：`collectCardAssets(card)` 得到相对路径集合，逐个从系列根目录 `copyAsset` 到模板目录，保持相对路径不变。源文件缺失的跳过（卡本身已有缺失标记），模板仍保存。
- **套用模板**：把模板目录当作源根，拷贝进目标系列。规则与 `.card` 单卡导入完全一致：
  1. 先整批预检（路径合法 + 模板内素材齐全），任何一项不过就一个字节都不写；
  2. 目标系列已有同名文件时逐字节比较：相同直接复用，不同则改存 `assets/imported/<uuid>-<basename>`；
  3. 拷贝中途失败，把本次新写入的文件移入回收站回滚。
- 把上述逻辑从 `features/bundle/importCard.ts` 抽成共享函数 `copyCardAssetsIntoPack(sourceRoot, face, packRoot)`，`.card` 导入与模板共用，路径安全规则保持单一来源（`assertSafeAssetPath`）。

### 4.4 应用模板的两条路径

**A. 从模板新建**

1. 读模板（含迁移 / 校验）。
2. 把模板素材拷入当前系列（4.3）。
3. 组装卡片：`{ ...remap(face), id: newId(), num: 0, name: template.name, notes: "", rarity: "common" }`。
4. 调用现有 `importCard(card, hidden)`：整棵图层重编 ID、追加到当前列表、重排编号、选中新卡，走 `commit` 可撤销。
5. 卡片名称默认取模板名（用户可改）；备注为空；稀有度 `common`。编号恒为系列当前列表的下一个。

**B. 套用到已有卡**

1. 读模板、拷贝素材（同上）。
2. `packStore.replaceCardFace(cardId, face)`：保留 `id` / `num` / `name` / `notes` / `rarity`，替换 `CardFace` 七个字段；图层整棵重编 ID；一次 `commit`（可撤销）；若当前选中图层已不存在，清空选中。
3. 替换前弹确认框（说明会覆盖当前卡面的全部图层与效果，可撤销）。
4. 旧卡面引用、但新卡面不再引用的素材**不删除**——与现状「删除图层不清理素材」一致，避免撤销后裂图；不做素材垃圾回收。

### 4.5 撤销与错误

- 保存 / 重命名 / 删除模板不进系列撤销栈（它们是应用级数据，不是系列内容）。
- 新建卡、套用卡都经 `commit`，`Ctrl+Z` 可撤销；撤销后再套用不会互相覆盖。
- 套用时模板素材缺失 / 写入失败：报明确错误（Toast / alert，沿用现有导出导入的错误文案风格），不改变系列数据（回滚）。
- 单个模板目录损坏（JSON 解析失败、未知版本、校验不过）：列表跳过该条，不影响其它模板；全部模板都读不出来时按空列表处理，不阻塞编辑器启动。
- 取不到 `appDataDir`（`dev:web` 无 Tauri）：模板列表为空，保存 / 套用给出失败提示，不崩溃。

## 5. 代码结构

| 位置 | 职责 |
|---|---|
| `src-tauri/src/commands.rs` | `list_template_ids`、`delete_template`、id 校验、模板目录读取（纯函数便于单测） |
| `src-tauri/src/lib.rs` | 注册两个命令 |
| `src/tauri/template-fs.ts` | 两个命令的前端桥，与 `theme-fs.ts` 同构 |
| `src/features/bundle/copy-assets.ts` | `assertSafeAssetPath` + `copyCardAssetsIntoPack`（从 `importCard.ts` 抽出） |
| `src/features/templates/template.ts` | 类型与纯函数：模板元数据、`faceFromCard`、`parseTemplate`、`cardFromTemplate`、`remapFaceAssets`；不触盘 |
| `src/features/templates/templates.ts` | IO 编排：`templatesRoot`、`listTemplates`、`saveTemplateFromCard`、`renameTemplate`、`deleteTemplate`、`applyTemplateAsNewCard`、`applyTemplateToCard` |
| `src/store/packStore.ts` | 新增 `replaceCardFace(cardId, face)` |
| `src/features/templates/TemplatePickerDialog.tsx` | 模板列表（缩略图 / 名称 / 操作）；新建与套用两种模式 |
| `src/features/templates/SaveTemplateDialog.tsx` | 「存为模板」命名弹框 |
| `src/store/uiStore.ts` | 模板弹窗请求状态（`templateDialog`） |
| `src/features/cards/HierarchyPanel.tsx` | 新建栏加「从模板新建」入口 |
| `src/features/cards/CardTree.tsx` + `ui/contextMenuModel.ts` | 卡片右键加「存为模板…」「套用模板…」 |
| `src/app/App.tsx` | 挂载模板弹窗 |
| `src/i18n/*` | 新增 `templates` 命名空间；`editor:library` 补从模板新建文案 |

缩略图读取复用 `packFs.readFileBytes(join(templateRoot, "thumb.png"))` → object URL，与 `useCardThumbnail` 同样的做法（新增模板版小 hook）。

## 6. 交互

- **新建**：左栏底部保留主按钮「新建卡片」（原行为不变）；右侧加一个图标按钮「从模板新建」，打开模板选择框。在「隐藏款」分组下从模板新建，卡片仍进隐藏款；在「卡背」页签下则落回全部列表（与现有新建一致）。
- **存为模板**：卡片行右键 →「存为模板…」→ 命名弹框（默认当前卡名）→ 保存 → Toast「已存为模板」。缩略图复制为尽力而为。
- **套用模板**：卡片行右键 →「套用模板…」→ 模板选择框（套用模式）→ 选一个 → 确认替换 → 应用 → Toast 成功。
- **模板选择框**：
  - 列表项：缩略图（无则底色块）、模板名、图层数 / 创建时间；
  - 每项操作：重命名（小弹框）、删除（确认框）；
  - 空列表：一句说明（「还没有模板。在卡片上右键 → 存为模板。」）；
  - 「新建」模式标题「从模板新建」，点选即建卡并关闭；「套用」模式标题「套用模板」，点选后确认再应用；
  - 应用 / 删除过程中禁用按钮，避免重复触发。

## 7. 测试

- **纯逻辑**（`template.test.ts`）：`faceFromCard` 只留视觉字段；`parseTemplate` 接受合法数据、拒绝错格式 / 缺字段 / 坏路径；`cardFromTemplate` 的身份字段；`remapFaceAssets` 递归替换。
- **存储与应用**（`templates.test.ts`，mock `packFs` / `templateFs` / `appDataDir`）：
  - 保存写入 `template.json`、拷贝素材、缺失素材跳过、缩略图有则拷贝；
  - 列表跳过坏条目；重命名；删除；
  - 从模板新建：素材去重 / 冲突改存 / 重映射、图层 ID 重编、进隐藏款、素材缺失报错且不写系列；
  - 套用到已有卡：身份保留、face 被替换、图层 ID 重编、可撤销、选中层消失时清空；
  - 旧 schema 的 face 能迁移读取。
- **共享拷贝**（`copy-assets.test.ts`）：路径越界拒绝、缺失拒绝、同内容复用、异内容改存、失败回滚；现有 `importCard.test.ts` 继续通过。
- **store**：`replaceCardFace` 单测（身份 / 重编 ID / 撤销 / 不存在时无操作）。
- **菜单模型**：`cardContextItems` 返回新条目并回调正确。
- **Rust**：`valid_template_id` 与目录读取（临时目录）单测。
- **验证**：`pnpm -F @prismwright/desktop test`、`typecheck`、`pnpm build`、`src-tauri` 下 `cargo check`。界面由用户自验（不启动 dev）。

## 8. 已知取舍

- 套用模板后，旧卡面用过的素材文件留在系列里（不回收），与删除图层的现状一致。
- 模板之间不共享素材，同一张图存进多个模板会是多份拷贝；单个模板内已按内容去重。
- 模板缩略图是保存那一刻的预览，刚改完就存模板可能滞后一版；下次存会更新。
- 删除模板不可撤销（确认框 + 直接删目录）。
- 模板名允许重名；以 `id` 区分。
