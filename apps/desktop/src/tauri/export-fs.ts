/**
 * 前端 ↔ Rust 宿主的**导出**桥。
 *
 * 与 `pack-fs.ts` 同构：每个方法与 `src-tauri/src/commands.rs` 中的一个 `#[tauri::command]`
 * 一一对应。导出与预览的分野——预览产物落在**系列内**（`write_bytes_atomic`），导出产物落在
 * **用户自选的任意路径**（`write_file_at`）。
 *
 * 命名约定（Tauri v2）：`invoke` 把 JS 侧 **camelCase 参数名**映射为 Rust 侧 **snake_case 形参名**。
 */
import { invoke } from "@tauri-apps/api/core"
import type { FileFilter } from "./pack-fs"

/** 与 `src-tauri/src/commands.rs` 中的导出命令一一对应的前端封装。 */
export const exportFs = {
  /** 弹出「另存为」对话框，返回用户选定的绝对路径；取消返回 `null`。 */
  pickSaveFile: (defaultName: string, filters?: FileFilter[]): Promise<string | null> =>
    invoke("pick_save_file", { defaultName, filters }),

  /**
   * 把字节原子写入**任意绝对路径**（导出 PNG / GIF / WebM 用）。
   *
   * 走原始请求体通道（同 `packFs.writeBytesAtomic`）：把字节作为 `invoke` 载荷直接发送，避免大
   * 二进制被序列化成 JSON 数字数组。路径经请求头 `x-path` 传递，先 `encodeURIComponent`——请求头
   * 值只能是 ASCII，而路径可能含非 ASCII（如中文目录名）；Rust 侧解码后按绝对路径直写。
   */
  writeFileAt: (path: string, bytes: Uint8Array): Promise<void> =>
    invoke("write_file_at", bytes, { headers: { "x-path": encodeURIComponent(path) } }),
}
