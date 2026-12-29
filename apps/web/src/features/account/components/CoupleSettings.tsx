import type { TSettingsFocus } from "@/app/router";
import { useUpdateBirthdayMutation, useUpdateStartedOnMutation } from "@/features/account/mutations";
import { useDraft } from "@/features/account/useDraft";
import type { IUser } from "@/shared/api/types";
import { useLeaveConfirm } from "@/shared/hooks/useLeaveConfirm";
import { errorText } from "@/shared/lib/errorText";
import { haptic } from "@/shared/lib/haptics";
import { useToast } from "@/shared/ui/Toast";
import { Button, DateInput } from "@/shared/ui/ui";
import { QuietModeRow } from "./NotificationRow";
import { Row, rowIdOf, SettingsCard, SettingsScreen, useSettingsBack, useSettingsFocus } from "./SettingsLayout";

const BirthdayField = ({ label, user, today, draft }: { label: string; user: IUser; today: string; draft: ReturnType<typeof useDraft> }) => {
  const toast = useToast();
  const saved = user.birthday ?? "";
  const birthday = useUpdateBirthdayMutation();
  const isSaving = birthday.isPending;
  const save = () =>
    birthday.mutate(
      { userId: user.id, birthday: draft.value },
      { onSuccess: () => toast(`${label === "나" ? "내" : `${label}의`} 생일을 저장했어요`), onError: () => haptic("error") },
    );
  // 토스트는 설정을 나간 뒤에도 남아 있어서, 화면이 없어도 끝을 알리게 mutateAsync로 부른다.
  const restore = () =>
    birthday.mutateAsync({ userId: user.id, birthday: saved }).then(
      () => toast("생일을 되돌렸어요"),
      (reason: unknown) => toast(errorText(reason), "error"),
    );
  const clear = () =>
    birthday.mutateAsync({ userId: user.id, birthday: "" }).then(
      () => toast("생일을 지웠어요. 누르면 되돌려요", "light", undefined, () => void restore()),
      () => haptic("error"),
    );
  return (
    <div>
      <div className="flex items-center gap-2">
        <span className="w-16 shrink-0 truncate text-[0.9rem]">{label}</span>
        <DateInput aria-label={`${label} 생일`} value={draft.value} max={today} onChange={event => draft.set(event.target.value)} />
        {draft.isDirty ? (
          <Button variant="primary" size="lg" disabled={isSaving} onClick={save}>
            {isSaving ? "저장 중" : "저장"}
          </Button>
        ) : (
          saved && (
            <Button variant="ghost" size="lg" disabled={isSaving} onClick={() => void clear()}>
              지우기
            </Button>
          )
        )}
      </div>
      {birthday.error && <p className="mt-1 text-[0.85rem] text-thread">{birthday.error.message}</p>}
    </div>
  );
};

/** today는 한국 시간 기준 오늘(YYYY-MM-DD)이다 */
export const CoupleSettings = ({ focus, user, partner, startedOn, today }: { focus?: TSettingsFocus; user: IUser; partner: IUser; startedOn: string; today: string }) => {
  const toast = useToast();
  const goBack = useSettingsBack(focus);
  useSettingsFocus(focus);
  const startedOnMutation = useUpdateStartedOnMutation();
  const birthdayMutation = useUpdateBirthdayMutation();
  const startedOnDraft = useDraft(startedOn);
  const myBirthday = useDraft(user.birthday ?? "");
  const partnerBirthday = useDraft(partner.birthday ?? "");
  const saveStartedOn = () =>
    startedOnMutation.mutate(startedOnDraft.value, {
      onSuccess: () => toast("사귄 날을 바꿨어요"),
      onError: () => haptic("error"),
    });
  const [askLeave, leaveDialog] = useLeaveConfirm(startedOnDraft.isDirty || myBirthday.isDirty || partnerBirthday.isDirty, {
    title: "바꾼 날짜를 저장하지 않았어요",
    onSave: async () => {
      if (startedOnDraft.isDirty) await startedOnMutation.mutateAsync(startedOnDraft.value);
      if (myBirthday.isDirty) await birthdayMutation.mutateAsync({ userId: user.id, birthday: myBirthday.value });
      if (partnerBirthday.isDirty) await birthdayMutation.mutateAsync({ userId: partner.id, birthday: partnerBirthday.value });
      toast("저장했어요");
    },
    onDiscard: () => [startedOnDraft, myBirthday, partnerBirthday].forEach(draft => draft.reset()),
  });

  return (
    <SettingsScreen title="우리 둘" onBack={() => askLeave(goBack)}>
      <SettingsCard>
        <Row id={rowIdOf("started-on")} label="사귄 날">
          <div className="flex items-center gap-2">
            <DateInput aria-label="사귄 날" value={startedOnDraft.value} max={today} onChange={event => startedOnDraft.set(event.target.value)} />
            {startedOnDraft.isDirty && (
              <Button variant="primary" size="lg" disabled={startedOnMutation.isPending} onClick={saveStartedOn}>
                {startedOnMutation.isPending ? "저장 중" : "저장"}
              </Button>
            )}
          </div>
          <p className="mt-2 text-[0.8rem] text-muted">두 사람 화면 모두 이 날부터 며칠째인지 세요.</p>
          {startedOnMutation.error && <p className="mt-2 text-[0.85rem] text-thread">{startedOnMutation.error.message}</p>}
        </Row>
        <Row id={rowIdOf("birthday")} label="생일">
          <div className="space-y-2">
            <BirthdayField label="나" user={user} today={today} draft={myBirthday} />
            <BirthdayField label={partner.nickname} user={partner} today={today} draft={partnerBirthday} />
          </div>
          <p className="mt-2 text-[0.8rem] text-muted">등록하면 해마다 우리 캘린더에 생일이 들어가요. 상대 생일도 여기서 넣을 수 있어요.</p>
        </Row>
      </SettingsCard>
      <SettingsCard>
        <QuietModeRow Row={Row} />
      </SettingsCard>
      {leaveDialog}
    </SettingsScreen>
  );
};
