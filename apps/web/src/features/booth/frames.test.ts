import { describe, expect, it } from "vitest";
import { collectFontTexts } from "./fonts";
import { drawFrame, FRAMES, GROUPS, LAYOUTS, matchWeight, type IFrameText, type TLayoutId } from "./frames";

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

describe("고른 글꼴", () => {
  const font = { ko: { family: "Hahmlet", weights: [400, 700] }, en: { family: "Playfair Display", weights: [400, 700] } };
  const textTag = (svg: string, words: string) => [...svg.matchAll(/<text\b([^>]*)>([^<]*)<\/text>/g)].filter(m => m[2]!.includes(words)).map(m => m[1]!);

  it("모든 프레임이 멘트와 날짜 줄을 영문 글꼴 뒤에 한글 글꼴을 이어 그린다", () => {
    for (const frame of FRAMES) {
      const drawn = drawFrame(frame, "q4", { text: { ...textOf("오늘도 사랑해"), font }, uid: "t" });
      const tags = textTag(drawn.back + drawn.front, "오늘도 사랑해");
      expect(tags.length, frame.id).toBeGreaterThan(0);
      for (const attrs of tags) {
        expect(attrs, frame.id).toContain(`font-family="'Playfair Display', 'Hahmlet', sans-serif"`);
        expect(attrs, frame.id).toContain('style="font-synthesis:none"');
        expect(["400", "700"], frame.id).toContain(/font-weight="(\d+)"/.exec(attrs)?.[1]);
      }
    }
  });

  it("영문 글꼴만 고르면 한글은 프레임 글꼴로 남는다", () => {
    const solid = FRAMES.find(frame => frame.id === "solid")!;
    const drawn = drawFrame(solid, "q4", { text: { ...textOf("오늘도 사랑해"), font: { en: font.en } }, uid: "t" });
    expect(textTag(drawn.front, "오늘도 사랑해")[0]).toContain(`font-family="'Playfair Display', 'Do Hyeon', sans-serif"`);
  });

  it("고르지 않으면 프레임이 정한 글꼴 그대로 그린다", () => {
    for (const frame of FRAMES) {
      const drawn = drawFrame(frame, "q4", { text: textOf("오늘도 사랑해"), uid: "t" });
      expect(drawn.back + drawn.front, frame.id).not.toContain("font-synthesis");
    }
  });

  it("CSS가 고르는 순서대로 굵기를 고른다", () => {
    expect(matchWeight([400, 700], 500)).toBe(400);
    expect(matchWeight([500, 700], 600)).toBe(700);
    expect(matchWeight([400], 900)).toBe(400);
    expect(matchWeight([700, 900], 300)).toBe(700);
    expect(matchWeight([], 600)).toBe(600);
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

  it("글꼴을 여럿 이어 적으면 어느 글꼴이 그릴지 몰라 글자를 모두 넘긴다", () => {
    const used = collectFontTexts(`<text font-family="'Playfair Display', 'Hahmlet', sans-serif" font-weight="700">하루 2026</text>`);
    expect([...used.keys()]).toEqual(["Playfair Display", "Hahmlet"]);
    expect([...used.get("Playfair Display")!.chars].join("")).toBe("하루 206");
    expect([...used.get("Hahmlet")!.weights]).toEqual([700]);
  });
});
