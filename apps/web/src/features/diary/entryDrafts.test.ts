import { beforeEach, describe, expect, it, vi } from "vitest";
import { readDraft, saveDraft } from "@/shared/lib/drafts";
import { asidesBeside, dropAside, isUnseenRemote, newEntryKey, pickEntryText, putAside, readAsides, setAsideDraft, type IRemoteText } from "./entryDrafts";
import { EMPTY_RICH, encodeRich, type IRichText } from "./richText";

const DAY = "2026-12-23";
const KEY = newEntryKey(DAY);
const NOW = Date.parse("2026-12-23T12:00:00+09:00");

const rich = (body: string): IRichText => ({ body, marks: [] });
const remoteAt = (body: string, minutes: number): IRemoteText => ({ text: rich(body), at: new Date(NOW + minutes * 60_000).toISOString() });

beforeEach(() => {
  const items = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  });
  vi.useFakeTimers({ now: NOW });
  return () => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  };
});

describe("pickEntryText", () => {
  it("이 기기에만 글이 있거나 임시저장만 있으면 그 글을 고른다", () => {
    expect(pickEntryText(DAY, undefined).text).toEqual(EMPTY_RICH);
    expect(pickEntryText(DAY, remoteAt("PC 글", 0))).toMatchObject({ text: rich("PC 글"), kind: "draft", savedAt: remoteAt("", 0).at });
    saveDraft(KEY, "휴대폰 글");
    expect(pickEntryText(DAY, undefined)).toMatchObject({ text: rich("휴대폰 글"), kind: "device", savedAt: undefined });
  });

  it("두 글이 다르면 나중 것을 고르고, 임시저장하지 않은 글에는 저장한 때를 붙이지 않는다", () => {
    saveDraft(KEY, "휴대폰 글");
    expect(pickEntryText(DAY, remoteAt("PC 글", 1))).toMatchObject({ text: rich("PC 글"), kind: "draft", savedAt: remoteAt("", 1).at });
    expect(pickEntryText(DAY, remoteAt("PC 글", -1))).toMatchObject({ text: rich("휴대폰 글"), kind: "device", savedAt: undefined });
  });

  it("임시저장에서 이어 쓴 글이면 기기 시계가 늦어도 이 기기의 글을 고른다", () => {
    const remote = remoteAt("쓰던 글", 3);
    saveDraft(KEY, "쓰던 글에 더 쓴 글", remote.at);
    expect(pickEntryText(DAY, remote)).toMatchObject({ text: rich("쓰던 글에 더 쓴 글"), kind: "device", savedAt: remote.at });
  });
});

describe("isUnseenRemote", () => {
  it("초안이 이어받지 않은 서버 글이면서 내용이 다를 때만 보지 못한 글로 본다", () => {
    const remote = remoteAt("PC 글", 1);
    expect(isUnseenRemote(KEY, remote)).toBe(false);
    saveDraft(KEY, "휴대폰 글");
    expect(isUnseenRemote(KEY, undefined)).toBe(false);
    expect(isUnseenRemote(KEY, remote)).toBe(true);
    saveDraft(KEY, "휴대폰 글", remote.at);
    expect(isUnseenRemote(KEY, remote)).toBe(false);
    saveDraft(KEY, "PC 글 ");
    expect(isUnseenRemote(KEY, remote)).toBe(false);
  });
});

describe("따로 둔 글", () => {
  it("자리를 내준 초안을 옮기고 자리를 비운다", () => {
    const text: IRichText = { body: "휴대폰 글", marks: [{ type: "bold", start: 0, end: 3 }] };
    saveDraft(KEY, encodeRich(text));
    expect(setAsideDraft(DAY, KEY, rich("PC 글"))).toBe(true);
    expect(readDraft(KEY)).toBeUndefined();
    expect(readAsides(DAY)).toEqual([{ text, at: NOW, kind: "device" }]);
  });

  it("보이는 글과 같은 초안은 두지 않고 비우기만 한다", () => {
    saveDraft(KEY, "같은 글 ");
    expect(setAsideDraft(DAY, KEY, rich("같은 글"))).toBe(false);
    expect(setAsideDraft(DAY, KEY)).toBe(false);
    expect(readDraft(KEY)).toBeUndefined();
    expect(readAsides(DAY)).toEqual([]);
  });

  it("여러 글을 함께 두고, 같은 글은 하나만 남긴다", () => {
    putAside(DAY, { text: rich("첫 글"), at: 1, kind: "device" });
    putAside(DAY, { text: rich("둘째 글"), at: 2, kind: "draft" });
    putAside(DAY, { text: rich("첫 글 "), at: 3, kind: "device" });
    putAside(DAY, { text: rich("  "), at: 4, kind: "device" });
    expect(readAsides(DAY).map(({ text, at }) => [text.body, at])).toEqual([
      ["첫 글 ", 3],
      ["둘째 글", 2],
    ]);
    expect(asidesBeside(readAsides(DAY), rich("첫 글")).map(({ text }) => text.body)).toEqual(["둘째 글"]);
    dropAside(DAY, { text: rich("첫 글"), at: 3, kind: "device" });
    dropAside(DAY, { text: rich("둘째 글"), at: 2, kind: "draft" });
    expect(readAsides(DAY)).toEqual([]);
  });
});
