import { afterEach, describe, expect, it, vi } from "vitest";
import { lockBody } from "@/shared/lib/bodyLock";
import {
  closeWithParent,
  dropQueryParam,
  goBackOr,
  goUpTo,
  historyDepth,
  isSameOriginPath,
  isTabRoot,
  lastLeavingScrollY,
  movedPathOf, navigate,
  openTab,
  parseRoute,
  rememberedTabScroll,
  setLeaveGuard,
} from "./router";
import { setStackHandle } from "./screenStack";

const version = vi.hoisted(() => ({ hasNew: false }));
vi.mock("./appVersion", () => ({ hasNewVersion: () => version.hasNew }));

/** 이 문서의 기록을 흉내 낸다. entries의 마지막이 지금 화면이고, 순서대로 depth를 매긴다 */
const fakeHistory = (entries: string[]) => {
  const stack = entries.map((path, depth) => ({ path, state: { depth } as unknown }));
  let index = stack.length - 1;
  const current = () => stack[index]!;
  const reload = vi.fn();
  vi.stubGlobal("location", {
    reload,
    get pathname() {
      return current().path.split("?")[0];
    },
    get search() {
      const query = current().path.split("?")[1];
      return query ? `?${query}` : "";
    },
  });
  vi.stubGlobal("history", {
    get state() {
      return current().state;
    },
    pushState: (state: unknown, _title: string, path: string) => {
      stack.splice(index + 1);
      stack.push({ path, state });
      index += 1;
    },
    replaceState: (state: unknown, _title: string, path: string) => {
      stack[index] = { path, state };
    },
    back: () => {
      index -= 1;
    },
    go: (delta: number) => {
      index += delta;
      popListeners.forEach(listener => listener());
    },
  });
  const popListeners = new Set<() => void>();
  const fakeWindow = {
    scrollY: 0,
    scrollTo: vi.fn(),
    matchMedia: () => ({ matches: false }),
    addEventListener: (_type: string, listener: () => void) => popListeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => popListeners.delete(listener),
  };
  vi.stubGlobal("window", fakeWindow);
  return { paths: () => stack.map(entry => entry.path), current: () => current().path, reload, window: fakeWindow };
};

/** 화면 스택이 쌓아 둔 바로 앞 화면. 밀어서 돌아가는 움직임은 없는 것으로 둔다 */
const stackUnder = (under: string | undefined) => setStackHandle({ slideBack: () => false, underPath: () => under });

afterEach(() => {
  vi.unstubAllGlobals();
  setStackHandle(undefined);
  version.hasNew = false;
});

describe("navigate", () => {
  it("새 배포가 있으면 기록을 먼저 쌓고 그 자리를 새로 불러와서 depth를 이어받는다", () => {
    const history = fakeHistory(["/decide"]);
    version.hasNew = true;
    navigate("/decide/24450450-378a-47c6-b306-acc8e5479e03");
    expect(history.paths()).toEqual(["/decide", "/decide/24450450-378a-47c6-b306-acc8e5479e03"]);
    expect(historyDepth()).toBe(1);
    expect(history.reload).toHaveBeenCalledOnce();
  });

  it("지도를 보다가 지도 알림을 누르면 기록을 쌓지 않아서 나가기 한 번으로 지도를 떠난다", () => {
    const history = fakeHistory(["/gifts", "/settings/map"]);
    navigate("/settings/map?travel=1");
    expect(history.paths()).toEqual(["/gifts", "/settings/map?travel=1"]);
    expect(historyDepth()).toBe(1);
  });

  it("새 배포가 없으면 새로 불러오지 않는다", () => {
    const history = fakeHistory(["/decide"]);
    navigate("/settings");
    expect(history.current()).toBe("/settings");
    expect(history.reload).not.toHaveBeenCalled();
  });

  it("창을 닫자마자 옮겨서 창 스크롤이 0으로 읽혀도 창을 열기 전 스크롤을 적는다", () => {
    const history = fakeHistory(["/gifts", "/gifts/foods"]);
    vi.stubGlobal("document", { body: { style: {} } });
    history.window.scrollY = 3938;
    const unlock = lockBody();
    history.window.scrollY = 0;
    navigate("/settings/map?food=0f8fad5b-d9cb-469f-a165-70867728950e");
    expect(lastLeavingScrollY()).toBe(3938);
    unlock();
  });
});

describe("movedPathOf", () => {
  it("한 화면이던 설정의 focus 주소를 그 칸이 있는 안쪽 화면으로 바꾼다", () => {
    expect(movedPathOf("/settings?focus=birthday")).toBe("/settings/couple?focus=birthday");
    expect(movedPathOf("/settings?focus=location")).toBe("/settings/location?focus=location");
    expect(movedPathOf("/settings?focus=toString")).toBe("/settings?focus=toString");
    expect(movedPathOf("/settings")).toBe("/settings");
  });

  it("예전 알림 주소를 열고 focus를 빼도 안쪽 화면에 남는다", () => {
    const history = fakeHistory(["/"]);
    navigate("/settings?focus=started-on");
    dropQueryParam("focus");
    expect(history.paths()).toEqual(["/", "/settings/couple"]);
  });
});

describe("dropQueryParam", () => {
  it("기록을 쌓지 않고 그 값만 주소에서 뺀다", () => {
    const history = fakeHistory(["/gifts", "/gifts/bucket?item=0b9c7e2a-4f1d-4c3a-9e8b-1a2b3c4d5e6f"]);
    dropQueryParam("item");
    expect(history.paths()).toEqual(["/gifts", "/gifts/bucket"]);
    expect(historyDepth()).toBe(1);
    expect(history.window.scrollTo).not.toHaveBeenCalled();
  });

  it("다른 쿼리 값은 남긴다", () => {
    const history = fakeHistory(["/calendar?day=2026-12-24&schedule=0b9c7e2a-4f1d-4c3a-9e8b-1a2b3c4d5e6f"]);
    dropQueryParam("schedule");
    expect(history.current()).toBe("/calendar?day=2026-12-24");
  });

  it("그 값이 없으면 주소를 건드리지 않는다", () => {
    const history = fakeHistory(["/gifts/bucket"]);
    const replaceState = vi.spyOn(globalThis.history, "replaceState");
    dropQueryParam("item");
    expect(history.current()).toBe("/gifts/bucket");
    expect(replaceState).not.toHaveBeenCalled();
  });

  it("쓰던 내용이 있는 화면이어도 묻지 않고 뺀다", () => {
    const history = fakeHistory(["/gifts/bucket?item=0b9c7e2a-4f1d-4c3a-9e8b-1a2b3c4d5e6f"]);
    const guard = vi.fn();
    setLeaveGuard(guard);
    dropQueryParam("item");
    setLeaveGuard(undefined);
    expect(history.current()).toBe("/gifts/bucket");
    expect(guard).not.toHaveBeenCalled();
  });
});

describe("openTab", () => {
  it("지금 탭의 첫 화면에서 그 탭을 다시 누르면 맨 위로 올린다", () => {
    const history = fakeHistory(["/calendar"]);
    history.window.scrollY = 900;
    openTab("/calendar");
    expect(history.paths()).toEqual(["/calendar"]);
    expect(history.window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
  });

  it("탭 첫 화면을 떠날 때의 스크롤을 기억한다", () => {
    const history = fakeHistory(["/calendar"]);
    history.window.scrollY = 640;
    openTab("/gifts");
    expect(history.paths()).toEqual(["/gifts"]);
    expect(rememberedTabScroll("/calendar")).toBe(640);
  });

  it("한 단계 들어간 화면에서 탭을 옮기면 그 화면의 스크롤을 탭 첫 화면의 것으로 적지 않는다", () => {
    const history = fakeHistory(["/gifts"]);
    history.window.scrollY = 320;
    navigate("/gifts/shop");
    expect(rememberedTabScroll("/gifts")).toBe(320);
    history.window.scrollY = 1500;
    openTab("/calendar");
    expect(history.current()).toBe("/calendar");
    expect(historyDepth()).toBe(0);
    expect(rememberedTabScroll("/gifts")).toBe(320);
  });
});

describe("소곤소곤에 들어가고 나가기", () => {
  const id = "24450450-378a-47c6-b306-acc8e5479e03";
  const exit = goBackOr("/");

  it("탭으로 열면 보던 화면 위에 쌓여서 나가면 그 화면으로 돌아간다", () => {
    const history = fakeHistory(["/calendar"]);
    openTab("/decide");
    expect(history.paths()).toEqual(["/calendar", "/decide"]);
    exit();
    expect(history.current()).toBe("/calendar");
  });

  it("알림으로 바로 열었으면 나갈 때 끄적끄적으로 간다", () => {
    const history = fakeHistory([`/decide?message=${id}`]);
    dropQueryParam("message");
    exit();
    expect(history.paths()).toEqual(["/"]);
  });

  it("채팅을 보다가 채팅 알림을 누르면 기록을 쌓지 않는다", () => {
    const history = fakeHistory(["/calendar"]);
    openTab("/decide");
    navigate(`/decide?message=${id}`);
    expect(history.paths()).toEqual(["/calendar", `/decide?message=${id}`]);
    dropQueryParam("message");
    exit();
    expect(history.current()).toBe("/calendar");
  });

  it("안쪽 화면에서 채팅 알림을 누르면 쌓여 있던 채팅으로 돌아가 그 메시지를 연다", () => {
    const history = fakeHistory(["/calendar"]);
    openTab("/decide");
    navigate("/decide/questions");
    navigate(`/decide/${id}`);
    navigate(`/decide?message=${id}`);
    expect(history.current()).toBe(`/decide?message=${id}`);
    expect(historyDepth()).toBe(1);
    exit();
    expect(history.current()).toBe("/calendar");
  });

  it("목록에서 연 질문을 채팅에 공유해도 나가기 한 번으로 나간다", () => {
    const history = fakeHistory(["/calendar"]);
    openTab("/decide");
    navigate("/decide/questions");
    navigate(`/decide/${id}`);
    stackUnder("/decide/questions");
    goUpTo("/decide");
    expect(history.current()).toBe("/decide");
    expect(historyDepth()).toBe(1);
    exit();
    expect(history.current()).toBe("/calendar");
  });

  it("채팅을 다른 화면으로 바꾼 뒤에는 없는 채팅으로 돌아가지 않는다", () => {
    const history = fakeHistory(["/calendar"]);
    openTab("/decide");
    navigate("/gifts", { replace: true });
    navigate("/gifts/shop");
    openTab("/decide");
    expect(history.paths()).toEqual(["/calendar", "/gifts", "/gifts/shop", "/decide"]);
  });
});

describe("goUpTo", () => {
  it("바로 앞 화면이 윗 단계면 뒤로 간다", () => {
    const history = fakeHistory(["/decide", "/decide/24450450-378a-47c6-b306-acc8e5479e03"]);
    stackUnder("/decide");
    goUpTo("/decide");
    expect(history.current()).toBe("/decide");
    expect(historyDepth()).toBe(0);
  });

  it("푸시로 바로 연 화면은 윗 단계를 새로 쌓지 않고 지금 기록을 바꾼다", () => {
    const id = "24450450-378a-47c6-b306-acc8e5479e03";
    const history = fakeHistory(["/", `/decide/${id}/chat`]);
    stackUnder("/");
    goUpTo(`/decide/${id}`);
    expect(history.paths()).toEqual(["/", `/decide/${id}`]);
    expect(historyDepth()).toBe(1);
  });

  it("쌓아 둔 화면이 없어도 기록을 바꾼다", () => {
    const history = fakeHistory(["/decide/24450450-378a-47c6-b306-acc8e5479e03"]);
    stackUnder(undefined);
    goUpTo("/decide?view=archived");
    expect(history.paths()).toEqual(["/decide?view=archived"]);
    expect(historyDepth()).toBe(0);
  });
});

describe("goBackOr", () => {
  it("앞 화면이 있으면 뒤로 간다", () => {
    const history = fakeHistory(["/", "/settings/map"]);
    goBackOr("/settings")();
    expect(history.current()).toBe("/");
  });

  it("주소로 바로 열었으면 지금 기록을 fallback으로 바꾼다", () => {
    const history = fakeHistory(["/settings/map?flag=0f8fad5b-d9cb-469f-a165-70867728950e"]);
    goBackOr("/settings")();
    expect(history.paths()).toEqual(["/settings"]);
    expect(historyDepth()).toBe(0);
  });
});

describe("parseRoute", () => {
  it("주소를 화면으로 바꾼다", () => {
    expect(parseRoute("/")).toEqual({ name: "diary" });
    expect(parseRoute("/decide")).toEqual({ name: "chat" });
    expect(parseRoute("/decide/questions")).toEqual({ name: "decide", archived: false });
    expect(parseRoute("/decide/new")).toEqual({ name: "decide-new" });
    expect(parseRoute("/decide/new?example=eat")).toEqual({ name: "decide-new", example: "eat" });
    expect(parseRoute("/decide/balance")).toEqual({ name: "balance" });
    expect(parseRoute("/decide/balance?view=results")).toEqual({ name: "balance", view: "results" });
    expect(parseRoute("/decide/balance?view=nope")).toEqual({ name: "balance" });
    expect(parseRoute("/patch-notes")).toEqual({ name: "patch-notes" });
    expect(parseRoute("/settings")).toEqual({ name: "settings" });
    expect(parseRoute("/settings/display")).toEqual({ name: "settings", section: "display" });
    expect(parseRoute("/settings/location?focus=location")).toEqual({ name: "settings", section: "location", focus: "location" });
    expect(parseRoute("/settings/couple?focus=started-on")).toEqual({ name: "settings", section: "couple", focus: "started-on" });
    expect(parseRoute("/settings/couple?focus=location")).toEqual({ name: "settings", section: "couple" });
    expect(parseRoute("/settings/stats")).toEqual({ name: "stats" });
    expect(parseRoute("/settings/stats/entries")).toEqual({ name: "stats-entries" });
    expect(parseRoute("/settings/stats/entries?who=partner")).toEqual({ name: "stats-entries", who: "partner" });
    expect(parseRoute("/settings/stats/answers")).toEqual({ name: "stats-answers" });
    expect(parseRoute("/settings/stats/answers?who=mine")).toEqual({ name: "stats-answers", who: "mine" });
    expect(parseRoute("/settings/stats/photos")).toEqual({ name: "stats-photos" });
    expect(parseRoute("/settings/stats/voices")).toEqual({ name: "stats-voices" });
    expect(parseRoute("/settings/stats/photos?who=mine")).toEqual({ name: "stats-photos", who: "mine" });
    expect(parseRoute("/settings/stats/voices?who=partner")).toEqual({ name: "stats-voices", who: "partner" });
    expect(parseRoute("/settings/stats/voices?who=both")).toEqual({ name: "stats-voices" });
    expect(parseRoute("/settings/map")).toEqual({ name: "map" });
    expect(parseRoute("/settings/map?food=0f8fad5b-d9cb-469f-a165-70867728950e")).toEqual({ name: "map", food: "0f8fad5b-d9cb-469f-a165-70867728950e" });
    expect(parseRoute("/settings/map?food=nope")).toEqual({ name: "map" });
    expect(parseRoute("/settings/map?flag=0f8fad5b-d9cb-469f-a165-70867728950e")).toEqual({ name: "map", flag: "0f8fad5b-d9cb-469f-a165-70867728950e" });
    expect(parseRoute("/settings/map?place=0f8fad5b-d9cb-469f-a165-70867728950e")).toEqual({ name: "map", place: "0f8fad5b-d9cb-469f-a165-70867728950e" });
    expect(parseRoute("/settings/map?place=nope")).toEqual({ name: "map" });
    expect(parseRoute("/settings/map?travel=1")).toEqual({ name: "map", travel: true });
    expect(parseRoute("/settings/map?travel=0")).toEqual({ name: "map" });
    expect(parseRoute("/settings/map?register=1")).toEqual({ name: "map", register: true });
    expect(parseRoute("/gifts")).toEqual({ name: "gifts" });
    expect(parseRoute("/gifts/box")).toEqual({ name: "gift-box" });
    expect(parseRoute("/gifts/shop")).toEqual({ name: "gift-shop" });
    expect(parseRoute("/gifts/shop?view=pass")).toEqual({ name: "gift-shop", pass: true });
    expect(parseRoute("/gifts/bucket")).toEqual({ name: "bucket" });
    expect(parseRoute("/gifts/pet")).toEqual({ name: "pet", mine: false });
    expect(parseRoute("/gifts/pet?view=mine")).toEqual({ name: "pet", mine: true });
    expect(parseRoute("/gifts/pet?tab=look")).toEqual({ name: "pet", mine: false, tab: "look" });
    expect(parseRoute("/gifts/pet?tab=home")).toEqual({ name: "pet", mine: false, tab: "home" });
    expect(parseRoute("/gifts/pet?tab=shop")).toEqual({ name: "pet", mine: false, tab: "shop" });
    expect(parseRoute("/gifts/pet?tab=care")).toEqual({ name: "pet", mine: false });
    expect(parseRoute("/gifts/pet/meet")).toEqual({ name: "pet-meet" });
    expect(parseRoute("/gifts/pet/meet?at=park")).toEqual({ name: "pet-meet", at: "park" });
    expect(parseRoute("/gifts/pet/meet?at=moon")).toEqual({ name: "pet-meet" });
    expect(parseRoute("/gifts/pet?tab=look&item=hat:ribbon,top:coat")).toEqual({ name: "pet", mine: false, tab: "look", items: ["hat:ribbon", "top:coat"] });
    expect(parseRoute("/gifts/pet?tab=home&item=home:sofa,<b>")).toEqual({ name: "pet", mine: false, tab: "home", items: ["home:sofa"] });
    expect(parseRoute("/gifts/pet?tab=look&item=")).toEqual({ name: "pet", mine: false, tab: "look" });
    expect(parseRoute("/gifts/pet?item=hat:ribbon")).toEqual({ name: "pet", mine: false });
    expect(parseRoute("/admin")).toEqual({ name: "admin" });
    expect(parseRoute("/calendar")).toEqual({ name: "calendar" });
    expect(parseRoute("/calendar?day=2026-12-24")).toEqual({ name: "calendar", day: "2026-12-24" });
    expect(parseRoute("/calendar/new")).toEqual({ name: "calendar-new" });
    expect(parseRoute("/calendar/new?day=2026-12-24")).toEqual({ name: "calendar-new", day: "2026-12-24" });
    expect(parseRoute("/calendar/new?day=2026-12-24&until=2026-12-26")).toEqual({ name: "calendar-new", day: "2026-12-24", until: "2026-12-26" });
    expect(parseRoute("/calendar/new?day=2026-12-24&until=2026-12-23")).toEqual({ name: "calendar-new", day: "2026-12-24" });
    const question = "24450450-378a-47c6-b306-acc8e5479e03";
    expect(parseRoute(`/calendar/new?question=${question}`)).toEqual({ name: "calendar-new", question });
    expect(parseRoute(`/settings/map?play=${question}`)).toEqual({ name: "map", play: question });
    expect(parseRoute("/calendar/new?question=1")).toEqual({ name: "calendar-new" });
    expect(parseRoute("/calendar/new?day=2026-12-24&from=phone")).toEqual({ name: "calendar-new", day: "2026-12-24", fromPhone: true });
    const edit = { name: "calendar-edit", id: "24450450-378a-47c6-b306-acc8e5479e03" };
    expect(parseRoute("/calendar/24450450-378a-47c6-b306-acc8e5479e03/edit")).toEqual(edit);
    expect(parseRoute("/calendar/24450450-378a-47c6-b306-acc8e5479e03/edit?day=2026-12-24")).toEqual({ ...edit, day: "2026-12-24" });
    const id = "24450450-378a-47c6-b306-acc8e5479e03";
    expect(parseRoute(`/decide/${id}`)).toEqual({ name: "question", id });
    expect(parseRoute(`/decide/${id}/chat`)).toEqual({ name: "question", id });
    expect(parseRoute("/auth/kakao")).toEqual({ name: "kakao-callback" });
    expect(parseRoute("/invite")).toEqual({ name: "invite" });
    expect(parseRoute("/privacy")).toEqual({ name: "policy", page: "privacy" });
    expect(parseRoute("/terms")).toEqual({ name: "policy", page: "terms" });
    expect(parseRoute("/support")).toEqual({ name: "policy", page: "support" });
  });

  it("버킷리스트는 소곤소곤 탭에 있던 때의 주소도 받는다", () => {
    expect(parseRoute("/decide/bucket")).toEqual({ name: "bucket" });
  });

  it("끄적끄적은 쿼리스트링의 날짜를 받는다", () => {
    expect(parseRoute("/?day=2026-11-27")).toEqual({ name: "diary", day: "2026-11-27" });
    expect(parseRoute("/?day=nope")).toEqual({ name: "diary" });
    expect(parseRoute("/invite?code=ABC")).toEqual({ name: "invite" });
  });

  it("끄적끄적은 쿼리스트링의 사람 칸을 받는다", () => {
    expect(parseRoute("/?day=2026-11-27&side=partner")).toEqual({ name: "diary", day: "2026-11-27", side: "partner" });
    expect(parseRoute("/?side=mine")).toEqual({ name: "diary", side: "mine" });
    expect(parseRoute("/?side=mine&write=1")).toEqual({ name: "diary", side: "mine", write: true });
    expect(parseRoute("/?write=yes")).toEqual({ name: "diary" });
    expect(parseRoute("/?day=2026-11-27&side=nope")).toEqual({ name: "diary", day: "2026-11-27" });
  });

  it("끄적끄적은 쿼리스트링의 댓글 id를 받는다", () => {
    const id = "0b9c7e2a-4f1d-4c3a-9e8b-1a2b3c4d5e6f";
    expect(parseRoute(`/?day=2026-11-27&side=mine&comment=${id}`)).toEqual({ name: "diary", day: "2026-11-27", side: "mine", comment: id });
    expect(parseRoute("/?day=2026-11-27&comment=nope")).toEqual({ name: "diary", day: "2026-11-27" });
  });

  it("목록 화면은 쿼리스트링으로 내려가 강조할 항목 id를 받는다", () => {
    const id = "0b9c7e2a-4f1d-4c3a-9e8b-1a2b3c4d5e6f";
    expect(parseRoute(`/gifts/bucket?item=${id}`)).toEqual({ name: "bucket", item: id });
    expect(parseRoute(`/decide/bucket?item=${id}`)).toEqual({ name: "bucket", item: id });
    expect(parseRoute(`/gifts/foods?item=${id}`)).toEqual({ name: "foods", item: id });
    expect(parseRoute(`/gifts/plays?item=${id}`)).toEqual({ name: "plays", item: id });
    expect(parseRoute(`/gifts/box?item=${id}`)).toEqual({ name: "gift-box", item: id });
    expect(parseRoute("/gifts/foods?item=nope")).toEqual({ name: "foods" });
    expect(parseRoute(`/gifts/shop?item=${id}`)).toEqual({ name: "gift-shop" });
  });

  it("네컷은 보관함이 먼저 열리고 만들기는 그 아래 주소다", () => {
    expect(parseRoute("/gifts/booth")).toEqual({ name: "booth" });
    expect(parseRoute("/gifts/booth/new")).toEqual({ name: "booth-new" });
    const sheet = "0b9c7e2a-4f1d-4c3a-9e8b-1a2b3c4d5e6f";
    expect(parseRoute(`/gifts/booth?sheet=${sheet}`)).toEqual({ name: "booth", sheet });
    expect(parseRoute("/gifts/booth?sheet=nope")).toEqual({ name: "booth" });
    expect(parseRoute(`/gifts/booth/new?edit=${sheet}`)).toEqual({ name: "booth-new", edit: sheet });
    expect(parseRoute(`/gifts/booth/new?jam=${sheet}`)).toEqual({ name: "booth-new", jam: sheet });
    expect(parseRoute(`/gifts/booth/new?preset=${sheet}`)).toEqual({ name: "booth-new", preset: sheet });
    expect(parseRoute(`/gifts/booth/new?draft=${sheet}`)).toEqual({ name: "booth-new", draft: sheet });
    expect(parseRoute(`/gifts/booth/jam/${sheet}`)).toEqual({ name: "booth-jam", id: sheet });
    expect(parseRoute("/gifts/booth/jam/nope")).not.toEqual(expect.objectContaining({ name: "booth-jam" }));
  });

  it("채팅은 쿼리스트링의 메시지와 질문 id를 받고, 예전 질문 대화 주소는 질문을 연다", () => {
    const id = "24450450-378a-47c6-b306-acc8e5479e03";
    const message = "0b9c7e2a-4f1d-4c3a-9e8b-1a2b3c4d5e6f";
    expect(parseRoute(`/decide/${id}/chat?message=${message}`)).toEqual({ name: "question", id });
    expect(parseRoute(`/decide?message=${message}`)).toEqual({ name: "chat", message });
    expect(parseRoute(`/decide?question=${id}`)).toEqual({ name: "chat", question: id });
    expect(parseRoute("/decide?question=nope")).toEqual({ name: "chat" });
    expect(parseRoute(`/decide/${id}?message=${message}`)).toEqual({ name: "question", id });
  });

  it("캘린더는 날짜와 함께 온 일정 id만 받는다", () => {
    const id = "0b9c7e2a-4f1d-4c3a-9e8b-1a2b3c4d5e6f";
    expect(parseRoute(`/calendar?day=2026-12-24&schedule=${id}`)).toEqual({ name: "calendar", day: "2026-12-24", schedule: id });
    expect(parseRoute(`/calendar?schedule=${id}`)).toEqual({ name: "calendar" });
    expect(parseRoute("/calendar?day=2026-12-24&schedule=nope")).toEqual({ name: "calendar", day: "2026-12-24" });
    expect(parseRoute("/calendar?subscribe=1")).toEqual({ name: "calendar", subscribe: true });
    expect(parseRoute("/calendar?day=2026-12-24&search=1")).toEqual({ name: "calendar", day: "2026-12-24", search: true });
  });

  it("끄적끄적은 쿼리스트링으로 오늘의 질문 답 창을 연다", () => {
    expect(parseRoute("/?day=2026-11-27&side=partner&answers=1")).toEqual({ name: "diary", day: "2026-11-27", side: "partner", answers: true });
    expect(parseRoute("/?day=2026-11-27&answers=yes")).toEqual({ name: "diary", day: "2026-11-27" });
  });

  it("질문 목록은 쿼리스트링으로 보관함을 연다", () => {
    expect(parseRoute("/decide?view=archived")).toEqual({ name: "decide", archived: true });
    expect(parseRoute("/decide/questions?view=archived")).toEqual({ name: "decide", archived: true });
    expect(parseRoute("/decide/questions?view=nope")).toEqual({ name: "decide", archived: false });
  });

  it("모르는 주소는 끄적끄적으로 보낸다", () => {
    expect(parseRoute("/nothing")).toEqual({ name: "diary" });
    expect(parseRoute("/decide/abc")).toEqual({ name: "diary" });
  });
});

describe("isSameOriginPath", () => {
  it("같은 출처의 경로만 받는다", () => {
    expect(isSameOriginPath("/")).toBe(true);
    expect(isSameOriginPath("/decide?view=archived")).toBe(true);
    expect(isSameOriginPath("//evil.example")).toBe(false);
    expect(isSameOriginPath("/\\evil.example")).toBe(false);
    expect(isSameOriginPath("\\evil.example")).toBe(false);
    expect(isSameOriginPath("https://evil.example")).toBe(false);
    expect(isSameOriginPath("")).toBe(false);
  });
});

describe("isTabRoot", () => {
  it("탭 첫 화면만 true다", () => {
    expect(isTabRoot(parseRoute("/?day=2026-12-01"))).toBe(true);
    expect(isTabRoot(parseRoute("/calendar"))).toBe(true);
    expect(isTabRoot(parseRoute("/calendar/new"))).toBe(false);
    expect(isTabRoot(parseRoute("/gifts"))).toBe(true);
    expect(isTabRoot(parseRoute("/decide"))).toBe(false);
    expect(isTabRoot(parseRoute("/decide/questions"))).toBe(false);
    expect(isTabRoot(parseRoute("/decide/24450450-378a-47c6-b306-acc8e5479e03"))).toBe(false);
    expect(isTabRoot(parseRoute("/decide/balance"))).toBe(false);
    expect(isTabRoot(parseRoute("/settings"))).toBe(false);
    expect(isTabRoot(parseRoute("/gifts/bucket"))).toBe(false);
  });
});

describe("먹도감 게시글", () => {
  const id = "0b9c7e2a-4f1d-4c3a-9e8b-1a2b3c4d5e6f";
  const post = `/gifts/foods/${id}`;

  it("음식의 주소를 게시글과 수정하기 화면으로 나눈다", () => {
    expect(parseRoute(post)).toEqual({ name: "food", id });
    expect(parseRoute(`${post}?comment=${id}`)).toEqual({ name: "food", id, comment: id });
    expect(parseRoute(`${post}?comment=nope`)).toEqual({ name: "food", id });
    expect(parseRoute(`${post}/edit`)).toEqual({ name: "food-edit", id });
  });

  it("수정하기에서 지우면 게시글까지 닫고 그 앞 화면으로 간다", () => {
    const history = fakeHistory(["/calendar", `${post}?comment=${id}`, `${post}/edit`]);
    stackUnder(`${post}?comment=${id}`);
    closeWithParent(post, "/gifts/foods");
    expect(history.current()).toBe("/calendar");
  });

  it("게시글을 바로 연 기록이면 그 자리를 목록으로 바꾼다", () => {
    const history = fakeHistory([post, `${post}/edit`]);
    stackUnder(post);
    closeWithParent(post, "/gifts/foods");
    expect(history.current()).toBe("/gifts/foods");
  });
});
