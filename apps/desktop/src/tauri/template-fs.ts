/**
 * 前端 ↔ Rust 宿主的模板文件桥。
 *
 * 与 `theme-fs.ts` 同构：只碰应用数据目录下的 `templates/`，不涉及系列根目录。
 * 模板的 JSON 读写、素材拷贝仍复用 `packFs` 的绝对路径能力；这里只补「列目录」与
 * 「删目录」两个没有现成命令的动作。
 */
import { invoke } from "@tauri-apps/api/core"

/** 与 `src-tauri/src/commands.rs` 中的模板命令一一对应的前端封装。 */
export const templateFs = {
  /** `templates/` 下的模板目录名（已校验字符集、排序）。 */
  listIds: (): Promise<string[]> => invoke("list_template_ids"),
  /** 删除一个模板目录（目录不存在时也成功）。 */
  remove: (id: string): Promise<void> => invoke("delete_template", { id }),
}
