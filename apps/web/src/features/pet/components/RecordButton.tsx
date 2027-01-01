import { ChartIcon, DoodleButton } from "./PetIcons";

/** 방 위에 띄우는 기록 버튼. 받을 수 있는 배지가 있으면 그 수를 단다 */
export const RecordButton = ({ badgesReady, onOpen }: { badgesReady: number; onOpen: () => void }) => (
  <DoodleButton label={badgesReady > 0 ? `기록, 받을 배지가 ${badgesReady}개 있어요` : "기록"} onClick={onOpen}>
    <ChartIcon className="size-8" />
    {badgesReady > 0 && (
      <span aria-hidden className="absolute -top-1.5 -right-2 min-w-4.5 rounded-full bg-thread px-1 text-center font-sans text-[11px] leading-[18px] font-semibold text-paper">
        {badgesReady}
      </span>
    )}
  </DoodleButton>
);
