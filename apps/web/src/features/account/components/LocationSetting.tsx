import { useState } from "react";
import { type IPlace } from "@/shared/api/types";
import { formatDistance } from "@/shared/lib/distance";
import { haptic } from "@/shared/lib/haptics";
import { useClearMyLocationMutation, useSetMyLocationMutation } from "@/features/account/mutations";
import { PlacePreview } from "@/features/map/components/PlacePreview";
import { PlaceSearch } from "@/features/map/components/PlaceSearch";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { useToast } from "@/shared/ui/Toast";
import { Button, cx } from "@/shared/ui/ui";
import { errorText } from "@/shared/lib/errorText";

// 두 줄의 장소 이름이 같은 자리에서 시작하게 이름 칸의 폭을 맞춘다.
const WHO = "w-14 shrink-0 truncate text-[0.85rem] text-muted";

/** 설정의 내 위치 칸. 주소나 장소를 찾아 고르면 지도로 미리 보여 주고 확인하면 저장하며, 상대가 등록한 위치와 두 사람 사이 거리를 같이 보여 준다 */
export const LocationSetting = ({
  label,
  partnerLabel,
  distanceKm,
  partnerName,
}: {
  label: string | undefined;
  partnerLabel: string | undefined;
  distanceKm: number | null | undefined;
  partnerName: string | undefined;
}) => {
  // 목록에서 눌러 미리 보는 곳. 등록을 눌러야 저장한다.
  const [picked, setPicked] = useState<IPlace>();
  // 저장하면 검색창을 비우려고 새로 그린다.
  const [searchKey, setSearchKey] = useState(0);
  const [error, setError] = useState<string>();
  const setLocation = useSetMyLocationMutation();
  const clearLocation = useClearMyLocationMutation();
  const isBusy = setLocation.isPending || clearLocation.isPending;

  const fail = (reason: unknown) => {
    haptic("error");
    setError(errorText(reason));
  };
  const save = (place: IPlace) => {
    setError(undefined);
    setLocation.mutate(place, {
      onSuccess: () => {
        haptic("success");
        setSearchKey(key => key + 1);
        setPicked(undefined);
      },
      onError: fail,
    });
  };
  const toast = useToast();
  // 위치를 지우면 지도에서 가는 중인 찾아가기도 끝나서, 되돌리기로는 다 돌려놓을 수 없다.
  const [isClearing, setIsClearing] = useState(false);

  return (
    <>
      <p className="text-[0.8rem] break-keep text-muted">
        운명의 실 길이(직선거리)를 재는 데 쓰여요. 주로 있는 곳을 등록해 주세요! 등록한 곳은 상대에게도 보여요.
      </p>
      {label && (
        <div className="mt-3 flex items-center gap-2">
          {partnerName && <span className={WHO}>나</span>}
          <p className="min-w-0 flex-1 truncate font-bold">{label}</p>
          <Button variant="ghost" size="sm" disabled={isBusy} onClick={() => setIsClearing(true)}>
            지우기
          </Button>
        </div>
      )}
      {partnerName && partnerLabel && (
        <div className={cx("flex items-center gap-2", label ? "mt-1" : "mt-3")}>
          <span className={WHO}>{partnerName}</span>
          <p className="min-w-0 flex-1 truncate font-bold">{partnerLabel}</p>
        </div>
      )}
      {partnerName && (
        <p className="mt-2.5 text-[0.85rem] text-muted">
          {distanceKm != null ? (
            <>
              운명의 실 <span className="font-bold text-thread">{formatDistance(distanceKm)}</span>
            </>
          ) : label ? (
            `${partnerName}님도 위치를 등록하면 거리가 보여요`
          ) : null}
        </p>
      )}
      {/* 미리 보는 동안에도 결과를 남겨 두어서, 다시 고르기를 누르면 찾던 목록이 그대로 보인다. */}
      <div hidden={picked !== undefined} className="mt-3">
        <PlaceSearch key={searchKey} placeholder={label ? "다른 곳으로 바꾸기" : undefined} disabled={isBusy} onPick={setPicked} />
      </div>
      {picked && (
        <div className="mt-2 rounded-xl border border-line p-3">
          <p className="font-bold break-keep">{picked.label}</p>
          {picked.address && picked.address !== picked.label && <p className="text-[0.85rem] break-keep text-muted">{picked.address}</p>}
          <PlacePreview at={picked} label={picked.label} className="mt-2.5" />
          <p className="mt-1.5 text-[0.8rem] break-keep text-muted">빨간 표시가 있는 곳이 맞는지 확인해 주세요. 지도를 끌어서 주변을 볼 수 있어요.</p>
          <div className="mt-3 flex justify-end gap-2">
            <Button disabled={isBusy} onClick={() => setPicked(undefined)}>
              다시 고르기
            </Button>
            <Button variant="primary" disabled={isBusy} onClick={() => save(picked)}>
              이 위치로 등록
            </Button>
          </div>
        </div>
      )}
      {error && <p className="mt-2 text-[0.85rem] text-thread">{error}</p>}
      {isClearing && (
        <ConfirmDialog
          title="내 위치를 지울까요?"
          description={partnerName ? "두 사람 사이 거리가 보이지 않고, 가는 중인 찾아가기도 끝나요. 위치는 언제든 다시 등록할 수 있어요." : "위치는 언제든 다시 등록할 수 있어요."}
          confirmLabel="지우기"
          workingLabel="지우는 중"
          onConfirm={() => clearLocation.mutateAsync().then(() => toast("내 위치를 지웠어요"))}
          onClose={() => setIsClearing(false)}
        />
      )}
    </>
  );
};
