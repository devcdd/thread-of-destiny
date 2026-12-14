import { keepPreviousData, QueryClient, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ApiError,
  onSessionCleared,
  getCalendar,
  getCalendarFeed,
  getDay,
  getInvite,
  getMe,
  getPatchNotes,
  getProviders,
  getQuestion,
  getStats,
  getStatsPhotos,
  getStatsVoices,
  getPet,
  getReceivedGifts,
  getUnseenGifts,
  getMap,
  getInbox,
  listBucket,
  listFoods,
  getAttendance,
  listGifts,
  listQuestions,
  listSchedules,
  loadSession,
  type TStatsWho,
} from "./api";

// 서버 상태는 모두 여기 쿼리로 읽는다. 쓰기를 마치면 아래 invalidate로 관련 쿼리를 다시 받게 한다.

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // 두 사람이 함께 쓰는 앱이라 창으로 돌아오면 상대가 바꾼 것을 다시 받는다.
      staleTime: 15_000,
      refetchOnWindowFocus: true,
      // 4xx는 다시 해 봐야 같아서 바로 실패로 본다. 연결 실패(0)와 서버 오류는 한 번만 다시 해 본다.
      retry: (count, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 1,
    },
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
  schedule: (id: string, day: string) => ["schedules", "one", id, day] as const,
  calendarFeed: ["calendar-feed"] as const,
  stats: ["stats"] as const,
  statsPhotos: (who?: TStatsWho) => ["stats", "photos", who ?? "all"] as const,
  statsVoices: (who?: TStatsWho) => ["stats", "voices", who ?? "all"] as const,
  admin: ["admin"] as const,
  patchNotes: ["patch-notes"] as const,
  gifts: ["gifts"] as const,
  unseenGifts: ["gifts", "unseen"] as const,
  receivedGifts: ["gifts", "received"] as const,
  pet: ["pet"] as const,
  receivedPoke: ["received-poke"] as const,
  changes: ["changes"] as const,
  map: ["map"] as const,
  attendance: ["attendance"] as const,
  inbox: ["inbox"] as const,
  bucket: ["bucket"] as const,
  foods: ["foods"] as const,
};

// refresh token이 거절되면 me를 다시 받아 바로 로그인 화면으로 보낸다.
onSessionCleared(() => void queryClient.invalidateQueries({ queryKey: queryKeys.me }));

/** null은 로그인하지 않은 상태다. 세션이 만료돼 401이 나도 null로 본다 */
export const useMe = () =>
  useQuery({
    queryKey: queryKeys.me,
    queryFn: async () => {
      if (!loadSession()) return null;
      try {
        return await getMe();
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    // 초대를 보내고 상대를 기다리는 동안은 상대가 받았는지 5초마다 본다. 그 밖에는 폴링하지 않는다.
    refetchInterval: query => {
      const me = query.state.data;
      return me && !me.couple && me.user.nickname.trim() ? 5000 : false;
    },
  });

export const useProviders = () => useQuery({ queryKey: queryKeys.providers, queryFn: getProviders, staleTime: Infinity });

export const useDay = (day: string) => useQuery({ queryKey: queryKeys.day(day), queryFn: () => getDay(day) });

export const useCalendar = (month: string) =>
  useQuery({
    queryKey: queryKeys.calendar(month),
    queryFn: async () => Object.fromEntries((await getCalendar(month)).map(each => [each.day, each])),
    placeholderData: keepPreviousData,
  });

export const useQuestions = (q: string, archived: boolean) =>
  useQuery({ queryKey: queryKeys.questions(q, archived), queryFn: () => listQuestions(q, archived), placeholderData: keepPreviousData });

/** 질문 화면과 대화 화면이 같은 캐시를 쓴다. 상대의 답과 새 메시지는 ChangeWatcher가 알려 줄 때 다시 받는다 */
export const useQuestion = (id: string) => useQuery({ queryKey: queryKeys.question(id), queryFn: () => getQuestion(id) });

/** 일정 하나. 서버에 하나만 받는 주소가 없어서 그 일정이 걸친 날 하루를 받아 id로 찾는다. 지워졌으면 null이다 */
export const useSchedule = (id: string, day: string) =>
  useQuery({
    queryKey: queryKeys.schedule(id, day),
    queryFn: () => listSchedules(day, day).then(({ schedules }) => schedules.find(each => each.id === id) ?? null),
  });

export const useSchedules = (from: string, to: string) =>
  useQuery({ queryKey: queryKeys.schedules(from, to), queryFn: () => listSchedules(from, to), placeholderData: keepPreviousData });

export const useCalendarFeed = (enabled: boolean) => useQuery({ queryKey: queryKeys.calendarFeed, queryFn: getCalendarFeed, enabled });

// 패치노트는 어드민이 고칠 때만 바뀌어서 오래 둔다.
export const usePatchNotes = () => useQuery({ queryKey: queryKeys.patchNotes, queryFn: getPatchNotes, staleTime: 5 * 60_000 });

export const useStats = () => useQuery({ queryKey: queryKeys.stats, queryFn: getStats });

export const useGifts = () => useQuery({ queryKey: queryKeys.gifts, queryFn: listGifts });

/** 게이지는 시간이 지나면 줄어서, 연인 키우기 화면은 refetchInterval로 가끔 다시 받는다 */
export const usePet = (options: { refetchInterval?: number; enabled?: boolean } = {}) => useQuery({ queryKey: queryKeys.pet, queryFn: getPet, ...options });

export const useAttendance = () => useQuery({ queryKey: queryKeys.attendance, queryFn: getAttendance });

export const useMapState = () => useQuery({ queryKey: queryKeys.map, queryFn: getMap });

export const useReceivedGifts = () => useQuery({ queryKey: queryKeys.receivedGifts, queryFn: getReceivedGifts });

// 앱을 열 때 바로 보고, 그 뒤로는 ChangeWatcher가 선물이 왔다고 알려 줄 때 다시 본다. 푸시를 받았든 아니든 열어 보기 전까지 팝업으로 알린다.
export const useUnseenGifts = (enabled: boolean) => useQuery({ queryKey: queryKeys.unseenGifts, queryFn: getUnseenGifts, enabled });

/** 머리줄 종 버튼의 빨간 점과 목록. 상대가 무엇을 하면 ChangeWatcher가 inbox 영역으로 알려 준다 */
export const useInbox = () => useQuery({ queryKey: queryKeys.inbox, queryFn: getInbox });

export const useBucket = () => useQuery({ queryKey: queryKeys.bucket, queryFn: listBucket });

export const useFoods = () => useQuery({ queryKey: queryKeys.foods, queryFn: listFoods });

export const useStatsPhotos = (who?: TStatsWho) =>
  useInfiniteQuery({
    queryKey: queryKeys.statsPhotos(who),
    queryFn: ({ pageParam }) => getStatsPhotos(pageParam, who),
    initialPageParam: 0,
    getNextPageParam: last => last.nextOffset ?? undefined,
  });

export const useStatsVoices = (who?: TStatsWho) =>
  useInfiniteQuery({
    queryKey: queryKeys.statsVoices(who),
    queryFn: ({ pageParam }) => getStatsVoices(pageParam, who),
    initialPageParam: 0,
    getNextPageParam: last => last.nextOffset ?? undefined,
  });

export const useInvite = (code: string) =>
  useQuery({ queryKey: queryKeys.invite(code), queryFn: () => getInvite(code), enabled: Boolean(code), staleTime: 0 });

/** 쓰기를 마친 뒤 부른다. 어떤 쿼리를 다시 받을지 이름으로 고른다 */
export const useInvalidate = () => {
  const client = useQueryClient();
  return {
    me: () => client.invalidateQueries({ queryKey: queryKeys.me }),
    /** 그날 글과 캘린더 점, 이용권 수가 같이 바뀐다 */
    day: (day: string) =>
      Promise.all([
        client.invalidateQueries({ queryKey: queryKeys.day(day) }),
        client.invalidateQueries({ queryKey: queryKeys.calendar(day.slice(0, 7)) }),
        client.invalidateQueries({ queryKey: queryKeys.me }),
      ]),
    /** 달력과 다가오는 일정 목록이 범위만 달리 같은 일정을 보여 준다 */
    schedules: () => client.invalidateQueries({ queryKey: ["schedules"] }),
    /** 질문 목록과 앱바 배지(내가 답할 질문 수)가 같이 바뀐다 */
    questions: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ["questions"] }),
        client.invalidateQueries({ queryKey: queryKeys.me }),
      ]),
  };
};
