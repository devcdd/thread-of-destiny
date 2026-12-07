import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { claimAttendance, type IAttendance, type IGifts } from "../../api";
import { haptic } from "../../haptics";
import { queryKeys, useAttendance, useUnseenGifts } from "../../queries";
import { ClaimedIcon } from "../character/PetIcons";
import { Button, cx, HeartIcon, Modal, YarnIcon } from "../ui";

/**
 * 오늘 출석 보상을 받지 않았으면 앱을 열 때 팝업을 띄운다. 받기 전에는 닫을 수 없고, 받으면 오늘은 다시 뜨지 않는다.
 * 열어 볼 선물 팝업(GiftWatcher)과 겹치지 않게 그것을 다 열어 본 뒤에 띄운다
 */
export const AttendanceWatcher = () => {
  const queryClient = useQueryClient();
  const { data } = useAttendance();
  const { data: unseen } = useUnseenGifts(true);
  // 받은 뒤에도 고마워요를 누를 때까지 팝업을 남겨 받은 실타래를 보여 준다.
  const [received, setReceived] = useState<number>();
  const [isClaiming, setIsClaiming] = useState(false);
  const [error, setError] = useState<string>();

  const hasUnopened = !unseen || unseen.gifts.length + (unseen.grants?.length ?? 0) + (unseen.petGifts?.length ?? 0) > 0;
  if (!data || (data.claimedToday && received === undefined) || (hasUnopened && received === undefined)) return null;

  const claim = async () => {
    setIsClaiming(true);
    setError(undefined);
    try {
      const result = await claimAttendance();
      haptic("success");
      setReceived(result.claimed);
      queryClient.setQueryData<IAttendance>(queryKeys.attendance, result.attendance);
      queryClient.setQueryData<IGifts>(queryKeys.gifts, previous => (previous ? { ...previous, points: result.points } : previous));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
      void queryClient.invalidateQueries({ queryKey: queryKeys.attendance });
    } finally {
      setIsClaiming(false);
    }
  };

  return (
    // 제목을 Modal에 넘기면 받기 전에도 닫기 버튼이 생겨서 본문에 직접 둔다.
    <Modal label="출석 보상" dismissible={received !== undefined} onClose={() => setReceived(undefined)}>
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
      {error && <p className="mt-3 text-center text-[0.85rem] break-keep text-thread">{error}</p>}
      <div className="mt-5 flex justify-center">
        {received === undefined ? (
          <Button variant="primary" disabled={isClaiming} onClick={() => void claim()}>
            {isClaiming ? "받는 중" : "보상받기"}
          </Button>
        ) : (
          <Button variant="primary" onClick={() => setReceived(undefined)}>
            고마워요
          </Button>
        )}
      </div>
    </Modal>
  );
};
