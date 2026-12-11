import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  adminCreateSpecialDay,
  adminDeleteSpecialDay,
  adminUpdateSpecialDay,
  getAdminSpecialDays,
  type IAdminSpecialDay,
  type TSpecialDayInput,
} from "../../api";
import { josa } from "../../josa";
import { queryKeys } from "../../queries";
import { useToast } from "../Toast";
import { Button, cx, Segmented } from "../ui";
import { ConfirmModal } from "./ConfirmModal";

const specialDaysKey = [...queryKeys.admin, "special-days"] as const;

const FIELD = "mt-1 block h-11 w-full rounded-xl border border-line bg-card px-3 text-[0.9rem] text-ink outline-none focus:border-ink/40";

const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1);

// 2월 29일도 고를 수 있게 윤년 기준으로 센다. 그해에 없는 날은 서버가 건너뛴다.
const daysIn = (month: number) => new Date(2024, month, 0).getDate();

const whenOf = (day: IAdminSpecialDay) => (day.sourceName !== null ? `천문연 '${day.sourceName}'` : `매년 ${day.month}월 ${day.day}일`);

const errorText = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));

/** 모든 커플의 캘린더에 보이는 기념일과 잡절. 사용자가 캘린더 설정에서 기념일 표시를 켜야 보인다 */
export const AdminSpecialDays = () => {
  const query = useQuery({ queryKey: specialDaysKey, queryFn: getAdminSpecialDays });
  // undefined는 닫힘, null은 새로 추가, id는 그 기념일 고치기
  const [editing, setEditing] = useState<string | null>();
  const [deleting, setDeleting] = useState<IAdminSpecialDay>();
  const [busyId, setBusyId] = useState<string>();
  const queryClient = useQueryClient();
  const toast = useToast();
  // 사용자 캘린더도 바로 바뀌게 일정 목록을 다시 받는다.
  const refresh = () =>
    Promise.all([queryClient.invalidateQueries({ queryKey: queryKeys.admin }), queryClient.invalidateQueries({ queryKey: ["schedules"] })]);

  if (query.isPending) return <p className="text-muted">불러오는 중</p>;
  if (query.isError) return <p className="text-[0.9rem] text-thread">{query.error.message}</p>;
  const { days, sourceNames } = query.data;

  const toggle = (day: IAdminSpecialDay) => {
    setBusyId(day.id);
    adminUpdateSpecialDay(day.id, { name: day.name, month: day.month, day: day.day, sourceName: day.sourceName, enabled: !day.enabled })
      .then(refresh)
      .catch(reason => toast(errorText(reason), "error"))
      .finally(() => setBusyId(undefined));
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[0.85rem] break-keep text-muted">
        모든 커플의 캘린더에 같이 보여요. 사용자가 캘린더 설정에서 기념일 표시를 켜야 보이고, 처음에는 꺼져 있어요.
      </p>
      {editing === null ? (
        <SpecialDayEditor sourceNames={sourceNames} onDone={() => setEditing(undefined)} onSaved={refresh} />
      ) : (
        <Button className="self-start" onClick={() => setEditing(null)}>
          기념일 추가
        </Button>
      )}
      <ul className="flex flex-col gap-2">
        {days.map(day =>
          editing === day.id ? (
            <li key={day.id}>
              <SpecialDayEditor day={day} sourceNames={sourceNames} onDone={() => setEditing(undefined)} onSaved={refresh} />
            </li>
          ) : (
            <li key={day.id} className={cx("flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3", !day.enabled && "opacity-60")}>
              <input
                type="checkbox"
                aria-label={`${day.name} 보이기`}
                checked={day.enabled}
                disabled={busyId === day.id}
                onChange={() => toggle(day)}
                className="size-4 shrink-0 accent-ink"
              />
              <span className="min-w-0 flex-1">
                <span className="block font-bold">{day.name}</span>
                <span className="block text-[0.8rem] text-muted">
                  {whenOf(day)} · {day.next ? `다음 ${day.next}` : "아직 날짜를 받지 못했어요"}
                </span>
              </span>
              <Button size="sm" onClick={() => setEditing(day.id)}>
                고치기
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setDeleting(day)}>
                지우기
              </Button>
            </li>
          ),
        )}
      </ul>
      {deleting && (
        <ConfirmModal
          title="기념일 지우기"
          confirmLabel="지우기"
          onClose={() => setDeleting(undefined)}
          onConfirm={async () => {
            await adminDeleteSpecialDay(deleting.id);
            await refresh();
            toast(`${josa(deleting.name, "을", "를")} 지웠어요`);
          }}
        >
          {josa(deleting.name, "을", "를")} 지웁니다. 모든 커플의 캘린더에서 바로 사라집니다. 잠깐 숨기기만 하려면 체크를 끄세요.
        </ConfirmModal>
      )}
    </div>
  );
};

type TKind = "fixed" | "source";

const SpecialDayEditor = ({
  day,
  sourceNames,
  onDone,
  onSaved,
}: {
  day?: IAdminSpecialDay;
  sourceNames: string[];
  onDone: () => void;
  onSaved: () => Promise<unknown>;
}) => {
  const toast = useToast();
  const [name, setName] = useState(day?.name ?? "");
  const [kind, setKind] = useState<TKind>(day?.sourceName != null ? "source" : "fixed");
  const [month, setMonth] = useState(day?.month ?? 1);
  const [date, setDate] = useState(day?.day ?? 1);
  const [sourceName, setSourceName] = useState(day?.sourceName ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string>();

  const input: TSpecialDayInput =
    kind === "fixed" ? { name, month, day: Math.min(date, daysIn(month)), sourceName: null } : { name, month: null, day: null, sourceName };

  const save = async () => {
    setIsSaving(true);
    setError(undefined);
    try {
      await (day ? adminUpdateSpecialDay(day.id, input) : adminCreateSpecialDay(input));
      await onSaved();
      toast(`${josa(name.trim(), "을", "를")} 저장했어요`);
      onDone();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-ink/40 bg-card px-4 py-3">
      <label className="block text-[0.85rem] text-muted">
        이름
        <input value={name} maxLength={20} onChange={event => setName(event.target.value)} placeholder="예: 빼빼로데이" className={FIELD} />
      </label>
      <Segmented
        options={[
          { id: "fixed", label: "매년 같은 날" },
          { id: "source", label: "천문연 목록에서 고르기" },
        ]}
        value={kind}
        onChange={setKind}
      />
      {kind === "fixed" ? (
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-[0.85rem] text-muted">
            월
            <select value={month} onChange={event => setMonth(Number(event.target.value))} className={FIELD}>
              {MONTHS.map(m => (
                <option key={m} value={m}>
                  {m}월
                </option>
              ))}
            </select>
          </label>
          <label className="block text-[0.85rem] text-muted">
            일
            <select value={Math.min(date, daysIn(month))} onChange={event => setDate(Number(event.target.value))} className={FIELD}>
              {Array.from({ length: daysIn(month) }, (_, index) => index + 1).map(d => (
                <option key={d} value={d}>
                  {d}일
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : (
        <label className="block text-[0.85rem] text-muted">
          천문연 기념일과 잡절
          <select value={sourceName} onChange={event => setSourceName(event.target.value)} className={FIELD}>
            <option value="">고르세요</option>
            {/* 지금 고른 이름이 목록에서 빠졌어도 그대로 보이게 둔다. */}
            {sourceName && !sourceNames.includes(sourceName) && <option value={sourceName}>{sourceName}</option>}
            {sourceNames.map(source => (
              <option key={source} value={source}>
                {source}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-[0.8rem] break-keep">음력처럼 해마다 날짜가 바뀌는 날은 여기서 골라요. 날짜는 서버가 천문연에서 받아요.</span>
          {sourceNames.length === 0 && <span className="mt-1 block text-[0.8rem] text-thread">천문연 목록을 아직 받지 못했어요. 서버의 HOLIDAY_API_KEY를 확인해 주세요.</span>}
        </label>
      )}
      {error && <p className="text-[0.85rem] text-thread">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button onClick={onDone} disabled={isSaving}>
          취소
        </Button>
        <Button variant="primary" disabled={isSaving || !name.trim() || (kind === "source" && !sourceName)} onClick={() => void save()}>
          {isSaving ? "저장하는 중" : "저장"}
        </Button>
      </div>
    </article>
  );
};
