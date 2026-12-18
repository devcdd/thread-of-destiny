import { useState } from "react";
import { haptic } from "@/shared/lib/haptics";
import { useHasLeaveGuard } from "@/app/router";
import { useClaimAttendanceMutation } from "@/features/gifts/mutations";
import { useAttendance, useUnseenGifts } from "@/features/gifts/queries";
import { ClaimedIcon } from "@/features/pet/components/PetIcons";
import { Button, cx, HeartIcon, Modal, useIsOverlayOpen, YarnIcon } from "@/shared/ui/ui";

/**
 * 오늘 출석 보상을 받지 않았으면 앱을 열 때 팝업을 띄운다. 받기 전에는 닫을 수 없고, 받으면 오늘은 다시 뜨지 않는다.
 * 받기가 실패하면 닫거나 나중에 받기로 미룰 수 있고, 미루면 이번 실행 동안 다시 띄우지 않는다.
 * 열어 볼 선물 팝업(GiftWatcher)과 겹치지 않게 그것을 다 열어 본 뒤에 띄우고, 다른 팝업이나 쓰던 화면이 있으면 그것이 끝날 때까지 기다린다
 */
export const AttendanceWatcher = () => {
  const { data } = useAttendance();
  const { data: unseen } = useUnseenGifts(true);
  const claimAttendance = useClaimAttendanceMutation();
  const isOverlayOpen = useIsOverlayOpen();
  const hasLeaveGuard = useHasLeaveGuard();
  const [isShown, setIsShown] = useState(false);
  const [isPostponed, setIsPostponed] = useState(false);
  // 받은 뒤에도 고마워요를 누를 때까지 팝업을 남겨 받은 실타래를 보여 준다. 고마워요를 누르면 reset으로 비운다.
  const received = claimAttendance.data?.claimed;
  const close = () => {
    claimAttendance.reset();
    setIsShown(false);
  };
  const postpone = () => {
    setIsPostponed(true);
    close();
  };

  const hasUnopened = !unseen || unseen.gifts.length + (unseen.grants?.length ?? 0) + (unseen.petGifts?.length ?? 0) > 0;
  // 받는 동안 출석 캐시가 먼저 받은 것으로 바뀌어도 팝업이 닫히지 않게 isPending도 본다.
  const isWaiting = received === undefined && !claimAttendance.isPending;
  const wantsToShow = data !== undefined && !isPostponed && !(data.claimedToday && isWaiting) && !(hasUnopened && isWaiting);
  // 한 번 열면 받을 때까지 둔다. 열린 뒤에는 이 팝업도 열린 팝업으로 잡혀서 기다리는 조건을 다시 보지 않는다.
  if (wantsToShow && !isShown && !isOverlayOpen && !hasLeaveGuard) setIsShown(true);
  if (!wantsToShow && isShown) setIsShown(false);
  if (!data || !wantsToShow || !isShown) return null;

  const claim = () => claimAttendance.mutate(undefined, { onSuccess: () => haptic("success") });
  const isFailed = claimAttendance.isError;

  return (
    // 제목을 Modal에 넘기면 받기 전에도 닫기 버튼이 생겨서 본문에 직접 둔다.
    <Modal label="출석 보상" dismissible={received !== undefined || isFailed} onClose={received === undefined ? postpone : close}>
      <h2 className="mb-3 text-center text-[1.1rem] font-bold">출석 보상</h2>
      <ol className="grid grid-cols-7 gap-1">
        {data.week.map(day => (
          <li
            key={day.day}
            className={cx(
              "flex flex-col items-center rounded-xl border py-1.5",
              day.isToday ? "border-thread bg-thread/10" : "border-line",
              !day.isToday && !day.claimed && day.day < (data.week.find(d => d.isToday)?.day ?? "") && "opacity-40",
            )}
          >
            <span className={cx("text-[0.8rem] font-bold", day.isToday && "text-thread")}>{day.label}</span>
            {day.claimed ? <ClaimedIcon className="my-0.5 size-7" /> : <YarnIcon className="my-0.5 size-7" />}
            <span className="text-[0.75rem] font-bold tabular-nums">{day.points}</span>
          </li>
        ))}
      </ol>
      <div key={received === undefined ? "before" : "after"} className="flex animate-[gift-open_320ms_ease-out] flex-col items-center pt-5 text-center">
        <p className="flex items-center justify-center gap-1.5 text-[1.05rem] font-bold break-keep">
          {received === undefined ? (
            <span>오늘은 실타래 {data.todayPoints}개를 받아요</span>
          ) : (
            <>
              <span>실타래 {received}개를 받았어요</span>
              <HeartIcon filled className="size-5 shrink-0 text-thread" />
            </>
          )}
        </p>
        <p className="mt-1.5 text-[0.85rem] break-keep text-muted">하루에 한 번, 요일마다 정한 만큼 받아요. 주말에는 더 많이 받아요.</p>
      </div>
      {claimAttendance.error && <p className="mt-3 text-center text-[0.85rem] break-keep text-thread">{claimAttendance.error.message}</p>}
      <div className="mt-5 flex justify-center gap-2">
        {received === undefined ? (
          <>
            {isFailed && <Button onClick={postpone}>나중에 받기</Button>}
            <Button variant="primary" disabled={claimAttendance.isPending} onClick={claim}>
              {claimAttendance.isPending ? "받는 중" : isFailed ? "다시 받기" : "보상받기"}
            </Button>
          </>
        ) : (
          <Button variant="primary" onClick={close}>
            고마워요
          </Button>
        )}
      </div>
    </Modal>
  );
};
