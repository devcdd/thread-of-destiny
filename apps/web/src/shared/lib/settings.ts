import { useEffect, useState } from "react";
import { PALETTE, SHELL_COLORS } from "./colors";
import { applyHandFont, applyTextSize, findHandFont, findTextSize, type TTextSize } from "./fonts";
import type { TMapLayers } from "@/features/map/components/MapFlags";
import { FLAG_MARKS, type TFlagMark } from "@/features/map/api";
import { FOOD_EATEN_FILTERS, type TFoodEatenFilter, type TFoodSort } from "@/features/foods/foods";
import { nativeApp } from "./nativeApp";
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
const WHISPER_TAB_KEY = "tod.whisperTab";
const SPLIT_FEED_KEY = "tod.splitCalendarFeed";
const POKE_STYLE_KEY = "tod.pokeStyle";
const LIKE_HOLD_HINT_KEY = "tod.likeHoldHintSeen";
const FOOD_SORT_KEY = "tod.foodSort";
const CALENDAR_MARKS_KEY = "tod.calendarMarks";
const MAP_RECENT_SEARCHES_KEY = "tod.mapRecentSearches";
const MAP_LAYERS_KEY = "tod.mapLayers";
// 일정은 나중에 생긴 것이라 따로 둔다. 예전에 고른 것이 남은 기기에서도 처음에는 켜 둔다.
const MAP_SCHEDULE_LAYER_KEY = "tod.mapScheduleLayer";
const FLAG_COLOR_KEY = "tod.flagColor";
const FLAG_FILTER_KEY = "tod.flagFilter";
const FOOD_FILTER_KEY = "tod.foodFilter";
const LIVE_SHARE_KEY = "tod.liveShareWhileMap";

const read = storage.get;
const write = storage.set;

/** 새 일정을 함께하는 일정으로 시작할지. 마지막으로 등록한 일정을 따르고, 아직 등록한 적이 없으면 함께하는 일정으로 시작한다 */
export const lastScheduleTogether = () => read(SCHEDULE_TOGETHER_KEY) !== "false";

export const rememberScheduleTogether = (together: boolean) => write(SCHEDULE_TOGETHER_KEY, String(together));

export type TWhisperTab = "decide" | "balance";

/** 소곤소곤 탭에서 마지막으로 본 쪽. 이 기기에서만 기억하고, 처음에는 정하자다 */
export const lastWhisperTab = (): TWhisperTab => (read(WHISPER_TAB_KEY) === "balance" ? "balance" : "decide");

export const rememberWhisperTab = (tab: TWhisperTab) => write(WHISPER_TAB_KEY, tab);

/** 캘린더 구독 창에서 일정별로 나눈 주소를 보여 줄지. 기기마다 따로 기억한다 */
export const isCalendarFeedSplit = () => read(SPLIT_FEED_KEY) === "true";

export const rememberCalendarFeedSplit = (split: boolean) => write(SPLIT_FEED_KEY, String(split));

/** 지도를 쓰는 동안 위치 공유를 허용해 두었는지. 허용해 두었으면 지도를 열 때 묻지 않고 바로 상대에게 위치를 보여 준다 */
export const isLiveShareAllowed = () => read(LIVE_SHARE_KEY) === "true";

export const rememberLiveShareAllowed = (allowed: boolean) => write(LIVE_SHARE_KEY, String(allowed));

/** 하트를 꾹 누르면 연달아 보낸다는 안내를 이 기기에서 이미 보여 줬는지 */
export const hasSeenLikeHoldHint = () => read(LIKE_HOLD_HINT_KEY) === "true";

export const markLikeHoldHintSeen = () => write(LIKE_HOLD_HINT_KEY, "true");

export interface ICalendarMarks {
  /** 공휴일 이름을 달력 칸에 쓸지. 꺼도 공휴일 날짜는 빨갛게 칠한다 */
  holidays: boolean;
  /** 어드민이 고른 기념일과 잡절을 보여 줄지 */
  specialDays: boolean;
}

const readCalendarMarks = (): ICalendarMarks => {
  try {
    const stored = JSON.parse(read(CALENDAR_MARKS_KEY) ?? "{}") as Partial<ICalendarMarks>;
    return { holidays: stored.holidays !== false, specialDays: stored.specialDays === true };
  } catch {
    return { holidays: true, specialDays: false };
  }
};

/** 캘린더에 무엇을 표시할지. 이 기기에서만 쓰는 취향이다. 처음에는 공휴일만 켠다 */
export const useCalendarMarks = () => {
  const [marks, setMarks] = useState(readCalendarMarks);
  useEffect(() => write(CALENDAR_MARKS_KEY, JSON.stringify(marks)), [marks]);
  return [marks, setMarks] as const;
};

/** 먹도감 정렬. 마지막으로 고른 순서를 이 기기에서 기억한다 */
export const useFoodSort = () => {
  const [sort, setSort] = useState<TFoodSort>(() => (read(FOOD_SORT_KEY) === "newest" ? "newest" : "oldest"));
  useEffect(() => write(FOOD_SORT_KEY, sort), [sort]);
  return [sort, setSort] as const;
};

/** 지도에 찾아가기, 깃발, 먹도감, 일정 중 무엇을 띄울지. 마지막으로 고른 것을 이 기기에서 기억하고, 처음에는 찾아가기와 일정을 띄운다 */
export const useMapLayers = () => {
  const [layers, setLayers] = useState<TMapLayers>(() => {
    const saved = read(MAP_LAYERS_KEY)?.split(",") ?? [];
    const layers = { travel: saved.includes("travel"), flag: saved.includes("flag"), food: saved.includes("food"), schedule: read(MAP_SCHEDULE_LAYER_KEY) !== "off" };
    return layers.travel || layers.flag || layers.food ? layers : { ...layers, travel: true };
  });
  useEffect(() => {
    const on = (["travel", "flag", "food"] as const).filter(layer => layers[layer]);
    write(MAP_LAYERS_KEY, on.join(","));
    write(MAP_SCHEDULE_LAYER_KEY, layers.schedule ? "on" : "off");
  }, [layers]);
  return [layers, setLayers] as const;
};

/** 쉼표로 이어 저장한 고르기. 이제 없는 값이 남아 있으면 버린다 */
const useStoredPicks = <T extends string>(key: string, allowed: readonly T[]) => {
  const [picks, setPicks] = useState<T[]>(() => (read(key)?.split(",") ?? []).filter((value): value is T => (allowed as readonly string[]).includes(value)));
  useEffect(() => write(key, picks.join(",")), [key, picks]);
  return [picks, setPicks] as const;
};

/** 지도에서 어떤 표시를 단 깃발만 볼지. 비어 있으면 모두 본다. 마지막으로 고른 것을 이 기기에서 기억한다 */
export const useFlagFilter = () => useStoredPicks<TFlagMark>(FLAG_FILTER_KEY, FLAG_MARKS);

/** 지도에서 먹은 음식과 안 먹은 음식 중 무엇만 볼지. 비어 있으면 모두 본다. 마지막으로 고른 것을 이 기기에서 기억한다 */
export const useFoodFilter = () => useStoredPicks<TFoodEatenFilter>(FOOD_FILTER_KEY, FOOD_EATEN_FILTERS);

const RECENT_SEARCHES_MAX = 10;

/** 지도 위 검색창에서 찾은 말. 최근 것이 앞에 오고 이 기기에서만 기억한다 */
export const useRecentPlaceSearches = () => {
  const [searches, setSearches] = useState<string[]>(() => {
    try {
      const saved: unknown = JSON.parse(read(MAP_RECENT_SEARCHES_KEY) ?? "[]");
      return Array.isArray(saved) ? saved.filter((value): value is string => typeof value === "string").slice(0, RECENT_SEARCHES_MAX) : [];
    } catch {
      return [];
    }
  });
  useEffect(() => write(MAP_RECENT_SEARCHES_KEY, JSON.stringify(searches)), [searches]);
  const remember = (text: string) => setSearches(previous => [text, ...previous.filter(other => other !== text)].slice(0, RECENT_SEARCHES_MAX));
  const forget = (text: string) => setSearches(previous => previous.filter(other => other !== text));
  return { searches, remember, forget, clear: () => setSearches([]) };
};

/** 깃발을 꽂을 때 마지막으로 고른 색. 빈 문자열이면 꽂은 사람의 색을 따른다. 팔레트에서 빠진 색이 남아 있으면 버린다 */
export const useFlagColor = () => {
  const [color, setColor] = useState(() => {
    const saved = read(FLAG_COLOR_KEY) ?? "";
    return PALETTE.includes(saved) ? saved : "";
  });
  useEffect(() => write(FLAG_COLOR_KEY, color), [color]);
  return [color, setColor] as const;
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
