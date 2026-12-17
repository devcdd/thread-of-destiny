import { APP_STORE_URL, isAppleMobile, openInApp } from "@/features/onboarding/appLink";
import { haptic } from "@/shared/lib/haptics";
import { IS_NATIVE_SHELL } from "@/shared/lib/shell";
import { Button } from "@/shared/ui/ui";

/**
 * iPhone, iPad 브라우저에서만 보이는 "앱에서 열기". 앱이 있으면 path를 앱에서 열고, 없으면 App Store로 보낸다.
 * 앱과 브라우저는 로그인을 따로 들고 있어서, 앱에서는 처음 한 번 다시 로그인한다
 */
export const OpenInApp = ({ path, label = "앱에서 열기", description }: { path: string; label?: string; description: string }) => {
  // 앱 안 웹뷰와 iPhone, iPad가 아닌 기기(Android는 앱이 없다)에서는 숨긴다.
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
      <a href={APP_STORE_URL} className="px-1 py-1 text-[0.8rem] text-muted hover:text-ink">
        App Store에서 받기
      </a>
    </div>
  );
};
