import { useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { getChanges, type IChanges } from "./api";
import { queryKeys } from "./queries";

// 서버의 변경 번호(server/changes.go)를 이 간격으로 묻는다. 창이 가려지면 쿼리가 알아서 멈춘다.
const CHANGES_MS = 5000;

/** 영역의 번호가 달라지면 다시 받을 쿼리. 영역 이름은 server/changes.go와 같다 */
const AREA_KEYS: Record<string, QueryKey[]> = {
  me: [queryKeys.me],
  // 글과 함께 캘린더 점, 통계, 이용권 수가 바뀐다.
  diary: [["day"], ["calendar"], queryKeys.stats, queryKeys.me],
  schedules: [["schedules"], queryKeys.calendarFeed],
  // 질문 목록과 앱바 배지(내가 답할 질문 수)가 같이 바뀐다.
  decide: [["questions"], ["question"], queryKeys.me],
  // 받은 선물은 캘린더에도 보인다.
  gifts: [queryKeys.gifts, ["schedules"], queryKeys.attendance],
  pet: [queryKeys.pet],
  poke: [queryKeys.receivedPoke, queryKeys.stats],
  map: [queryKeys.map],
  inbox: [queryKeys.inbox],
  bucket: [queryKeys.bucket],
  food: [queryKeys.foods],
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
 * 상대나 내 다른 기기가 바꾼 것을 화면을 보는 동안 따라간다. 가벼운 요청 하나만 자주 보내고, 바뀐 영역의 쿼리만 다시 받는다.
 * 내가 이 화면에서 쓴 것은 서버가 빼고 알려 줘서 두 번 받지 않는다
 */
export const ChangeWatcher = () => {
  const client = useQueryClient();
  const seenRef = useRef<IChanges>(undefined);
  const { data } = useQuery({ queryKey: queryKeys.changes, queryFn: getChanges, refetchInterval: CHANGES_MS, staleTime: 0 });
  useEffect(() => {
    if (!data) return;
    const changed = changedAreas(seenRef.current, data);
    seenRef.current = data;
    if (changed === "all") {
      void client.invalidateQueries({ predicate: query => !startsWith(query.queryKey, queryKeys.changes) });
      return;
    }
    // 여러 영역이 같은 쿼리를 가리켜도 한 번만 다시 받게 한꺼번에 고른다.
    const keys = keysOfAreas(changed);
    if (keys.length > 0) void client.invalidateQueries({ predicate: query => keys.some(key => startsWith(query.queryKey, key)) });
  }, [data, client]);
  return null;
};
