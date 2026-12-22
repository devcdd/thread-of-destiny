import { useState } from "react";
import type { IFlagColors, TFlagColorRule } from "@/features/map/api";
import { defaultFlagColors, flagColorsOf } from "@/features/map/flagColors";
import { useSetFlagRuleColorMutation } from "@/features/map/mutations";
import { errorText } from "@/shared/lib/errorText";
import { haptic } from "@/shared/lib/haptics";
import { ChevronIcon, cx, Modal } from "@/shared/ui/ui";
import { FlagSwatches } from "./FlagSwatches";
import { FlagIcon } from "./TravelIcons";

/** 지도 검색창 오른쪽 버튼으로 여는 깃발 색 창. 색을 따로 고르지 않은 깃발을 어떤 색으로 칠할지 규칙마다 정한다 */
export const FlagColorSettings = ({
  saved,
  people,
  myName,
  partnerName,
  onClose,
}: {
  saved: IFlagColors | undefined;
  people: { mine: string; partner: string };
  myName: string;
  /** 연결된 상대가 없으면 상대 깃발 줄을 뺀다 */
  partnerName?: string;
  onClose: () => void;
}) => {
  const [opened, setOpened] = useState<TFlagColorRule>();
  const { mutate, isPending, error } = useSetFlagRuleColorMutation();
  const defaults = defaultFlagColors(people);
  const shown = flagColorsOf(saved, people);
  const rows: { rule: TFlagColorRule; label: string; hint?: string }[] = [
    { rule: "mine", label: `${myName}님이 꽂은 깃발` },
    ...(partnerName ? [{ rule: "partner" as const, label: `${partnerName}님이 꽂은 깃발` }] : []),
    { rule: "visited", label: "다녀온 곳", hint: "갔던 곳으로 표시했거나, 같이 먹은 음식이나 이룬 버킷리스트가 있는 곳" },
    { rule: "revisited", label: "여러 번 방문한 곳", hint: "다녀온 곳 가운데 같이 먹은 날과 지난 함께하는 일정이 두 번 이상인 곳" },
  ];
  return (
    <Modal label="깃발 색" title="깃발 색" onClose={onClose}>
      <p className="text-[0.85rem] leading-snug break-keep text-muted">두 사람 지도에 같이 바뀌어요. 깃발마다 따로 고른 색은 그대로 남아요. 먹도감, 일정, 버킷리스트 가운데 하나만 있는 곳은 깃발 대신 그 그림으로 보여요.</p>
      <ul className="mt-3 overflow-hidden rounded-xl border border-line">
        {rows.map(({ rule, label, hint }) => {
          const isOpen = opened === rule;
          return (
            <li key={rule} className="border-t border-line first:border-t-0">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpened(isOpen ? undefined : rule)}
                className="flex min-h-14 w-full items-center gap-2.5 px-2.5 py-2 text-left active:bg-paper"
              >
                {/* 아이콘 선이 검정이라 어두운 테마에서도 보이게 밝은 바탕을 깐다. */}
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#fff6ec]">
                  <FlagIcon color={shown[rule]} className="size-7" />
                </span>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block font-bold break-keep">{label}</span>
                  {hint && <span className="mt-0.5 block text-[0.75rem] break-keep text-muted">{hint}</span>}
                </span>
                <span className={cx("shrink-0 text-muted transition-transform", isOpen && "rotate-90")}>
                  <ChevronIcon direction="right" />
                </span>
              </button>
              {isOpen && (
                <FlagSwatches
                  label={`${label} 색`}
                  value={saved?.[rule] ?? ""}
                  auto={{ hex: defaults[rule], label: "기본" }}
                  disabled={isPending}
                  onPick={color => mutate({ rule, color }, { onSuccess: () => haptic("light"), onError: () => haptic("error") })}
                  className="px-2 pb-2"
                />
              )}
            </li>
          );
        })}
      </ul>
      {error && <p className="mt-2 text-[0.85rem] text-thread">{errorText(error)}</p>}
    </Modal>
  );
};
