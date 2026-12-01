import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { setPushMuted, type IMe, type TPushKind } from "../api";
import { haptic } from "../haptics";
import { getAppInfo, nativeApp, supports, type IAppInfo } from "../nativeApp";
import { registerPush } from "../push";
import { queryKeys, useMe } from "../queries";
import { Button, cx } from "./ui";

const PERMISSION_LABELS: Record<IAppInfo["pushPermission"], string> = {
  authorized: "이 기기에서 알림을 받고 있어요",
  provisional: "이 기기에서 알림을 조용히 받고 있어요",
  ephemeral: "이 기기에서 알림을 받고 있어요",
  denied: "이 기기의 알림이 꺼져 있어요. 받으려면 설정에서 켜 주세요.",
  notDetermined: "이 기기에서 알림을 받을지 아직 정하지 않았어요",
};

const KINDS: { kind: TPushKind; label: string }[] = [
  { kind: "poke", label: "콕 찌르기" },
  { kind: "question", label: "새 질문" },
  { kind: "diary", label: "상대의 일상 기록" },
  { kind: "comment", label: "댓글과 대화" },
  { kind: "schedule", label: "새 일정" },
];

const Toggle = ({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled: boolean; onChange: () => void }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={onChange}
    className="flex w-full items-center justify-between py-1.5 text-left disabled:opacity-60"
  >
    <span>{label}</span>
    <span className={cx("relative h-6 w-10 shrink-0 rounded-full transition-colors", checked ? "bg-thread" : "bg-line")}>
      <span className={cx("absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left]", checked ? "left-[18px]" : "left-0.5")} />
    </span>
  </button>
);

/** 앱에서는 기기 알림 권한도 보여 준다. 웹은 브라우저 푸시가 없어서 종류별 설정만 있고, 콕 찌르기 토스트가 이 값을 따른다 */
export const NotificationRow = ({ Row }: { Row: (props: { label: string; children: ReactNode }) => ReactNode }) => {
  const me = useMe().data;
  const queryClient = useQueryClient();
  const [info, setInfo] = useState<IAppInfo>();
  const [canOpenSettings, setCanOpenSettings] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    const refresh = () => void getAppInfo({ fresh: true }).then(setInfo);
    refresh();
    void supports("openSettings").then(setCanOpenSettings);
    // 설정 앱에 다녀오면 바뀐 권한을 다시 읽는다.
    const handleVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", handleVisible);
    return () => document.removeEventListener("visibilitychange", handleVisible);
  }, []);

  if (!me?.couple) return null;
  const muted = me.pushMuted ?? [];

  const toggle = (kind: TPushKind) => {
    const next = muted.includes(kind) ? muted.filter(each => each !== kind) : [...muted, kind];
    const previous = me;
    haptic("selection");
    setError(undefined);
    setIsSaving(true);
    queryClient.setQueryData<IMe>(queryKeys.me, { ...me, pushMuted: next });
    setPushMuted(next)
      .catch(reason => {
        queryClient.setQueryData(queryKeys.me, previous);
        setError(reason instanceof Error ? reason.message : String(reason));
      })
      .finally(() => setIsSaving(false));
  };

  return (
    <Row label="알림">
      {info && canOpenSettings && (
        <div className="mb-3">
          <p className="mb-2 text-[0.9rem]">{PERMISSION_LABELS[info.pushPermission]}</p>
          {info.pushPermission === "notDetermined" ? (
            <Button onClick={() => void registerPush().then(() => getAppInfo({ fresh: true }).then(setInfo))}>알림 켜기</Button>
          ) : (
            <button
              type="button"
              onClick={() => void nativeApp.openSettings("notifications")}
              className="text-[0.9rem] text-[#007aff] active:opacity-50 dark:text-[#0a84ff]"
            >
              기기 알림 설정 열기
            </button>
          )}
        </div>
      )}
      <div className="flex flex-col">
        {KINDS.map(({ kind, label }) => (
          <Toggle key={kind} label={label} checked={!muted.includes(kind)} disabled={isSaving} onChange={() => toggle(kind)} />
        ))}
      </div>
      {error && <p className="mt-1 text-[0.85rem] text-thread">{error}</p>}
    </Row>
  );
};
