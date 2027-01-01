import { useEffect, useRef, useState } from "react";
import { SHELL_COLORS } from "./colors";
import { applyHandFont, applyTextSize, findHandFont, findTextSize, type TTextSize } from "./fonts";
import type { TMapLayers } from "@/features/map/components/MapFlags";
import { FLAG_MARKS, type TFlagMark } from "@/features/map/api";
import { mapLayersOf } from "@/features/map/mapLayers";
import { PLAY_SEEN_FILTERS, type TPlaySeenFilter } from "@/features/plays/plays";
import { FOOD_EATEN_FILTERS, type TFoodEatenFilter } from "@/features/foods/foods";
import { DEX_SORTS, type TDexSort } from "./dexSort";
import { nativeApp } from "./nativeApp";
import { claimPrivate, ownKeyOf, privateKeyOf } from "@/shared/lib/ownKey";
import { storage } from "@/shared/lib/storage";

export type TFont = "hand" | "sans";

export type TTheme = "system" | "light" | "dark";

export const THEME_OPTIONS: { id: TTheme; label: string }[] = [
  { id: "system", label: "시스템" },
  { id: "light", label: "라이트" },
  { id: "dark", label: "다크" },
];

// index.html의 인라인 스크립트도 이 키를 읽는다.
const THEME_KEY = "tod.theme";

const PAPER_COLORS = SHELL_COLORS.paper;
const FONT_KEY = "tod.font";
const HAND_FONT_KEY = "tod.handFont";
const TEXT_SIZE_KEY = "tod.textSize";
const SCHEDULE_TOGETHER_KEY = "tod.scheduleTogether";
const SPLIT_FEED_KEY = "tod.splitCalendarFeed";
const POKE_STYLE_KEY = "tod.pokeStyle";
const LIKE_HOLD_HINT_KEY = "tod.likeHoldHintSeen";
// 예전에는 고르지 않아도 등록순(oldest)이 저장돼서, 고른 것이 확실한 최신순(newest)만 이어받는다.
const OLD_FOOD_SORT_KEY = "tod.foodSort";
const FOOD_SORT_KEY = "tod.foodDexSort";
const PLAY_SORT_KEY = "tod.playSort";
const CALENDAR_MARKS_KEY = "tod.calendarMarks";
const PHONE_CALENDARS_KEY = "tod.phoneCalendars";
const DECO_PICKS_KEY = "tod.decoPicks";
const MAP_RECENT_SEARCHES_KEY = "tod.mapRecentSearches";
const MAP_LAYERS_KEY = "tod.mapLayers";
// 일정과 놀도감은 나중에 생긴 것이라 따로 둔다. 예전에 고른 것이 남은 기기에서도 처음에는 켜 둔다.
const MAP_SCHEDULE_LAYER_KEY = "tod.mapScheduleLayer";
const MAP_PLAY_LAYER_KEY = "tod.mapPlayLayer";
const MAP_LAYERS_PICKED_KEY = "tod.mapLayersPicked";
const FLAG_FILTER_KEY = "tod.flagFilter";
const FOOD_FILTER_KEY = "tod.foodFilter";
const PLAY_FILTER_KEY = "tod.mapPlayFilter";
const MAP_HINTS_CLOSED_KEY = "tod.mapHintsClosed";

const read = storage.get;
const write = storage.set;

/** 새 일정을 함께하는 일정으로 시작할지. 마지막으로 등록한 내 일정이나 함께하는 일정을 따르고, 아직 등록한 적이 없으면 함께하는 일정으로 시작한다 */
export const lastScheduleTogether = (userId: string) => read(ownKeyOf(SCHEDULE_TOGETHER_KEY, userId)) !== "false";

export const rememberScheduleTogether = (userId: string, together: boolean) => write(ownKeyOf(SCHEDULE_TOGETHER_KEY, userId), String(together));

/** 캘린더 구독 창에서 일정별로 나눈 주소를 보여 줄지. 기기마다 따로 기억한다 */
export const isCalendarFeedSplit = () => read(SPLIT_FEED_KEY) === "true";

export const rememberCalendarFeedSplit = (split: boolean) => write(SPLIT_FEED_KEY, String(split));

/** 하트를 꾹 누르면 연달아 보낸다는 안내를 이 기기에서 이미 보여 줬는지 */
export const hasSeenLikeHoldHint = () => read(LIKE_HOLD_HINT_KEY) === "true";

export const markLikeHoldHintSeen = () => write(LIKE_HOLD_HINT_KEY, "true");

export interface ICalendarMarks {
  /** 공휴일 이름을 달력 칸에 쓸지. 꺼도 공휴일 날짜는 빨갛게 칠한다 */
  holidays: boolean;
  /** 어드민이 고른 기념일과 잡절을 보여 줄지 */
  specialDays: boolean;
  /** 주고받은 선물을 날짜 옆과 그날 목록에 보여 줄지 */
  gifts: boolean;
  /** 먹도감에 적은 먹은 날을 보여 줄지 */
  foods: boolean;
}

const readCalendarMarks = (): ICalendarMarks => {
  try {
    const stored = JSON.parse(read(CALENDAR_MARKS_KEY) ?? "{}") as Partial<ICalendarMarks>;
    return {
      holidays: stored.holidays !== false,
      specialDays: stored.specialDays === true,
      gifts: stored.gifts !== false,
      foods: stored.foods !== false,
    };
  } catch {
    return { holidays: true, specialDays: false, gifts: true, foods: true };
  }
};

/** 캘린더에 무엇을 표시할지. 이 기기에서만 쓰는 취향이다. 처음에는 챙기는 날만 끈다 */
export const useCalendarMarks = () => {
  const [marks, setMarks] = useState(readCalendarMarks);
  useEffect(() => write(CALENDAR_MARKS_KEY, JSON.stringify(marks)), [marks]);
  return [marks, setMarks] as const;
};

const readPhoneCalendars = (key: string): string[] => {
  try {
    const stored: unknown = JSON.parse(read(key) ?? "[]");
    return Array.isArray(stored) ? stored.filter(id => typeof id === "string") : [];
  } catch {
    return [];
  }
};

const phoneCalendarsKey = (userId: string) => `${PHONE_CALENDARS_KEY}.${userId}`;

export const phoneCalendarPicks = (userId: string) => readPhoneCalendars(phoneCalendarsKey(userId));

/** 달력에 겹쳐 볼 휴대폰 캘린더의 id. 같은 휴대폰에서 다른 사람이 로그인하면 보이지 않게 사람마다 따로 둔다 */
export const usePhoneCalendarPicks = (userId: string) => {
  const [ids, setIds] = useState(() => phoneCalendarPicks(userId));
  const pick = (next: string[]) => {
    setIds(next);
    write(phoneCalendarsKey(userId), JSON.stringify(next));
    void nativeApp.setWidgetCalendars(next).catch(() => undefined);
  };
  return [ids, pick] as const;
};

const NEW_SCHEDULE_CALENDAR_KEY = "tod.newScheduleCalendar";

/** 새 일정을 마지막으로 등록한 휴대폰 캘린더의 id. 우리 캘린더면 빈 문자열이다 */
export const lastScheduleCalendar = (userId: string) => read(`${NEW_SCHEDULE_CALENDAR_KEY}.${userId}`) ?? "";

export const rememberScheduleCalendar = (userId: string, calendarId: string) => write(`${NEW_SCHEDULE_CALENDAR_KEY}.${userId}`, calendarId);

interface IDecoPicks {
  tape?: string;
  fill?: string;
  /** 테이프에 마지막으로 고른 색. 고른 적이 없으면 무늬마다 정해진 색을 쓴다 */
  tapeColor?: string;
  /** 무늬마다 색을 따로 고르던 때 저장한 것. tapeColor가 없을 때만 본다 */
  tapeColors?: Record<string, string>;
  /** 테이프와 배경에 쓴 색. 최근 것이 앞이다 */
  recentColors?: string[];
}

/** 달력 꾸미기에서 마지막으로 고른 무늬와 색. 이 기기에서만 기억한다 */
export const useDecoPicks = () => {
  const [picks, setPicks] = useState(() => storage.getJson<IDecoPicks>(DECO_PICKS_KEY) ?? {});
  useEffect(() => storage.setJson(DECO_PICKS_KEY, picks), [picks]);
  return [picks, setPicks] as const;
};

const useDexSort = (key: string, fallback: () => TDexSort) => {
  const [sort, setSort] = useState<TDexSort>(() => DEX_SORTS.find(each => each === read(key)) ?? fallback());
  useEffect(() => write(key, sort), [key, sort]);
  return [sort, setSort] as const;
};

/** 먹도감 정렬. 마지막으로 고른 순서를 이 기기에서 기억한다 */
export const useFoodSort = () => useDexSort(FOOD_SORT_KEY, () => (read(OLD_FOOD_SORT_KEY) === "newest" ? "newest" : "default"));

/** 놀도감 정렬. 마지막으로 고른 순서를 이 기기에서 기억한다 */
export const usePlaySort = () => useDexSort(PLAY_SORT_KEY, () => "default");

/** 지도에 운명의 실, 깃발, 먹도감, 놀도감, 일정 중 무엇을 띄울지. 마지막으로 고른 것을 이 기기에서 기억하고, 처음에는 모두 띄운다 */
export const useMapLayers = () => {
  const [layers, setLayers] = useState<TMapLayers>(() =>
    mapLayersOf({ layers: read(MAP_LAYERS_KEY), schedule: read(MAP_SCHEDULE_LAYER_KEY), play: read(MAP_PLAY_LAYER_KEY), isPicked: read(MAP_LAYERS_PICKED_KEY) === "true" }),
  );
  const initialRef = useRef(layers);
  useEffect(() => {
    // 열기만 해서는 저장하지 않는다. 저장하면 고른 적이 있는지 나중에 가릴 수 없다.
    if (layers === initialRef.current) return;
    const on = (["travel", "flag", "food"] as const).filter(layer => layers[layer]);
    write(MAP_LAYERS_KEY, on.join(","));
    write(MAP_SCHEDULE_LAYER_KEY, layers.schedule ? "on" : "off");
    write(MAP_PLAY_LAYER_KEY, layers.play ? "on" : "off");
    write(MAP_LAYERS_PICKED_KEY, "true");
  }, [layers]);
  return [layers, setLayers] as const;
};

/** 쉼표로 이어 저장한 고르기. 이제 없는 값이 남아 있으면 버린다 */
const useStoredPicks = <T extends string>(key: string, allowed: readonly T[]) => {
  const [picks, setPicks] = useState<T[]>(() => (read(key)?.split(",") ?? []).filter((value): value is T => (allowed as readonly string[]).includes(value)));
  useEffect(() => write(key, picks.join(",")), [key, picks]);
  return [picks, setPicks] as const;
};

/** 지도 아래에 띄우는 안내. register는 내 위치 등록, invite는 상대에게 등록 부탁하기, flag는 깃발 꽂는 방법이다 */
export type TMapHint = "register" | "invite" | "flag";

/** 한 번에 하나만 띄워서 먼저 할 일부터 늘어놓는다 */
export const MAP_HINTS: readonly TMapHint[] = ["register", "invite", "flag"];

/** 지도에서 닫은 안내. 이 기기에서는 다시 띄우지 않는다 */
export const useClosedMapHints = () => useStoredPicks<TMapHint>(MAP_HINTS_CLOSED_KEY, MAP_HINTS);

/** 지도에서 어떤 표시를 단 깃발만 볼지. 비어 있으면 모두 본다. 마지막으로 고른 것을 이 기기에서 기억한다 */
export const useFlagFilter = () => useStoredPicks<TFlagMark>(FLAG_FILTER_KEY, FLAG_MARKS);

/** 지도에서 먹은 음식과 안 먹은 음식 중 무엇만 볼지. 비어 있으면 모두 본다. 마지막으로 고른 것을 이 기기에서 기억한다 */
export const useFoodFilter = () => useStoredPicks<TFoodEatenFilter>(FOOD_FILTER_KEY, FOOD_EATEN_FILTERS);

/** 지도에서 본 것과 볼 것 중 무엇만 볼지. 비어 있으면 모두 본다. 마지막으로 고른 것을 이 기기에서 기억한다 */
export const useMapPlayFilter = () => useStoredPicks<TPlaySeenFilter>(PLAY_FILTER_KEY, PLAY_SEEN_FILTERS);

const RECENT_SEARCHES_MAX = 10;

/** 사람을 가리지 않던 때의 찾은 말을 옮기거나 버린다(app/deviceOwner.ts) */
export const claimRecentPlaceSearches = (userId: string) => claimPrivate(MAP_RECENT_SEARCHES_KEY, userId);

/** 지도 위 검색창에서 찾은 말. 최근 것이 앞에 오고 이 기기에서 본인에게만 보인다 */
export const useRecentPlaceSearches = (userId: string) => {
  const key = privateKeyOf(MAP_RECENT_SEARCHES_KEY, userId);
  const [searches, setSearches] = useState<string[]>(() => {
    try {
      const saved: unknown = JSON.parse(read(key) ?? "[]");
      return Array.isArray(saved) ? saved.filter((value): value is string => typeof value === "string").slice(0, RECENT_SEARCHES_MAX) : [];
    } catch {
      return [];
    }
  });
  useEffect(() => write(key, JSON.stringify(searches)), [key, searches]);
  const remember = (text: string) => setSearches(previous => [text, ...previous.filter(other => other !== text)].slice(0, RECENT_SEARCHES_MAX));
  const forget = (text: string) => setSearches(previous => previous.filter(other => other !== text));
  return { searches, remember, forget, clear: () => setSearches([]) };
};

export type TPokeStyle ="cheek" | "mochi" | "heart";

export const POKE_STYLE_OPTIONS: { id: TPokeStyle; label: string }[] = [
  { id: "cheek", label: "볼 콕" },
  { id: "mochi", label: "모찌" },
  { id: "heart", label: "하트" },
];

/** 콕 찌르기 팝업의 버튼 모양. 글꼴처럼 이 기기에서만 쓰는 취향이다 */
export const usePokeStyle = () => {
  const [style, setStyle] = useState<TPokeStyle>(() => POKE_STYLE_OPTIONS.find(option => option.id === read(POKE_STYLE_KEY))?.id ?? "cheek");
  useEffect(() => write(POKE_STYLE_KEY, style), [style]);
  return [style, setStyle] as const;
};

/** 글꼴은 이 기기에서만 쓰는 취향이라 서버에 두지 않는다 */
export const useFont = () => {
  const [font, setFont] = useState<TFont>(() => (read(FONT_KEY) === "sans" ? "sans" : "hand"));
  useEffect(() => {
    document.documentElement.dataset.font = font;
    write(FONT_KEY, font);
  }, [font]);
  return [font, setFont] as const;
};

/** 글자 크기도 글꼴처럼 이 기기에서만 쓰는 취향이다. 처음에는 보통이다 */
export const useTextSize = () => {
  const [size, setSize] = useState<TTextSize>(() => findTextSize(read(TEXT_SIZE_KEY)).id);
  useEffect(() => {
    applyTextSize(size);
    write(TEXT_SIZE_KEY, size);
  }, [size]);
  return [size, setSize] as const;
};

/** 시스템을 고르면 기기 설정을 따른다. 색은 index.css가 data-theme을 보고 바꾼다 */
export const useTheme = () => {
  const [theme, setTheme] = useState<TTheme>(() => {
    const saved = read(THEME_KEY);
    return saved === "light" || saved === "dark" ? saved : "system";
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    write(THEME_KEY, theme);
    // 브라우저 주소창 색. 시스템이면 각 메타가 media대로 제 색을 쓰고, 직접 골랐으면 둘 다 그 색으로 맞춘다.
    document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach(meta => {
      const scheme = meta.media.includes("dark") ? "dark" : "light";
      meta.content = PAPER_COLORS[theme === "system" ? scheme : theme];
    });
    // 상태 표시줄과 앱 탭바 색도 같이 바꾼다.
    void nativeApp.setTheme(theme, SHELL_COLORS).catch(() => undefined);
  }, [theme]);
  return [theme, setTheme] as const;
};

/** 손글씨 모드에서 쓸 글꼴 후보 */
export const useHandFont = () => {
  const [handFont, setHandFont] = useState(() => findHandFont(read(HAND_FONT_KEY)));
  useEffect(() => {
    applyHandFont(handFont);
    write(HAND_FONT_KEY, handFont.id);
  }, [handFont]);
  return [handFont, (id: string) => setHandFont(findHandFont(id))] as const;
};
