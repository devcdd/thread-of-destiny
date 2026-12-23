import { useState } from "react";
import type { IAsideText, TAsideKind } from "@/features/diary/entryDrafts";
import { formatWrittenAt } from "@/shared/lib/dates";
import { copyText } from "@/shared/lib/nativeApp";
import { useToast } from "@/shared/ui/Toast";
import { Button, Modal } from "@/shared/ui/ui";
import { DraftNotice } from "./DraftNotice";
import { RichText } from "./RichText";

const LABELS: Record<TAsideKind, string> = { device: "이 기기에서 쓰던 글", draft: "임시저장했던 글", entry: "남겼던 글" };

const AsideDialog = ({
  asides,
  swapLabel,
  onSwap,
  onDrop,
  onClose,
}: {
  asides: IAsideText[];
  swapLabel: string;
  onSwap?: (aside: IAsideText) => void;
  onDrop: (aside: IAsideText) => void;
  onClose: () => void;
}) => {
  const toast = useToast();
  const copy = (aside: IAsideText) =>
    copyText(aside.text.body).then(
      () => toast("글을 복사했어요"),
      () => toast("복사하지 못했어요. 글을 길게 눌러 골라 주세요", "error"),
    );
  return (
    <Modal label="따로 둔 글" title="따로 둔 글" onClose={onClose}>
      <p className="text-[0.85rem] break-keep text-muted">다른 기기에서 쓴 글과 겹쳐서 버리지 않고 이 기기에 따로 두었어요. 일주일이 지나면 지워져요.</p>
      {asides.map(aside => (
        <section key={`${aside.kind}-${aside.at}`} className="mt-4">
          <h3 className="text-[0.8rem] text-muted">
            {LABELS[aside.kind]}, {formatWrittenAt(new Date(aside.at).toISOString())}
          </h3>
          <RichText
            {...aside.text}
            className="mt-1.5 rounded-2xl bg-paper/60 px-3 py-2.5 leading-relaxed break-keep wrap-break-word whitespace-pre-wrap select-text"
          />
          <div className="mt-2 flex flex-wrap justify-end gap-x-1 gap-y-2.5">
            <Button variant="ghost" onClick={() => onDrop(aside)}>
              지우기
            </Button>
            <Button onClick={() => void copy(aside)}>복사하기</Button>
            {onSwap && (
              <Button variant="primary" onClick={() => onSwap(aside)}>
                {swapLabel}
              </Button>
            )}
          </div>
        </section>
      ))}
    </Modal>
  );
};

/** 다른 기기의 글과 겹쳐서 따로 둔 글이 있다고 알리고, 누르면 그 글을 보여 준다. onSwap을 주면 지금 글과 바꿀 수 있다 */
export const AsideNotice = ({
  asides,
  swapLabel = "지금 글과 바꾸기",
  onSwap,
  onDrop,
  className,
}: {
  asides: IAsideText[];
  swapLabel?: string;
  onSwap?: (aside: IAsideText) => void;
  onDrop: (aside: IAsideText) => void;
  className?: string;
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [first] = asides;
  if (!first) return null;
  return (
    <>
      <DraftNotice action="보기" onAction={() => setIsOpen(true)} className={className}>
        {asides.length > 1 ? `따로 둔 글이 ${asides.length}개 있어요` : `${LABELS[first.kind]}이 따로 있어요`}
      </DraftNotice>
      {isOpen && (
        <AsideDialog
          asides={asides}
          swapLabel={swapLabel}
          onSwap={
            onSwap &&
            (aside => {
              setIsOpen(false);
              onSwap(aside);
            })
          }
          onDrop={aside => {
            if (asides.length === 1) setIsOpen(false);
            onDrop(aside);
          }}
          onClose={() => setIsOpen(false)}
        />
      )}
    </>
  );
};
