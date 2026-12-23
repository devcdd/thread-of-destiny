import { describe, expect, it } from "vitest";
import type { IQuestionAnswer } from "./api";
import { listStatusOf, readMarkOf, resultOf, revealHintOf, waitingTextOf } from "./questionStatus";

describe("revealHintOf", () => {
  const each = { mode: "each" as const, revealed: false, mineAnswered: false, partnerAnswered: false };

  it("둘 다 아직이면 둘 다 답해야 열린다고 알린다", () => {
    expect(revealHintOf(each, "서연")).toBe("둘 다 답하면 서로의 답이 열려요.");
  });

  it("상대가 먼저 답했으면 내가 답하는 순간 열리고 잠긴다고 알린다", () => {
    expect(revealHintOf({ ...each, partnerAnswered: true }, "서연")).toBe("답하면 서로의 답이 열리고, 그 뒤에는 바꿀 수 없어요.");
  });

  it("내가 먼저 답했으면 상대를 기다린다고 알린다", () => {
    expect(revealHintOf({ ...each, mineAnswered: true }, "서연")).toBe("서연이 답하면 서로의 답이 열려요.");
  });

  it("같이 정하기와 이미 열린 질문은 알리지 않는다", () => {
    expect(revealHintOf({ ...each, mode: "together" }, "서연")).toBeUndefined();
    expect(revealHintOf({ ...each, mineAnswered: true, partnerAnswered: true, revealed: true }, "서연")).toBeUndefined();
  });
});

describe("waitingTextOf", () => {
  const together = { mode: "together" as const, revealed: true, mineAnswered: false, partnerAnswered: false };

  it("둘 다 답하지 않았으면 상대만 안 한 것처럼 말하지 않는다", () => {
    expect(waitingTextOf(together, "서연")).toBe("둘 다 아직 답하지 않았어요.");
    expect(waitingTextOf({ ...together, mineAnswered: true }, "서연")).toBe("서연이 아직 답하지 않았어요.");
  });

  it("상대가 답했으면 알리지 않는다", () => {
    expect(waitingTextOf({ ...together, partnerAnswered: true }, "서연")).toBeUndefined();
    expect(waitingTextOf({ ...together, mineAnswered: true, partnerAnswered: true }, "서연")).toBeUndefined();
  });

  it("각자 답하기는 서로의 답이 언제 열리는지 알린다", () => {
    expect(waitingTextOf({ ...together, mode: "each", revealed: false }, "서연")).toBe("둘 다 답하면 서로의 답이 열려요.");
  });
});

describe("listStatusOf", () => {
  it("둘 다 답한 고르기 질문은 같은지 갈렸는지 알린다", () => {
    expect(listStatusOf({ mineAnswered: true, partnerAnswered: true, matched: true }, "서연").text).toBe("둘 다 같은 걸 골랐어요");
    expect(listStatusOf({ mineAnswered: true, partnerAnswered: true, matched: false }, "서연").text).toBe("답이 갈렸어요");
    expect(listStatusOf({ mineAnswered: true, partnerAnswered: true, matched: null }, "서연").text).toBe("둘 다 답했어요");
  });

  it("갈린 뒤에 결론을 골랐으면 무엇으로 정했는지 알린다", () => {
    const decision = { optionId: "o1", by: "a", at: "2026-12-19T00:00:00Z" };
    expect(listStatusOf({ mineAnswered: true, partnerAnswered: true, matched: false, decision, result: "떡국 끓여 먹기" }, "서연").text).toBe("떡국 끓여 먹기로 정했어요");
  });

  it("누구 답을 기다리는지 알린다", () => {
    expect(listStatusOf({ mineAnswered: true, partnerAnswered: false }, "서연").text).toBe("서연의 답을 기다려요");
    expect(listStatusOf({ mineAnswered: false, partnerAnswered: true }, "서연").text).toBe("내 답을 기다려요");
  });
});

describe("resultOf", () => {
  const answer = (optionId: string): IQuestionAnswer => ({ optionId, body: null, updatedAt: "2026-12-19T00:00:00Z" });
  const options = [
    { id: "o1", label: "반지", authorId: "a" },
    { id: "o2", label: "목걸이", authorId: "a" },
  ];

  it("같은 걸 골랐으면 그 선택지를 넣어 알린다", () => {
    expect(resultOf({ kind: "choice", options, mine: answer("o2"), partner: answer("o2") })).toEqual({ text: "둘 다 목걸이를 골랐어요!", isSettled: true });
  });

  it("다르면 갈렸다고 알린다", () => {
    expect(resultOf({ kind: "choice", options, mine: answer("o1"), partner: answer("o2") })?.text).toBe("답이 갈렸어요");
  });

  it("갈린 뒤에 결론을 골랐으면 그 선택지로 정했다고 알린다", () => {
    const decision = { optionId: "o1", by: "a", at: "2026-12-19T00:00:00Z" };
    expect(resultOf({ kind: "choice", options, mine: answer("o1"), partner: answer("o2"), decision })).toEqual({ text: "반지로 정했어요!", isSettled: true });
  });

  it("상대 답이 아직 안 보이거나 직접 쓰기면 알리지 않는다", () => {
    expect(resultOf({ kind: "choice", options, mine: answer("o1"), partner: null })).toBeUndefined();
    expect(resultOf({ kind: "text", options: [], mine: answer("o1"), partner: answer("o1") })).toBeUndefined();
  });
});

describe("readMarkOf", () => {
  const messages = [
    { id: "m1", authorId: "a", body: "바다 가자", createdAt: "2026-12-19T00:00:00Z" },
    { id: "m2", authorId: "b", body: "좋아", createdAt: "2026-12-19T00:01:00Z" },
  ];

  it("새 대화가 있으면 마지막 메시지까지 본 것으로 적게 한다", () => {
    expect(readMarkOf({ unreadCount: 1, messages }, undefined)).toBe("m2");
  });

  it("새 대화가 없거나 예전 서버라 수를 모르면 적지 않는다", () => {
    expect(readMarkOf({ unreadCount: 0, messages }, undefined)).toBeUndefined();
    expect(readMarkOf({ messages }, undefined)).toBeUndefined();
    expect(readMarkOf(undefined, undefined)).toBeUndefined();
  });

  it("같은 메시지까지 이미 보냈으면 되풀이하지 않고, 그 뒤에 새 메시지가 오면 다시 적는다", () => {
    expect(readMarkOf({ unreadCount: 1, messages }, "m2")).toBeUndefined();
    const next = [...messages, { id: "m3", authorId: "b", body: "몇 시?", createdAt: "2026-12-19T00:02:00Z" }];
    expect(readMarkOf({ unreadCount: 2, messages: next }, "m2")).toBe("m3");
  });
});
