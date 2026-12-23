import { navigate } from "@/app/router";
import { Button } from "@/shared/ui/ui";

/** 실타래가 모자라 꺼진 버튼 아래에 붙이는 모으는 법. onOpenLevel을 주면 바로 갈 수 있는 버튼을 달고, 안 주면 글만 쓴다 */
export const EarnPointsHint = ({
  hasReward = false,
  onOpenLevel,
}: {
  /** 아직 안 받은 레벨 보상이 있다 */
  hasReward?: boolean;
  onOpenLevel?: () => void;
}) =>
  onOpenLevel ? (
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
  ) : (
    // 선물 상점의 모자랄 때 문구와 맞춘다.
    <p className="mt-2 text-center text-[0.8rem] break-keep text-muted">끄적끄적을 남기거나 애정 레벨 보상을 받으면 실타래가 쌓여요</p>
  );
