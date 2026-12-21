import { describe, expect, it } from "vitest";
import type { IPersonStats } from "./api";
import { averageChars, STAT_GROUPS } from "./statsRows";

const stats = (patch: Partial<IPersonStats> = {}): IPersonStats => ({
  entries: 0,
  comments: 0,
  voices: 0,
  photos: 0,
  chars: 0,
  likesReceived: 0,
  questions: 0,
  schedules: 0,
  pokes: 0,
  firstDay: null,
  ...patch,
});

const valueOf = (label: string, person: IPersonStats) => {
  const row = STAT_GROUPS.flatMap(group => group.rows).find(each => each.label === label);
  if (!row) throw new Error(`${label} 줄이 없습니다`);
  return row.valueOf(person);
};

describe("statsRows", () => {
  it("한 편 평균 글자 수를 반올림한다", () => {
    expect(averageChars({ chars: 1000, entries: 3 })).toBe(333);
    expect(averageChars({ chars: 5, entries: 2 })).toBe(3);
    expect(averageChars({ chars: 0, entries: 0 })).toBe(0);
  });

  it("오늘의 질문 답과 댓글 하트, 이어 쓴 날을 줄로 보여 준다", () => {
    const person = stats({ entries: 4, chars: 120, answers: 7, commentLikesReceived: 3, longestStreak: 12, voices: 2 });
    expect(valueOf("오늘의 질문 답", person)).toBe(7);
    expect(valueOf("댓글에 받은 하트", person)).toBe(3);
    expect(valueOf("가장 길게 이어 쓴 날", person)).toBe(12);
    expect(valueOf("그중 음성 댓글", person)).toBe(2);
    expect(valueOf("한 편 평균", person)).toBe(30);
  });

  it("예전 서버가 안 보낸 수는 0으로 본다", () => {
    for (const row of STAT_GROUPS.flatMap(group => group.rows)) expect(row.valueOf(stats())).toBe(0);
  });

  it("줄 이름이 겹치지 않는다", () => {
    const labels = STAT_GROUPS.flatMap(group => group.rows.map(row => row.label));
    expect(new Set(labels).size).toBe(labels.length);
  });
});
