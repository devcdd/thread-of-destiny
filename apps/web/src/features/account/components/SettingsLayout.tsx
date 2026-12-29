import { useState, type ReactNode } from "react";
import { goBackOr, type TSettingsFocus } from "@/app/router";
import { useFocusItem } from "@/shared/hooks/useFocusItem";
import { BackTitle, goUpTo, PageHeader } from "@/shared/ui/PageHeader";

/** 설정과 그 안쪽 화면의 틀 */
export const SettingsScreen = ({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) => (
  <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
    <PageHeader>
      <BackTitle title={title} onBack={onBack} />
    </PageHeader>
    <div className="mt-2 flex flex-col gap-4">{children}</div>
  </main>
);

export const SettingsCard = ({ children }: { children: ReactNode }) => <div className="rounded-3xl border border-line bg-card px-5">{children}</div>;

/** label이 없으면 이름 줄 없이 내용만 둔다. 스위치처럼 이름을 안에 들고 있는 칸이 쓴다 */
export const Row = ({ id, label, action, children }: { id?: string; label?: string; action?: ReactNode; children: ReactNode }) => (
  <div id={id} className="border-b border-line py-4 last:border-b-0">
    {label !== undefined && (
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-[0.85rem] text-muted">{label}</p>
        {action}
      </div>
    )}
    {children}
  </div>
);

/** 안쪽 화면에서 설정으로 돌아간다. 할 일 목록이나 받은 소식에서 바로 들어왔으면 보던 화면으로 돌아간다 */
export const useSettingsBack = (focus?: TSettingsFocus) => {
  // focus는 내려간 뒤 주소에서 빠져서 처음 값을 둔다.
  const [isFromLink] = useState(focus !== undefined);
  return isFromLink ? goBackOr("/settings") : () => goUpTo("/settings");
};

export const rowIdOf = (focus: string) => `settings-${focus}`;
// 설정의 칸은 서버에서 받는 목록이 아니라 늘 그려져 있다.
const ALWAYS_SHOWN = { isFetching: false, dataUpdatedAt: 0, errorUpdatedAt: 0, refetch: () => undefined };

/** 주소의 ?focus=로 받은 칸까지 내려가 잠깐 강조한다. 그 칸에는 rowIdOf로 만든 id를 단다 */
export const useSettingsFocus = (focus?: TSettingsFocus) => {
  useFocusItem({ id: focus, param: "focus", stateOf: () => "shown", query: ALWAYS_SHOWN, elementId: rowIdOf });
};
