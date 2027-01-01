import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { useMinigameMutation } from "@/features/pet/mutations";
import { haptic } from "@/shared/lib/haptics";
import { useToast } from "@/shared/ui/Toast";
import { minigameCuesOf, playMeetSound } from "./meetSound";
import type { TMeetStage } from "./meetStage";
import { botDelayOf, EMPTY_TABLE, isMyTurn, outcomeOf, reactionsOf, readMinigame, tableAfter, type TMinigame, type TMinigameEnd } from "./minigame";
import { COUNT_MS, endDelayOf, freshRoundOf } from "./pickGame";

const END_LINES: Record<TMinigameEnd, (partnerName: string) => string> = {
  declined: name => `${name}님이 다음에 하재요`,
  quit: name => `${name}님이 게임을 그만했어요`,
  expired: () => "대답이 없어서 그만 기다릴게요",
  left: name => `${name}님이 나가서 게임을 시작하지 못했어요`,
};

/** 상대 캐릭터의 수를 받지 못했을 때 다시 보내기까지의 시간(ms) */
const BOT_RETRY_MS = 3000;

/** 만나기 화면이 떠 있는 동안의 미니게임. isOn은 화면이 가려지지 않았는지고, onStale은 서버와 판이 어긋났을 때 불러서 새 판을 받게 한다 */
export const useMinigame = ({ stageRef, partnerName, isOn, onStale }: { stageRef: RefObject<TMeetStage | undefined>; partnerName: string; isOn: boolean; onStale: () => void }) => {
  const [table, setTable] = useState(EMPTY_TABLE);
  const tableRef = useRef(EMPTY_TABLE);
  const [isFolded, setIsFolded] = useState(false);
  const [isEnding, setIsEnding] = useState(false);
  const flightRef = useRef<number[]>([]);
  const askedRevRef = useRef<number>(undefined);
  const [failedBot, setFailedBot] = useState<{ rev: number }>();
  const toast = useToast();

  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timersRef.current.forEach(clearTimeout), []);
  /** 고른 것을 펼치는 때에 맞춰 한다. 그사이 판이 없어지거나 새 판이 시작되면 하지 않는다 */
  const later = (run: () => void, ms = 0) => {
    if (ms > 0) timersRef.current.push(setTimeout(run, ms));
    else run();
  };

  const receive = (raw: unknown) => {
    const prev = tableRef.current;
    const next = tableAfter(prev, readMinigame(raw));
    if (next === prev) return;
    tableRef.current = next;
    setTable(next);
    const before = prev.view.game;
    const { game, why } = next.view;
    if (before?.id !== game?.id) {
      timersRef.current.forEach(clearTimeout);
      timersRef.current = [];
      setIsEnding(false);
    }
    if (before && !game && why) toast(END_LINES[why](partnerName));
    if (game?.status === "invited" && game.me === 2 && before?.id !== game.id) haptic("medium");
    if (game?.status === "playing" && before?.status !== "playing") {
      setIsFolded(false);
      haptic("success");
      // 눌러서 걷던 중에 판이 열리면 멈춘다. 그대로 두면 하는 사이에 길목을 지나 다른 장소로 간다.
      stageRef.current?.halt();
      if (before && game.me === 2 && !game.solo) stageRef.current?.gather();
    } else if (freshRoundOf(before, game)) later(() => haptic("light"), COUNT_MS);
    else if (game && isMyTurn(game) && before && !isMyTurn(before)) haptic("light");
    for (const [cue, by, afterMs] of minigameCuesOf(before, game)) later(() => playMeetSound(cue, by), afterMs);
    for (const { who, act, afterMs } of reactionsOf(before, game)) {
      later(() => {
        // 혼자 하는 사이에 들어온 진짜 상대는 이 판을 모른다.
        if (who === "me" || !game?.solo || !stageRef.current?.isMateLive) stageRef.current?.react(who, act, next.view.rev);
      }, afterMs);
    }
    const outcome = game && before?.status === "playing" && before.id === game.id ? outcomeOf(game) : undefined;
    if (game && outcome) {
      const delay = endDelayOf(game.kind);
      setIsEnding(delay > 0);
      later(() => {
        setIsEnding(false);
        haptic(outcome === "win" ? "success" : "medium");
      }, delay);
    }
  };

  const { mutateAsync, isPending } = useMinigameMutation({ onTable: receive });
  const send = async (move: Parameters<typeof mutateAsync>[0]) => {
    try {
      await mutateAsync(move);
    } catch (error) {
      toast(error instanceof Error ? error.message : "보내지 못했어요", "error");
      onStale();
    }
  };

  const { board, view } = table;
  const { game } = view;
  useEffect(() => {
    if (!isOn) return;
    const delay = botDelayOf(view, askedRevRef.current, Math.random());
    if (delay === undefined) return;
    const { rev } = view;
    const ask = async () => {
      askedRevRef.current = rev;
      try {
        await mutateAsync({ do: "bot" });
      } catch {
        // 내가 누른 것이 아니라서 알리지 않고 다시 보낸다.
        askedRevRef.current = undefined;
        setFailedBot({ rev });
      }
    };
    const timer = setTimeout(() => void ask(), failedBot?.rev === rev ? BOT_RETRY_MS : delay);
    return () => clearTimeout(timer);
  }, [view, failedBot, isOn, mutateAsync]);

  const isOpen = !!board && !isFolded;
  useLayoutEffect(() => {
    if (!isOpen) return;
    const stage = stageRef.current;
    stage?.steer(0, 0);
    stage?.setClose(true);
    return () => stage?.setClose(false);
  }, [isOpen, stageRef]);
  const isSoloOpen = isOpen && board.solo;
  useLayoutEffect(() => {
    if (!isSoloOpen) return;
    const stage = stageRef.current;
    stage?.setPlaymate(true);
    return () => stage?.setPlaymate(false);
  }, [isSoloOpen, stageRef]);

  const ask = (kind: TMinigame) => send({ do: "invite", kind });
  const playAlone = (kind: TMinigame) => send({ do: "solo", kind });

  return {
    board,
    rev: view.rev,
    /** 아직 답하지 않은 초대. 내가 하자고 했으면 me가 1이다 */
    invite: game?.status === "invited" ? game : undefined,
    isOpen,
    /** 마지막에 고른 것을 아직 펼치는 중인지. 판이 끝난 것을 미리 알리면 펼치기 전에 결과를 알게 된다 */
    isEnding,
    isPending,
    receive,
    ask,
    /** 상대가 만나기에 없을 때 상대 캐릭터와 바로 시작한다 */
    playAlone,
    /** 끝난 판과 같은 게임을 같은 상대와 한 번 더 한다 */
    again: async () => {
      if (board) await (board.solo ? playAlone : ask)(board.kind);
    },
    accept: () => send({ do: "accept" }),
    quit: () => send({ do: "quit" }),
    /** 카드는 두 장을 이어서 누를 수 있고, 돌은 앞의 것이 놓일 때까지 기다린다 */
    place: async (at: number) => {
      if (!board) return;
      const flight = flightRef.current;
      const flipped = board.kind === "cards" && board.open.length === 1 ? 1 : 0;
      if (flight.includes(at) || flight.length + flipped >= (board.kind === "cards" ? 2 : 1)) return;
      haptic("light");
      flight.push(at);
      await send({ do: "move", at });
      flight.splice(flight.indexOf(at), 1);
    },
    fold: () => setIsFolded(true),
    unfold: () => setIsFolded(false),
    /** 끝난 판을 치운다. 상대 화면의 결과는 그대로 둔다 */
    dismiss: () => {
      tableRef.current = { ...tableRef.current, board: null };
      setTable(tableRef.current);
    },
  };
};
