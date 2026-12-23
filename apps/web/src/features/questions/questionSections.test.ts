import { describe, expect, it } from "vitest";
import type { IQuestionSummary } from "./api";
import { groupQuestions, groupTitleOf } from "./questionSections";

const question = (id: string, over: Partial<IQuestionSummary> = {}): IQuestionSummary => ({
  id, title: id, kind: "choice", mode: "together", authorId: "a", createdAt: "2026-12-19T00:00:00Z", mineAnswered: true, partnerAnswered: true,
  pokedAt: null, messageCount: 0, pinnedAt: null, archivedAt: null, ...over,
});

describe("groupQuestions", () => {
  it("서버가 준 차례 그대로 묶고, 다음 쪽에 이어지는 묶음은 하나로 합친다", () => {
    const groups = groupQuestions([
      { questions: [question("1", { section: "me" }), question("2", { section: "done" })], nextOffset: 2 },
      { questions: [question("3", { section: "done" })], nextOffset: null },
    ]);
    expect(groups.map(group => [group.section, group.questions.map(q => q.id)])).toEqual([
      ["me", ["1"]],
      ["done", ["2", "3"]],
    ]);
  });

  it("쪽을 받는 사이에 차례가 밀려 두 번 온 질문은 앞의 것만 남긴다", () => {
    const groups = groupQuestions([{ questions: [question("1", { section: "me" })] }, { questions: [question("1", { section: "done" }), question("2", { section: "done" })] }]);
    expect(groups.flatMap(group => group.questions.map(q => q.id))).toEqual(["1", "2"]);
  });
});

describe("groupTitleOf", () => {
  const toAnswer = question("1", { section: "me", mineAnswered: false, awaitsMe: true });
  const newChat = question("2", { section: "me", awaitsMe: false, unreadCount: 3 });

  it("내가 볼 묶음은 왜 들어왔는지와 탭 배지에 세는 수를 알린다", () => {
    expect(groupTitleOf({ section: "me", questions: [toAnswer, toAnswer] }, "서연")).toEqual({ text: "답할 질문", count: 2 });
    expect(groupTitleOf({ section: "me", questions: [newChat] }, "서연")).toEqual({ text: "새 대화가 온 질문", count: 1 });
    expect(groupTitleOf({ section: "me", questions: [toAnswer, newChat] }, "서연")).toEqual({ text: "답할 질문과 새 대화", count: 2 });
  });

  it("보관함과 묶음을 모르는 예전 서버의 목록에는 제목을 붙이지 않는다", () => {
    expect(groupTitleOf({ section: "archived", questions: [toAnswer] }, "서연")).toBeUndefined();
    expect(groupTitleOf({ section: undefined, questions: [toAnswer] }, "서연")).toBeUndefined();
  });
});
