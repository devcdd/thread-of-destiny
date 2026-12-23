import { useEffect, useState } from "react";
import { haptic } from "@/shared/lib/haptics";
import { useDeleteCalendarFeedMutation, useRenewCalendarFeedMutation } from "@/features/calendar/mutations";
import { canOpenWebcal, copyText, nativeApp, openWebcal } from "@/shared/lib/nativeApp";
import { useCalendarFeed } from "@/features/calendar/queries";
import { isCalendarFeedSplit, rememberCalendarFeedSplit } from "@/shared/lib/settings";
import { HAS_NATIVE_BRIDGE, IS_ANDROID_SHELL } from "@/shared/lib/shell";
import { isAppleMobile } from "@/features/onboarding/appLink";
import { useToast } from "@/shared/ui/Toast";
import { Button, cx, Modal, TAP_AREA_ROW } from "@/shared/ui/ui";
import { errorText } from "@/shared/lib/errorText";
import { LoadState } from "@/shared/ui/LoadState";

const webcalOf = (url: string) => url.replace(/^https?:/, "webcal:");

/** 구독 주소 하나를 복사하거나 캘린더 앱으로 바로 구독하는 버튼들. onApple이 없으면 애플 캘린더 버튼을 빼고 복사해서 넣게 한다 */
const FeedButtons = ({
  url,
  isPrimary,
  onCopy,
  onApple,
  onGoogle,
}: {
  url: string;
  isPrimary: boolean;
  onCopy: (url: string) => void;
  onApple?: (url: string) => void;
  onGoogle: (url: string) => void;
}) => {
  const size = isPrimary ? "md" : "sm";
  // 아이폰과 아이패드에서는 한 번 눌러 바로 구독하는 쪽이 주소를 복사하는 것보다 쉽다.
  const isAppleFirst = onApple !== undefined && isAppleMobile(navigator.userAgent, navigator.maxTouchPoints);
  const copyButton = (
    <Button variant={isPrimary && !isAppleFirst ? "primary" : "line"} size={size} onClick={() => onCopy(url)}>
      주소 복사
    </Button>
  );
  return (
    <div className="flex flex-wrap gap-1.5">
      {!isAppleFirst && copyButton}
      {onApple && (
        <Button variant={isPrimary && isAppleFirst ? "primary" : "line"} size={size} onClick={() => onApple(url)}>
          {isPrimary ? "애플 캘린더로 구독" : "애플 캘린더"}
        </Button>
      )}
      <Button size={size} onClick={() => onGoogle(url)}>
        {isPrimary ? "구글 캘린더로 구독" : "구글 캘린더"}
      </Button>
      {isAppleFirst && copyButton}
    </div>
  );
};

/** 휴대폰이나 컴퓨터 캘린더 앱이 우리 일정을 알아서 받아 가게 하는 구독 주소를 만들고 관리한다 */
export const SubscribeDialog = ({ partnerName, onClose }: { partnerName?: string; onClose: () => void }) => {
  const feed = useCalendarFeed(true);
  const url = feed.data?.url ?? null;
  const [isSplit, setIsSplit] = useState(isCalendarFeedSplit);
  const splitFeeds = feed.data?.feeds
    ? [
        { key: "mine", label: "내 일정", url: feed.data.feeds.mine },
        { key: "partner", label: `${partnerName ?? "상대"} 일정`, url: feed.data.feeds.partner },
        { key: "together", label: "함께하는 일정", hint: "기념일과 생일도 여기에 들어가요", url: feed.data.feeds.together },
      ].flatMap(each => (each.url ? [{ ...each, url: each.url }] : []))
    : [];
  const toast = useToast();
  const renew = useRenewCalendarFeedMutation();
  const remove = useDeleteCalendarFeedMutation();
  const isBusy = renew.isPending || remove.isPending;
  // 복사 실패도 같은 자리에 보여서 상태로 둔다.
  const [error, setError] = useState<string>();
  const [confirming, setConfirming] = useState<"renew" | "delete">();
  // 예전 앱은 webcal 주소를 캘린더 앱에 넘기지 못해서, 복사한 주소를 설정 앱에서 넣는 순서를 대신 보인다.
  const [canSubscribeApple, setCanSubscribeApple] = useState(!HAS_NATIVE_BRIDGE);
  useEffect(() => {
    void canOpenWebcal().then(setCanSubscribeApple);
  }, []);

  const run = (mutation: typeof renew | typeof remove, done: string) => {
    setError(undefined);
    mutation.mutate(undefined, {
      onSuccess: () => {
        setConfirming(undefined);
        toast(done);
      },
      onError: reason => {
        haptic("error");
        setError(errorText(reason));
      },
    });
  };

  const copy = (text: string) => {
    void copyText(text)
      .then(() => toast("구독 주소를 복사했어요"))
      .catch(() => setError("복사하지 못했어요. 주소를 길게 눌러 직접 복사해 주세요."));
  };

  const openApple = (feedUrl: string) => {
    setError(undefined);
    openWebcal(webcalOf(feedUrl)).catch(reason => setError(errorText(reason)));
  };

  // 구글 캘린더는 웹 주소로 열어야 해서 iOS 앱에서는 사파리로 넘긴다. Android는 밖으로 넘기면 주소로 구독할 줄 모르는 캘린더 앱이 열려서 앱 안 브라우저 창을 쓴다.
  const openGoogle = (feedUrl: string) => {
    const google = `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcalOf(feedUrl))}`;
    if (IS_ANDROID_SHELL) void nativeApp.openInApp(google);
    else if (HAS_NATIVE_BRIDGE) void nativeApp.openExternal(google);
    else window.open(google, "_blank", "noopener");
  };

  return (
    <Modal label="캘린더 구독" title="캘린더 구독" onClose={onClose}>
      <p className="text-[0.9rem] break-keep text-muted">
        구독해 두면 휴대폰 캘린더가 우리 일정과 기념일을 몇 시간마다 알아서 받아 가요. 둘 다 보려면 각자 휴대폰에서 한 번씩 구독해 주세요. 주소를 아는 사람은 누구나 볼
        수 있으니 둘만 간직해 주세요.
      </p>
      {/* 주소를 받지 못했을 때 만들기 버튼을 보이면, 누르는 순간 쓰던 주소가 막혀 두 사람의 구독이 말없이 멈춘다. */}
      {!feed.data ? (
        <LoadState query={feed} className="mt-4 py-6" />
      ) : url ? (
        <div className="mt-4 flex flex-col gap-3">
          <label className={cx("flex items-center gap-2 text-[0.9rem]", TAP_AREA_ROW)}>
            <input
              type="checkbox"
              checked={isSplit}
              onChange={event => {
                setIsSplit(event.target.checked);
                rememberCalendarFeedSplit(event.target.checked);
              }}
              className="size-4 accent-ink"
            />
            일정별 캘린더로 나누기
          </label>
          {isSplit ? (
            <ul className="flex flex-col gap-2">
              {splitFeeds.map(each => (
                <li key={each.key} className="flex flex-col gap-1.5 rounded-xl border border-line bg-paper/40 p-3">
                  <span className="text-[0.9rem] leading-tight font-bold">
                    {each.label}
                    {each.hint && <span className="ml-1.5 text-[0.8rem] font-normal text-muted">{each.hint}</span>}
                  </span>
                  <FeedButtons url={each.url} isPrimary={false} onCopy={copy} onApple={canSubscribeApple ? openApple : undefined} onGoogle={openGoogle} />
                </li>
              ))}
            </ul>
          ) : (
            <>
              <input
                aria-label="구독 주소"
                readOnly
                value={url}
                onFocus={event => event.target.select()}
                className="h-11 w-full rounded-xl border border-line bg-paper/60 px-3 font-sans text-[0.8rem] text-muted outline-none"
              />
              <FeedButtons url={url} isPrimary onCopy={copy} onApple={canSubscribeApple ? openApple : undefined} onGoogle={openGoogle} />
            </>
          )}
          {IS_ANDROID_SHELL ? (
            <p className="text-[0.8rem] break-keep text-muted">
              컴퓨터에서 구글 캘린더의 '다른 캘린더' 옆 더하기를 누르고 'URL로 추가'에 복사한 주소를 붙여 넣어도 돼요.
            </p>
          ) : canSubscribeApple ? (
            <p className="text-[0.8rem] break-keep text-muted">
              아이폰은 설정의 캘린더 계정에서 '구독 캘린더 추가'를 고르고 복사한 주소를 붙여 넣어도 돼요.
            </p>
          ) : (
            <div className="rounded-xl bg-paper/60 px-3.5 py-3 text-[0.85rem] break-keep">
              <p className="font-bold">아이폰 캘린더에 넣는 방법</p>
              <ol className="mt-1.5 flex list-decimal flex-col gap-1 pl-5 text-muted">
                <li>위의 '주소 복사'를 눌러요.</li>
                <li>설정 앱에서 앱, 캘린더, 캘린더 계정, 계정 추가, 기타를 차례로 눌러요. iOS 17 이하는 설정 앱의 캘린더, 계정부터 들어가요.</li>
                <li>'구독 캘린더 추가'를 누르고 복사한 주소를 붙여 넣은 뒤 다음, 저장을 눌러요.</li>
              </ol>
            </div>
          )}
          {confirming ? (
            <div className="flex flex-wrap items-center justify-end gap-1 border-t border-dashed border-line pt-3">
              <span className="mr-auto text-[0.85rem] break-keep">
                {partnerName ? `${partnerName}님` : "상대"} 휴대폰의 구독도 함께 멈춰요.
                {confirming === "renew" && " 둘 다 새 주소로 다시 구독해야 해요."}
              </span>
              <Button variant="ghost" onClick={() => setConfirming(undefined)}>
                취소
              </Button>
              {confirming === "renew" ? (
                <Button variant="primary" disabled={isBusy} onClick={() => run(renew, "구독 주소를 새로 만들었어요")}>
                  새로 만들기
                </Button>
              ) : (
                <Button variant="primary" disabled={isBusy} onClick={() => run(remove, "구독 주소를 없앴어요")}>
                  없애기
                </Button>
              )}
            </div>
          ) : (
            <div className="flex justify-end gap-1 border-t border-dashed border-line pt-3">
              <Button variant="ghost" disabled={isBusy} onClick={() => setConfirming("renew")}>
                주소 새로 만들기
              </Button>
              <Button variant="ghost" disabled={isBusy} onClick={() => setConfirming("delete")}>
                구독 주소 없애기
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4 flex justify-end">
          <Button variant="primary" disabled={isBusy} onClick={() => run(renew, "구독 주소를 만들었어요")}>
            {isBusy ? "만드는 중" : "구독 주소 만들기"}
          </Button>
        </div>
      )}
      {error && <p className="mt-3 text-[0.85rem] text-thread">{error}</p>}
    </Modal>
  );
};
