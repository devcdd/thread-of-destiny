import { HISTORY_MAX, rowIdsOf, type THistoryRow } from "@/features/gifts/giftHistory";
import { petGiftNameOf, petGiftPathOf } from "@/features/gifts/petGift";
import { navigate } from "@/app/router";
import { formatRelativeTime } from "@/shared/lib/dates";
import { josa } from "@/shared/lib/josa";
import { ChevronIcon, cx, TAP_AREA_Y } from "@/shared/ui/ui";
import { GiftArt } from "./GiftArt";
import { PetGiftThumb } from "./PetGiftThumb";

// 처음에 이만큼만 보이고 나머지는 더보기로 편다.
const PREVIEW = 5;

export const shownHistoryOf = (rows: THistoryRow[], isExpanded: boolean) => (isExpanded ? rows : rows.slice(0, PREVIEW));

/** 보낸 선물은 상대가 열어 봤는지, 받은 선물은 내가 썼는지. 상대가 쓴 것은 알려 주지 않기로 해서 서버도 보내지 않는다 */
const statusOf = (row: THistoryRow) => {
  if (!row.item.fromMe) return row.type === "gift" && row.item.used ? "썼어요" : undefined;
  if (row.item.thankedAt) return "고맙다고 했어요";
  return row.item.seenAt ? "열어 봤어요" : undefined;
};

const messageOf = (partnerName: string, row: THistoryRow) => {
  const who = `${partnerName}${row.item.fromMe ? "님에게" : "님이"}`;
  if (row.type === "pet") return `${who} ${josa(petGiftNameOf(row.items), "을", "를")} 선물했어요`;
  return row.item.fromMe ? `${who} ${josa(row.item.name, "을", "를")} 보냈어요` : `${who} ${row.item.name} 선물을 보냈어요`;
};

/** 선물함 아래의 주고받은 기록. elementId는 받은 선물 목록에 없는 것, 곧 보냈거나 이미 쓴 선물과 연인 키우기 선물의 줄에 붙는다 */
export const GiftHistory = ({
  rows,
  partnerName,
  colors,
  isExpanded,
  onToggle,
  elementId,
}: {
  rows: THistoryRow[];
  partnerName: string;
  colors: { mine: string; partner: string };
  isExpanded: boolean;
  onToggle: () => void;
  elementId: (id: string) => string;
}) => {
  const shown = shownHistoryOf(rows, isExpanded);
  const isFull = rows.flatMap(rowIdsOf).length >= HISTORY_MAX;
  return (
    <section className="mt-6">
      <h2 className="px-1 font-bold">주고받은 기록</h2>
      {rows.length === 0 ? (
        <p className="mt-2.5 rounded-3xl border border-line bg-card px-5 py-4 text-center text-[0.85rem] text-muted">아직 주고받은 선물이 없어요</p>
      ) : (
        <div className="mt-2.5 rounded-3xl border border-line bg-card px-4">
          <ul className="flex flex-col">
            {shown.map(row => (
              <li
                key={row.item.id}
                id={row.type === "pet" || row.item.fromMe || row.item.used ? elementId(row.item.id) : undefined}
                className="border-b border-line last:border-b-0"
              >
                <HistoryRow row={row} partnerName={partnerName} colors={colors} />
              </li>
            ))}
          </ul>
          {isExpanded && isFull && <p className="border-t border-line py-2.5 text-center text-[0.8rem] text-muted">최근 {HISTORY_MAX}개까지 보여요</p>}
          {rows.length > PREVIEW && (
            <button
              type="button"
              aria-expanded={isExpanded}
              onClick={onToggle}
              className={cx("w-full border-t border-line py-2 text-center text-[0.8rem] text-muted hover:text-ink active:opacity-60", TAP_AREA_Y)}
            >
              {isExpanded ? "접기" : `더보기 ${rows.length - shown.length}개`}
            </button>
          )}
        </div>
      )}
    </section>
  );
};

/** 연인 키우기 선물은 누르면 그것을 쓰는 화면으로 간다. 내가 보낸 것은 상대가 키우는 내 캐릭터에게 있다 */
const HistoryRow = ({ row, partnerName, colors }: { row: THistoryRow; partnerName: string; colors: { mine: string; partner: string } }) => {
  const { item } = row;
  const words = (
    <span className="min-w-0 flex-1">
      <span className="block text-[0.85rem] break-keep">{messageOf(partnerName, row)}</span>
      {row.type === "gift" && row.item.note && <span className="mt-0.5 block text-[0.85rem] break-keep [overflow-wrap:anywhere]">“{row.item.note}”</span>}
      <span className="mt-0.5 block text-[0.75rem] text-muted">{[formatRelativeTime(item.createdAt), statusOf(row)].filter(Boolean).join(" · ")}</span>
    </span>
  );
  if (row.type === "gift") {
    return (
      <div className="flex items-start gap-2.5 py-2.5">
        <GiftArt kind={row.item.kind} small accent={item.fromMe ? colors.mine : colors.partner} className="size-8 shrink-0" />
        {words}
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={() => navigate(item.fromMe ? "/gifts/pet?view=mine" : petGiftPathOf(row.items))}
      className="flex w-full items-center gap-2.5 py-2.5 text-left active:opacity-60"
    >
      <PetGiftThumb item={row.item.item} isSent={item.fromMe} className="-mx-1 w-10" />
      {words}
      <span className="shrink-0 text-muted">
        <ChevronIcon direction="right" />
      </span>
    </button>
  );
};
