import { authorized, request } from "@/shared/api/client";

/** 이 화면 말고 다른 곳에서 우리 커플의 데이터가 바뀐 횟수를 영역별로 센 번호. boot는 서버가 켜진 시각이라, 달라지면 번호를 새로 세기 시작한 것이다 */
export interface IChanges {
  boot: number;
  revs: Record<string, number>;
}

export const getChanges = () => request<IChanges>("/api/changes");

/**
 * 변경 번호를 SSE로 받는 연결을 연다. EventSource는 Authorization 헤더를 못 붙여서 fetch로 열고 본문을 직접 읽는다(changes.ts).
 * isWorking이면 이 연결이 붙어 있는 동안 서버가 내 기기로 푸시를 보내지 않는다
 */
export const openChangesStream = (signal: AbortSignal, isWorking = false) => authorized(`/api/changes/stream${isWorking ? "?work=1" : ""}`, { signal, headers: { Accept: "text/event-stream" } });
