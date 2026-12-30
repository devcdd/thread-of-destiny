import type { ComponentType } from "react";
import { isMyTurn, MINIGAME_LABELS, outcomeOf, type IMinigame, type TMinigame } from "@/features/pet/meet/minigame";
import { usePress } from "@/features/pet/meet/usePress";
import { josa } from "@/shared/lib/josa";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { cx } from "@/shared/ui/ui";
import { CardsIcon, FourIcon, OmokIcon } from "./MeetIcons";

const GAMES: readonly { kind: TMinigame; Icon: ComponentType<{ className?: string }>; rule: string }[] = [
  { kind: "cards", Icon: CardsIcon, rule: "같은 그림 두 장을 찾아요. 많이 찾으면 이겨요" },
  { kind: "omok", Icon: OmokIcon, rule: "번갈아 두고, 다섯 개를 먼저 이으면 이겨요" },
  { kind: "four", Icon: FourIcon, rule: "위에서 떨어뜨려서 네 개를 먼저 이으면 이겨요" },
];

const labelWithObject = (kind: TMinigame) => josa(MINIGAME_LABELS[kind], "을", "를");

/** 무슨 게임을 할지 고르는 시트. 상대가 만나기에 없으면 고르는 대신 부르게 한다 */
export const MinigameSheet = ({
  partnerName,
  isMateIn,
  isCalling,
  onPick,
  onCall,
  onClose,
}: {
  partnerName: string;
  isMateIn: boolean;
  isCalling: boolean;
  onPick: (kind: TMinigame) => void;
  onCall: () => void;
  onClose: () => void;
}) => (
  <BottomSheet label="미니게임" onClose={onClose}>
    {close => (
      <div className="flex flex-col gap-1 pt-1">
        <h2 className="px-1 text-[1.05rem] font-bold">무슨 게임을 할까요</h2>
        {!isMateIn && <p className="px-1 pb-1 text-[0.85rem] text-muted">{josa(partnerName, "이", "가")} 만나기에 들어오면 같이 할 수 있어요.</p>}
        {GAMES.map(({ kind, Icon, rule }) => (
          <button
            key={kind}
            type="button"
            disabled={!isMateIn}
            onClick={() => {
              onPick(kind);
              close();
            }}
            className="flex items-center gap-3 rounded-2xl px-2 py-2.5 text-left active:bg-ink/5 disabled:opacity-45"
          >
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[#fdf3e6]">
              <Icon className="size-9" />
            </span>
            <span className="min-w-0">
              <span className="block text-[1rem] font-bold">{MINIGAME_LABELS[kind]}</span>
              <span className="block text-[0.82rem] leading-snug break-keep text-muted">{rule}</span>
            </span>
          </button>
        ))}
        {!isMateIn && (
          <button
            type="button"
            disabled={isCalling}
            onClick={() => {
              onCall();
              close();
            }}
            className="mt-2 h-12 rounded-full bg-ink text-[0.95rem] font-bold text-paper disabled:opacity-40"
          >
            {partnerName} 부르기
          </button>
        )}
      </div>
    )}
  </BottomSheet>
);

/** 하자고 하고 기다리는 동안이나 상대가 하자고 했을 때 위쪽에 뜨는 카드. 걷던 중에도 답할 수 있게 조이스틱을 쥔 채로 눌린다 */
export const MinigameInvite = ({ game, partnerName, isPending, onAccept, onQuit }: { game: IMinigame; partnerName: string; isPending: boolean; onAccept: () => void; onQuit: () => void }) => {
  const isMine = game.me === 1;
  const accept = usePress(onAccept);
  const quit = usePress(onQuit);
  return (
    <div
      role="status"
      className="absolute inset-x-3 top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)] z-10 mx-auto flex max-w-md items-center gap-2 rounded-3xl border-2 border-[#2d2b28] bg-white py-2 pr-2 pl-4 text-[#2d2b28] shadow-sm motion-safe:animate-[gift-open_200ms_ease-out]"
    >
      <p className="min-w-0 flex-1 text-[0.9rem] leading-snug font-bold break-keep">
        {isMine ? (
          <>
            {labelWithObject(game.kind)} 하자고 했어요
            <span className="block text-[0.78rem] font-normal text-[#2d2b28]/65">대답을 기다려요</span>
          </>
        ) : (
          `${partnerName}님이 ${labelWithObject(game.kind)} 하재요`
        )}
      </p>
      <button type="button" disabled={isPending} className="h-11 shrink-0 rounded-full px-3 text-[0.85rem] font-bold text-[#2d2b28]/65 active:bg-[#2d2b28]/8" {...quit}>
        {isMine ? "그만두기" : "다음에"}
      </button>
      {!isMine && (
        <button type="button" disabled={isPending} className="h-11 shrink-0 rounded-full border-2 border-[#2d2b28] bg-[#f6cf5f] px-4 text-[0.9rem] font-bold active:scale-95" {...accept}>
          좋아요
        </button>
      )}
    </div>
  );
};

/** 접어 둔 판으로 돌아가는 버튼 */
export const MinigameChip = ({ game, onOpen }: { game: IMinigame; onOpen: () => void }) => {
  const isMine = isMyTurn(game);
  return (
    <button
      type="button"
      className={cx(
        "absolute top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)] left-3 z-10 h-11 rounded-full border-2 border-[#2d2b28] px-4 text-[0.88rem] font-bold text-[#2d2b28] shadow-sm active:scale-95",
        isMine ? "bg-[#f6cf5f]" : "bg-white",
      )}
      {...usePress(onOpen)}
    >
      {MINIGAME_LABELS[game.kind]} {outcomeOf(game) ? "결과 보기" : isMine ? "내 차례" : "상대 차례"}
    </button>
  );
};
