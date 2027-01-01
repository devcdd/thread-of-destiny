import { isFindId } from "./finds";
import type { IMeetState, TDuo, TEmote, TMeetEvent } from "./meetStage";
import { isVenueId } from "./venues";

/**
 * 만나기에서 내 자리를 서버에 올리고 상대의 자리를 받는 박자를 정한다.
 * 걷는 동안에는 자주, 서 있으면 드물게 올리고, 인사나 말처럼 한 일은 다음 박자에 실어 보낸다. 서버는 받은 것을 상대 화면으로 넘기기만 한다
 */

/** 서버를 거쳐 상대에게 가는 한 번의 소식 */
export interface IMeetBeat extends IMeetState {
  e?: TMeetEvent[];
}

const MOVING_MS = 220;
const IDLE_MS = 2500;
const EVENT_MS = 110;
/** 스트림으로 소식을 받은 지 이만큼 안 지났으면 올린 요청의 답에 실린 자리는 쓰지 않는다. 답이 더 늦은 자리라서 캐릭터가 뒤로 끌려간다 */
const STREAM_FRESH_MS = 6000;
/** 서버는 자리가 이만큼 오지 않으면 나간 것으로 보고 상대에게 알린다(meet.go의 meetStale) */
const STALE_MS = 12_000;
const MAX_QUEUE = 16;
/** 말풍선 한 줄에 들어가는 글자 수. 서버도 같은 수로 자른다 */
export const MEET_LINE_MAX = 30;

const EMOTES: readonly TEmote[] = ["wave", "hop", "dance", "love", "cheer"];
const DUOS: readonly TDuo[] = ["embrace", "kiss", "stroke", "five"];

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isVariant = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < 16;
const isId = (value: unknown): value is string => typeof value === "string" && /^[a-zA-Z0-9]{1,24}$/.test(value);

/** 상대의 앱이 다른 버전일 수 있어서, 모르는 모양은 버린다 */
export const readMeetEvent = (raw: unknown): TMeetEvent | undefined => {
  if (!isRecord(raw)) return undefined;
  switch (raw.k) {
    case "act":
      return EMOTES.includes(raw.a as TEmote) ? { k: "act", a: raw.a as TEmote, ...(isVariant(raw.n) ? { n: raw.n } : {}) } : undefined;
    case "duo":
      return DUOS.includes(raw.a as TDuo) ? { k: "duo", a: raw.a as TDuo, ...(isVariant(raw.n) ? { n: raw.n } : {}) } : undefined;
    case "say":
      return typeof raw.t === "string" && raw.t.trim() ? { k: "say", t: [...raw.t.trim()].slice(0, MEET_LINE_MAX).join("") } : undefined;
    case "toy":
      return isId(raw.id) && isNumber(raw.v) ? { k: "toy", id: raw.id, v: raw.v } : undefined;
    case "ball":
      return isNumber(raw.x) && isNumber(raw.g) && isNumber(raw.vx) && isNumber(raw.vg) && isNumber(raw.vz) ? { k: "ball", x: raw.x, g: raw.g, vx: raw.vx, vg: raw.vg, vz: raw.vz } : undefined;
    case "poke":
      return isId(raw.id) ? { k: "poke", id: raw.id } : undefined;
    case "find":
      return isFindId(raw.id) ? { k: "find", id: raw.id } : undefined;
    case "sync": {
      if (!isRecord(raw.s)) return undefined;
      const states = Object.fromEntries(Object.entries(raw.s).filter((entry): entry is [string, number] => isId(entry[0]) && isNumber(entry[1])));
      return { k: "sync", s: states };
    }
    case "done":
      return isId(raw.id) ? { k: "done", id: raw.id } : undefined;
    case "link":
      return raw.on === 0 || raw.on === 1 ? { k: "link", on: raw.on } : undefined;
    case "lead":
      return raw.on === 0 || raw.on === 1 ? { k: "lead", on: raw.on } : undefined;
    default:
      return undefined;
  }
};

export const readMeetBeat = (raw: unknown): { state: IMeetState; events: TMeetEvent[] } | undefined => {
  if (!isRecord(raw) || !isVenueId(raw.v) || !isNumber(raw.x) || !isNumber(raw.g)) return undefined;
  const seat = isId(raw.s) ? { s: raw.s, slot: isNumber(raw.slot) ? Math.max(0, Math.round(raw.slot)) : 0 } : {};
  const turn = Number.isInteger(raw.h) && (raw.h as number) > 0 ? { h: raw.h as number } : {};
  const events = Array.isArray(raw.e) ? raw.e.flatMap(each => readMeetEvent(each) ?? []) : [];
  return { state: { v: raw.v, x: raw.x, g: raw.g, ...seat, ...turn }, events };
};

export const createMeetSync = ({
  post,
  state,
  onPartner,
  onGame,
  onLapse,
  now = () => performance.now(),
}: {
  post: (beat: IMeetBeat) => Promise<{ partner: unknown; game?: unknown }>;
  state: () => IMeetState;
  /** state가 null이면 상대가 만나기에 없다 */
  onPartner: (state: IMeetState | null, events: TMeetEvent[]) => void;
  /** 미니게임의 판. 스트림으로 바로 오고, 놓쳤어도 올린 요청의 답에 다시 실려 온다 */
  onGame?: (raw: unknown) => void;
  /** 연결이 끊기거나 기기가 잠들어서 상대 화면에서 나갔다가 돌아왔다 */
  onLapse?: () => void;
  now?: () => number;
}) => {
  let queue: TMeetEvent[] = [];
  let lastKey = "";
  let sentAt = -Infinity;
  /** 마지막으로 서버에 닿은 자리를 올린 때 */
  let reachedAt: number | undefined;
  let streamAt = -Infinity;
  let retryAt = 0;
  let failures = 0;
  let isSending = false;
  let isUrgent = false;
  let isStopped = false;

  return {
    push(event: TMeetEvent) {
      queue = [...queue, event].slice(-MAX_QUEUE);
    },
    /** 장소를 옮겼을 때처럼 다음 박자를 기다리지 않고 올린다 */
    flush() {
      isUrgent = true;
    },
    /** 변경 스트림으로 온 상대 소식 */
    receive(raw: unknown) {
      if (isStopped) return;
      if (isRecord(raw) && "game" in raw) return onGame?.(raw.game);
      streamAt = now();
      if (raw === null) return onPartner(null, []);
      const beat = readMeetBeat(raw);
      if (beat) onPartner(beat.state, beat.events);
    },
    /** 화면이 떠 있는 동안 짧은 간격으로 부른다. 올릴 때가 됐으면 올린다 */
    tick() {
      const at = now();
      if (isSending || isStopped || at < retryAt) return;
      const mine = state();
      const key = JSON.stringify(mine);
      const since = at - sentAt;
      const isDue = queue.length > 0 || isUrgent ? since >= EVENT_MS : key !== lastKey ? since >= MOVING_MS : since >= IDLE_MS;
      if (!isDue) return;
      const events = queue;
      queue = [];
      isUrgent = false;
      lastKey = key;
      sentAt = at;
      isSending = true;
      post(events.length > 0 ? { ...mine, e: events } : mine)
        .then(({ partner, game }) => {
          failures = 0;
          const hasLapsed = reachedAt !== undefined && at - reachedAt > STALE_MS;
          reachedAt = at;
          if (hasLapsed && !isStopped) onLapse?.();
          if (!isStopped) onGame?.(game);
          if (isStopped || now() - streamAt < STREAM_FRESH_MS) return;
          if (partner === null || partner === undefined) return onPartner(null, []);
          const beat = readMeetBeat(partner);
          if (beat) onPartner(beat.state, []);
        })
        .catch(() => {
          failures += 1;
          retryAt = now() + Math.min(8000, 400 * 2 ** failures);
          // 못 보낸 일은 다음에 다시 싣는다. 오래 끊겨 있으면 옛 일부터 버린다.
          queue = [...events, ...queue].slice(-MAX_QUEUE);
        })
        .finally(() => {
          isSending = false;
        });
    },
    stop() {
      isStopped = true;
    },
  };
};

export type TMeetSync = ReturnType<typeof createMeetSync>;
