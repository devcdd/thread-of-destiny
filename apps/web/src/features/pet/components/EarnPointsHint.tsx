import { navigate } from "@/app/router";
import { Button } from "@/shared/ui/ui";

/** 실타래가 모자라 꺼진 버튼 아래에 붙이는 모으는 법. 받을 레벨 보상(hasReward)이 있으면 그것부터 권한다 */
export const EarnPointsHint = ({ hasReward, onOpenLevel }: { hasReward: boolean; onOpenLevel: () => void }) => (
  <div className="mt-4 text-center">
    <p className="text-[0.8rem] break-keep text-muted">실타래는 이렇게 모아요</p>
    <div className="mt-2 flex flex-wrap gap-2">
      {hasReward && (
        <Button onClick={onOpenLevel} className="flex-auto">
          레벨 보상 받기
        </Button>
      )}
      <Button onClick={() => navigate("/?side=mine&write=1")} className="flex-auto">
        끄적끄적 남기기
      </Button>
    </div>
  </div>
);
