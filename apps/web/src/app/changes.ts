import { useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { getChanges, openChangesStream, seeWork, type IChanges } from "./changesApi";
import { type ILiveLocation, type IMapState } from "@/features/map/api";
import { emitMeetBeat } from "@/features/pet/meet/meetBus";
import { ApiError } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryClient";

// 스트림이 붙지 않은 동안 서버의 변경 번호(server/internal/core/changes.go)를 이 간격으로 묻는다. 창이 가려지면 쿼리가 알아서 멈춘다.
const CHANGES_MS = 5000;

// 서버는 10초마다 빈 줄을 보낸다(server/internal/core/changes.go의 changeStreamPing). 두 번 넘게 거르면 연결이 죽은 것으로 본다.
const STREAM_SILENCE_MS = 25_000;
const STREAM_RETRY_MIN_MS = 1000;
const STREAM_RETRY_MAX_MS = 30_000;

/** 영역의 번호가 달라지면 다시 받을 쿼리. 영역 이름은 server/internal/core/changes.go와 같다 */
const AREA_KEYS: Record<string, QueryKey[]> = {
  me: [queryKeys.me],
  // 글과 함께 캘린더 점, 통계, 이용권 수가 바뀐다. 내 다른 기기에서 글을 남겼으면 실타래도 늘어 있다.
  diary: [["day"], ["calendar"], queryKeys.stats, queryKeys.me, queryKeys.gifts],
  schedules: [["schedules"], queryKeys.calendarFeed],
  // 질문 목록과 앱바 배지(내가 답할 질문 수)가 같이 바뀐다.
  decide: [["questions"], ["question"], queryKeys.me],
  // 받은 선물은 캘린더에도 보인다.
  gifts: [queryKeys.gifts, ["schedules"], queryKeys.attendance],
  pet: [queryKeys.pet],
  poke: [queryKeys.receivedPoke, queryKeys.superPoke, queryKeys.stats],
  map: [queryKeys.map],
  inbox: [queryKeys.inbox],
  bucket: [queryKeys.bucket],
  food: [queryKeys.foods],
  play: [queryKeys.plays],
  balance: [queryKeys.balance],
  // 앱바 배지의 읽지 않은 메시지 수가 같이 바뀐다.
  chat: [queryKeys.chat, queryKeys.me],
  deco: [queryKeys.decos, queryKeys.decoPresets],
  booth: [queryKeys.boothSheets, queryKeys.boothJams, queryKeys.boothPresets],
  meetTalk: [queryKeys.meetTalks],
  meetFind: [queryKeys.meetFinds],
  petTask: [queryKeys.petTasks],
  meetKeepsake: [queryKeys.meetKeepsakes],
  meetPhoto: [queryKeys.meetPhotos],
  petBadge: [queryKeys.petBadges],
  meetGarden: [queryKeys.meetGarden],
  room: [queryKeys.sharedRoom],
};

/** 지난번과 번호가 달라진 영역. 처음 받았으면 비어 있고, 서버가 다시 켜져 번호를 새로 세면 "all"이다 */
export const changedAreas = (seen: IChanges | undefined, next: IChanges): string[] | "all" => {
  if (!seen) return [];
  if (seen.boot !== next.boot) return "all";
  return Object.keys(next.revs).filter(area => next.revs[area] !== seen.revs[area]);
};

/** 영역들이 다시 받을 쿼리 키. 쿼리 키가 이 중 하나로 시작하면 다시 받는다 */
export const keysOfAreas = (areas: string[]) => areas.flatMap(area => AREA_KEYS[area] ?? []);

const startsWith = (queryKey: QueryKey, prefix: QueryKey) => prefix.every((part, index) => queryKey[index] === part);

/**
 * SSE 본문 조각을 받아 이벤트마다 data를 넘긴다. 조각이 이벤트 중간에서 끊겨 와도 이어 붙인다.
 * 상대의 실시간 위치는 data가 아니라 live 줄로, 만나기 소식은 meet 줄로 와서 onLive와 onMeet로 넘긴다. data 줄만 읽던 예전 화면이 번호로 잘못 읽지 않게 서버가 나눠 보낸다
 */
export const sseReader = (onData: (data: string) => void, onLive?: (data: string) => void, onMeet?: (data: string) => void) => {
  let rest = "";
  return (chunk: string) => {
    const events = (rest + chunk).split("\n\n");
    rest = events.pop() ?? "";
    for (const event of events) {
      const data = event
        .split("\n")
        .filter(line => line.startsWith("data:"))
        .map(line => line.slice(5).trimStart())
        .join("\n");
      if (data) onData(data);
      const live = event.split("\n").find(line => line.startsWith("live:"));
      if (live) onLive?.(live.slice(5).trimStart());
      const meet = event.split("\n").find(line => line.startsWith("meet:"));
      if (meet) onMeet?.(meet.slice(5).trimStart());
    }
  };
};

interface IChangeStreamHandlers {
  onChanges: (changes: IChanges) => void;
  /** 번호를 한 번이라도 받은 연결이 살아 있으면 true. 프록시가 줄을 모아 두는 환경에서는 연결만 되고 번호가 오지 않아서, 연결이 아니라 첫 번호를 기준으로 삼는다 */
  onLive: (live: boolean) => void;
  /** 상대가 보낸 실시간 위치. null이면 상대가 공유를 멈췄다 */
  onPartnerLive?: (location: ILiveLocation | null) => void;
  /** 상대가 만나기에서 보낸 자리와 한 일. null이면 상대가 만나기에서 나갔다 */
  onMeet?: (beat: unknown) => void;
}

/** 변경 번호 스트림을 열어 두고, 끊기면 간격을 늘려 가며 다시 연다. 돌려주는 함수를 부르면 그만둔다 */
export const watchChangeStream = ({ onChanges, onLive, onPartnerLive, onMeet }: IChangeStreamHandlers, open: (signal: AbortSignal) => Promise<Response>) => {
  let stopped = false;
  let abort: AbortController | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;

  /** 연결 하나를 끝까지 읽는다. 번호를 받았고 서버가 정상으로 닫았으면 true */
  const listen = async () => {
    const controller = new AbortController();
    abort = controller;
    let silence: ReturnType<typeof setTimeout> | undefined;
    const expectMore = () => {
      clearTimeout(silence);
      silence = setTimeout(() => controller.abort(), STREAM_SILENCE_MS);
    };
    let received = false;
    try {
      expectMore();
      const res = await open(controller.signal);
      if (!res.ok || !res.body) {
        void res.body?.cancel();
        return false;
      }
      const feed = sseReader(data => {
        const changes = JSON.parse(data) as IChanges;
        if (stopped) return;
        if (!received) {
          received = true;
          failures = 0;
          onLive(true);
        }
        onChanges(changes);
      }, data => {
        if (!stopped) onPartnerLive?.(JSON.parse(data) as ILiveLocation | null);
      }, data => {
        if (!stopped) onMeet?.(JSON.parse(data));
      });
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return received;
        expectMore();
        feed(decoder.decode(value, { stream: true }));
      }
    } catch {
      return false;
    } finally {
      clearTimeout(silence);
    }
  };

  const run = async () => {
    const closedCleanly = await listen();
    if (stopped) return;
    onLive(false);
    // 서버는 스트림을 주기적으로 닫는다(changeStreamLife). 그때는 기다리지 않고 바로 다시 연다.
    if (!closedCleanly) failures += 1;
    const delay = failures === 0 ? 0 : Math.min(STREAM_RETRY_MAX_MS, STREAM_RETRY_MIN_MS * 2 ** (failures - 1)) * (0.5 + Math.random() / 2);
    retry = setTimeout(() => void run(), delay);
  };
  void run();

  return () => {
    stopped = true;
    clearTimeout(retry);
    abort?.abort();
  };
};

/**
 * 상대나 내 다른 기기가 바꾼 것을 화면을 보는 동안 따라간다. 서버가 스트림으로 번호를 밀어 주면 바뀐 영역의 쿼리만 다시 받는다.
 * 스트림이 붙지 않는 동안에는 같은 번호를 가벼운 요청으로 자주 묻는다. 내가 이 화면에서 쓴 것은 서버가 빼고 알려 줘서 두 번 받지 않는다.
 * 업무모드로 채팅하는 동안에는 isWorking으로 알린다. 바뀌면 스트림을 새로 연다. isHeld는 그 채팅이 동기화를 꺼서 새 메시지를 받지 않는지다
 */
export const ChangeWatcher = ({ isWorking, isHeld }: { isWorking: boolean; isHeld: boolean }) => {
  const client = useQueryClient();
  const seenRef = useRef<IChanges>(undefined);
  const [isLive, setIsLive] = useState(false);

  const apply = useCallback(
    (next: IChanges) => {
      const changed = changedAreas(seenRef.current, next);
      seenRef.current = next;
      if (isHeld && (changed === "all" || changed.includes("chat"))) seeWork().catch(() => undefined);
      if (changed === "all") {
        void client.invalidateQueries({ predicate: query => !startsWith(query.queryKey, queryKeys.changes) });
        return;
      }
      // 여러 영역이 같은 쿼리를 가리켜도 한 번만 다시 받게 한꺼번에 고른다.
      const keys = keysOfAreas(changed);
      if (keys.length > 0) void client.invalidateQueries({ predicate: query => keys.some(key => startsWith(query.queryKey, key)) });
    },
    [client, isHeld],
  );

  const { data, error } = useQuery({ queryKey: queryKeys.changes, queryFn: getChanges, enabled: !isLive, refetchInterval: CHANGES_MS, staleTime: 0 });
  useEffect(() => {
    if (data) apply(data);
  }, [data, apply]);
  // 스트림이 붙어 있지 않은 사이 상대와 연결이 끊기면 번호를 더 받지 못한다. 내 정보를 다시 받아 초대 화면으로 넘어가게 한다.
  useEffect(() => {
    if (error instanceof ApiError && error.status === 403) void client.invalidateQueries({ queryKey: queryKeys.me });
  }, [error, client]);

  useEffect(() => {
    let stop: (() => void) | undefined;
    // 가려진 창은 연결을 놓는다. 돌아오면 새 연결의 첫 번호로 그동안 바뀐 것을 따라잡는다.
    const sync = () => {
      if (document.visibilityState === "visible") {
        stop ??= watchChangeStream(
          {
            onChanges: apply,
            onLive: setIsLive,
            // 지도를 다시 받지 않고 받아 둔 지도 상태의 상대 위치만 바꾼다. 지도를 아직 안 열었으면 열 때 받는다.
            onPartnerLive: partnerLive => client.setQueryData<IMapState>(queryKeys.map, state => state && { ...state, partnerLive }),
            onMeet: emitMeetBeat,
          },
          signal => openChangesStream(signal, isWorking),
        );
        return;
      }
      stop?.();
      stop = undefined;
      setIsLive(false);
    };
    sync();
    // 와이파이가 바뀌면 끊긴 줄 모르는 연결을 붙들고 있어서, 침묵을 기다리지 않고 바로 새로 연다.
    const reconnect = () => {
      stop?.();
      stop = undefined;
      sync();
    };
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("online", reconnect);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("online", reconnect);
      stop?.();
    };
  }, [apply, isWorking]);

  return null;
};
