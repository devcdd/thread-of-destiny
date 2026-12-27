import type { ReactNode } from "react";
import type { ILayoutChoice } from "@/features/booth/layouts";
import { YarnCount } from "@/features/pet/components/shop/YarnCount";
import { Button } from "@/shared/ui/ui";
import { BottomPanel, ICONS, NextButton } from "./parts";

/**
 * 6단계. 저장본을 그대로 보여 주고, 같은 사진으로 다른 배열을 하나 더 만들거나 끄적끄적에 올리고 저장한다.
 * 미리보기 대신 저장본을 보여 줘서 보이는 그대로 저장된다. 하나 더 만드는 것은 새 네컷이라 price만큼 실타래가 든다
 */
export const DoneStep = ({
  imageUrl,
  error,
  others,
  price,
  thumbOf,
  isPosting,
  isSaving,
  onRetry,
  onAgain,
  onPost,
  onSave,
}: {
  imageUrl?: string;
  error?: string;
  others: ILayoutChoice[];
  price: number;
  thumbOf: (choice: ILayoutChoice) => ReactNode;
  isPosting: boolean;
  isSaving: boolean;
  onRetry: () => void;
  onAgain: (choice: ILayoutChoice) => void;
  onPost: () => void;
  onSave: () => void;
}) => (
  <>
    <div className="flex min-h-0 flex-1 items-center justify-center px-6 py-3">
      {imageUrl ? (
        <img src={imageUrl} alt="완성한 네컷" className="max-h-full max-w-full object-contain shadow-[0_8px_28px_rgba(45,43,40,0.18)]" />
      ) : error ? (
        <div className="flex flex-col items-center gap-3 text-center">
          <p className="text-[0.95rem] text-muted">{error}</p>
          <Button onClick={onRetry}>다시 시도</Button>
        </div>
      ) : (
        <p role="status" className="animate-pulse text-[0.95rem] text-muted">
          네컷을 인화하는 중이에요
        </p>
      )}
    </div>
    <BottomPanel>
      {others.length > 0 && (
        <>
          <h2 className="mb-2 flex items-center gap-2 text-[1rem] font-bold">
            같은 사진으로 하나 더
            <YarnCount value={price} className="text-[0.85rem] font-normal text-muted" />
          </h2>
          <div className="flex items-end gap-4 pb-3">
            {others.map(choice => (
              <button key={choice.id} type="button" aria-label={`${choice.count}컷 ${choice.name}로 하나 더 만들기`} onClick={() => onAgain(choice)} className="min-w-11">
                {thumbOf(choice)}
              </button>
            ))}
          </div>
        </>
      )}
      {/* flex-1은 글자가 긴 쪽이 더 넓어져서, 칸을 반씩 나누는 grid로 두 버튼 폭을 맞춘다 */}
      <div className="grid grid-cols-2 gap-2">
        <NextButton isLine disabled={!imageUrl || isPosting} onClick={onPost}>
          {isPosting ? "올리는 중" : "끄적끄적에 올리기"}
        </NextButton>
        <NextButton disabled={!imageUrl || isSaving} onClick={onSave}>
          <span className="[&_svg]:size-5">{ICONS.save}</span>
          {isSaving ? "저장하는 중" : "저장하기"}
        </NextButton>
      </div>
    </BottomPanel>
  </>
);
