// 끄적끄적 본문의 서식. 본문은 평문으로 두고 서식만 구간 목록으로 따로 들고 다닌다.
// 구간의 위치는 서버(server/internal/core/rules.go의 Mark)와 같이 유니코드 글자 수로 센다. JS 문자열 길이는 이모지를 2로 세서 그대로 쓰면 어긋난다.

export type TMarkType = "bold" | "italic" | "underline" | "strike";

export const MARK_TYPES: TMarkType[] = ["bold", "italic", "underline", "strike"];

export interface IMark {
  type: TMarkType;
  start: number;
  /** 구간에 들지 않는 끝 위치 */
  end: number;
}

export interface IRichText {
  body: string;
  marks: IMark[];
}

/** 같은 서식이 걸린 한 토막 */
export interface ISegment {
  text: string;
  types: TMarkType[];
}

export const EMPTY_RICH: IRichText = { body: "", marks: [] };

/** 서버가 세는 글자 수 */
export const lengthOf = (text: string) => {
  let count = 0;
  for (const _ of text) count++;
  return count;
};

/** 본문 밖으로 나간 구간을 잘라 내고, 같은 서식끼리 겹치거나 맞닿은 구간을 합친다. 서버 cleanMarks와 같은 결과를 낸다 */
export const normalizeMarks = (marks: IMark[], length: number): IMark[] => {
  const out: IMark[] = [];
  for (const type of MARK_TYPES) {
    const spans = marks
      .filter(mark => mark.type === type)
      .map(mark => ({ type, start: Math.max(mark.start, 0), end: Math.min(mark.end, length) }))
      .filter(mark => mark.start < mark.end)
      .sort((a, b) => a.start - b.start);
    let last: IMark | undefined;
    for (const span of spans) {
      if (last && span.start <= last.end) {
        last.end = Math.max(last.end, span.end);
        continue;
      }
      last = span;
      out.push(span);
    }
  }
  // sort는 안정 정렬이라 시작이 같으면 MARK_TYPES 순서가 남는다.
  return out.sort((a, b) => a.start - b.start);
};

export const toSegments = ({ body, marks }: IRichText): ISegment[] => {
  const chars = [...body];
  const spans = normalizeMarks(marks, chars.length);
  const cuts = new Set([0, chars.length]);
  for (const span of spans) {
    cuts.add(span.start);
    cuts.add(span.end);
  }
  const points = [...cuts].sort((a, b) => a - b);
  const segments: ISegment[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const start = points[i]!;
    const end = points[i + 1]!;
    const types = MARK_TYPES.filter(type => spans.some(span => span.type === type && span.start <= start && end <= span.end));
    segments.push({ text: chars.slice(start, end).join(""), types });
  }
  return segments;
};

export const fromSegments = (segments: ISegment[]): IRichText => {
  let body = "";
  let position = 0;
  const marks: IMark[] = [];
  for (const { text, types } of segments) {
    const length = lengthOf(text);
    for (const type of types) marks.push({ type, start: position, end: position + length });
    body += text;
    position += length;
  }
  return { body, marks: normalizeMarks(marks, position) };
};

/** 앞뒤 공백을 자르고 서식을 자른 만큼 당긴다. 서버도 같은 일을 하지만, 화면에서 저장한 글과 쓰던 글을 견주려면 같은 모양이어야 한다 */
export const trimRich = ({ body, marks }: IRichText): IRichText => {
  const lead = lengthOf(body) - lengthOf(body.trimStart());
  const trimmed = body.trim();
  return { body: trimmed, marks: normalizeMarks(marks.map(mark => ({ ...mark, start: mark.start - lead, end: mark.end - lead })), lengthOf(trimmed)) };
};

export const sameRich = (a: IRichText, b: IRichText) =>
  a.body === b.body && JSON.stringify(normalizeMarks(a.marks, lengthOf(a.body))) === JSON.stringify(normalizeMarks(b.marks, lengthOf(b.body)));

// 본문에 올 수 없는 글자로 시작해서 평문 초안과 헷갈리지 않는다.
const RICH_PREFIX = "\u0000rich:";

/**
 * 초안 저장소(drafts.ts)는 문자열 하나만 담아서 서식이 있을 때만 JSON으로 싼다.
 * 서식이 없으면 평문 그대로라서, 서식이 생기기 전에 남긴 초안과 모양이 같다
 */
export const encodeRich = (rich: IRichText) => (rich.marks.length === 0 || !rich.body.trim() ? rich.body : RICH_PREFIX + JSON.stringify(rich));

const isMark = (value: unknown): value is IMark => {
  const mark = value as Partial<IMark> | null;
  return Boolean(mark) && MARK_TYPES.includes(mark!.type as TMarkType) && Number.isInteger(mark!.start) && Number.isInteger(mark!.end);
};

export const decodeRich = (value: string): IRichText => {
  if (!value.startsWith(RICH_PREFIX)) return { body: value, marks: [] };
  try {
    const parsed = JSON.parse(value.slice(RICH_PREFIX.length)) as Partial<IRichText>;
    const body = typeof parsed.body === "string" ? parsed.body : "";
    const marks = Array.isArray(parsed.marks) ? parsed.marks.filter(isMark) : [];
    return { body, marks: normalizeMarks(marks, lengthOf(body)) };
  } catch {
    return EMPTY_RICH;
  }
};
