import { useState } from "react";
import { type IPlace } from "@/shared/api/types";
import { formatDistance } from "@/shared/lib/distance";
import { haptic } from "@/shared/lib/haptics";
import { useChangeMyLocationMutation } from "@/features/account/mutations";
import { PlacePreview } from "@/features/map/components/PlacePreview";
import { PlaceSearch } from "@/features/map/components/PlaceSearch";
import { ApiError } from "@/shared/api/client";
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
  // 가는 중인 찾아가기가 끝난다고 서버가 막은 변경. place가 없으면 지우려던 것이고, notice는 무엇이 끝나는지다.
  const [asking, setAsking] = useState<{ place?: IPlace; notice: string }>();
  const { mutate, mutateAsync, isPending: isBusy } = useChangeMyLocationMutation();
  const toast = useToast();
  const [isClearing, setIsClearing] = useState(false);

  const settle = (place?: IPlace) => {
    if (!place) {
      toast("내 위치를 지웠어요");
      return;
    }
    haptic("success");
    setSearchKey(key => key + 1);
    setPicked(undefined);
  };
  /** 가는 중인 찾아가기가 끝난다고 서버가 막은 것이면 무엇이 끝나는지 묻는 창을 띄우고 true를 돌려준다 */
  const asksAboutTrips = (reason: unknown, place?: IPlace) => {
    if (!(reason instanceof ApiError && reason.status === 409)) return false;
    haptic("warning");
    setIsClearing(false);
    setAsking({ place, notice: reason.message });
    return true;
  };
  const change = (place: IPlace) => {
    setError(undefined);
    mutate(
      { place },
      {
        onSuccess: () => settle(place),
        onError: reason => {
          if (asksAboutTrips(reason, place)) return;
          haptic("error");
          setError(errorText(reason));
        },
      },
    );
  };
  const clear = () =>
    mutateAsync({}).then(
      () => settle(),
      (reason: unknown) => {
        if (!asksAboutTrips(reason)) throw reason;
      },
    );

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
          <PlacePreview at={picked} label={picked.label} className="mt-2.5 h-44" />
          <p className="mt-1.5 text-[0.8rem] break-keep text-muted">빨간 표시가 있는 곳이 맞는지 확인해 주세요. 지도를 끌어서 주변을 볼 수 있어요.</p>
          <div className="mt-3 flex justify-end gap-2">
            <Button disabled={isBusy} onClick={() => setPicked(undefined)}>
              다시 고르기
            </Button>
            <Button variant="primary" disabled={isBusy} onClick={() => change(picked)}>
              이 위치로 등록
            </Button>
          </div>
        </div>
      )}
      {error && <p className="mt-2 text-[0.85rem] text-thread">{error}</p>}
      {isClearing && (
        <ConfirmDialog
          title="내 위치를 지울까요?"
          description={partnerName ? "두 사람 사이 거리가 보이지 않아요. 위치는 언제든 다시 등록할 수 있어요." : "위치는 언제든 다시 등록할 수 있어요."}
          confirmLabel="지우기"
          workingLabel="지우는 중"
          onConfirm={clear}
          onClose={() => setIsClearing(false)}
        />
      )}
      {asking && (
        <ConfirmDialog
          title="가던 찾아가기가 끝나요"
          description={asking.notice}
          confirmLabel={asking.place ? "바꾸기" : "지우기"}
          workingLabel={asking.place ? "바꾸는 중" : "지우는 중"}
          cancelLabel="그대로 두기"
          onConfirm={async () => {
            await mutateAsync({ place: asking.place, endsTrips: true });
            settle(asking.place);
          }}
          onClose={() => setAsking(undefined)}
        />
      )}
    </>
  );
};
