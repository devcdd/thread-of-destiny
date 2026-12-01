import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { getReceivedPoke } from "../api";
import { getAppInfo } from "../nativeApp";
import { pokeMessage } from "../pokeMessage";
import { useToast } from "./Toast";

const CHECK_MS = 10_000;
// 오래 자리를 비웠다 돌아왔을 때 몇 시간 전 찌르기를 지금 온 것처럼 알리지 않는다.
const FRESH_MS = 10 * 60_000;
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

/** 화면을 보고 있는 동안 상대가 찔렀는지 10초마다 보고 토스트로 알린다. 앱에서 알림을 켰으면 푸시가 대신 알린다 */
export const PokeWatcher = ({ partnerName, muted }: { partnerName: string; muted: boolean }) => {
  const toast = useToast();
  const [pushOn, setPushOn] = useState<boolean>();
  useEffect(() => {
    void getAppInfo().then(info => setPushOn(info?.pushPermission === "authorized"));
  }, []);

  const { data } = useQuery({
    queryKey: ["received-poke"],
    queryFn: getReceivedPoke,
    enabled: pushOn === false && !muted,
    refetchInterval: CHECK_MS,
  });

  const receivedAt = data?.receivedAt ? Date.parse(data.receivedAt) : 0;
  const count = data?.count ?? 1;
  useEffect(() => {
    if (!receivedAt || receivedAt <= readSeen()) return;
    writeSeen(receivedAt);
    if (Date.now() - receivedAt < FRESH_MS) toast(pokeMessage(partnerName, count), "heavy");
  }, [receivedAt, count, partnerName, toast]);

  return null;
};
