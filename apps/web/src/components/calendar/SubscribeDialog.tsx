import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { deleteCalendarFeed, renewCalendarFeed } from "../../api";
import { haptic } from "../../haptics";
import { copyText, nativeApp } from "../../nativeApp";
import { queryKeys, useCalendarFeed } from "../../queries";
import { HAS_NATIVE_BRIDGE } from "../../shell";
import { useToast } from "../Toast";
import { Button, Modal } from "../ui";

const errorText = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));

const webcalOf = (url: string) => url.replace(/^https?:/, "webcal:");

/** 휴대폰이나 컴퓨터 캘린더 앱이 우리 일정을 알아서 받아 가게 하는 구독 주소를 만들고 관리한다 */
export const SubscribeDialog = ({ onClose }: { onClose: () => void }) => {
  const feed = useCalendarFeed(true);
  const url = feed.data?.url ?? null;
  const queryClient = useQueryClient();
  const toast = useToast();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [confirming, setConfirming] = useState<"renew" | "delete">();

  const run = (task: () => Promise<{ url: string | null }>, done: string) => {
    setIsBusy(true);
    setError(undefined);
    task()
      .then(next => {
        queryClient.setQueryData(queryKeys.calendarFeed, next);
        setConfirming(undefined);
        toast(done);
      })
      .catch(reason => {
        haptic("error");
        setError(errorText(reason));
      })
      .finally(() => setIsBusy(false));
  };

  const copy = (text: string) => {
    void copyText(text)
      .then(() => toast("구독 주소를 복사했어요"))
      .catch(() => setError("복사하지 못했어요. 주소를 길게 눌러 직접 복사해 주세요."));
  };

  // 구글 캘린더는 웹 주소로 열어야 해서 앱에서는 사파리로 넘긴다.
  const openGoogle = (feedUrl: string) => {
    const google = `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcalOf(feedUrl))}`;
    if (HAS_NATIVE_BRIDGE) void nativeApp.openExternal(google);
    else window.open(google, "_blank", "noopener");
  };

  return (
    <Modal label="캘린더 구독" onClose={onClose} className="max-h-[calc(100dvh-5.5rem)] overflow-y-auto">
      <h2 className="text-[1.1rem] font-bold">캘린더 구독</h2>
      <p className="mt-1 text-[0.9rem] break-keep text-muted">
        구독해 두면 휴대폰 캘린더가 우리 일정과 기념일을 몇 시간마다 알아서 받아 가요. 주소를 아는 사람은 누구나 볼 수 있으니 둘만 간직해 주세요.
      </p>
      {feed.isPending ? (
        <p className="mt-4 text-center text-muted">불러오는 중</p>
      ) : url ? (
        <div className="mt-4 flex flex-col gap-3">
          <input
            readOnly
            value={url}
            onFocus={event => event.target.select()}
            className="h-11 w-full rounded-xl border border-line bg-paper/60 px-3 font-sans text-[0.8rem] text-muted outline-none"
          />
          <div className="flex flex-wrap gap-1.5">
            <Button variant="primary" onClick={() => copy(url)}>
              주소 복사
            </Button>
            {/* 앱 웹뷰는 webcal 주소를 열지 못해서 웹에서만 바로 구독한다. */}
            {!HAS_NATIVE_BRIDGE && (
              <a href={webcalOf(url)} className="inline-flex h-9 items-center rounded-full border border-line bg-card px-4 text-[0.9rem] hover:border-ink/40">
                애플 캘린더로 구독
              </a>
            )}
            <Button onClick={() => openGoogle(url)}>구글 캘린더로 구독</Button>
          </div>
          <p className="text-[0.8rem] break-keep text-muted">
            아이폰은 설정의 캘린더 계정에서 '구독 캘린더 추가'를 고르고 복사한 주소를 붙여 넣으면 돼요.
          </p>
          {confirming ? (
            <div className="flex flex-wrap items-center justify-end gap-1 border-t border-dashed border-line pt-3">
              <span className="mr-auto text-[0.85rem] break-keep">
                {confirming === "renew" ? "지금 주소로 구독한 캘린더는 더 받아 가지 못해요." : "상대가 구독한 캘린더도 더 받아 가지 못해요."}
              </span>
              <Button variant="ghost" onClick={() => setConfirming(undefined)}>
                취소
              </Button>
              {confirming === "renew" ? (
                <Button variant="primary" disabled={isBusy} onClick={() => run(renewCalendarFeed, "구독 주소를 새로 만들었어요")}>
                  새로 만들기
                </Button>
              ) : (
                <Button variant="primary" disabled={isBusy} onClick={() => run(deleteCalendarFeed, "구독 주소를 없앴어요")}>
                  구독 끄기
                </Button>
              )}
            </div>
          ) : (
            <div className="flex justify-end gap-1 border-t border-dashed border-line pt-3">
              <Button variant="ghost" disabled={isBusy} onClick={() => setConfirming("renew")}>
                주소 새로 만들기
              </Button>
              <Button variant="ghost" disabled={isBusy} onClick={() => setConfirming("delete")}>
                구독 끄기
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4 flex justify-end">
          <Button variant="primary" disabled={isBusy} onClick={() => run(renewCalendarFeed, "구독 주소를 만들었어요")}>
            {isBusy ? "만드는 중" : "구독 주소 만들기"}
          </Button>
        </div>
      )}
      {(error ?? feed.error?.message) && <p className="mt-3 text-[0.85rem] text-thread">{error ?? feed.error?.message}</p>}
    </Modal>
  );
};
