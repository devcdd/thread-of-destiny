import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { setPushMuted, setQuietMode, type IMe, type TPushKind } from "../api";
import { haptic } from "../haptics";
import { getAppInfo, nativeApp, supports, type IAppInfo } from "../nativeApp";
import { registerPush } from "../push";
import { queryKeys, useMe } from "../queries";
import { IS_NATIVE_SHELL } from "../shell";
import { Button, ChevronIcon, cx } from "./ui";

const PERMISSION_LABELS: Record<IAppInfo["pushPermission"], string> = {
  authorized: "이 기기에서 알림을 받고 있어요",
  provisional: "이 기기에서 알림을 조용히 받고 있어요",
  ephemeral: "이 기기에서 알림을 받고 있어요",
  denied: "이 기기의 알림이 꺼져 있어요. 받으려면 설정에서 켜 주세요.",
  notDetermined: "이 기기에서 알림을 받을지 아직 정하지 않았어요",
};

/** 화면별로 묶는다. 종류가 하나뿐인 묶음은 펼치지 않고 스위치 하나로 둔다 */
const GROUPS: { label: string; kinds: { kind: TPushKind; label: string }[] }[] = [
  { label: "콕 찌르기", kinds: [{ kind: "poke", label: "콕 찌르기" }] },
  { label: "선물", kinds: [{ kind: "gift", label: "받은 선물" }] },
  { label: "연인 키우기", kinds: [{ kind: "pet", label: "배고픔, 수면부족, 심심함" }] },
  {
    label: "지도",
    kinds: [
      { kind: "map", label: "실 위에서 만났을 때" },
      { kind: "flag", label: "깃발을 꽂았을 때" },
    ],
  },
  {
    label: "끄적끄적",
    kinds: [
      { kind: "diary", label: "상대의 끄적끄적" },
      { kind: "comment", label: "댓글" },
      { kind: "like", label: "하트" },
    ],
  },
  {
    label: "정하자",
    kinds: [
      { kind: "question", label: "새 질문" },
      { kind: "answer", label: "상대의 답" },
      { kind: "chat", label: "대화" },
    ],
  },
  { label: "버킷리스트", kinds: [{ kind: "bucket", label: "새 버킷리스트와 이룬 것" }] },
  { label: "먹도감", kinds: [{ kind: "food", label: "새로 담은 음식과 먹은 음식" }] },
  {
    label: "캘린더",
    kinds: [
      { kind: "schedule", label: "상대가 등록한 일정" },
      { kind: "reminder", label: "일정 알림" },
    ],
  },
];

// 손잡이 위치는 글꼴 설정에 따라 크기가 바뀌는 트랙(rem)에 맞춰 오른쪽 끝에서 손잡이 폭과 여백을 뺀다.
const SwitchTrack = ({ checked }: { checked: boolean }) => (
  <span className={cx("relative block h-6 w-10 shrink-0 rounded-full transition-colors", checked ? "bg-thread" : "bg-line")}>
    <span
      className={cx("absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left]", checked ? "left-[calc(100%-1.25rem-0.125rem)]" : "left-0.5")}
    />
  </span>
);

const Switch = ({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled: boolean; onChange: () => void }) => (
  <button
    type="button"
    role="switch"
    aria-label={label}
    aria-checked={checked}
    disabled={disabled}
    onClick={onChange}
    className="shrink-0 enabled:active:opacity-60 disabled:opacity-60"
  >
    <SwitchTrack checked={checked} />
  </button>
);

/** 이름까지 줄 전체가 스위치라 글자를 눌러도 켜고 끈다 */
const Toggle = ({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled: boolean; onChange: () => void }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={onChange}
    className="flex w-full items-center justify-between gap-2 py-1.5 text-left enabled:active:opacity-60 disabled:opacity-60"
  >
    <span>{label}</span>
    <SwitchTrack checked={checked} />
  </button>
);

/** 묶음 스위치는 하나라도 켜져 있으면 켜진 것으로 보이고, 누르면 묶음 전체를 같이 켜거나 끈다 */
const ToggleGroup = ({
  group,
  muted,
  disabled,
  onChange,
}: {
  group: (typeof GROUPS)[number];
  muted: TPushKind[];
  disabled: boolean;
  onChange: (kinds: TPushKind[], on: boolean) => void;
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const onCount = group.kinds.filter(({ kind }) => !muted.includes(kind)).length;
  const summary = onCount === group.kinds.length ? "모두 받기" : onCount === 0 ? "모두 끔" : `${group.kinds.length}개 중 ${onCount}개 받기`;
  return (
    <div>
      <div className="flex items-center gap-2 py-1.5">
        <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen(open => !open)} className="flex min-w-0 flex-1 items-center gap-1 text-left">
          <span>{group.label}</span>
          <span className="text-[0.8rem] text-muted">{summary}</span>
          <span className={cx("ml-auto text-muted transition-transform", isOpen ? "-rotate-90" : "rotate-90")}>
            <ChevronIcon direction="right" />
          </span>
        </button>
        <Switch
          label={`${group.label} 알림 모두`}
          checked={onCount > 0}
          disabled={disabled}
          onChange={() => onChange(group.kinds.map(({ kind }) => kind), onCount === 0)}
        />
      </div>
      {isOpen && (
        <div className="mb-1 ml-1 flex flex-col border-l-2 border-line pl-3">
          {group.kinds.map(({ kind, label }) => (
            <Toggle
              key={kind}
              label={label}
              checked={!muted.includes(kind)}
              disabled={disabled}
              onChange={() => onChange([kind], muted.includes(kind))}
            />
          ))}
        </div>
      )}
    </div>
  );
};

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

  const toggle = (kinds: TPushKind[], on: boolean) => {
    const rest = muted.filter(each => !kinds.includes(each));
    const next = on ? rest : [...rest, ...kinds];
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
      {!IS_NATIVE_SHELL && <p className="mb-2 text-[0.85rem] break-keep text-muted">알림은 iOS 앱에서 알림을 켠 기기로만 가요.</p>}
      <div className="flex flex-col">
        {GROUPS.map(group => {
          const only = group.kinds.length === 1 ? group.kinds[0] : undefined;
          return only ? (
            <Toggle
              key={group.label}
              label={group.label}
              checked={!muted.includes(only.kind)}
              disabled={isSaving}
              onChange={() => toggle([only.kind], muted.includes(only.kind))}
            />
          ) : (
            <ToggleGroup key={group.label} group={group} muted={muted} disabled={isSaving} onChange={toggle} />
          );
        })}
      </div>
      {error && <p className="mt-1 text-[0.85rem] text-thread">{error}</p>}
    </Row>
  );
};

/**
 * 살금살금 모드. 켜 두면 내가 무엇을 해도 상대에게 푸시가 가지 않는다. 게이지 경고와 일정 미리 알림은 내 행동에서 나온 알림이 아니라서 그대로 간다.
 * 기록은 그대로 남아서 상대가 앱을 열면 평소처럼 보인다
 */
export const QuietModeRow = ({ Row }: { Row: (props: { label: string; children: ReactNode }) => ReactNode }) => {
  const me = useMe().data;
  const queryClient = useQueryClient();
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string>();
  if (!me?.couple) return null;
  const isOn = me.quietMode ?? false;

  const toggle = () => {
    const previous = me;
    haptic("selection");
    setError(undefined);
    setIsSaving(true);
    queryClient.setQueryData<IMe>(queryKeys.me, { ...me, quietMode: !isOn });
    setQuietMode(!isOn)
      .catch(reason => {
        queryClient.setQueryData(queryKeys.me, previous);
        setError(reason instanceof Error ? reason.message : String(reason));
      })
      .finally(() => setIsSaving(false));
  };

  return (
    <Row label="살금살금 모드">
      <Toggle label={isOn ? "켜져 있어요" : "꺼져 있어요"} checked={isOn} disabled={isSaving} onChange={toggle} />
      <p className="mt-1 text-[0.85rem] break-keep text-muted">
        내가 하는 모든 행위에 대한 알림이 가지 않아요.
      </p>
      {error && <p className="mt-1 text-[0.85rem] text-thread">{error}</p>}
    </Row>
  );
};
