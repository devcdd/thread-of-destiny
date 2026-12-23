import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fillOf, FLAG_PALETTE, inkOf, isHardToRead, onColorOf, pageInkOf, PALETTE, PALETTE_NAMES, SHELL_COLORS } from "./colors";

describe("SHELL_COLORS", () => {
  it("앱에 보내는 색이 index.css와 같다", () => {
    const css = readFileSync(new URL("../../index.css", import.meta.url), "utf8");
    const valueIn = (block: string, name: string) => new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6})`).exec(block)?.[1];
    const light = css.slice(css.indexOf("@theme"), css.indexOf("@custom-variant"));
    const dark = css.slice(css.indexOf('html[data-theme="dark"] {'));
    for (const name of ["paper", "thread", "line"] as const) {
      expect(SHELL_COLORS[name]).toEqual({ light: valueIn(light, name), dark: valueIn(dark, name) });
    }
  });
});

describe("isHardToRead", () => {
  it("기본 팔레트는 모두 읽힌다", () => PALETTE.forEach(color => expect(isHardToRead(color)).toBe(false)));
  it("밝은 화면에서 노랑은 읽기 어렵다", () => expect(isHardToRead("#ffff00")).toBe(true));
  it("어두운 화면에서 검정은 읽기 어렵다", () => expect(isHardToRead("#000000")).toBe(true));
});

describe("inkOf", () => {
  it("사람 색에 글자색을 섞는다", () => expect(inkOf("#5b7fa6")).toBe("color-mix(in srgb, #5b7fa6 65%, var(--color-ink))"));
});

describe("pageInkOf", () => {
  it("inkOf보다 글자색을 더 섞는다", () => expect(pageInkOf("#5b7fa6")).toBe("color-mix(in srgb, #5b7fa6 60%, var(--color-ink))"));
});

describe("onColorOf", () => {
  it("어두운 배경에는 흰 글자를 둔다", () => {
    expect(onColorOf("#000000")).toBe("#ffffff");
    expect(onColorOf("#5b7fa6")).toBe("#ffffff");
  });
  it("밝은 배경에는 진한 글자를 둔다", () => {
    expect(onColorOf("#ffff00")).toBe("#2d2b28");
    expect(onColorOf("#ffffff")).toBe("#2d2b28");
  });
  it("hex가 아니면 흰 글자로 둔다", () => expect(onColorOf("var(--color-thread)")).toBe("#ffffff"));
});

describe("fillOf", () => {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map(at => {
      const c = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const contrastOf = ({ background, color }: { background: string; color: string }) => {
    const [light, dark] = [luminance(background), luminance(color)].sort((x, y) => y - x);
    return (light! + 0.05) / (dark! + 0.05);
  };
  it("어떤 색을 골라도 글자 대비가 4.5를 넘는다", () => {
    const steps = ["00", "33", "66", "99", "cc", "ff"];
    const any = steps.flatMap(r => steps.flatMap(g => steps.map(b => `#${r}${g}${b}`)));
    for (const color of [...FLAG_PALETTE, ...any]) expect(contrastOf(fillOf(color)), color).toBeGreaterThanOrEqual(4.5);
  });
  it("이미 읽히는 색은 그대로 두고 글자색은 onColorOf와 같다", () => {
    expect(fillOf("#1b1a18")).toEqual({ background: "#1b1a18", color: "#ffffff" });
    for (const color of PALETTE) expect(fillOf(color).color).toBe(onColorOf(color));
  });
  it("hex가 아니면 바꾸지 않는다", () => expect(fillOf("var(--color-thread)")).toEqual({ background: "var(--color-thread)", color: "#ffffff" }));
});

describe("PALETTE_NAMES", () => {
  it("팔레트 색마다 이름이 있다", () => FLAG_PALETTE.forEach(color => expect(PALETTE_NAMES[color]).toBeTruthy()));
});
