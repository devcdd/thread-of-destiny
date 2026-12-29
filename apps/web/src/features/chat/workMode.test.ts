import { describe, expect, it } from "vitest";
import type { IChatMessage } from "./api";
import type { IOutgoing } from "./chatState";
import { cleanWorkEvents, workMemosOf, workModeOf, workRowsOf, workWeeksOf, type IWorkEvent, type IWorkMemo } from "./workMode";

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
  voice: null,
  replyTo: null,
  liked: false,
  createdAt: "2026-12-28T00:00:00Z",
  editedAt: null,
  deletedAt: null,
  ...patch,
});
const event = (time: string, title: string): IWorkEvent => ({ id: title, time, title });
const memo = (id: string): IWorkMemo => ({ id, text: id, isMine: false, createdAt: "2026-12-28T00:00:00Z" });

describe("workModeOf", () => {
  it("저장한 것이 없으면 꺼져 있고 처음 일정이 들어 있다", () => {
    const { isOn, events } = workModeOf(undefined);
    expect(isOn).toBe(false);
    expect(events.map(({ title }) => title)).toContain("주간 업무 공유");
  });

  it("꼴이 다른 일정은 버리고, 남은 것이 없으면 처음 일정으로 돌아간다", () => {
    expect(workModeOf({ isOn: true, events: [event("09:00", "회의"), { id: 1 }, null] })).toMatchObject({ isOn: true, events: [event("09:00", "회의")] });
    expect(workModeOf({ isOn: "true", events: [] })).toEqual(workModeOf(undefined));
  });
});

describe("workModeOf의 캡션과 동기화", () => {
  it("예전에 저장한 값에는 없어서 동기화는 켜고 캡션은 모두 중간 크기로 보여 준다", () => {
    expect(workModeOf({ isOn: true })).toMatchObject({ isSyncOn: true, captionSize: "medium", isCaptionPicked: false });
    expect(workModeOf({ captionSize: "huge" }).captionSize).toBe("medium");
  });

  it("저장한 값을 되살린다", () => {
    const saved = { isSyncOn: false, captionSize: "large", isCaptionPicked: true };
    expect(workModeOf(saved)).toMatchObject(saved);
  });
});

describe("cleanWorkEvents", () => {
  it("이름이 빈 일정을 빼고 종일, 이른 시각 순으로 놓는다", () => {
    expect(cleanWorkEvents([event("14:00", " 외근 "), { ...event("08:00", ""), id: "blank" }, event("", "마감"), event("09:30", "회의")]).map(({ time, title }) => [time, title])).toEqual([
      ["", "마감"],
      ["09:30", "회의"],
      ["14:00", "외근"],
    ]);
  });
});

describe("workMemosOf", () => {
  it("글이 없는 메시지는 첨부로 적고, 지운 메시지와 내린 공지사항은 뺀다", () => {
    const memos = workMemosOf([message(1, { authorId: "me" }), message(2, { kind: "photo", body: "" }), message(3, { deletedAt: "2026-12-28T00:01:00Z" }), message(4, { kind: "notice", body: "" })], [], "me");
    expect(memos.map(({ text, isMine }) => [text, isMine])).toEqual([
      ["1", true],
      ["첨부 1개", false],
    ]);
  });

  it("받은 메시지와 보내는 중인 메시지의 이모지를 글로 바꾸고, 다시 보낼 글은 그대로 둔다", () => {
    const sending: IOutgoing = { id: "new", body: "나도💕", createdAt: "2026-12-28T00:02:00Z", status: "sending" };
    const memos = workMemosOf([message(1, { body: "💕" })], [sending], "me");
    expect(memos.map(({ text }) => text)).toEqual(["(하트)", "나도(하트)"]);
    expect(memos[1]?.outgoing?.body).toBe("나도💕");
  });

  it("보내는 중인 메시지를 뒤에 붙이고, 이미 받은 것은 두 번 넣지 않는다", () => {
    const outgoing = (id: string): IOutgoing => ({ id, body: id, createdAt: "2026-12-28T00:02:00Z", status: "sending" });
    expect(workMemosOf([message(1)], [outgoing("m1"), outgoing("new")], "me").map(({ id }) => id)).toEqual(["m1", "new"]);
  });
});

describe("workRowsOf", () => {
  const events = [event("14:00", "외근"), event("09:30", "회의"), event("17:00", "보고")];
  const shape = (ids: string[]) => {
    const { older, latest } = workRowsOf(events, ids.map(memo));
    return [...older, latest].map(rows => rows.map(row => `${row.event.title}:${row.memo?.id ?? ""}`).join(" "));
  };

  it("메시지가 모자라면 앞의 일정을 비워 둔다", () => {
    expect(shape([])).toEqual(["회의: 외근: 보고:"]);
    expect(shape(["a"])).toEqual(["회의: 외근: 보고:a"]);
    expect(shape(["a", "b", "c"])).toEqual(["회의:a 외근:b 보고:c"]);
  });

  it("메시지가 더 많으면 마지막 메시지를 마지막 일정에 맞추고, 지난 것은 한 벌씩 나눠 담는다", () => {
    expect(shape(["a", "b", "c", "d"])).toEqual(["보고:a", "회의:b 외근:c 보고:d"]);
    expect(shape(["a", "b", "c", "d", "e", "f", "g", "h"])).toEqual(["외근:a 보고:b", "회의:c 외근:d 보고:e", "회의:f 외근:g 보고:h"]);
  });
});

describe("workWeeksOf", () => {
  it("앞뒤 빈칸을 이웃한 달의 날짜로 채운다", () => {
    const weeks = workWeeksOf("2026-12-28", 0);
    expect(weeks).toHaveLength(5);
    expect(weeks[0]).toEqual(["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"]);
    expect(weeks[4]?.at(-1)).toBe("2027-01-02");
  });

  it("월요일부터 시작해도 이웃한 달의 날짜로 채운다", () => {
    const weeks = workWeeksOf("2026-11-10", 1);
    expect(weeks).toHaveLength(6);
    expect([weeks[0]?.[0], weeks[0]?.at(-1), weeks[5]?.[0], weeks[5]?.at(-1)]).toEqual(["2026-10-26", "2026-11-01", "2026-11-30", "2026-12-06"]);
  });
});
