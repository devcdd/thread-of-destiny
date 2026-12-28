import { describe, expect, it } from "vitest";
import type { IChatMessage } from "./api";
import { hasMessageMenu, messageActionsOf } from "./messageMenu";

const messageOf = (part: Partial<IChatMessage>): IChatMessage => ({
  id: "m1",
  seq: 1,
  rev: 1,
  authorId: "me",
  kind: "text",
  body: "안녕",
  questionId: null,
  gameId: null,
  effect: null,
  isShared: false,
  giftItems: null,
  photo: null,
  voice: null,
  createdAt: "2026-12-28T00:00:00Z",
  editedAt: null,
  deletedAt: null,
  ...part,
});

describe("messageActionsOf", () => {
  it("내 글만 수정하고 지운다", () => {
    expect(messageActionsOf(messageOf({}), "me")).toMatchObject({ canEdit: true, canDelete: true });
    expect(hasMessageMenu(messageOf({ authorId: "partner" }), "me")).toBe(false);
  });
  it("질문을 붙인 글은 카드가 아니라서 다시 공유하지 않는다", () => {
    expect(messageActionsOf(messageOf({ questionId: "q1" }), "me")).toEqual({ canEdit: true, canCopy: true, canDelete: true, canShare: false });
  });
  it("상대가 올린 카드는 다시 공유만 한다", () => {
    const card = messageOf({ authorId: "partner", kind: "question", questionId: "q1", isShared: true });
    expect(messageActionsOf(card, "me")).toEqual({ canEdit: false, canCopy: false, canDelete: false, canShare: true });
  });
  it("저절로 올라온 질문 카드와 선물, 공지사항은 지우지 않는다", () => {
    for (const kind of ["question", "gift", "notice"] as const) expect(messageActionsOf(messageOf({ kind }), "me").canDelete).toBe(false);
  });
  it("지운 메시지에는 할 일이 없다", () => {
    expect(hasMessageMenu(messageOf({ deletedAt: "2026-12-28T00:00:00Z" }), "me")).toBe(false);
  });
});
