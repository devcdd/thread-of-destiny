import { describe, expect, it } from "vitest";
import { decodeRich, encodeRich, fromSegments, lengthOf, normalizeMarks, sameRich, toSegments, trimRich, type IRichText } from "./richText";

describe("lengthOf", () => {
  it("이모지를 한 글자로 센다", () => {
    expect(lengthOf("가😀나")).toBe(3);
    expect("가😀나".length).toBe(4);
  });
});

describe("normalizeMarks", () => {
  it("같은 서식끼리 겹치거나 맞닿으면 합치고 본문 밖은 잘라 낸다", () => {
    expect(
      normalizeMarks(
        [
          { type: "bold", start: 3, end: 5 },
          { type: "italic", start: 1, end: 2 },
          { type: "bold", start: 0, end: 3 },
          { type: "bold", start: 4, end: 99 },
          { type: "strike", start: 9, end: 12 },
          { type: "underline", start: 2, end: 2 },
        ],
        8,
      ),
    ).toEqual([
      { type: "bold", start: 0, end: 8 },
      { type: "italic", start: 1, end: 2 },
    ]);
  });
});

describe("toSegments와 fromSegments", () => {
  const rich: IRichText = {
    body: "오늘 😀 비가\n왔다",
    marks: [
      { type: "bold", start: 0, end: 4 },
      { type: "italic", start: 3, end: 7 },
    ],
  };

  it("서식이 바뀌는 자리에서 본문을 나눈다", () => {
    expect(toSegments(rich)).toEqual([
      { text: "오늘 ", types: ["bold"] },
      { text: "😀", types: ["bold", "italic"] },
      { text: " 비가", types: ["italic"] },
      { text: "\n왔다", types: [] },
    ]);
  });

  it("나눈 토막을 다시 합치면 처음과 같다", () => {
    expect(fromSegments(toSegments(rich))).toEqual(rich);
  });

  it("서식이 없으면 본문 한 토막이고, 빈 글은 토막이 없다", () => {
    expect(toSegments({ body: "그냥 글", marks: [] })).toEqual([{ text: "그냥 글", types: [] }]);
    expect(toSegments({ body: "", marks: [] })).toEqual([]);
  });

  it("같은 서식이 이어진 토막은 구간 하나로 합친다", () => {
    expect(
      fromSegments([
        { text: "가", types: ["bold"] },
        { text: "나", types: ["bold", "strike"] },
        { text: "다", types: [] },
      ]),
    ).toEqual({
      body: "가나다",
      marks: [
        { type: "bold", start: 0, end: 2 },
        { type: "strike", start: 1, end: 2 },
      ],
    });
  });
});

describe("trimRich", () => {
  it("앞뒤 공백을 자른 만큼 서식을 당긴다", () => {
    expect(
      trimRich({
        body: " \n굵은 글  ",
        marks: [
          { type: "bold", start: 0, end: 4 },
          { type: "underline", start: 5, end: 8 },
        ],
      }),
    ).toEqual({
      body: "굵은 글",
      marks: [
        { type: "bold", start: 0, end: 2 },
        { type: "underline", start: 3, end: 4 },
      ],
    });
  });
});

describe("sameRich", () => {
  it("본문과 서식이 모두 같아야 같다", () => {
    const a: IRichText = { body: "가나", marks: [{ type: "bold", start: 0, end: 1 }] };
    expect(sameRich(a, { body: "가나", marks: [{ type: "bold", start: 0, end: 1 }] })).toBe(true);
    expect(sameRich(a, { body: "가나", marks: [] })).toBe(false);
    expect(sameRich(a, { body: "가다", marks: a.marks })).toBe(false);
  });
});

describe("encodeRich와 decodeRich", () => {
  it("서식이 없으면 평문 그대로 담아서 예전 초안과 모양이 같다", () => {
    expect(encodeRich({ body: "쓰던 글", marks: [] })).toBe("쓰던 글");
    expect(decodeRich("쓰던 글")).toEqual({ body: "쓰던 글", marks: [] });
  });

  it("서식이 있으면 싸서 담고 다시 풀면 처음과 같다", () => {
    const rich: IRichText = { body: "굵은 글", marks: [{ type: "bold", start: 0, end: 2 }] };
    const encoded = encodeRich(rich);
    expect(encoded).not.toBe(rich.body);
    expect(decodeRich(encoded)).toEqual(rich);
  });

  it("본문이 비면 서식이 있어도 빈 초안으로 본다", () => {
    expect(encodeRich({ body: "  ", marks: [{ type: "bold", start: 0, end: 2 }] }).trim()).toBe("");
  });

  it("깨진 값이나 모르는 서식은 버린다", () => {
    expect(decodeRich("\u0000rich:{")).toEqual({ body: "", marks: [] });
    expect(decodeRich(`\u0000rich:${JSON.stringify({ body: "글", marks: [{ type: "color", start: 0, end: 1 }, { type: "bold", start: 0, end: 5 }] })}`)).toEqual({
      body: "글",
      marks: [{ type: "bold", start: 0, end: 1 }],
    });
  });
});
