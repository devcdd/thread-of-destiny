import { useEffect, useState, useSyncExternalStore } from "react";
import { useClaimAttendanceMutation } from "@/features/gifts/mutations";
import { useAttendance, useGifts, useUnseenGifts } from "@/features/gifts/queries";
import { koreanToday } from "@/shared/lib/dates";
import { useQueuedToast } from "@/shared/ui/Toast";
import { isOverlayOpen, useIsOverlayOpen, YarnIcon } from "@/shared/ui/ui";
import { WalletDialog } from "./WalletDialog";

const CHECK_MS = 60_000;

const subscribeVisibility = (onChange: () => void) => {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
};

/**
 * 화면을 보고 있으면 오늘 출석 보상을 저절로 받고 토스트로 알린다. 켜 둔 채 자정이 지나면 새 날의 보상도 받는다.
 * 여러 기기나 탭에서 같이 열어도 서버가 하루 한 번만 주고, 받은 화면에서만 토스트를 띄운다. 토스트를 누르면 실타래 창에서 어디에 쓰는지 보여 준다.
 * isHeld인 동안에는 보상만 받아 두고 토스트는 풀린 뒤에 띄운다
 */
export const AttendanceWatcher = ({ isHeld }: { isHeld: boolean }) => {
  const { data, dataUpdatedAt, refetch } = useAttendance();
  const { mutate: claim, isPending } = useClaimAttendanceMutation();
  const toast = useQueuedToast();
  const isCovered = useIsOverlayOpen();
  const isCheckingGifts = useUnseenGifts(true).isPending;
  const isVisible = useSyncExternalStore(subscribeVisibility, () => document.visibilityState === "visible");
  const [received, setReceived] = useState<number>();
  const gifts = useGifts().data;
  const [isWalletOpen, setIsWalletOpen] = useState(false);
  const isUnclaimed = data !== undefined && !data.claimedToday;
  const today = data?.week.find(day => day.isToday)?.day;

  // 실패해도 곧바로 되풀이하지 않고 출석을 다시 받아 왔을 때 한 번씩만 해 본다.
  useEffect(() => {
    if (isVisible && isUnclaimed && !isPending) claim(undefined, { onSuccess: result => setReceived(result.claimed) });
  }, [isVisible, isUnclaimed, dataUpdatedAt]);

  useEffect(() => {
    if (!isVisible) return;
    const timer = setInterval(() => {
      if (!today || isUnclaimed || koreanToday() > today) void refetch();
    }, CHECK_MS);
    return () => clearInterval(timer);
  }, [isVisible, isUnclaimed, today, refetch]);

  // 열어 볼 선물이 있으면 받은 선물 창이 먼저 뜬다. 창이 화면을 덮은 동안에는 기다렸다가 닫은 뒤에 알린다.
  // 선물 창이 막 열린 순간에는 isCovered가 아직 예전 값이라 isOverlayOpen으로 바로 본다.
  useEffect(() => {
    if (received === undefined || isHeld || isCheckingGifts || isOverlayOpen()) return;
    setReceived(undefined);
    toast(`출석해서 실타래 ${received}개를 받았어요`, "success", <YarnIcon className="size-5" />, () => setIsWalletOpen(true));
  }, [received, isHeld, isCheckingGifts, isCovered, toast]);

  return isWalletOpen && gifts ? <WalletDialog gifts={gifts} onClose={() => setIsWalletOpen(false)} /> : null;
};
