import { useEffect, useRef, useState } from "react";
import type { TPushKind } from "@/shared/api/types";
import { inboxToastMessage, itemsToToast, openInboxItem } from "@/features/inbox/inboxToast";
import { getAppInfo, type IAppInfo } from "@/shared/lib/nativeApp";
import { useInbox } from "@/features/inbox/queries";
import { PokeDialog } from "@/features/poke/components/PokeDialog";
import { useToast } from "@/shared/ui/Toast";

/** 알림 권한은 앱 밖 설정에서 바뀌어서 화면으로 돌아올 때마다 다시 묻는다 */
const useAppInfo = () => {
  const [info, setInfo] = useState<IAppInfo>();
  useEffect(() => {
    let isCurrent = true;
    const sync = () => {
      if (document.visibilityState !== "visible") return;
      void getAppInfo({ fresh: true }).then(info => {
        if (isCurrent) setInfo(info);
      });
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      isCurrent = false;
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  return info;
};

/**
 * 화면을 보는 동안 모아보기에 새 소식이 들어오면 토스트로 알린다. 새 소식은 ChangeWatcher가 inbox 영역으로 알려 준다.
 * 토스트를 누르면 모아보기에서 그 줄을 누른 것과 같이 연다
 */
export const InboxWatcher = ({ partnerName, isQuiet, muted }: { partnerName: string; isQuiet: boolean; muted: readonly TPushKind[] }) => {
  const toast = useToast();
  const { data } = useInbox();
  const appInfo = useAppInfo();
  const pushPermission = appInfo?.pushPermission;
  const quietPush = appInfo?.capabilities.includes("quietPush") ?? false;
  const [isPokeOpen, setIsPokeOpen] = useState(false);
  // 처음 받은 목록은 기준으로만 삼는다. 앱을 열 때마다 쌓인 소식을 토스트로 띄우지 않는다.
  const knownRef = useRef<ReadonlySet<string>>(undefined);

  useEffect(() => {
    if (!data) return;
    const known = knownRef.current;
    knownRef.current = new Set(data.items.map(item => item.id));
    if (!known) return;
    // 한꺼번에 여러 개가 와도 토스트는 하나씩 덮어써서 가장 최근 것만 띄운다. 나머지는 모아보기에 남아 있다.
    const [latest] = itemsToToast(data.items, known, Date.now(), { pushPermission, quietPush, muted });
    if (latest) toast(inboxToastMessage(latest), "light", undefined, () => openInboxItem(latest, () => setIsPokeOpen(true)));
  }, [data, pushPermission, quietPush, muted, toast]);

  return isPokeOpen ? <PokeDialog partnerName={partnerName} isQuiet={isQuiet} onClose={() => setIsPokeOpen(false)} /> : null;
};
