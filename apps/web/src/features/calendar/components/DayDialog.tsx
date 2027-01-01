import { useEffect, useRef, useState, type ReactNode } from "react";
import type { IAnniversary, ISchedule } from "@/features/calendar/api";
import type { TDayRow } from "@/features/calendar/dayRows";
import { useSetSchedulePriorityMutation } from "@/features/calendar/mutations";
import type { IPhoneEvent } from "@/features/calendar/phoneEvents";
import { dayTimeLines } from "@/features/calendar/scheduleTime";
import { isMultiDay } from "@/features/calendar/spanLayout";
import { FoodBookIcon } from "@/features/foods/components/FoodBookIcon";
import type { IGift } from "@/features/gifts/api";
import { GiftArt } from "@/features/gifts/components/GiftArt";
import { PlayBookIcon } from "@/features/plays/components/PlayBookIcon";
import { formatClock, formatDayLabel } from "@/shared/lib/dates";
import { errorText } from "@/shared/lib/errorText";
import type { IMenuSpot } from "@/shared/lib/menuPlace";
import { flashIntoView } from "@/shared/hooks/useFocusItem";
import { useLongPress } from "@/shared/hooks/useLongPress";
import { ContextMenu } from "@/shared/ui/ContextMenu";
import { AddBox } from "@/shared/ui/form";
import { useToast } from "@/shared/ui/Toast";
import { ChevronIcon, cx, HeartIcon, Modal, PencilIcon, PinIcon } from "@/shared/ui/ui";
import { repeatLabel } from "./ScheduleDialog";
import { AiIcon } from "./ScheduleScanDialog";

// 그날 주고받은 선물을 묶은 줄에 겹쳐 넣는 그림 수
const BUNDLE_GIFTS = 3;

/** id는 일정의 id다. 검색에서 고른 것은 기념일의 key나 폰 일정, 먹은 음식의 id일 수도 있다 */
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
  paintOf: (schedule: ISchedule) => { dot: string; owner: IScheduleOwner; posterUrl?: string };
  /** 먹은 음식 줄에 쓰는 누구 것인지 */
  eaten: IScheduleOwner;
  /** 아직 이 달을 받지 못했을 때 목록 자리에 그릴 것 */
  pending?: ReactNode;
  /** 열 때 강조할 줄. scheduleElementId에 넘기는 id다 */
  flashId?: string;
  onOpenSchedule: (schedule: ISchedule) => void;
  onOpenPhoneEvent: (event: IPhoneEvent) => void;
  /** 폰 일정의 우선순위는 서버가 아니라 이 기기에 남긴다 */
  onSetPhonePriority: (event: IPhoneEvent, isOn: boolean) => void;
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

type TSection = "allDay" | "timed" | "record";

/** 줄이 들어갈 묶음. 여러 날 일정은 달력 칸에서처럼 종일 일정과 같이 두고, 먹은 음식과 본 작품은 일정과 따로 둔다 */
const sectionOf = (row: TDayRow): TSection => {
  if (row.kind === "food") return "record";
  if (row.kind === "phone") return isMultiDay(row.event) || !row.event.startTime ? "allDay" : "timed";
  if (row.schedule.fromSeen) return "record";
  return isMultiDay(row.schedule) || !row.schedule.startTime ? "allDay" : "timed";
};

/**
 * 달력에서 고른 날을 한 번 더 누르면 뜨는 창. 그날의 일정과 기념일, 먹은 음식, 선물을 묶어서 보여 주고 누르면 하나씩 연다.
 * 일정이나 폰 일정을 길게 누르면 우선순위로 올리거나 내리는 메뉴가 뜬다
 */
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
  onSetPhonePriority,
  onOpenFood,
  onLeave,
  hasDiary,
  onAdd,
  onScan,
  onClose,
}: IDayDialogProps) => {
  const hasFlashedRef = useRef(false);
  // 달을 받거나 폰 일정을 읽기 전에는 줄이 없어서, 줄이 생길 때까지 그릴 때마다 찾는다.
  useEffect(() => {
    if (!flashId || hasFlashedRef.current) return;
    const row = document.getElementById(scheduleElementId(flashId));
    if (!row) return;
    hasFlashedRef.current = true;
    flashIntoView(row);
  });
  const toast = useToast();
  const [menu, setMenu] = useState<{ row: Exclude<TDayRow, { kind: "food" }>; spot: IMenuSpot }>();
  const priorityMutation = useSetSchedulePriorityMutation();
  const setPriority = (row: Exclude<TDayRow, { kind: "food" }>, isOn: boolean) => {
    if (row.kind === "phone") return onSetPhonePriority(row.event, isOn);
    priorityMutation.mutate({ id: row.schedule.id, priority: isOn }, { onError: reason => toast(errorText(reason), "error") });
  };

  const rowOf = (row: TDayRow) => {
    if (row.kind === "schedule") {
      const { dot, ...paint } = paintOf(row.schedule);
      return (
        <ScheduleRow
          key={`${row.schedule.id}:${row.schedule.startsOn}`}
          schedule={row.schedule}
          when={dayTimeLines(row.schedule, day)}
          dot={row.schedule.fromSeen ? undefined : dot}
          {...paint}
          onOpen={() => onOpenSchedule(row.schedule)}
          // 본 작품의 일정은 놀도감을 따라 다시 만들어져서 올려도 남지 않는다.
          onHold={row.schedule.fromSeen ? undefined : spot => setMenu({ row, spot })}
        />
      );
    }
    if (row.kind === "phone") {
      return (
        <ItemRow
          key={row.event.id}
          elementId={scheduleElementId(row.event.id)}
          title={row.event.title}
          when={dayTimeLines(row.event, day)}
          detail={row.event.location}
          dot={row.event.color}
          owner={{ name: row.event.calendarTitle, label: `내 폰 캘린더 ${row.event.calendarTitle}`, ink: "var(--color-muted)", isTogether: false }}
          isPriority={row.event.isPriority}
          onOpen={() => onOpenPhoneEvent(row.event)}
          onHold={spot => setMenu({ row, spot })}
        />
      );
    }
    return (
      <ItemRow
        key={row.food.id}
        elementId={scheduleElementId(row.food.id)}
        art={<DexArt thumbUrl={row.food.thumbUrl} Icon={FoodBookIcon} />}
        title={row.food.name}
        when={[row.food.time ? formatClock(row.food.time) : "", ""]}
        detail={row.food.place}
        owner={eaten}
        onOpen={() => onOpenFood(row.food.id)}
      />
    );
  };
  const rowsIn = (section: TSection) => rows.filter(row => sectionOf(row) === section);
  const allDay = rowsIn("allDay");
  const timed = rowsIn("timed");
  const records = rowsIn("record");
  const sections = [
    { title: "기념일", items: anniversaries.map(a => <AnniversaryRow key={a.key} anniversary={a} />) },
    { title: "종일", items: allDay.map(rowOf) },
    { title: "시간별", items: timed.map(rowOf) },
    {
      title: [records.some(row => row.kind === "food") && "먹도감", records.some(row => row.kind === "schedule") && "놀도감", gifts.length > 0 && "선물"].filter(Boolean).join(", "),
      items: [...records.map(rowOf), ...(gifts.length > 0 ? [<GiftRows key="gifts" gifts={gifts} partnerName={partnerName} colors={colors} onLeave={onLeave} />] : [])],
    },
  ].filter(section => section.items.length > 0);
  // 달을 받기 전에는 앞 달의 목록이 남아 있어서 세지 않는다.
  const scheduleCount = pending ? 0 : allDay.length + timed.length;

  return (
    <>
      <Modal
        label={`${formatDayLabel(day)} 일정`}
        title={
          <>
            {formatDayLabel(day)}
            {(marks.length > 0 || scheduleCount > 0) && (
              <span className="mt-0.5 block text-[0.85rem] font-normal text-muted">
                {marks.map((mark, index) => (
                  <span key={mark.name} className={cx(mark.isHoliday && "text-thread")}>
                    {index > 0 && ", "}
                    {mark.name}
                  </span>
                ))}
                {marks.length > 0 && scheduleCount > 0 && " · "}
                {scheduleCount > 0 && `일정 ${scheduleCount}개`}
              </span>
            )}
          </>
        }
        footer={
          <div className="flex gap-1.5">
            <AddBox label="일정 추가하기" onClick={onAdd} />
            {onScan && (
              <button type="button" aria-label="사진으로 일정 등록" title="사진으로 일정 등록" aria-haspopup="dialog" onClick={onScan} className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-dashed border-line text-muted hover:border-ink/40 hover:text-ink">
                <AiIcon />
              </button>
            )}
          </div>
        }
        isCentered
        // 일정 수에 따라 창이 길어졌다 짧아졌다 하지 않게 높이를 정해 두고 목록만 스크롤한다.
        className="h-[32rem]"
        onClose={onClose}
      >
        <div className="flex min-h-full flex-col">
          <div className="flex flex-1 flex-col gap-4">
            {pending ? (
              <div className="my-auto">{pending}</div>
            ) : sections.length === 0 ? (
              <p className="my-auto py-4 text-center text-[0.9rem] break-keep text-muted">
                이 날은 일정이 없어요
                <span className="mt-0.5 block text-[0.8rem]">달력에서 날짜를 꾹 누른 채 끌면 여러 날 일정을 추가할 수 있어요</span>
              </p>
            ) : (
              sections.map(section => (
                <section key={section.title}>
                  <h3 className="text-[0.8rem] text-muted">{section.title}</h3>
                  <ul className="divide-y divide-line/70">{section.items}</ul>
                </section>
              ))
            )}
          </div>
          {hasDiary && (
            <button type="button" onClick={() => onLeave(`/?day=${day}`)} className={cx(ROW, "mt-3 min-h-12 border-t border-line/70 text-[0.9rem]")}>
              <PencilIcon className="size-5 shrink-0 text-muted" />
              <span className="min-w-0 flex-1">그날 쓴 글 보기</span>
              <span className="shrink-0 text-muted">
                <ChevronIcon direction="right" />
              </span>
            </button>
          )}
        </div>
      </Modal>
      {menu && (
        <ContextMenu
          label={`${menuItem(menu.row).title} 메뉴`}
          spot={menu.spot}
          items={[{ label: menuItem(menu.row).isPriority ? "우선순위 제거" : "우선순위 추가", act: () => setPriority(menu.row, !menuItem(menu.row).isPriority) }]}
          onClose={() => setMenu(undefined)}
        />
      )}
    </>
  );
};

/** 메뉴를 연 줄의 이름과 지금 우선순위인지 */
const menuItem = (row: Exclude<TDayRow, { kind: "food" }>) =>
  row.kind === "phone" ? { title: row.event.title, isPriority: Boolean(row.event.isPriority) } : { title: row.schedule.title, isPriority: Boolean(row.schedule.priority) };

/** 누르면 창이나 다른 화면을 열거나 펼치는 줄. 높이는 쓰는 곳에서 정한다 */
const ROW = "flex w-full items-center gap-3 py-2 text-left leading-snug active:opacity-60";

/** 누구 일정인지 보여 주는 색 점. color에는 그라디언트도 넣을 수 있다. label은 색을 볼 수 없는 스크린 리더가 읽고, 다른 글이 이미 알리면 뺀다 */
export const ColorDot = ({ color, label }: { color: string; label?: string }) => (
  <span className="size-2.5 shrink-0 rounded-full" style={{ background: color }}>
    {label && <span className="sr-only">{label}</span>}
  </span>
);

/** 일정 행에 쓰는 누구 일정인지. ink는 이름 글자색이고, 함께하는 일정이면 두 사람 색을 이은 그라디언트다 */
export interface IScheduleOwner {
  name: string;
  label: string;
  ink: string;
  isTogether: boolean;
}

/** 누구 일정인지 그 사람 색으로 쓴 이름. 스크린 리더에는 owner.label을 따로 읽어 주고 이 글은 건너뛴다 */
export const OwnerName = ({ owner }: { owner: IScheduleOwner }) => (
  <span aria-hidden className={cx("font-bold", owner.isTogether && "bg-clip-text text-transparent")} style={owner.isTogether ? { backgroundImage: owner.ink } : { color: owner.ink }}>
    {owner.name}
  </span>
);

const AnniversaryRow = ({ anniversary }: { anniversary: IAnniversary }) => (
  <li id={scheduleElementId(anniversary.key)} className="flex min-h-11 items-center gap-3 py-1.5 leading-snug font-bold text-thread">
    {/* 색 점과 가운데가 맞게 점 너비의 자리에 넘치게 놓는다. */}
    <span className="flex w-2.5 shrink-0 justify-center">
      <HeartIcon filled className="size-4 shrink-0" />
    </span>
    <span className="min-w-0 flex-1">{anniversary.title}</span>
  </li>
);

/** 도감에서 온 행의 그림. 음식 사진이나 포스터가 없으면 도감 그림을 쓴다 */
const DexArt = ({ thumbUrl, Icon }: { thumbUrl?: string; Icon: typeof FoodBookIcon }) =>
  thumbUrl ? <img src={thumbUrl} alt="" loading="lazy" className="size-8 shrink-0 rounded-md bg-line object-cover" /> : <Icon className="size-8 shrink-0" />;

interface IItemRowProps {
  /** 알림이 가리키거나 검색에서 고른 줄을 찾아 내려갈 때 쓴다 */
  elementId?: string;
  art?: ReactNode;
  title: string;
  /** 오른쪽에 두 줄로 쓰는 그날의 때. 앞의 것이 비면 그리지 않는다 */
  when: [string, string];
  detail: string;
  /** 누구 일정인지 알리는 색 점의 색. 먹은 음식과 본 작품은 모두 둘이 같이 한 것이고 그림이 앞에 와서 주지 않는다 */
  dot?: string;
  owner: IScheduleOwner;
  /** 우선순위로 올린 일정이면 이름 옆에 핀을 붙인다 */
  isPriority?: boolean;
  onOpen: () => void;
  /** 길게 누르거나 PC에서 오른쪽 버튼으로 눌렀을 때. 메뉴가 있는 일정에만 준다 */
  onHold?: (spot: IMenuSpot) => void;
}

/** 일정이나 먹은 음식 한 줄 */
const ItemRow = ({ elementId, art, title, when: [time, timeNote], detail, dot, owner, isPriority = false, onOpen, onHold }: IItemRowProps) => {
  const holdProps = useLongPress(onHold);
  return (
    <li id={elementId}>
      <button
        type="button"
        onClick={onOpen}
        {...holdProps}
        // 길게 누르는 동안 글자가 골라지거나 iOS의 미리보기가 뜨지 않게 한다.
        className={cx(ROW, "min-h-14", onHold && "[-webkit-touch-callout:none] [@media(hover:none)]:select-none")}
      >
        {dot ? <ColorDot color={dot} label={owner.label} /> : <span className="sr-only">{owner.label}</span>}
        {art}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1 font-bold">
            <span className="min-w-0 truncate">{title}</span>
            {isPriority && (
              <span className="shrink-0 text-thread">
                <PinIcon className="size-3.5" />
                <span className="sr-only">우선순위</span>
              </span>
            )}
          </span>
          <span className="block truncate text-[0.8rem] text-muted">
            <OwnerName owner={owner} />
            {detail && <span aria-hidden> · </span>}
            {detail}
          </span>
        </span>
        {time && (
          <span className="shrink-0 text-right">
            <span className="block text-[0.9rem] font-bold">{time}</span>
            {timeNote && <span className="block text-[0.8rem] text-muted">{timeNote}</span>}
          </span>
        )}
      </button>
    </li>
  );
};

const ScheduleRow = ({ schedule, posterUrl, ...row }: Omit<IItemRowProps, "elementId" | "art" | "title" | "detail" | "isPriority"> & { schedule: ISchedule; posterUrl?: string }) => (
  <ItemRow
    {...row}
    elementId={scheduleElementId(schedule.id)}
    art={schedule.playId && <DexArt thumbUrl={posterUrl} Icon={PlayBookIcon} />}
    title={schedule.title}
    isPriority={schedule.priority}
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
          <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)} className={cx(ROW, "min-h-14")}>
            <span className="flex shrink-0 -space-x-3">
              {gifts.slice(0, BUNDLE_GIFTS).map(gift => (
                <GiftArt key={gift.id} kind={gift.kind} still accent={accentOf(gift)} className="size-8" />
              ))}
            </span>
            <span className="min-w-0 flex-1 font-bold">주고받은 선물 {gifts.length}개</span>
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
    <button type="button" onClick={() => onLeave(gift.fromMe ? "/gifts" : `/gifts/box?item=${gift.id}`)} className={cx(ROW, "min-h-14")}>
      <GiftArt kind={gift.kind} still accent={accent} className="size-8" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold">{gift.name}</span>
        <span className="block truncate text-[0.8rem] text-muted">{gift.fromMe ? `${partnerName}님에게 보낸 선물` : `${partnerName}님이 보낸 선물`}</span>
      </span>
      <span className="shrink-0 text-muted">
        <ChevronIcon direction="right" />
      </span>
    </button>
  </li>
);
