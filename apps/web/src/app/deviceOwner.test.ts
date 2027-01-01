import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { IWorkMode } from "@/features/chat/workMode";

vi.mock("@/shared/lib/nativeApp", () => ({ nativeApp: {} }));

const ME = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const SEARCHES = JSON.stringify(["찾은 곳"]);
const WORK = JSON.stringify({ isOn: true, isSyncOn: false, captionSize: "large", events: [{ id: "e1", time: "", title: "적은 일정" }] });

/** Object.keys(localStorage)로 읽는 코드가 있어서 키를 그대로 가진 객체로 흉내 낸다 */
const stubStorage = (saved: Record<string, string>) => {
  const hidden = (value: unknown) => ({ value, enumerable: false });
  const storage: Record<string, string> = Object.defineProperties(
    { ...saved },
    {
      getItem: hidden((key: string) => storage[key] ?? null),
      setItem: hidden((key: string, value: string) => void (storage[key] = value)),
      removeItem: hidden((key: string) => void delete storage[key]),
    },
  );
  vi.stubGlobal("localStorage", storage);
  return storage;
};

/** 저장해 둔 것이 있는 기기에서 앱을 새로 연다 */
const openApp = async (saved: Record<string, string>) => {
  const storage = stubStorage(saved);
  const { setDeviceOwner } = await import("./deviceOwner");
  const { updateWorkMode } = await import("@/features/chat/workMode");
  return { storage, setDeviceOwner, updateWorkMode, workOf: (userId: string) => JSON.parse(storage[`tod.workMode.${userId}`] ?? "null") as Partial<IWorkMode> | null };
};

beforeEach(() => void vi.resetModules());
afterEach(() => void vi.unstubAllGlobals());

const OLD = { "tod.mapRecentSearches": SEARCHES, "tod.workMode": WORK, "tod.liveShareWhileMap": "true" };

it("혼자 쓰던 기기의 옛 값은 그대로 이어받는다", async () => {
  const { storage, setDeviceOwner, workOf } = await openApp({ ...OLD, [`tod.seenEntries.${ME}`]: "{}" });
  setDeviceOwner(ME);
  expect(storage[`tod.mapRecentSearches.${ME}`]).toBe(SEARCHES);
  expect(workOf(ME)).toEqual(JSON.parse(WORK));
  expect(storage["tod.liveShareWhileMap"]).toBe("true");
  expect([storage["tod.mapRecentSearches"], storage["tod.workMode"]]).toEqual([undefined, undefined]);
});

it.each([
  ["다른 사람이 쓴 흔적이 있으면", { [`tod.seenEntries.${ME}`]: "{}", [`tod.seenEntries.${OTHER}`]: "{}" }],
  ["지금 사람이 쓴 흔적이 없으면", {}],
])("%s 옛 값의 내용은 버리고 업무모드의 설정만 남긴다", async (_, traces) => {
  const { storage, setDeviceOwner, workOf } = await openApp({ ...OLD, ...traces });
  setDeviceOwner(ME);
  expect(workOf(ME)).toEqual({ isOn: true, isSyncOn: false, captionSize: "large", isCaptionPicked: false });
  expect(JSON.stringify(storage)).not.toMatch(/찾은 곳|적은 일정/);
  expect(storage["tod.liveShareWhileMap"]).toBeUndefined();
});

it("계정을 바꾸면 앞사람의 업무모드가 보이지 않고, 돌아오면 다시 나온다", async () => {
  const { setDeviceOwner, updateWorkMode, workOf } = await openApp({});
  setDeviceOwner(ME);
  updateWorkMode({ isOn: true });
  setDeviceOwner(undefined);
  setDeviceOwner(OTHER);
  updateWorkMode({ captionSize: "small" });
  expect(workOf(OTHER)).toMatchObject({ isOn: false, captionSize: "small" });
  setDeviceOwner(ME);
  updateWorkMode({ captionSize: "large" });
  expect(workOf(ME)).toMatchObject({ isOn: true, captionSize: "large" });
});

it("누구 것인지 모르는 초안은 이어 쓰지 않는다", async () => {
  const { setDeviceOwner } = await openApp({ "tod.draft.chat": JSON.stringify({ value: "쓰던 글", savedAt: Date.now() }) });
  setDeviceOwner(ME);
  const { readDraft } = await import("@/shared/lib/drafts");
  expect(readDraft("chat")).toBeUndefined();
});
