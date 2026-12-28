import { useEffect, useState, type ReactNode } from "react";
import { type TPushKind } from "@/shared/api/types";
import { haptic } from "@/shared/lib/haptics";
import { useSetNightQuietMutation, useSetPushMutedMutation, useSetQuietModeMutation } from "@/features/account/mutations";
import { nativeApp, supports, type IAppInfo } from "@/shared/lib/nativeApp";
import { useAppInfo } from "@/shared/hooks/useAppInfo";
import { registerPush } from "@/features/account/push";
import { AddToHomeScreen } from "@/features/onboarding/components/OpenInApp";
import { useMe } from "@/features/account/queries";
import { IS_NATIVE_SHELL } from "@/shared/lib/shell";
import { Toggle } from "@/shared/ui/Toggle";
import { Button, ChevronIcon, cx } from "@/shared/ui/ui";

type TRow = (props: { label?: string; children: ReactNode }) => ReactNode;

const PERMISSION_LABELS: Record<IAppInfo["pushPermission"], string> = {
  authorized: "이 기기에서 알림을 받고 있어요",
  provisional: "이 기기에서 알림을 조용히 받고 있어요",
  ephemeral: "이 기기에서 알림을 받고 있어요",
  denied: "기기 알림이 꺼져 있어서 지금은 아무 알림도 오지 않아요. 받으려면 기기 설정에서 켜 주세요.",
  notDetermined: "이 기기에서 알림을 받을지 아직 정하지 않았어요",
};

/** 화면별로 묶는다. 종류가 하나뿐인 묶음은 펼치지 않고 스위치 하나로 두고, 종류 이름을 그 아래 설명으로 쓴다 */
const GROUPS: { label: string; kinds: { kind: TPushKind; label: string }[] }[] = [
  { label: "콕 찌르기", kinds: [{ kind: "poke", label: "상대가 나를 콕 찔렀을 때" }] },
  { label: "선물", kinds: [{ kind: "gift", label: "받은 선물" }] },
  { label: "연인 키우기", kinds: [{ kind: "pet", label: "배고픔, 수면부족, 심심함과 상대가 보낸 소식" }] },
  {
    label: "지도",
    kinds: [
      { kind: "map", label: "찾아가기 출발, 만남, 도착" },
      { kind: "flag", label: "꽂거나 수정하거나 뽑은 깃발" },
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
    label: "소곤소곤",
    kinds: [
      { kind: "question", label: "정하자의 새 질문과 수정한 질문" },
      { kind: "answer", label: "정하자와 밸런스게임의 답" },
      { kind: "chat", label: "채팅과 질문 안의 대화" },
    ],
  },
  { label: "버킷리스트", kinds: [{ kind: "bucket", label: "새로 담거나 이룬 것, 수정하거나 지운 것" }] },
  { label: "먹도감", kinds: [{ kind: "food", label: "새로 추가하거나 먹은 음식, 수정하거나 지운 음식" }] },
  { label: "놀도감", kinds: [{ kind: "play", label: "새로 추가하거나 본 영화, 시리즈, 공연, 전시회, 수정하거나 지운 것" }] },
  { label: "네컷", kinds: [{ kind: "booth", label: "상대가 만든 네컷과 같이 찍기 소식" }] },
  {
    label: "캘린더",
    kinds: [
      { kind: "schedule", label: "상대가 등록하거나 수정하거나 지운 일정" },
      { kind: "reminder", label: "일정 알림" },
      { kind: "anniversary", label: "기념일 알림" },
    ],
  },
];

// 여러 종류 묶음의 자세히 버튼 자리. 종류가 하나인 줄도 같은 폭을 비워서 스위치가 한 줄로 선다.
const EXPAND_SLOT = "w-10 shrink-0";

/** 줄 전체가 묶음 스위치다. 하나라도 켜져 있으면 켜진 것으로 보이고, 누르면 묶음 전체를 같이 켜거나 끈다. 종류별 스위치는 자세히를 눌러 펼친다 */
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
  const panelId = `push-group-${group.kinds[0]?.kind}`;
  return (
    <div>
      <div className="flex items-center gap-1">
        <Toggle
          label={group.label}
          hint={summary}
          checked={onCount > 0}
          disabled={disabled}
          onChange={() => onChange(group.kinds.map(({ kind }) => kind), onCount === 0)}
        />
        <button
          type="button"
          aria-label={`${group.label} 알림 자세히`}
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={() => setIsOpen(open => !open)}
          className={cx(EXPAND_SLOT, "flex h-11 items-center justify-center rounded-full text-muted hover:bg-paper hover:text-ink active:opacity-60")}
        >
          <span className={cx("transition-transform", isOpen ? "-rotate-90" : "rotate-90")}>
            <ChevronIcon direction="right" />
          </span>
        </button>
      </div>
      {isOpen && (
        <div id={panelId} className="mb-1 ml-1 flex flex-col border-l-2 border-line pl-3">
          {group.kinds.map(({ kind, label }) => (
            <div key={kind} className="flex items-center gap-1">
              <Toggle label={label} checked={!muted.includes(kind)} disabled={disabled} onChange={() => onChange([kind], muted.includes(kind))} />
              <span aria-hidden className={EXPAND_SLOT} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/** 앱에서는 기기 알림 권한도 보여 준다. 웹은 브라우저 푸시가 없어서 종류별 설정만 있고, 콕 찌르기 토스트가 이 값을 따른다 */
export const NotificationRow = ({ Row }: { Row: TRow }) => {
  const me = useMe().data;
  // 설정 앱에 다녀오면 바뀐 권한을 다시 읽는다.
  const { info, refresh } = useAppInfo();
  const [canOpenSettings, setCanOpenSettings] = useState(false);
  const pushMuted = useSetPushMutedMutation();
  const nightQuiet = useSetNightQuietMutation();
  const isSaving = pushMuted.isPending;
  const saveError = pushMuted.error ?? nightQuiet.error;

  useEffect(() => {
    void supports("openSettings").then(setCanOpenSettings);
  }, []);

  if (!me?.couple) return null;
  const muted = me.pushMuted ?? [];
  // 권한을 거절했으면 아래 스위치가 켜져 있어도 아무 알림도 오지 않아서, 받는 것처럼 보이지 않게 흐리게 둔다.
  const isDenied = info?.pushPermission === "denied";

  const toggle = (kinds: TPushKind[], on: boolean) => {
    const rest = muted.filter(each => !kinds.includes(each));
    const next = on ? rest : [...rest, ...kinds];
    haptic("selection");
    pushMuted.mutate(next);
  };

  return (
    <Row label="내가 받을 알림">
      {info && canOpenSettings && (
        <div className={cx("mb-3", isDenied && "rounded-2xl bg-thread/10 px-4 py-3")}>
          <p className={cx("mb-2 text-[0.9rem] break-keep", isDenied && "text-thread-strong")}>{PERMISSION_LABELS[info.pushPermission]}</p>
          {info.pushPermission === "notDetermined" ? (
            <Button onClick={() => void registerPush().then(refresh)}>알림 켜기</Button>
          ) : (
            <button
              type="button"
              onClick={() => void nativeApp.openSettings("notifications")}
              className={cx("relative py-1 text-[0.9rem] font-bold after:absolute after:inset-x-0 after:-inset-y-2 active:opacity-60", isDenied ? "text-thread-strong" : "text-thread")}
            >
              기기 알림 설정 열기
            </button>
          )}
        </div>
      )}
      {!IS_NATIVE_SHELL && <p className="mb-2 text-[0.85rem] break-keep text-muted">푸시 알림은 앱에서 알림을 켠 기기로만 가요. 여기서 끄면 이 화면에 잠깐 뜨는 소식도 같이 꺼져요.</p>}
      <AddToHomeScreen className="mb-2" />
      <div className={cx("flex flex-col transition-opacity", isDenied && "opacity-50")}>
        {GROUPS.map(group => {
          const only = group.kinds.length === 1 ? group.kinds[0] : undefined;
          return only ? (
            <div key={group.label} className="flex items-center gap-1">
              <Toggle
                label={group.label}
                hint={only.label}
                checked={!muted.includes(only.kind)}
                disabled={isSaving}
                onChange={() => toggle([only.kind], muted.includes(only.kind))}
              />
              <span aria-hidden className={EXPAND_SLOT} />
            </div>
          ) : (
            <ToggleGroup key={group.label} group={group} muted={muted} disabled={isSaving} onChange={toggle} />
          );
        })}
        <div className="mt-2 flex items-center gap-1 border-t border-line pt-2">
          <Toggle
            label="밤에는 조용히 받기"
            hint="밤 12시부터 아침 8시까지 온 것은 받은 소식에만 남겨요. 일정 알림은 그대로 와요."
            checked={me.nightQuiet ?? false}
            disabled={nightQuiet.isPending}
            onChange={() => {
              haptic("selection");
              nightQuiet.mutate(!me.nightQuiet);
            }}
          />
          <span aria-hidden className={EXPAND_SLOT} />
        </div>
      </div>
      {saveError && <p className="mt-1 text-[0.85rem] text-thread">{saveError.message}</p>}
    </Row>
  );
};

/**
 * 살금살금 모드. 켜 두면 내가 무엇을 해도 상대에게 푸시가 가지 않고 받은 소식에도 남지 않는다. 게이지 경고와 일정 미리 알림은 내 행동에서 나온 알림이 아니라서,
 * 탈퇴 신청은 상대가 꼭 알아야 해서 그대로 간다.
 * 기록은 그대로 남아서 상대가 앱을 열면 평소처럼 보인다. 콕 찌르기는 상대가 앱을 보고 있어도 화면에 뜨지 않는다. 내가 받는 알림 목록과 헷갈리지 않게 우리 둘 묶음에 둔다
 */
export const QuietModeRow = ({ Row }: { Row: TRow }) => {
  const me = useMe().data;
  const quietMode = useSetQuietModeMutation();
  if (!me?.couple) return null;
  const isOn = me.quietMode ?? false;
  const partnerName = me.partner?.nickname ?? "상대";

  const toggle = () => {
    haptic("selection");
    quietMode.mutate(!isOn);
  };

  return (
    <Row>
      <Toggle label="살금살금 모드" checked={isOn} disabled={quietMode.isPending} onChange={toggle} />
      <p className="mt-1 text-[0.85rem] break-keep text-muted">
        켜 두면 내가 글을 쓰거나 콕 찔러도 {partnerName}님에게 알림이 가지 않고 받은 소식에도 남지 않아요. 글은 평소처럼 보이고, 콕 찌른 것은 화면에도 뜨지 않아요.
      </p>
      {quietMode.error && <p className="mt-1 text-[0.85rem] text-thread">{quietMode.error.message}</p>}
    </Row>
  );
};
