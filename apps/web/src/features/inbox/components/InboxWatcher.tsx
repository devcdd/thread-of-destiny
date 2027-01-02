import { useEffect, useRef, useState } from "react";
import { parseRoute } from "@/app/router";
import type { TPushKind } from "@/shared/api/types";
import { followsPushPresent, inboxItemKey, inboxToastMessage, itemsToToast, openInboxItem } from "@/features/inbox/inboxToast";
import { useAppInfo } from "@/shared/hooks/useAppInfo";
import { useInbox } from "@/features/inbox/queries";
import { PokeDialog } from "@/features/poke/components/PokeDialog";
import { useReadInboxItemMutation } from "@/features/inbox/mutations";
import { ToastChevron, useToast } from "@/shared/ui/Toast";

/**
 * 화면을 보는 동안 모아보기에 새 소식이 들어오면 토스트로 알린다. 새 소식은 ChangeWatcher가 inbox 영역으로 알려 준다.
 * 일정 알림도 서버가 모아보기에 남겨서, 푸시 배너가 뜨지 않는 브라우저나 알림을 허용하지 않은 앱에서는 여기서 토스트로 뜬다.
 * 토스트를 누르면 모아보기에서 그 줄을 누른 것과 같이 연다
 */
export const InboxWatcher = ({
  partnerName,
  isQuiet,
  muted,
  nightQuiet,
}: {
  partnerName: string;
  isQuiet: boolean;
  muted: readonly TPushKind[];
  nightQuiet: boolean;
}) => {
  const toast = useToast();
  const { mutate: readItem } = useReadInboxItemMutation();
  const { data } = useInbox();
  const appInfo = useAppInfo().info;
  const pushPermission = appInfo?.pushPermission;
  const quietPush = appInfo?.capabilities.includes("quietPush") ?? false;
  const presentPush = followsPushPresent(appInfo);
  const [isPokeOpen, setIsPokeOpen] = useState(false);
  // 처음 받은 목록은 기준으로만 삼는다. 앱을 열 때마다 쌓인 소식을 토스트로 띄우지 않는다.
  const knownRef = useRef<ReadonlySet<string>>(undefined);

  useEffect(() => {
    if (!data) return;
    const known = knownRef.current;
    knownRef.current = new Set(data.items.map(inboxItemKey));
    if (!known) return;
    // 한꺼번에 여러 개가 와도 토스트는 하나씩 덮어써서 가장 최근 것만 띄운다. 나머지는 모아보기에 남아 있다.
    const [latest] = itemsToToast(data.items, known, Date.now(), { pushPermission, quietPush, presentPush, muted, nightQuiet });
    // 채팅을 보고 있으면 말풍선으로 이미 보여서 토스트를 겹쳐 띄우지 않는다.
    const isInView = latest !== undefined && parseRoute(latest.path).name === "chat" && parseRoute(location.pathname).name === "chat";
    if (!latest || isInView) return;
    toast(inboxToastMessage(latest), "light", <ToastChevron />, () => {
      readItem(latest.id);
      openInboxItem(latest, () => setIsPokeOpen(true));
    });
  }, [data, pushPermission, quietPush, presentPush, muted, nightQuiet, toast, readItem]);

  return isPokeOpen ? <PokeDialog partnerName={partnerName} isQuiet={isQuiet} onClose={() => setIsPokeOpen(false)} /> : null;
};
