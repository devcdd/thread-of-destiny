import type { ReactNode } from "react";
import { preloadWhenIdle, sparesData } from "@/app/preloadWhenIdle";
import type { TRoute } from "@/app/router";
import { DoodleButton, DoorIcon } from "@/features/pet/components/PetIcons";
import { BackTitle, goBackOr, PageHeader } from "@/shared/ui/PageHeader";
import { lazyScreen } from "./lazyScreen";

// 처음 여는 파일을 가볍게 두려고 그림과 셰이더가 큰 화면을 나눠 받는다. 여기 말고 다른 곳에서 이 화면들을 import하면 다시 합쳐진다.

/** 앱 탭바와 가장자리 스와이프가 꺼진 화면이라 기다리는 동안에도 나가기 버튼을 둔다. 연인 키우기 정보를 기다리는 화면과 같은 자리다 */
const petWaiting = (fallback: string) => (loadState: ReactNode) => (
  <main className="game-page mx-auto flex h-dvh max-w-3xl flex-col bg-paper px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
    <div className="flex">
      <DoodleButton label="나가기" onClick={goBackOr(fallback)}>
        <DoorIcon className="size-8" />
      </DoodleButton>
    </div>
    {loadState}
  </main>
);

/** 실패해도 canvas 2D로 그려서 기다리지도 알리지도 않는다. 화면과 같이 받기 시작해야 들어간 뒤에 또 기다리지 않는다 */
const along = (load: () => Promise<unknown>) => void load().catch(() => undefined);

export const PetPage = lazyScreen(() => {
  along(() => import("@/features/pet/gpu/gpuPainter"));
  return import("@/features/pet/components/PetPage").then(module => module.PetPage);
}, petWaiting("/gifts"));

export const MeetPage = lazyScreen(() => {
  along(() => import("@/features/pet/meet/meetGpu"));
  return import("@/features/pet/components/MeetPage").then(module => module.MeetPage);
}, petWaiting("/gifts/pet"));

export const BoothPage = lazyScreen(
  () => import("@/features/booth/components/BoothPage").then(module => module.BoothPage),
  (loadState, { editId, jamId }) => (
    <main className="fixed inset-x-0 top-0 flex h-dvh flex-col bg-paper pt-[max(0.75rem,env(safe-area-inset-top))]">
      <PageHeader>
        <BackTitle title={editId ? "다시 꾸미기" : jamId ? "같이 찍기" : "네컷 만들기"} onBack={goBackOr("/gifts/booth")} />
      </PageHeader>
      {loadState}
    </main>
  ),
);

const SCREENS: Partial<Record<TRoute["name"], { preload: () => Promise<void> }>> = { pet: PetPage, "pet-meet": MeetPage, "booth-new": BoothPage };

/** 곧 보일 화면의 코드를 먼저 받기 시작한다. 실패하면 그 화면이 다시 받으면서 알린다 */
export const preloadScreenOf = (route: TRoute) => void SCREENS[route.name]?.preload().catch(() => undefined);

/** 이것저것 탭은 연인 키우기로 들어가는 길이라, 한가해지기를 기다리지 않고 바로 받는다 */
export const preloadFrom = (name: TRoute["name"]) => {
  if (name === "gifts" && document.visibilityState === "visible" && !sparesData()) void PetPage.preload().catch(() => undefined);
};

/** 한가할 때 연인 키우기를 미리 받아 둔다. 돌려준 함수를 부르면 그만둔다 */
export const preloadPetWhenIdle = () => preloadWhenIdle([PetPage.preload, MeetPage.preload]);
