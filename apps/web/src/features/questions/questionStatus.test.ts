import { describe, expect, it } from "vitest";
import type { IQuestionAnswer } from "./api";
import { canPoke, listStatusOf, nextPokeAtOf, readMarkOf, resultOf, revealHintOf, waitingTextOf } from "./questionStatus";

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

  it("묻기만 한 질문은 답하는 사람만 기다린다", () => {
    const asked = { ...together, authorAnswers: false };
    expect(waitingTextOf({ ...asked, awaitsMe: false, awaitsPartner: true }, "서연")).toBe("서연이 아직 답하지 않았어요.");
    expect(waitingTextOf({ ...asked, awaitsMe: true, awaitsPartner: false }, "서연")).toBe("내 답만 기다리는 질문이에요.");
    expect(waitingTextOf({ ...asked, mineAnswered: true, awaitsMe: false, awaitsPartner: false }, "서연")).toBeUndefined();
  });
});

describe("canPoke", () => {
  it("내가 답했는데 상대가 답하지 않았을 때만 찌른다", () => {
    expect(canPoke({ mineAnswered: true, partnerAnswered: false })).toBe(true);
    expect(canPoke({ mineAnswered: false, partnerAnswered: false })).toBe(false);
    expect(canPoke({ mineAnswered: true, partnerAnswered: true })).toBe(false);
  });

  it("묻기만 한 사람은 답하지 않아도 찌르고, 답하는 사람은 찌르지 못한다", () => {
    const asked = { mineAnswered: false, partnerAnswered: false, authorAnswers: false };
    expect(canPoke({ ...asked, awaitsMe: false, awaitsPartner: true })).toBe(true);
    expect(canPoke({ ...asked, awaitsMe: true, awaitsPartner: false })).toBe(false);
    expect(canPoke({ ...asked, mineAnswered: true, awaitsMe: false, awaitsPartner: false })).toBe(false);
  });
});

describe("이따 답할게요", () => {
  const waiting = { mode: "each" as const, revealed: false, mineAnswered: true, partnerAnswered: false, partnerLaterAt: "2026-12-19T00:00:00Z" };

  it("상대가 이따 답한다고 했으면 찌르지 않고 그 말을 알린다", () => {
    expect(canPoke(waiting)).toBe(false);
    expect(waitingTextOf(waiting, "도윤")).toBe("도윤이 이따 답한다고 했어요.");
    expect(listStatusOf(waiting, "도윤").text).toBe("도윤이 이따 답한대요");
  });

  it("상대가 답했으면 알리지 않는다", () => {
    expect(waitingTextOf({ ...waiting, partnerAnswered: true, revealed: true }, "도윤")).toBeUndefined();
  });
});

describe("nextPokeAtOf", () => {
  const myPokeAt = "2026-12-19T06:20:15Z";

  it("한 시간이 지나기 전이면 다시 찌를 수 있는 때를 분을 올려 알린다", () => {
    expect(nextPokeAtOf({ myPokeAt }, Date.parse(myPokeAt))).toBe("2026-12-19T07:21:00.000Z");
    expect(nextPokeAtOf({ myPokeAt }, Date.parse("2026-12-19T07:20:59Z"))).toBe("2026-12-19T07:21:00.000Z");
  });

  it("찌르지 않았거나 때가 지났으면 알리지 않는다", () => {
    expect(nextPokeAtOf({ myPokeAt: null }, Date.now())).toBeUndefined();
    expect(nextPokeAtOf({ myPokeAt }, Date.parse("2026-12-19T07:21:00Z"))).toBeUndefined();
  });
});

describe("listStatusOf", () => {
  it("둘 다 답한 고르기 질문은 무엇을 같이 골랐는지, 갈렸는지 알린다", () => {
    expect(listStatusOf({ mineAnswered: true, partnerAnswered: true, matched: true, result: "강릉" }, "서연").text).toBe("둘 다 강릉을 골랐어요");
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

  it("내가 만든 질문은 상대가 답하기 전까지 내 차례라고 하지 않는다", () => {
    const mine = { mineAnswered: false, partnerAnswered: false, authorAnswers: true, awaitsMe: false, awaitsPartner: true };
    expect(listStatusOf(mine, "서연").text).toBe("서연의 답을 기다려요");
  });

  it("묻기만 한 질문은 답이 오면 무엇을 골랐는지 알린다", () => {
    const asked = { authorAnswers: false, awaitsMe: false, awaitsPartner: false };
    expect(listStatusOf({ ...asked, mineAnswered: false, partnerAnswered: true, result: "초밥" }, "서연").text).toBe("서연이 초밥을 골랐어요");
    expect(listStatusOf({ ...asked, mineAnswered: true, partnerAnswered: false, result: "초밥" }, "서연").text).toBe("초밥을 골랐어요");
    expect(listStatusOf({ ...asked, mineAnswered: false, partnerAnswered: true, result: null }, "서연").text).toBe("서연이 답했어요");
  });
});

describe("resultOf", () => {
  const both = { mineAnswered: true, partnerAnswered: true };
  const answer = (optionId: string): IQuestionAnswer => ({ optionId, body: null, updatedAt: "2026-12-19T00:00:00Z" });
  const options = [
    { id: "o1", label: "반지", authorId: "a" },
    { id: "o2", label: "목걸이", authorId: "a" },
  ];

  it("같은 걸 골랐으면 그 선택지를 넣어 알린다", () => {
    expect(resultOf({ ...both, kind: "choice", options, mine: answer("o2"), partner: answer("o2") }, "서연")).toEqual({ text: "둘 다 목걸이를 골랐어요!", isSettled: true });
  });

  it("다르면 갈렸다고 알린다", () => {
    expect(resultOf({ ...both, kind: "choice", options, mine: answer("o1"), partner: answer("o2") }, "서연")?.text).toBe("답이 갈렸어요");
  });

  it("갈린 뒤에 결론을 골랐으면 그 선택지로 정했다고 알린다", () => {
    const decision = { optionId: "o1", by: "a", at: "2026-12-19T00:00:00Z" };
    expect(resultOf({ ...both, kind: "choice", options, mine: answer("o1"), partner: answer("o2"), decision }, "서연")).toEqual({ text: "반지로 정했어요!", isSettled: true });
  });

  it("상대 답이 아직 안 보이거나 직접 쓰기면 알리지 않는다", () => {
    expect(resultOf({ ...both, kind: "choice", options, mine: answer("o1"), partner: null }, "서연")).toBeUndefined();
    expect(resultOf({ ...both, kind: "text", options: [], mine: answer("o1"), partner: answer("o1") }, "서연")).toBeUndefined();
  });

  it("묻기만 한 질문은 답하는 사람이 고른 것으로 정해진다", () => {
    const asked = { kind: "choice" as const, options, authorAnswers: false, awaitsMe: false };
    const answered = { mineAnswered: false, partnerAnswered: true, awaitsPartner: false };
    expect(resultOf({ ...asked, ...answered, mine: null, partner: answer("o2") }, "서연")).toEqual({ text: "서연이 목걸이를 골랐어요!", isSettled: true });
    expect(resultOf({ ...asked, mineAnswered: true, partnerAnswered: false, awaitsPartner: false, mine: answer("o2"), partner: null }, "서연")?.text).toBe("목걸이를 골랐어요!");
    // 물어본 사람이 먼저 골라 둔 것은 아직 정해진 답이 아니다.
    expect(resultOf({ ...asked, mineAnswered: true, partnerAnswered: false, awaitsPartner: true, mine: answer("o2"), partner: null }, "서연")).toBeUndefined();
  });
});

describe("readMarkOf", () => {
  const messages = [
    { id: "m1", authorId: "a", body: "바다 가자", createdAt: "2026-12-19T00:00:00Z" },
    { id: "m2", authorId: "b", body: "좋아", createdAt: "2026-12-19T00:01:00Z" },
  ];

  it("새 대화가 있으면 마지막 메시지까지 본 것으로 적게 한다", () => {
    expect(readMarkOf({ unreadCount: 1, messages }, undefined, "all")).toBe("m2");
    expect(readMarkOf({ unreadCount: 2, messages }, undefined, "all")).toBe("m2");
  });

  it("마지막 한 줄만 보였으면 새 대화가 하나일 때만 적는다", () => {
    expect(readMarkOf({ unreadCount: 1, messages }, undefined, "line")).toBe("m2");
    expect(readMarkOf({ unreadCount: 2, messages }, undefined, "line")).toBeUndefined();
    expect(readMarkOf({ unreadCount: 1, messages }, undefined, "none")).toBeUndefined();
  });

  it("새 대화가 없거나 예전 서버라 수를 모르면 적지 않는다", () => {
    expect(readMarkOf({ unreadCount: 0, messages }, undefined, "all")).toBeUndefined();
    expect(readMarkOf({ messages }, undefined, "all")).toBeUndefined();
    expect(readMarkOf(undefined, undefined, "all")).toBeUndefined();
  });

  it("같은 메시지까지 이미 보냈으면 되풀이하지 않고, 그 뒤에 새 메시지가 오면 다시 적는다", () => {
    expect(readMarkOf({ unreadCount: 1, messages }, "m2", "all")).toBeUndefined();
    const next = [...messages, { id: "m3", authorId: "b", body: "몇 시?", createdAt: "2026-12-19T00:02:00Z" }];
    expect(readMarkOf({ unreadCount: 2, messages: next }, "m2", "all")).toBe("m3");
  });
});
