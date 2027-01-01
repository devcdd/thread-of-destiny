import { useState } from "react";
import { PointsShortage } from "@/features/gifts/components/PointsShortage";
import { focusNextOnEnter } from "@/shared/lib/keyboard";
import { Button, cx, Modal } from "@/shared/ui/ui";
import { PriceRow } from "./shop/PriceRow";
import { formatNumber } from "./shop/YarnCount";

// 서버 petNameMaxRunes와 같다.
const NAME_MAX = 4;

/** 상대 캐릭터의 이름을 짓거나 바꾼다. price가 0이면 처음 한 번이라 실타래가 들지 않는다. onSubmit은 바꿨으면 true */
export const RenameModal = ({
  current,
  partnerName,
  price,
  points,
  isBusy,
  onSubmit,
  onOpenLevel,
  onClose,
}: {
  current?: string | null;
  partnerName: string;
  price: number;
  points: number;
  isBusy: boolean;
  onSubmit: (name: string) => Promise<boolean>;
  onOpenLevel: () => void;
  onClose: () => void;
}) => {
  const [name, setName] = useState(current ?? "");
  const trimmed = name.trim();
  const isFree = price === 0;
  const lacks = price - points;
  const canSubmit = !isBusy && trimmed !== "" && trimmed !== current && lacks <= 0;
  return (
    <Modal
      label="이름 변경권"
      title={current ? "이름을 바꿀까요?" : `${partnerName}님 캐릭터의 이름을 지어 주세요`}
      dismissible={!isBusy}
      isDirty={trimmed !== (current ?? "")}
      onClose={onClose}
    >
      <form
        onSubmit={event => {
          event.preventDefault();
          if (canSubmit) void onSubmit(trimmed).then(done => done && onClose());
        }}
      >
        <input
          enterKeyHint="next"
          onKeyDown={focusNextOnEnter}
          aria-label="캐릭터 이름"
          value={name}
          maxLength={NAME_MAX}
          autoFocus
          placeholder={partnerName}
          onChange={event => setName(event.target.value)}
          className="game-track h-12 w-full rounded-full px-4 [--track:var(--color-paper)] outline-none placeholder:text-ink/65 focus-visible:ring-2 focus-visible:ring-[#f5a55a]"
        />
        <p className="mt-1.5 px-0.5 text-[0.8rem] text-muted break-keep">
          {NAME_MAX}자까지 지을 수 있어요. {partnerName}님 화면에도 이 이름이 보여요.
        </p>
        <div className={cx("mt-3 rounded-2xl bg-paper px-4 py-3 text-[0.9rem] tabular-nums", isFree && "font-bold")}>
          {isFree ? (
            "처음 한 번은 무료예요"
          ) : (
            <dl className="space-y-1">
              <PriceRow label="이름 변경권" value={price} isBold />
              <PriceRow label="지금 실타래" value={points} />
              <PriceRow label="사고 남는 실타래" value={points - price} />
            </dl>
          )}
        </div>
        <Button type="submit" variant="primary" size="lg" disabled={!canSubmit} className="mt-4 w-full">
          {lacks > 0 ? `실타래가 ${formatNumber(lacks)}개 모자라요` : isBusy ? "바꾸는 중" : current ? "이름 바꾸기" : "이름 짓기"}
        </Button>
        {lacks > 0 && <PointsShortage onLeave={onClose} onOpenLevel={onOpenLevel} />}
      </form>
    </Modal>
  );
};
