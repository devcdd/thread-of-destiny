import type { ReactNode } from "react";
import { preloadWhenIdle, sparesData } from "@/app/preloadWhenIdle";
import type { TRoute } from "@/app/router";
import { DoodleButton, DoorIcon } from "@/features/pet/components/PetIcons";
import { BackTitle, goBackOr, PageHeader } from "@/shared/ui/PageHeader";
import { lazyScreen } from "./lazyScreen";

// 처음 여는 파일을 가볍게 두려고 앱을 열자마자 보지 않는 큰 화면을 나눠 받는다. 여기 말고 다른 곳에서 이 화면들을 import하면 다시 합쳐진다.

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

/** 머리에 제목만 있는 화면과 같은 틀 */
const pageWaiting = (title: string, fallback: string) => (loadState: ReactNode) => (
  <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
    <PageHeader>
      <BackTitle title={title} onBack={goBackOr(fallback)} />
    </PageHeader>
    {loadState}
  </main>
);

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

/** 지도도 탭바와 가장자리 스와이프가 꺼져 있다. 지도가 준비되기 전에 보이는 나가기 버튼과 같은 자리다 */
export const MapPage = lazyScreen(
  () => import("@/features/map/components/MapPage").then(module => module.MapPage),
  loadState => (
    <main className="relative mx-auto flex h-dvh max-w-3xl flex-col overflow-hidden bg-paper px-3">
      <div className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-3 z-10">
        <DoodleButton label="나가기" onClick={goBackOr("/gifts")} className="size-10!">
          <DoorIcon className="size-7" />
        </DoodleButton>
      </div>
      {loadState}
    </main>
  ),
);

export const BoothArchivePage = lazyScreen(
  () => import("@/features/booth/components/BoothArchivePage").then(module => module.BoothArchivePage),
  pageWaiting("네컷", "/gifts"),
);

export const BoothJamPage = lazyScreen(
  () => import("@/features/booth/components/BoothJamPage").then(module => module.BoothJamPage),
  pageWaiting("같이 찍기", "/gifts/booth"),
);

const SCREENS: Partial<Record<TRoute["name"], { preload: () => Promise<void> }>> = {
  pet: PetPage,
  "pet-meet": MeetPage,
  "booth-new": BoothPage,
  map: MapPage,
  booth: BoothArchivePage,
  "booth-jam": BoothJamPage,
};

/** 곧 보일 화면의 코드를 먼저 받기 시작한다. 실패하면 그 화면이 다시 받으면서 알린다 */
export const preloadScreenOf = (route: TRoute) => void SCREENS[route.name]?.preload().catch(() => undefined);

/**
 * 이것저것 탭은 지도와 연인 키우기로 들어가는 길이라, 한가해지기를 기다리지 않고 바로 받는다.
 * 그 탭에 나오는 초상을 굽는 코드가 먼저다. 큰 화면과 같이 받으면 느린 연결에서 초상이 3초 가까이 비어 있다
 */
export const preloadFrom = async (name: TRoute["name"]) => {
  if (name !== "gifts" || document.visibilityState !== "visible" || sparesData()) return;
  await import("@/features/pet/portraitMount").catch(() => undefined);
  for (const screen of [MapPage, PetPage]) void screen.preload().catch(() => undefined);
};

/** 한가할 때 나눠 둔 화면을 미리 받아 둔다. 끄적끄적에서 바로 여는 지도가 먼저다. 돌려준 함수를 부르면 그만둔다 */
export const preloadScreensWhenIdle = () =>
  preloadWhenIdle([MapPage.preload, PetPage.preload, MeetPage.preload, BoothArchivePage.preload, BoothJamPage.preload]);
