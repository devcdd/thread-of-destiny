import { useState } from "react";
import type { IBalanceGame, TBalanceChoice } from "@/features/balance/api";
import { useAnswerBalanceGameMutation } from "@/features/balance/mutations";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { Button, ChevronIcon, Segmented } from "@/shared/ui/ui";
import { ChoiceTile, type IPerson } from "./ChoiceTile";
import { InviteButton } from "./InviteButton";

type TTurn = "mine" | "partner";

/** 한 명만 고른 게임. 내가 고를 것은 고르는 칸으로 보내고, 상대를 기다리는 것은 그 자리에서 답을 고친다 */
export const WaitingList = ({
  waiting,
  me,
  partner,
  onPlay,
}: {
  /** 누가 고를 차례인지로 나눈 게임 */
  waiting: Record<TTurn, IBalanceGame[]>;
  me: IPerson;
  partner: IPerson;
  onPlay: (id: string) => void;
}) => {
  const answerMutation = useAnswerBalanceGameMutation();
  const [chosenTurn, setChosenTurn] = useState<TTurn>();
  const [editingId, setEditingId] = useState<string>();
  const turn = chosenTurn ?? (waiting.mine.length > 0 || waiting.partner.length === 0 ? "mine" : "partner");

  const edit = (id: string | undefined) => {
    answerMutation.reset();
    setEditingId(id);
  };
  const change = (game: IBalanceGame, choice: TBalanceChoice) => {
    if (game.mine === choice) return edit(undefined);
    haptic("medium");
    answerMutation.mutate({ id: game.id, choice }, { onSuccess: () => setEditingId(undefined), onError: () => haptic("error") });
  };

  const first = waiting.mine[0];
  return (
    <>
      <div className="mt-3 flex">
        <Segmented
          isWide
          label="누가 고를 차례인지"
          options={[
            { id: "mine", label: `내 차례 ${waiting.mine.length}` },
            { id: "partner", label: `${partner.name} 차례 ${waiting.partner.length}` },
          ]}
          value={turn}
          onChange={next => {
            edit(undefined);
            setChosenTurn(next);
          }}
        />
      </div>
      {answerMutation.error && (
        <p role="alert" className="mt-3 px-1 text-[0.85rem] text-thread">
          {answerMutation.error.message}
        </p>
      )}
      {turn === "mine" ? (
        first ? (
          <>
            <div className="mt-3 flex items-center gap-3 px-1">
              <p className="min-w-0 flex-1 text-[0.85rem] break-keep text-muted">{josa(partner.name, "이", "가")} 먼저 골랐어요. 나도 고르면 바로 답이 열려요.</p>
              <Button variant="primary" onClick={() => onPlay(first.id)}>
                이어서 고르기
              </Button>
            </div>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {waiting.mine.map(game => (
                <li key={game.id}>
                  <button
                    type="button"
                    onClick={() => onPlay(game.id)}
                    className="flex h-full w-full items-center gap-2 rounded-2xl border border-line bg-card py-3 pr-2.5 pl-4 text-left hover:border-ink/30"
                  >
                    <span className="flex min-w-0 flex-1 flex-col gap-1 leading-snug break-keep">
                      <span>{game.a}</span>
                      <span>{game.b}</span>
                    </span>
                    <span className="shrink-0 text-muted">
                      <ChevronIcon direction="right" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="py-14 text-center break-keep text-muted">내가 고를 차례인 게임이 없어요</p>
        )
      ) : waiting.partner.length > 0 ? (
        <>
          <div className="mt-3 flex items-center gap-3 px-1">
            <p className="min-w-0 flex-1 text-[0.85rem] break-keep text-muted">{josa(partner.name, "이", "가")} 고르면 결과로 옮겨 가요. 그 전에는 답을 바꿀 수 있어요.</p>
            <InviteButton partnerName={partner.name} />
          </div>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {waiting.partner.map(game => {
              const isEditing = game.id === editingId;
              const tile = (choice: TBalanceChoice) => (
                <ChoiceTile
                  isCompact
                  game={game}
                  choice={choice}
                  me={me}
                  partner={partner}
                  isDisabled={answerMutation.isPending}
                  onPick={isEditing ? next => change(game, next) : undefined}
                />
              );
              return (
                <li key={game.id} className="rounded-2xl border border-line bg-card p-1">
                  <div className="grid grid-cols-2 gap-1">
                    {tile("a")}
                    {tile("b")}
                  </div>
                  <div className="flex items-center justify-end gap-2 pl-2">
                    {isEditing && <span className="min-w-0 flex-1 text-[0.8rem] text-muted">바꿀 답을 눌러 주세요</span>}
                    <Button size="sm" variant="ghost" disabled={isEditing && answerMutation.isPending} onClick={() => edit(isEditing ? undefined : game.id)}>
                      {isEditing ? "취소" : "수정하기"}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <p className="py-14 text-center break-keep text-muted">{partner.name}의 답을 기다리는 게임이 없어요</p>
      )}
    </>
  );
};
