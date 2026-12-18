import { useCallback, useEffect, useRef, useState } from "react";
import { useSuperPoke } from "@/features/poke/queries";
import { useSeeSuperPokesMutation } from "@/features/poke/mutations";
import { shakeForPoke } from "@/features/poke/pokeShake";
import { DEV_SUPER_POKE_EVENT, SUPER_POKE_MAX, superPokeMessage } from "@/features/poke/superPoke";
import { useToast } from "@/shared/ui/Toast";

const isVisibleNow = () => document.visibilityState === "visible";

/**
 * 받은 슈퍼 찌르기는 언제 왔든 화면을 보고 있을 때 꼭 한 번 흔든다. 일반 찌르기(PokeWatcher)처럼 오래된 것을 거르지 않고,
 * 알림을 꺼 둔 사람에게도 흔든다. 흔든 뒤에 서버에 표시해서, 표시가 실패하면 다음에 열 때 다시 흔든다
 */
export const SuperPokeWatcher = ({ partnerName }: { partnerName: string }) => {
  const toast = useToast();
  const { data, refetch } = useSuperPoke();
  const { mutate: see } = useSeeSuperPokesMutation();
  const [isVisible, setIsVisible] = useState(isVisibleNow);
  // 표시를 마치기 전에 다시 받아도 같은 것을 두 번 흔들지 않는다.
  const shakenRef = useRef(new Set<string>());

  const announce = useCallback(
    (total: number) => {
      toast(superPokeMessage(partnerName, total), "heavy");
      void shakeForPoke(Math.min(total, SUPER_POKE_MAX));
    },
    [partnerName, toast],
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
    const fresh = data?.unseen.filter(poke => !shakenRef.current.has(poke.id)) ?? [];
    if (!isVisible || fresh.length === 0) return;
    fresh.forEach(poke => shakenRef.current.add(poke.id));
    announce(fresh.reduce((sum, poke) => sum + poke.count, 0));
    see(fresh.map(poke => poke.id));
  }, [data, isVisible, announce, see]);

  // 개발 모드의 슈퍼 찌르기 받기 버튼(DevModeFab)이 보낸다. 서버에는 남지 않는다.
  useEffect(() => {
    const onDevSuperPoke = (event: Event) => announce((event as CustomEvent<number>).detail);
    window.addEventListener(DEV_SUPER_POKE_EVENT, onDevSuperPoke);
    return () => window.removeEventListener(DEV_SUPER_POKE_EVENT, onDevSuperPoke);
  }, [announce]);

  return null;
};
