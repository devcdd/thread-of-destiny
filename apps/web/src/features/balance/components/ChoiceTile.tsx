import type { IBalanceGame, TBalanceChoice } from "@/features/balance/api";
import { ANSWERED_BORDER_WIDTH, onColorOf, strokeOf, tintOf } from "@/shared/lib/colors";
import { cx } from "@/shared/ui/ui";

export interface IPerson {
  name: string;
  color: string;
}

/** 선택지 하나와 그것을 고른 사람. 둘이 같은 것을 골랐으면 한 사람 색 대신 실 색을 두른다. onPick을 주면 누를 수 있다 */
export const ChoiceTile = ({
  game,
  choice,
  me,
  partner,
  isCompact = false,
  isDisabled = false,
  onPick,
}: {
  game: IBalanceGame;
  choice: TBalanceChoice;
  me: IPerson;
  partner: IPerson;
  /** 목록에서 둘을 나란히 놓을 때의 작은 크기 */
  isCompact?: boolean;
  isDisabled?: boolean;
  onPick?: (choice: TBalanceChoice) => void;
}) => {
  const pickers = [...(game.mine === choice ? [me] : []), ...(game.partner === choice ? [partner] : [])];
  const color = pickers.length > 1 ? "var(--color-thread)" : pickers[0]?.color;
  const className = cx(
    "flex min-w-0 flex-col items-center justify-center border text-center transition-colors",
    isCompact ? "min-h-14 gap-1 rounded-xl px-2 py-1.5" : "min-h-24 gap-2 rounded-2xl px-4 py-3",
    // 목록에서는 고른 쪽만 눈에 띄게 고르지 않은 쪽의 테두리를 지운다. 누를 수 있을 때는 버튼으로 보이게 둔다.
    isCompact && !onPick ? "border-transparent" : "border-line",
    onPick && "enabled:hover:border-ink/40",
  );
  const style = color ? { borderWidth: ANSWERED_BORDER_WIDTH, borderColor: strokeOf(color), backgroundColor: tintOf(color) } : undefined;
  const content = (
    <>
      <span className={cx("leading-snug break-keep", isCompact ? "text-[0.95rem]" : "text-[1.1rem] font-bold", isCompact && !color && !onPick && "text-muted")}>
        {game[choice]}
      </span>
      {pickers.length > 0 && (
        <span className="flex max-w-full flex-wrap justify-center gap-1">
          {pickers.map((person, index) => (
            <span
              key={index}
              className={cx("max-w-24 truncate rounded-full", isCompact ? "px-1.5 text-[0.75rem]" : "px-2 py-0.5 text-[0.8rem]")}
              style={{ background: person.color, color: onColorOf(person.color) }}
            >
              {person.name}
            </span>
          ))}
        </span>
      )}
    </>
  );
  if (!onPick) {
    return (
      <div className={className} style={style}>
        {content}
      </div>
    );
  }
  return (
    <button type="button" aria-pressed={game.mine === choice} disabled={isDisabled} onClick={() => onPick(choice)} className={className} style={style}>
      {content}
    </button>
  );
};
