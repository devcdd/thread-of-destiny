import { describe, expect, it } from "vitest";
import { collectFontTexts } from "./fonts";
import { drawFrame, FRAMES, GROUPS, LAYOUTS, type IFrameText, type TLayoutId } from "./frames";

const LAYOUT_IDS = Object.keys(LAYOUTS) as TLayoutId[];
const NAMES = { a: "하루", b: "지우", date: "2026.12.27" };

const textOf = (line: string | null, sub = NAMES.date): IFrameText => ({ ...NAMES, line, sub });

describe("프레임 키트", () => {
  it("모든 프레임이 모든 배열에서 칸 수만큼 사진 자리를 낸다", () => {
    for (const frame of FRAMES) {
      for (const layout of LAYOUT_IDS) {
        const drawn = drawFrame(frame, layout, { text: textOf(null), uid: "t" });
        expect(drawn.slots, `${frame.id} ${layout}`).toHaveLength(LAYOUTS[layout].cols * LAYOUTS[layout].rows);
        expect(drawn.back.length).toBeGreaterThan(0);
      }
    }
  });

  it("모든 프레임이 묶음에 들어 있고 id가 겹치지 않는다", () => {
    const groups = new Set(GROUPS.map(group => group.id));
    expect(FRAMES.every(frame => groups.has(frame.group))).toBe(true);
    expect(new Set(FRAMES.map(frame => frame.id)).size).toBe(FRAMES.length);
  });

  it("고른 멘트를 넣으면 그 말이 찍힌다", () => {
    for (const frame of FRAMES) {
      const drawn = drawFrame(frame, "g6", { text: textOf("오늘도 사랑해"), uid: "t" });
      expect(drawn.back + drawn.front, frame.id).toContain("오늘도 사랑해");
    }
  });

  it("멘트와 날짜를 빼면 하단의 이름과 날짜가 찍히지 않는다", () => {
    // 칸 안 장식에 이름이나 날짜를 원래 적어 두는 프레임은 하단 멘트와 따로라 건너뛴다.
    const decorated = new Set(["polaroid", "magazine", "ticket", "news", "receipt", "calendar", "win", "camcorder", "stamp", "trip", "diary", "yearbook"]);
    for (const frame of FRAMES.filter(each => !decorated.has(each.id))) {
      const drawn = drawFrame(frame, "q4", { text: textOf("", ""), uid: "t" });
      const svg = drawn.back + drawn.front;
      expect(svg, frame.id).not.toContain("하루");
      expect(svg, frame.id).not.toContain("2026.12.27");
    }
  });
});

describe("collectFontTexts", () => {
  it("글꼴마다 쓰인 굵기와 글자를 모은다", () => {
    const svg = `<text font-family="'Jua', sans-serif" font-weight="400">하루 &amp; 지우</text><text font-family="'Jua', sans-serif" font-weight="700">우리</text><text font-family="'Song Myung', serif"><textPath href="#a">편지</textPath></text>`;
    const used = collectFontTexts(svg);
    expect([...used.get("Jua")!.weights]).toEqual([400, 700]);
    expect(used.get("Jua")!.chars.has("&")).toBe(true);
    expect([...used.get("Song Myung")!.chars].join("")).toBe("편지");
  });
});
