import { APP_STORE_URL, isAppleMobile, openInApp } from "@/features/onboarding/appLink";
import { haptic } from "@/shared/lib/haptics";
import { copyText } from "@/shared/lib/nativeApp";
import { IS_NATIVE_SHELL } from "@/shared/lib/shell";
import { useToast } from "@/shared/ui/Toast";
import { Button, cx, TAP_AREA_Y } from "@/shared/ui/ui";

const LINK = `px-1 py-1 text-[0.8rem] text-muted hover:text-ink active:opacity-60 ${TAP_AREA_Y}`;

// Android 앱은 아직 스토어에 없다. 앱이 없다는 안내는 모두 이 파일에 두어서, 앱이 나오면 여기만 앱에서 열기로 바꾼다.
const IS_ANDROID_BROWSER = !IS_NATIVE_SHELL && navigator.userAgent.includes("Android");

/**
 * iPhone, iPad 브라우저에서 보이는 "앱에서 열기". Android 브라우저에서는 이 자리에 앱이 없다고 알린다.
 * 앱이 있으면 path를 앱에서 열고, 없으면 App Store로 보낸다.
 * 앱과 브라우저는 로그인을 따로 들고 있어서, 앱에서는 처음 한 번 다시 로그인한다.
 * copyUrl을 주면 앱을 설치하고 돌아와 붙여 넣을 수 있게 그 주소를 복사하는 버튼을 둔다
 */
export const OpenInApp = ({ path, label = "앱에서 열기", description, copyUrl }: { path: string; label?: string; description: string; copyUrl?: string }) => {
  const toast = useToast();
  if (IS_ANDROID_BROWSER) {
    return (
      <p className="mt-6 w-full border-t border-dashed border-line pt-5 text-center text-[0.85rem] break-keep text-muted">
        Android에는 아직 앱이 없어서 브라우저로 써요.
        <br />
        알림은 오지 않아요.
      </p>
    );
  }
  // 앱 안 웹뷰와 PC에서는 숨긴다.
  if (IS_NATIVE_SHELL || !isAppleMobile(navigator.userAgent, navigator.maxTouchPoints)) return null;
  return (
    <div className="mt-6 flex w-full flex-col items-center gap-2 border-t border-dashed border-line pt-5">
      <p className="text-center text-[0.85rem] break-keep text-muted">{description}</p>
      <Button
        size="lg"
        className="w-full"
        onClick={() => {
          haptic("light");
          openInApp(path);
        }}
      >
        {label}
      </Button>
      <div className="flex items-center gap-4">
        {copyUrl && (
          <button
            type="button"
            onClick={() =>
              void copyText(copyUrl)
                .then(() => toast("링크를 복사했어요"))
                .catch(() => toast("복사하지 못했어요. 주소창의 링크를 길게 눌러 복사해 주세요", "error"))
            }
            className={LINK}
          >
            링크 복사하기
          </button>
        )}
        <a href={APP_STORE_URL} className={LINK}>
          App Store에서 받기
        </a>
      </div>
    </div>
  );
};

/**
 * Android 브라우저에서만 보이는 "홈 화면에 추가" 안내. 카카오톡에서 연 초대 링크로 이어진 사람은 대화에 남은 초대 카드 말고는 다시 들어올 길을 모른다.
 * 이미 홈 화면에서 연 사람에게는 보이지 않는다
 */
export const AddToHomeScreen = ({ className }: { className?: string }) => {
  const toast = useToast();
  if (!IS_ANDROID_BROWSER || window.matchMedia("(display-mode: standalone)").matches) return null;
  return (
    <div className={cx("rounded-2xl border border-dashed border-line px-4 pt-3 pb-2 text-center", className)}>
      <p className="text-[0.85rem] break-keep text-muted">
        Android에는 아직 앱이 없어서 브라우저로 써요. 크롬에서 이 주소를 열고 메뉴의 “홈 화면에 추가”를 눌러 두면 앱처럼 열 수 있어요.
      </p>
      <button
        type="button"
        onClick={() =>
          void copyText(location.origin)
            .then(() => toast("주소를 복사했어요"))
            .catch(() => toast("복사하지 못했어요. 주소창의 주소를 길게 눌러 복사해 주세요", "error"))
        }
        className={cx("mt-1 px-2 py-1 text-[0.85rem] font-bold text-thread active:opacity-60", TAP_AREA_Y)}
      >
        주소 복사하기
      </button>
    </div>
  );
};
