import { describe, expect, it } from "vitest"
import { layoutToClassAndStyle } from "./frame-layout"

describe("layoutToClassAndStyle", () => {
  it("returns empty className and style when layout is undefined", () => {
    expect(layoutToClassAndStyle(undefined)).toEqual({
      className: "",
      style: {},
    })
  })

  it("returns empty when layout has no keys", () => {
    expect(layoutToClassAndStyle({})).toEqual({
      className: "",
      style: {},
    })
  })

  it("maps direction row and justify between to class names", () => {
    const result = layoutToClassAndStyle({
      direction: "row",
      justify: "between",
    })
    expect(result.className).toContain("flex-row")
    expect(result.className).toContain("justify-between")
  })

  it("maps align between to items-center fallback", () => {
    const result = layoutToClassAndStyle({ direction: "row", align: "between" })
    expect(result.className).toContain("items-center")
  })

  it("maps column direction and align stretch", () => {
    const result = layoutToClassAndStyle({
      direction: "column",
      align: "stretch",
    })
    expect(result.className).toContain("flex-col")
    expect(result.className).toContain("items-stretch")
  })

  it("maps gap number to style.gap px", () => {
    const result = layoutToClassAndStyle({ gap: 12 })
    expect(result.style.gap).toBe("12px")
  })

  it("maps gap string as-is", () => {
    const result = layoutToClassAndStyle({ gap: "1rem" })
    expect(result.style.gap).toBe("1rem")
  })

  it("maps padding margin and flex to style", () => {
    const result = layoutToClassAndStyle({
      padding: "8px 12px",
      margin: "4px",
      flex: 1,
    })
    expect(result.style.padding).toBe("8px 12px")
    expect(result.style.margin).toBe("4px")
    expect(result.style.flex).toBe(1)
  })
})
