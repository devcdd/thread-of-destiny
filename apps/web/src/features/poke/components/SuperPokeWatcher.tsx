import { useCallback, useEffect, useRef, useState } from "react";
import { useSuperPoke } from "@/features/poke/queries";
import { useSeeSuperPokesMutation } from "@/features/poke/mutations";
import { shakeForPoke } from "@/features/poke/pokeShake";
import { DEV_SUPER_POKE_EVENT, SUPER_POKE_MAX, superPokeMessage } from "@/features/poke/superPoke";
import { useReadPokes } from "@/features/inbox/mutations";
import { ToastChevron, useToast } from "@/shared/ui/Toast";
import { PokeDialog } from "./PokeDialog";

const isVisibleNow = () => document.visibilityState === "visible";

/**
 * 받은 슈퍼 찌르기는 언제 왔든 화면을 보고 있을 때 꼭 한 번 알린다. 일반 찌르기(PokeWatcher)처럼 오래된 것을 거르지 않는다.
 * 콕 찌르기 알림을 끈 사람(muted)에게는 토스트만 띄우고 흔들지 않는다. 토스트를 누르면 바로 되찌를 수 있게 찌르기 팝업을 연다. 알린 뒤에 서버에 표시해서, 표시가 실패하면 다음에 열 때 다시 알린다
 */
export const SuperPokeWatcher = ({ partnerName, isQuiet, muted }: { partnerName: string; isQuiet: boolean; muted: boolean }) => {
  const toast = useToast();
  const readPokes = useReadPokes();
  const [isPokeOpen, setIsPokeOpen] = useState(false);
  const { data, refetch } = useSuperPoke();
  const { mutate: see } = useSeeSuperPokesMutation();
  const [isVisible, setIsVisible] = useState(isVisibleNow);
  // 표시를 마치기 전에 다시 받아도 같은 것을 두 번 알리지 않는다.
  const announcedRef = useRef(new Set<string>());

  const openPoke = useCallback(() => {
    readPokes();
    setIsPokeOpen(true);
  }, [readPokes]);
  const announce = useCallback(
    (total: number) => {
      toast(superPokeMessage(partnerName, total), muted ? "light" : "heavy", <ToastChevron />, openPoke);
      if (!muted) void shakeForPoke(Math.min(total, SUPER_POKE_MAX));
    },
    [partnerName, muted, toast, openPoke],
  );

  // 앱이 뒤에 있다가 앞으로 나오면 그사이 온 슈퍼 찌르기를 바로 받는다.
  useEffect(() => {
    const onChange = () => {
      setIsVisible(isVisibleNow());
      if (isVisibleNow()) void refetch();
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, [refetch]);

  useEffect(() => {
    const fresh = data?.unseen.filter(poke => !announcedRef.current.has(poke.id)) ?? [];
    if (!isVisible || fresh.length === 0) return;
    fresh.forEach(poke => announcedRef.current.add(poke.id));
    announce(fresh.reduce((sum, poke) => sum + poke.count, 0));
    see(fresh.map(poke => poke.id));
  }, [data, isVisible, announce, see]);

  // 개발 모드의 슈퍼 찌르기 받기 버튼(DevModeFab)이 보낸다. 서버에는 남지 않는다.
  useEffect(() => {
    const onDevSuperPoke = (event: Event) => announce((event as CustomEvent<number>).detail);
    window.addEventListener(DEV_SUPER_POKE_EVENT, onDevSuperPoke);
    return () => window.removeEventListener(DEV_SUPER_POKE_EVENT, onDevSuperPoke);
  }, [announce]);

  return isPokeOpen ? <PokeDialog partnerName={partnerName} isQuiet={isQuiet} onClose={() => setIsPokeOpen(false)} /> : null;
};
