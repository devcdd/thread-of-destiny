import type { ComponentType, Ref } from "react";
import { isMyTurn, MINIGAME_LABELS, outcomeOf, type IMinigame, type TMinigame } from "@/features/pet/meet/minigame";
import { isPickGame } from "@/features/pet/meet/pickGame";
import { usePress } from "@/features/pet/meet/usePress";
import { OWN_SOUND } from "@/features/pet/sound/usePetSound";
import { josa } from "@/shared/lib/josa";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { cx } from "@/shared/ui/ui";
import { CardsIcon, FourIcon, OmokIcon, RpsIcon, SameIcon } from "./MeetIcons";

const GAMES: readonly { kind: TMinigame; Icon: ComponentType<{ className?: string }>; rule: string }[] = [
  { kind: "rps", Icon: RpsIcon, rule: "세 번 먼저 이기면 끝나요" },
  { kind: "same", Icon: SameIcon, rule: "같은 것을 고르면 통해요" },
  { kind: "cards", Icon: CardsIcon, rule: "같은 그림을 많이 찾아요" },
  { kind: "omok", Icon: OmokIcon, rule: "다섯 개를 먼저 이어요" },
  { kind: "four", Icon: FourIcon, rule: "떨어뜨려 네 개를 이어요" },
];

const labelWithObject = (kind: TMinigame) => josa(MINIGAME_LABELS[kind], "을", "를");

/** 무슨 게임을 할지 고르는 시트. 상대가 만나기에 없으면 상대 캐릭터와 하거나 상대를 부른다 */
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
      <div className="flex flex-col gap-2 px-1 pt-1 pb-1 lying:grid lying:grid-cols-2 lying:[&>div]:col-span-2 lying:[&>h2]:col-span-2">
        <h2 className="px-1 text-[1.05rem] font-bold">무슨 게임을 할까요</h2>
        {!isMateIn && (
          // 게임 목록 아래에 두면 작은 화면에서 부르기 버튼이 가려진다.
          <div className="flex items-center gap-3 px-1 pb-0.5">
            <p className="min-w-0 flex-1 text-[0.85rem] leading-snug break-keep text-muted">지금은 {josa(partnerName, "이", "가")} 만나기에 없어서 {partnerName} 캐릭터와 해요.</p>
            <button
              type="button"
              {...OWN_SOUND}
              aria-label={`${partnerName} 부르기`}
              disabled={isCalling}
              onClick={() => {
                onCall();
                close();
              }}
              className="game-key h-11 shrink-0 rounded-full px-4.5 text-[0.95rem] font-bold [--key:#ffb65c] disabled:opacity-45"
            >
              부르기
            </button>
          </div>
        )}
        {GAMES.map(({ kind, Icon, rule }) => (
          <button
            key={kind}
            type="button"
            {...(!isMateIn && OWN_SOUND)}
            onClick={() => {
              onPick(kind);
              close();
            }}
            className="game-tile flex items-center gap-3 game-corner px-3 py-1.5 text-left transition-transform active:translate-y-0.5"
          >
            <Icon className="size-12 shrink-0" />
            <span className="min-w-0">
              <span className="block text-[1rem] font-bold">{MINIGAME_LABELS[kind]}</span>
              <span className="block text-[0.82rem] leading-snug break-keep text-muted">{rule}</span>
            </span>
          </button>
        ))}
      </div>
    )}
  </BottomSheet>
);

/** 초대 카드가 놓일 자리. camera는 사진을 찍는 동안, room은 우리 방을 꾸미는 동안이고, talk는 장면이 아니라 대화 안이다 */
type TInviteSpot = "scene" | "camera" | "room" | "talk";

const INVITE_SPOTS: Record<TInviteSpot, string> = {
  // 눕힌 화면에서는 버튼 줄 아래가 바로 캐릭터의 얼굴이라 줄의 빈 가운데에 둔다.
  scene: "absolute z-10 inset-x-3 mx-auto max-w-md top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)] lying:max-w-xs lying:top-[max(0.75rem,env(safe-area-inset-top))]",
  talk: "mx-3 mt-1 mb-2 shrink-0",
  room: "absolute z-10 inset-x-3 mx-auto max-w-md top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)]",
  camera: "absolute z-10 inset-x-3 mx-auto max-w-md top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)] lying:left-auto lying:mx-0 lying:w-73 lying:top-[max(0.75rem,env(safe-area-inset-top))]",
};

/** 하자고 하고 기다리는 동안이나 상대가 하자고 했을 때 위쪽에 뜨는 카드. 걷던 중에도 답할 수 있게 조이스틱을 쥔 채로 눌린다 */
export const MinigameInvite = ({ ref, spot, game, partnerName, isPending, onAccept, onQuit }: { ref?: Ref<HTMLDivElement>; spot: TInviteSpot; game: IMinigame; partnerName: string; isPending: boolean; onAccept: () => void; onQuit: () => void }) => {
  const isMine = game.me === 1;
  const accept = usePress(onAccept);
  const quit = usePress(onQuit);
  return (
    <div
      ref={ref}
      role="status"
      className={cx("flex items-center gap-2 game-float game-tile game-lift rounded-3xl py-2 pr-2 pl-4 text-ink motion-safe:animate-[gift-open_200ms_ease-out]", INVITE_SPOTS[spot])}
    >
      <p className="min-w-0 flex-1 text-[0.9rem] leading-snug font-bold break-keep">
        {isMine ? (
          <>
            {labelWithObject(game.kind)} 하자고 했어요
            <span className="block text-[0.78rem] font-normal text-muted">대답을 기다려요</span>
          </>
        ) : (
          `${partnerName}님이 ${labelWithObject(game.kind)} 하재요`
        )}
      </p>
      <button type="button" disabled={isPending} className="h-11 shrink-0 rounded-full px-3 text-[0.85rem] font-bold text-muted active:bg-ink/10" {...quit}>
        {isMine ? "그만두기" : "다음에"}
      </button>
      {!isMine && (
        <button type="button" {...OWN_SOUND} disabled={isPending} className="game-key h-11 shrink-0 rounded-full px-4 text-[0.95rem] font-bold [--key:#ffb65c]" {...accept}>
          좋아요
        </button>
      )}
    </div>
  );
};

/** 접어 둔 판으로 돌아가는 버튼 */
export const MinigameChip = ({ ref, isShooting, game, onOpen }: { ref: Ref<HTMLButtonElement>; isShooting: boolean; game: IMinigame; onOpen: () => void }) => {
  const isMine = isMyTurn(game);
  const turn = isPickGame(game.kind) ? (isMine ? "고를 차례" : "기다리는 중") : isMine ? "내 차례" : "상대 차례";
  return (
    <button
      ref={ref}
      type="button"
      className={cx(
        "game-key absolute z-10 h-11 rounded-full px-4 text-[0.92rem] font-bold",
        // 찍는 동안에는 사진을 가리지 않게 찍는 화면의 제목 자리에 둔다. 눕힌 화면에서는 사진 오른쪽이 비어 있다.
        isShooting
          ? "inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] mx-auto w-fit lying:right-3 lying:left-auto lying:mx-0"
          : "top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)] left-3",
        isMine && "[--key:#ffb65c]",
      )}
      {...usePress(onOpen)}
    >
      {MINIGAME_LABELS[game.kind]} {outcomeOf(game) ? "결과 보기" : turn}
    </button>
  );
};
