import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { useMinigameMutation } from "@/features/pet/mutations";
import { haptic } from "@/shared/lib/haptics";
import { useToast } from "@/shared/ui/Toast";
import type { TMeetStage } from "./meetStage";
import { EMPTY_TABLE, isMyTurn, outcomeOf, reactionsOf, readMinigame, tableAfter, type TMinigame, type TMinigameEnd } from "./minigame";

const END_LINES: Record<TMinigameEnd, (partnerName: string) => string> = {
  declined: name => `${name}님이 다음에 하재요`,
  quit: name => `${name}님이 게임을 그만했어요`,
  expired: () => "대답이 없어서 그만 기다릴게요",
  left: name => `${name}님이 나가서 게임을 시작하지 못했어요`,
};

/** 만나기 화면이 떠 있는 동안의 미니게임. onStale은 서버와 판이 어긋났을 때 불러서 새 판을 받게 한다 */
export const useMinigame = ({ stageRef, partnerName, onStale }: { stageRef: RefObject<TMeetStage | undefined>; partnerName: string; onStale: () => void }) => {
  const [table, setTable] = useState(EMPTY_TABLE);
  const tableRef = useRef(EMPTY_TABLE);
  const [isFolded, setIsFolded] = useState(false);
  const flightRef = useRef<number[]>([]);
  const toast = useToast();

  const receive = (raw: unknown) => {
    const prev = tableRef.current;
    const next = tableAfter(prev, readMinigame(raw));
    if (next === prev) return;
    tableRef.current = next;
    setTable(next);
    const before = prev.view.game;
    const { game, why } = next.view;
    if (before && !game && why) toast(END_LINES[why](partnerName));
    if (game?.status === "invited" && game.me === 2 && before?.id !== game.id) haptic("medium");
    if (game?.status === "playing" && before?.status !== "playing") {
      setIsFolded(false);
      haptic("success");
      if (before && game.me === 2) stageRef.current?.gather();
    } else if (game && isMyTurn(game) && before && !isMyTurn(before)) haptic("light");
    for (const { who, act } of reactionsOf(before, game)) stageRef.current?.react(who, act);
    const outcome = game && before?.status === "playing" && before.id === game.id ? outcomeOf(game) : undefined;
    if (outcome) haptic(outcome === "win" ? "success" : "medium");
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

  const { board } = table;
  const { game } = table.view;
  const isOpen = !!board && !isFolded;
  useLayoutEffect(() => {
    if (!isOpen) return;
    const stage = stageRef.current;
    // 걷다가 판이 열리면 조이스틱이 사라져서 멈추라는 말을 듣지 못한다.
    stage?.steer(0, 0);
    stage?.setClose(true);
    return () => stage?.setClose(false);
  }, [isOpen, stageRef]);

  return {
    board,
    rev: table.view.rev,
    /** 아직 답하지 않은 초대. 내가 하자고 했으면 me가 1이다 */
    invite: game?.status === "invited" ? game : undefined,
    isOpen,
    isPending,
    receive,
    ask: (kind: TMinigame) => send({ do: "invite", kind }),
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
