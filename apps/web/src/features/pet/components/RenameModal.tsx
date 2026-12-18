import { useState } from "react";
import { Button, cx, Modal, YarnIcon } from "@/shared/ui/ui";
import { EarnPointsHint } from "./EarnPointsHint";

// 서버 petNameMaxRunes와 같다.
const NAME_MAX = 4;

const formatNumber = (n: number) => n.toLocaleString("ko-KR");

/** 상대 캐릭터의 이름을 짓거나 바꾼다. price가 0이면 처음 한 번이라 실타래가 들지 않는다. onSubmit은 바꿨으면 true */
export const RenameModal = ({
  current,
  partnerName,
  price,
  points,
  isBusy,
  onSubmit,
  onClose,
}: {
  current?: string | null;
  partnerName: string;
  price: number;
  points: number;
  isBusy: boolean;
  onSubmit: (name: string) => Promise<boolean>;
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
          enterKeyHint="done"
          aria-label="캐릭터 이름"
          value={name}
          maxLength={NAME_MAX}
          autoFocus
          placeholder={partnerName}
          onChange={event => setName(event.target.value)}
          className="h-12 w-full rounded-xl border border-line bg-paper px-4 outline-none focus:border-ink/40"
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
        {lacks > 0 && <EarnPointsHint />}
      </form>
    </Modal>
  );
};

const PriceRow = ({ label, value, isBold = false }: { label: string; value: number; isBold?: boolean }) => (
  <div className={cx("flex items-center justify-between", isBold ? "font-bold" : value < 0 ? "text-thread" : "text-muted")}>
    <dt>{label}</dt>
    <dd className="flex items-center gap-0.5">
      <YarnIcon className="size-4" />
      {formatNumber(value)}
    </dd>
  </div>
);
