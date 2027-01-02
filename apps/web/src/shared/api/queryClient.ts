import { QueryClient, useQueryClient } from "@tanstack/react-query";
import type { TKeepsakeKind } from "@/features/pet/meet/keepsakes";
import type { TStatsWho } from "@/features/stats/api";
import { ApiError, onSessionCleared } from "./client";

// 쿼리 키는 여기 한곳에 둔다. 읽기는 각 기능의 queries.ts, 쓰기는 mutations.ts에 있고, 쓰기를 마치면 아래 키로 관련 쿼리를 다시 받는다.

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // 두 사람이 함께 쓰는 앱이라 창으로 돌아오면 상대가 바꾼 것을 다시 받는다.
      staleTime: 15_000,
      refetchOnWindowFocus: true,
      // 4xx는 다시 해 봐야 같아서 바로 실패로 본다. 연결 실패(0)와 서버 오류는 한 번만 다시 해 본다.
      retry: (count, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 1,
    },
    // 기본값(online)은 오프라인에서 누른 저장을 실패시키지 않고 붙잡아 뒀다가, 버린 뒤에도 다시 연결되면 보낸다. 바로 실패하게 해서 화면이 알리게 한다.
    mutations: { networkMode: "always" },
  },
});

export const queryKeys = {
  me: ["me"] as const,
  providers: ["providers"] as const,
  day: (day: string) => ["day", day] as const,
  calendar: (month: string) => ["calendar", month] as const,
  questions: (q: string, archived = false) => ["questions", q, archived] as const,
  question: (id: string) => ["question", id] as const,
  invite: (code: string) => ["invite", code] as const,
  schedules: (from: string, to: string) => ["schedules", from, to] as const,
  schedule: (id: string) => ["schedules", "one", id] as const,
  // ["schedules"]로 시작해서 일정이 바뀌면 같이 다시 받는다.
  schedulePlaces: ["schedules", "places"] as const,
  scheduleSearch: (q: string) => ["schedules", "search", q] as const,
  calendarFeed: ["calendar-feed"] as const,
  stats: ["stats"] as const,
  statsEntries: (who: TStatsWho | undefined, q: string) => ["stats", "entries", who ?? "all", q] as const,
  statsAnswers: (who: TStatsWho | undefined, q: string) => ["stats", "answers", who ?? "all", q] as const,
  statsPhotos: (who?: TStatsWho) => ["stats", "photos", who ?? "all"] as const,
  statsVoices: (who?: TStatsWho) => ["stats", "voices", who ?? "all"] as const,
  admin: ["admin"] as const,
  patchNotes: ["patch-notes"] as const,
  gifts: ["gifts"] as const,
  unseenGifts: ["gifts", "unseen"] as const,
  receivedGifts: ["gifts", "received"] as const,
  pointHistory: ["gifts", "points"] as const,
  pet: ["pet"] as const,
  meetTalks: ["meet-talks"] as const,
  meetFinds: ["meet-finds"] as const,
  petTasks: ["pet-tasks"] as const,
  meetGarden: ["meet-garden"] as const,
  meetKeepsakes: ["meet-keepsakes"] as const,
  meetKeepsakeCounts: ["meet-keepsakes", "counts"] as const,
  meetKeepsakesOf: (kind: TKeepsakeKind) => ["meet-keepsakes", kind] as const,
  meetPhotos: ["meet-photos"] as const,
  petBadges: ["pet-badges"] as const,
  sharedRoom: ["shared-room"] as const,
  receivedPoke: ["received-poke"] as const,
  superPoke: ["super-poke"] as const,
  changes: ["changes"] as const,
  map: ["map"] as const,
  /** map 아래에 둬서 위치가 바뀌어 지도를 다시 받을 때 같이 다시 받는다 */
  mapWeather: ["map", "weather"] as const,
  attendance: ["attendance"] as const,
  inbox: ["inbox"] as const,
  /** 달력 꾸미기. 끄적끄적 달력 점의 calendar와 앞이 겹치지 않게 이름을 달리한다 */
  decos: ["calendar-decos"] as const,
  decoPresets: ["calendar-deco-presets"] as const,
  decosBetween: (from: string, to: string) => ["calendar-decos", from, to] as const,
  /** 휴대폰 캘린더. 서버가 아니라 앱에서 읽는다 */
  phoneCalendar: ["phone-calendar"] as const,
  phoneCalendarStatus: ["phone-calendar", "status"] as const,
  phoneCalendars: ["phone-calendar", "list"] as const,
  phoneEvents: (from: string, to: string, calendarIds: string[]) => ["phone-calendar", "events", from, to, calendarIds] as const,
  bucket: ["bucket"] as const,
  foods: ["foods"] as const,
  // 댓글이 바뀌면 카드의 댓글 수와 평균 별점도 바뀌어서, foods를 다시 받을 때 같이 받게 그 밑에 둔다.
  foodComments: (foodId: string) => ["foods", foodId, "comments"] as const,
  plays: ["plays"] as const,
  balance: ["balance"] as const,
  chat: ["chat"] as const,
  /** 다시 받을 것이 아니라서 chat이 바뀔 때 같이 걸리지 않게 나눠 둔다 */
  chatOutbox: ["chat-outbox"] as const,
  chatNotices: (latestId: string | undefined) => ["chat-notices", latestId] as const,
  chatSearch: (q: string) => ["chat-search", q] as const,
  boothSheets: ["booth-sheets"] as const,
  boothJams: ["booth-jams"] as const,
  boothPresets: ["booth-presets"] as const,
  /** 서버가 아니라 이 기기에 임시 저장한 네컷이라 booth가 바뀔 때 같이 다시 받지 않는다 */
  boothDrafts: (userId: string) => ["booth-drafts", userId] as const,
  /** 놀도감이 바뀔 때 함께 다시 받지 않게 plays와 나눠 둔다 */
  movies: ["movies"] as const,
};

// refresh token이 거절되면 me를 다시 받아 바로 로그인 화면으로 보낸다.
onSessionCleared(() => void queryClient.invalidateQueries({ queryKey: queryKeys.me }));

/** 쓰기를 마친 뒤 부른다. 어떤 쿼리를 다시 받을지 이름으로 고른다 */
export const useInvalidate = () => {
  const client = useQueryClient();
  return {
    me: () => client.invalidateQueries({ queryKey: queryKeys.me }),
    /** 그날 글과 캘린더 점, 우리 기록, 이용권 수가 같이 바뀐다 */
    day: (day: string) =>
      Promise.all([
        client.invalidateQueries({ queryKey: queryKeys.day(day) }),
        client.invalidateQueries({ queryKey: queryKeys.calendar(day.slice(0, 7)) }),
        client.invalidateQueries({ queryKey: queryKeys.stats }),
        client.invalidateQueries({ queryKey: queryKeys.me }),
      ]),
    /** 달력과 다가오는 일정 목록이 범위만 달리 같은 일정을 보여 주고, 놀도감 카드가 이은 일정의 날을 보여 준다 */
    schedules: () => Promise.all([client.invalidateQueries({ queryKey: ["schedules"] }), client.invalidateQueries({ queryKey: queryKeys.plays })]),
    chat: () => client.invalidateQueries({ queryKey: queryKeys.chat }),
    /** 질문 목록과 앱바 배지(내가 답할 질문 수)가 같이 바뀐다 */
    questions: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ["questions"] }),
        client.invalidateQueries({ queryKey: queryKeys.me }),
      ]),
  };
};
