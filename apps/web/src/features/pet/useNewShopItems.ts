import { useEffect, useMemo, useState } from "react";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import { ownKeyOf } from "@/shared/lib/ownKey";
import { storage } from "@/shared/lib/storage";
import { seenAfter, unseenIdsOf, type IShopItem } from "./shop";
import type { IShopTab } from "./wardrobe";

const SEEN_KEY = "tod.petShopSeen";

const readSeen = (myId: string): ReadonlySet<string> | undefined => {
  const saved = storage.getJson<unknown>(ownKeyOf(SEEN_KEY, myId));
  return Array.isArray(saved) ? new Set(saved) : undefined;
};

/**
 * 이 기기에서 마지막으로 본 뒤에 새로 나온 상품의 id. 다른 분류로 옮기기 전에 markSeen을 부르면 펼쳐 둔 분류(tab)의 것을 본 것으로 남긴다.
 * 상점을 나갈 때는 저절로 남긴다
 */
export const useNewShopItems = (myId: string, shop: IShopItem[], tab: IShopTab | undefined) => {
  const [seen, setSeen] = useState(() => readSeen(myId));
  const newIds = useMemo(() => unseenIdsOf(shop, seen), [shop, seen]);
  const latestRef = useLatestRef({ shop, seen, tab });
  const save = () => {
    const latest = latestRef.current;
    const next = seenAfter(latest.shop, latest.seen, latest.tab);
    // 예전 서버는 상품을 안 보낸다. 그때 빈 목록을 남기면 다음에 모든 상품이 새것이 된다.
    if (latest.shop.length > 0) storage.setJson(ownKeyOf(SEEN_KEY, myId), [...next]);
    return next;
  };
  useEffect(() => {
    if (!latestRef.current.seen) setSeen(save());
    return () => void save();
  }, []);
  return { newIds, markSeen: () => setSeen(save()) };
};
