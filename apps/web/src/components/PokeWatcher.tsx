import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";
import { getReceivedPoke } from "../api";
import { queryKeys } from "../queries";
import { pokeMessage } from "../pokeMessage";
import { DEV_POKE_EVENT, shakeForPoke } from "../pokeShake";
import { useToast } from "./Toast";

// 오래 자리를 비웠다 돌아왔을 때 몇 시간 전 찌르기를 지금 온 것처럼 알리지 않는다.
const FRESH_MS = 10 * 60_000;
// 흔들기와 진동은 보고 있는 동안 막 찔렸을 때만 한다. 돌아와서 토스트로 알게 된 찌르기까지 흔들면 뜬금없다.
const SHAKE_MS = 30_000;
const SEEN_KEY = "tod.pokeSeenAt";

const readSeen = () => {
  try {
    return Number(localStorage.getItem(SEEN_KEY)) || 0;
  } catch {
    return 0;
  }
};

const writeSeen = (at: number) => {
  try {
    localStorage.setItem(SEEN_KEY, String(at));
  } catch {
    // 저장하지 못하면 같은 찌르기를 한 번 더 알릴 뿐이다.
  }
};

/**
 * 화면을 보고 있는 동안 상대가 찌르면 토스트를 띄우고, 찌른 횟수만큼 화면을 흔들고 진동을 울린다. 찔렀다는 것은 ChangeWatcher가 알려 준다.
 * 앱은 보고 있는 동안 찌르기 푸시 배너를 띄우지 않아서(PushNotifications.swift) 알림을 켰어도 여기서 알린다
 */
export const PokeWatcher = ({ partnerName, muted }: { partnerName: string; muted: boolean }) => {
  const toast = useToast();
  const { data } = useQuery({ queryKey: queryKeys.receivedPoke, queryFn: getReceivedPoke, enabled: !muted });

  const announce = useCallback(
    (count: number, shakes: boolean) => {
      toast(pokeMessage(partnerName, count), "heavy");
      if (shakes) void shakeForPoke(count);
    },
    [partnerName, toast],
  );

  const receivedAt = data?.receivedAt ? Date.parse(data.receivedAt) : 0;
  const count = data?.count ?? 1;
  useEffect(() => {
    if (!receivedAt || receivedAt <= readSeen()) return;
    writeSeen(receivedAt);
    const age = Date.now() - receivedAt;
    if (age < FRESH_MS) announce(count, age < SHAKE_MS && document.visibilityState === "visible");
  }, [receivedAt, count, announce]);

  // 개발 모드의 찌르기 받기 버튼(DevModeFab)이 보낸다.
  useEffect(() => {
    const onDevPoke = (event: Event) => announce((event as CustomEvent<number>).detail, true);
    window.addEventListener(DEV_POKE_EVENT, onDevPoke);
    return () => window.removeEventListener(DEV_POKE_EVENT, onDevPoke);
  }, [announce]);

  return null;
};
