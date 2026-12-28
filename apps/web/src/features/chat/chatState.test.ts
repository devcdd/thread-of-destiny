import { describe, expect, it } from "vitest";
import type { IChatMessage, IChatPage } from "./api";
import { applyChanges, newMessageId, prependOlder, readSeqOf, stateOfPage, storeMessage, unseenEffectOf } from "./chatState";

const message = (seq: number, patch: Partial<IChatMessage> = {}): IChatMessage => ({
  id: `m${seq}`,
  seq,
  rev: seq,
  authorId: "partner",
  kind: "text",
  body: String(seq),
  questionId: null,
  gameId: null,
  effect: null,
  isShared: false,
  giftItems: null,
  photo: null,
  voice: null, replyTo: null, liked: false,
  createdAt: "2026-12-28T00:00:00Z",
  editedAt: null,
  deletedAt: null,
  ...patch,
});
const page = (messages: IChatMessage[], patch: Partial<IChatPage> = {}): IChatPage => ({
  room: "room",
  rev: Math.max(0, ...messages.map(({ rev }) => rev)),
  messages,
  hasMore: false,
  partnerReadSeq: 0,
  myReadSeq: 0,
  notice: null,
  ...patch,
});
const seqs = (state: { messages: IChatMessage[] }) => state.messages.map(({ seq }) => seq);

describe("applyChanges", () => {
  it("새 메시지는 뒤에 붙이고 바뀐 메시지는 제자리에서 바꾼다", () => {
    const next = applyChanges(stateOfPage(page([message(1), message(2)])), page([message(1, { rev: 3, body: "고침" }), message(4)]));
    expect(seqs(next)).toEqual([1, 2, 4]);
    expect(next.messages[0]?.body).toBe("고침");
    expect(next.rev).toBe(4);
  });

  it("늦게 온 예전 내용이 새 내용을 덮지 않는다", () => {
    const next = applyChanges(stateOfPage(page([message(1, { rev: 5, body: "새것" })])), page([message(1, { rev: 1 })]));
    expect(next.messages[0]?.body).toBe("새것");
  });

  it("아직 받지 않은 지난 대화의 변경은 끼워 넣지 않는다", () => {
    const state = stateOfPage(page([message(50), message(51)], { hasMore: true }));
    const next = applyChanges(state, page([message(3, { rev: 60 })]));
    expect(seqs(next)).toEqual([50, 51]);
    expect(next.rev).toBe(60);
    expect(next.hasOlder).toBe(true);
  });
});

it("지난 대화는 앞에 붙고, 더 없으면 그만 받는다", () => {
  const next = prependOlder(stateOfPage(page([message(3)], { hasMore: true })), page([message(1), message(2)]));
  expect(seqs(next)).toEqual([1, 2, 3]);
  expect(next.hasOlder).toBe(false);
});

it("상대가 보낸 것이 있을 때만 읽었다고 알린다", () => {
  expect(readSeqOf(stateOfPage(page([message(1), message(2, { authorId: "me" })])), "me")).toBe(1);
  expect(readSeqOf(stateOfPage(page([message(1)], { myReadSeq: 1 })), "me")).toBeUndefined();
  expect(readSeqOf(undefined, "me")).toBeUndefined();
});

it("아직 읽지 않은 마지막 효과 하나만 고른다", () => {
  const state = stateOfPage(page([message(1, { effect: "sun" }), message(2, { effect: "moon" }), message(3, { effect: "hearts", authorId: "me" }), message(4, { effect: "sun", deletedAt: "x" })]));
  expect(unseenEffectOf(state, "me", 0)?.seq).toBe(2);
  expect(unseenEffectOf(state, "me", 2)).toBeUndefined();
});

it("메시지 id는 서버가 받는 uuid 모양이다", () => {
  expect(newMessageId()).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
  expect(newMessageId()).not.toBe(newMessageId());
});

describe("공지사항", () => {
  const notice = (seq: number, body: string) => message(seq, { kind: "notice", body });
  it("늦게 온 응답이 새 공지를 옛 공지로 되돌리지 않는다", () => {
    const state = storeMessage(stateOfPage(page([message(1)])), notice(3, "새 공지"));
    expect(state.notice?.body).toBe("새 공지");
    expect(applyChanges(state, page([], { notice: notice(2, "옛 공지") })).notice?.body).toBe("새 공지");
  });
  it("보낸 답으로 rev를 올리지 않는다", () => {
    expect(storeMessage(stateOfPage(page([message(1)])), notice(3, "새 공지")).rev).toBe(1);
  });
});
