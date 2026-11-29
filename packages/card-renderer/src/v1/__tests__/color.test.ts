/**
 * `colorFromHex`：把 schema 的色值转成 three 的 `Color`。
 *
 * three 的 `Color` 只认 3 / 6 位十六进制，`#rrggbbaa` 会被判非法并保持调用前的值——
 * 取色器在透明度 < 100% 时写的正是 8 位色值，直接抛给 `Color` 就会「颜色不显示」。
 */
import { describe, it, expect } from "vitest"
import { Color } from "three"
import { colorFromHex } from "../color"

describe("colorFromHex", () => {
  it("6 位：原样解析", () => {
    expect(colorFromHex("#123456").getHex()).toBe(0x123456)
  })

  it("3 位：按缩写展开", () => {
    expect(colorFromHex("#abc").getHex()).toBe(0xaabbcc)
  })

  it("8 位：剥掉透明通道，保留 RGB", () => {
    expect(colorFromHex("#12345680").getHex()).toBe(0x123456)
    expect(colorFromHex("#12345600").getHex()).toBe(0x123456)
  })

  it("空值 / 非法值：退回兜底色", () => {
    expect(colorFromHex(undefined).getHex()).toBe(0x000000)
    expect(colorFromHex("", "#abcdef").getHex()).toBe(0xabcdef)
    expect(colorFromHex("red", "#abcdef").getHex()).toBe(0xabcdef)
  })

  it("结果与直接 new Color 的 6 位解析一致（同一色彩空间换算）", () => {
    expect(colorFromHex("#3366ff80").equals(new Color("#3366ff"))).toBe(true)
  })
})
