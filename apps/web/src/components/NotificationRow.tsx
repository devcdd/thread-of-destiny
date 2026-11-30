import { useEffect, useState, type ReactNode } from "react";
import { getAppInfo, nativeApp, supports, type IAppInfo } from "../nativeApp";
import { registerPush } from "../push";
import { Button } from "./ui";

const LABELS: Record<IAppInfo["pushPermission"], string> = {
  authorized: "켜져 있어요",
  provisional: "조용히 받고 있어요",
  ephemeral: "켜져 있어요",
  denied: "꺼져 있어요. 콕 찌르기와 새 글 알림을 받으려면 설정에서 켜 주세요.",
  notDetermined: "아직 정하지 않았어요",
};

/** 앱에서만 보인다. 웹은 브라우저 푸시를 쓰지 않고 화면을 보는 동안 토스트로만 알린다 */
export const NotificationRow = ({ Row }: { Row: (props: { label: string; children: ReactNode }) => ReactNode }) => {
  const [info, setInfo] = useState<IAppInfo>();
  const [canOpenSettings, setCanOpenSettings] = useState(false);

  useEffect(() => {
    const refresh = () => void getAppInfo({ fresh: true }).then(setInfo);
    refresh();
    void supports("openSettings").then(setCanOpenSettings);
    // 설정 앱에 다녀오면 바뀐 상태를 다시 읽는다.
    const handleVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", handleVisible);
    return () => document.removeEventListener("visibilitychange", handleVisible);
  }, []);

  if (!info || !canOpenSettings) return null;
  const status = info.pushPermission;
  return (
    <Row label="알림">
      <p className="mb-2 text-[0.9rem]">{LABELS[status]}</p>
      {status === "notDetermined" ? (
        <Button onClick={() => void registerPush().then(() => getAppInfo({ fresh: true }).then(setInfo))}>알림 켜기</Button>
      ) : (
        <Button variant="ghost" onClick={() => void nativeApp.openSettings("notifications")}>
          알림 설정 열기
        </Button>
      )}
    </Row>
  );
};
