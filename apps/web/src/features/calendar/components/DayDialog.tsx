import { useEffect, useState, type ReactNode } from "react";
import type { IAnniversary, ISchedule } from "@/features/calendar/api";
import type { TDayRow } from "@/features/calendar/dayRows";
import type { IPhoneEvent } from "@/features/calendar/phoneEvents";
import { dayTimeLabel } from "@/features/calendar/scheduleTime";
import { FoodBookIcon } from "@/features/foods/components/FoodBookIcon";
import type { IGift } from "@/features/gifts/api";
import { GiftArt } from "@/features/gifts/components/GiftArt";
import { PlayBookIcon } from "@/features/plays/components/PlayBookIcon";
import { tintOf } from "@/shared/lib/colors";
import { formatClock, formatDayLabel } from "@/shared/lib/dates";
import { josa } from "@/shared/lib/josa";
import { flashIntoView } from "@/shared/hooks/useFocusItem";
import { AddBox } from "@/shared/ui/form";
import { ChevronIcon, cx, Modal, PencilIcon } from "@/shared/ui/ui";
import { repeatLabel } from "./ScheduleDialog";
import { AiIcon } from "./ScheduleScanDialog";

// 그날 주고받은 선물을 묶은 줄에 겹쳐 넣는 그림 수
const BUNDLE_GIFTS = 3;

export const scheduleElementId = (id: string) => `schedule-${id}`;

interface IDayDialogProps {
  day: string;
  /** 공휴일과 챙기는 날의 이름 */
  marks: { name: string; isHoliday: boolean }[];
  anniversaries: IAnniversary[];
  rows: TDayRow[];
  gifts: IGift[];
  partnerName: string;
  colors: { mine: string; partner: string };
  paintOf: (schedule: ISchedule) => { bar: string; owner: IScheduleOwner; posterUrl?: string };
  eaten: { bar: string; owner: IScheduleOwner };
  /** 아직 이 달을 받지 못했을 때 목록 자리에 그릴 것 */
  pending?: ReactNode;
  /** 열 때 강조할 일정 */
  flashId?: string;
  onOpenSchedule: (schedule: ISchedule) => void;
  onOpenPhoneEvent: (event: IPhoneEvent) => void;
  onOpenFood: (id: string) => void;
  /** 이 창을 닫고 다른 화면으로 간다 */
  onLeave: (path: string) => void;
  /** 그날 쓴 글이 있을 때만 켠다 */
  hasDiary: boolean;
  onAdd: () => void;
  /** 사진으로 일정 등록을 쓸 수 있는 사람에게만 준다 */
  onScan?: () => void;
  onClose: () => void;
}

/** 달력에서 고른 날을 한 번 더 누르면 뜨는 창. 그날의 일정과 기념일, 먹은 음식, 선물을 모두 보여 주고 누르면 하나씩 연다 */
export const DayDialog = ({
  day,
  marks,
  anniversaries,
  rows,
  gifts,
  partnerName,
  colors,
  paintOf,
  eaten,
  pending,
  flashId,
  onOpenSchedule,
  onOpenPhoneEvent,
  onOpenFood,
  onLeave,
  hasDiary,
  onAdd,
  onScan,
  onClose,
}: IDayDialogProps) => {
  useEffect(() => {
    const row = flashId && document.getElementById(scheduleElementId(flashId));
    if (row) flashIntoView(row);
  }, [flashId]);
  return (
    <Modal
      label={`${formatDayLabel(day)} 일정`}
      title={
        <>
          {formatDayLabel(day)}
          {marks.map((mark, index) => (
            <span key={mark.name} className={cx("text-[0.85rem] font-normal", mark.isHoliday ? "text-thread" : "text-muted")}>
              {index > 0 ? ", " : " "}
              {mark.name}
            </span>
          ))}
        </>
      }
      onClose={onClose}
    >
      <div className="mb-3 flex gap-1.5">
        <AddBox label="일정 추가하기" onClick={onAdd} />
        {onScan && (
          <button type="button" aria-label="사진으로 일정 등록" title="사진으로 일정 등록" aria-haspopup="dialog" onClick={onScan} className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-dashed border-line text-muted hover:border-ink/40 hover:text-ink">
            <AiIcon />
          </button>
        )}
      </div>
      {pending ??
        (anniversaries.length + rows.length + gifts.length === 0 ? (
          <p className="py-4 text-center text-[0.9rem] break-keep text-muted">
            이 날은 일정이 없어요
            <span className="mt-0.5 block text-[0.8rem]">달력에서 날짜를 꾹 누른 채 끌면 여러 날 일정을 추가할 수 있어요</span>
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {anniversaries.map(a => (
              <AnniversaryRow key={a.key} anniversary={a} />
            ))}
            {rows.map(row => {
              if (row.kind === "schedule") {
                return <ScheduleRow key={`${row.schedule.id}:${row.schedule.startsOn}`} schedule={row.schedule} when={dayTimeLabel(row.schedule, day)} {...paintOf(row.schedule)} onOpen={() => onOpenSchedule(row.schedule)} />;
              }
              if (row.kind === "phone") {
                return (
                  <ItemRow
                    key={row.event.id}
                    title={row.event.title}
                    when={dayTimeLabel(row.event, day)}
                    detail={row.event.location}
                    bar={row.event.color}
                    owner={{ name: row.event.calendarTitle, label: `내 폰 캘린더 ${row.event.calendarTitle}`, ink: "var(--color-muted)", isTogether: false }}
                    onOpen={() => onOpenPhoneEvent(row.event)}
                  />
                );
              }
              return (
                <ItemRow
                  key={row.food.id}
                  art={<DexArt thumbUrl={row.food.thumbUrl} Icon={FoodBookIcon} />}
                  title={row.food.name}
                  when={row.food.time && formatClock(row.food.time)}
                  detail={row.food.place}
                  {...eaten}
                  onOpen={() => onOpenFood(row.food.id)}
                />
              );
            })}
            <GiftRows gifts={gifts} partnerName={partnerName} colors={colors} onLeave={onLeave} />
          </ul>
        ))}
      {hasDiary && (
        <button type="button" onClick={() => onLeave(`/?day=${day}`)} className={cx(LINK_ROW, "mt-1.5")}>
          <span className="flex size-8 shrink-0 items-center justify-center text-muted">
            <PencilIcon className="size-5" />
          </span>
          <span className="min-w-0 flex-1 text-[0.9rem]">그날 쓴 글 보기</span>
          <span className="shrink-0 text-muted">
            <ChevronIcon direction="right" />
          </span>
        </button>
      )}
    </Modal>
  );
};

/** 누구 일정인지 보여 주는 세로 띠. color에는 그라디언트도 넣을 수 있다. label은 색을 볼 수 없는 스크린 리더가 읽는다 */
const ColorBar = ({ color, label }: { color: string; label: string }) => (
  <span className="w-1 shrink-0 self-stretch rounded-full" style={{ background: color }}>
    <span className="sr-only">{label}</span>
  </span>
);

/** 일정 행에 쓰는 누구 일정인지. ink는 이름 글자색이고, 함께하는 일정이면 두 사람 색을 이은 그라디언트다 */
export interface IScheduleOwner {
  name: string;
  label: string;
  ink: string;
  isTogether: boolean;
}

const AnniversaryRow = ({ anniversary }: { anniversary: IAnniversary }) => (
  <li className="flex w-full items-stretch gap-2.5 rounded-xl border border-line px-3 py-1.5 leading-snug" style={{ backgroundColor: tintOf("var(--color-thread)") }}>
    <ColorBar color="var(--color-thread)" label="기념일" />
    <span className="min-w-0 flex-1 font-bold text-thread">{anniversary.title}</span>
  </li>
);

/** 누르면 창이나 다른 화면을 열거나 펼치는 행 */
const LINK_ROW = "flex w-full items-center gap-2.5 rounded-xl border border-line bg-card px-3 py-1.5 text-left leading-snug hover:border-ink/30";

/** 도감에서 온 행의 그림. 음식 사진이나 포스터가 없으면 도감 그림을 쓴다 */
const DexArt = ({ thumbUrl, Icon }: { thumbUrl?: string; Icon: typeof FoodBookIcon }) =>
  thumbUrl ? <img src={thumbUrl} alt="" loading="lazy" className="size-8 shrink-0 rounded-md bg-line object-cover" /> : <Icon className="size-8 shrink-0" />;

interface IItemRowProps {
  /** 알림이 가리키는 일정을 찾아 내려갈 때 쓴다. 일정에만 준다 */
  elementId?: string;
  art?: ReactNode;
  title: string;
  when: string;
  detail: string;
  bar: string;
  owner: IScheduleOwner;
  onOpen: () => void;
}

/** 일정이나 먹은 음식 한 줄 */
const ItemRow = ({ elementId, art, title, when, detail, bar, owner, onOpen }: IItemRowProps) => {
  const line = [when, detail].filter(Boolean).join(" · ");
  return (
    <li id={elementId} className="[--flash-radius:0.75rem]">
      <button type="button" onClick={onOpen} className={LINK_ROW}>
        <ColorBar color={bar} label={owner.label} />
        {art}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold">{title}</span>
          <span className="block truncate text-[0.8rem] text-muted">
            {/* 스크린 리더는 색 띠의 글로 읽어서 여기서는 건너뛴다. */}
            <span aria-hidden>
              <span
                className={cx("font-bold", owner.isTogether && "bg-clip-text text-transparent")}
                style={owner.isTogether ? { backgroundImage: owner.ink } : { color: owner.ink }}
              >
                {owner.name}
              </span>
              {line && " · "}
            </span>
            {line}
          </span>
        </span>
        <span className="shrink-0 text-muted">
          <ChevronIcon direction="right" />
        </span>
      </button>
    </li>
  );
};

const ScheduleRow = ({ schedule, posterUrl, ...row }: Omit<IItemRowProps, "elementId" | "art" | "title" | "detail"> & { schedule: ISchedule; posterUrl?: string }) => (
  <ItemRow
    {...row}
    elementId={scheduleElementId(schedule.id)}
    art={schedule.playId && <DexArt thumbUrl={posterUrl} Icon={PlayBookIcon} />}
    title={schedule.title}
    detail={[schedule.repeat && repeatLabel(schedule.repeat, schedule.repeat.startsOn), schedule.location].filter(Boolean).join(" · ")}
  />
);

/** 그날 주고받은 선물. 둘 이상이면 일정보다 길어지지 않게 한 줄로 묶고, 누르면 하나씩 펼친다 */
const GiftRows = ({ gifts, partnerName, colors, onLeave }: Pick<IDayDialogProps, "gifts" | "partnerName" | "colors" | "onLeave">) => {
  const [isOpen, setIsOpen] = useState(false);
  const accentOf = (gift: IGift) => (gift.fromMe ? colors.mine : colors.partner);
  const isBundle = gifts.length > 1;
  return (
    <>
      {isBundle && (
        <li>
          <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)} className={LINK_ROW}>
            <span className="flex shrink-0 -space-x-3">
              {gifts.slice(0, BUNDLE_GIFTS).map(gift => (
                <GiftArt key={gift.id} kind={gift.kind} still accent={accentOf(gift)} className="size-8" />
              ))}
            </span>
            <span className="min-w-0 flex-1 text-[0.9rem]">주고받은 선물 {gifts.length}개</span>
            <span className={cx("shrink-0 text-muted", isOpen ? "-rotate-90" : "rotate-90")}>
              <ChevronIcon direction="right" />
            </span>
          </button>
        </li>
      )}
      {(!isBundle || isOpen) && gifts.map(gift => <GiftRow key={gift.id} gift={gift} partnerName={partnerName} accent={accentOf(gift)} onLeave={onLeave} />)}
    </>
  );
};

/** 선물 하나. 누르면 선물 화면으로 간다 */
const GiftRow = ({ gift, partnerName, accent, onLeave }: { gift: IGift; partnerName: string; accent: string; onLeave: (path: string) => void }) => (
  <li>
    <button type="button" onClick={() => onLeave(gift.fromMe ? "/gifts" : `/gifts/box?item=${gift.id}`)} className={LINK_ROW}>
      <GiftArt kind={gift.kind} still accent={accent} className="size-8" />
      <span className="min-w-0 flex-1 text-[0.9rem] break-keep">
        {gift.fromMe ? `${partnerName}님에게 ${josa(gift.name, "을", "를")} 선물했어요` : `${partnerName}님이 ${gift.name} 선물을 보냈어요`}
      </span>
      <span className="shrink-0 text-muted">
        <ChevronIcon direction="right" />
      </span>
    </button>
  </li>
);
