import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { getAdminTrends, type IAdminTrendDay } from "@/features/admin/api";
import { queryKeys } from "@/shared/api/queryClient";
import { cx } from "@/shared/ui/ui";

type TTrendKey = "signUps" | "active" | "deleted";

// 단위와 크기가 다른 세 값을 한 축에 겹치지 않고 같은 날짜 축의 작은 그래프 셋으로 나눈다.
const SERIES: { key: TTrendKey; title: string }[] = [
  { key: "active", title: "일별 접속자" },
  { key: "signUps", title: "일별 가입" },
  { key: "deleted", title: "일별 계정 삭제" },
];

const shortDay = (day: string) => `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`;

/** 최근 30일 추이. 가입 수는 지금 남아 있는 계정만 센다 */
export const AdminTrends = () => {
  const trends = useQuery({ queryKey: [...queryKeys.admin, "trends"], queryFn: getAdminTrends });
  if (trends.isPending) return <p className="text-muted">불러오는 중</p>;
  if (trends.isError) return <p className="text-[0.9rem] text-thread">{trends.error.message}</p>;
  const days = trends.data;
  return (
    <div className="flex flex-col gap-3">
      {SERIES.map(series => (
        <TrendChart key={series.key} title={series.title} days={days} valueOf={day => day[series.key]} />
      ))}
      <details className="rounded-2xl border border-line bg-card px-4 py-3 text-[0.85rem]">
        <summary className="cursor-pointer text-muted">표로 보기</summary>
        <table className="mt-2 w-full tabular-nums">
          <thead>
            <tr className="text-left text-muted">
              <th className="py-1 font-normal">날짜</th>
              <th className="py-1 text-right font-normal">접속</th>
              <th className="py-1 text-right font-normal">가입</th>
              <th className="py-1 text-right font-normal">삭제</th>
            </tr>
          </thead>
          <tbody>
            {[...days].reverse().map(day => (
              <tr key={day.day} className="border-t border-line">
                <td className="py-1">{day.day}</td>
                <td className="py-1 text-right">{day.active}</td>
                <td className="py-1 text-right">{day.signUps}</td>
                <td className="py-1 text-right">{day.deleted}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
};

const TrendChart = ({ title, days, valueOf }: { title: string; days: IAdminTrendDay[]; valueOf: (day: IAdminTrendDay) => number }) => {
  const [hovered, setHovered] = useState<IAdminTrendDay>();
  const values = days.map(valueOf);
  const peak = Math.max(1, ...values);
  const total = values.reduce((sum, value) => sum + value, 0);
  const shown = hovered ?? days[days.length - 1];
  return (
    <figure className="rounded-2xl border border-line bg-card px-4 py-3">
      <figcaption className="flex items-baseline justify-between gap-3 text-[0.85rem]">
        <span className="font-bold">{title}</span>
        <span className="text-muted tabular-nums">
          {shown ? `${shortDay(shown.day)} ${valueOf(shown)}` : ""} · 30일 합계 {total}
        </span>
      </figcaption>
      <div className="relative mt-3 h-24" onMouseLeave={() => setHovered(undefined)}>
        <div aria-hidden className="absolute inset-x-0 bottom-0 border-t border-line" />
        <div className="absolute inset-0 flex items-end gap-0.5">
          {days.map(day => {
            const value = valueOf(day);
            return (
              <button
                key={day.day}
                type="button"
                aria-label={`${day.day} ${value}`}
                onMouseEnter={() => setHovered(day)}
                onFocus={() => setHovered(day)}
                onClick={() => setHovered(day)}
                className="group flex h-full min-w-0 flex-1 items-end outline-none"
              >
                <span
                  className={cx(
                    "block w-full rounded-t-[4px] bg-thread/70 transition-colors group-hover:bg-thread group-focus-visible:bg-thread",
                    hovered?.day === day.day && "bg-thread",
                  )}
                  style={{ height: value === 0 ? 0 : `max(2px, ${(value / peak) * 100}%)` }}
                />
              </button>
            );
          })}
        </div>
      </div>
      <div className="mt-1 flex justify-between text-[0.7rem] text-muted tabular-nums">
        <span>{days[0] && shortDay(days[0].day)}</span>
        <span>최고 {peak === 1 && values.every(value => value === 0) ? 0 : peak}</span>
        <span>{days[days.length - 1] && shortDay(days[days.length - 1]!.day)}</span>
      </div>
    </figure>
  );
};
