import { type IGift } from "@/features/gifts/api";
import { formatRelativeTime } from "@/shared/lib/dates";
import { josa } from "@/shared/lib/josa";
import { cx, TAP_AREA_Y } from "@/shared/ui/ui";
import { GiftArt } from "./GiftArt";

// 처음에 이만큼만 보이고 나머지는 더보기로 편다.
const PREVIEW = 5;

export const shownHistoryOf = (gifts: IGift[], isExpanded: boolean) => (isExpanded ? gifts : gifts.slice(0, PREVIEW));

/** 보낸 선물은 상대가 열어 봤는지, 받은 선물은 내가 썼는지. 상대가 쓴 것은 알려 주지 않기로 해서 서버도 보내지 않는다 */
const statusOf = (gift: IGift) => {
  if (!gift.fromMe) return gift.used ? "썼어요" : undefined;
  if (gift.thankedAt) return "고맙다고 했어요";
  return gift.seenAt ? "열어 봤어요" : undefined;
};

/** 선물함 아래의 주고받은 기록. elementId는 받은 선물 목록에 없는 선물, 곧 보냈거나 이미 쓴 선물의 줄에 붙는다 */
export const GiftHistory = ({
  gifts,
  partnerName,
  colors,
  isExpanded,
  onToggle,
  elementId,
}: {
  gifts: IGift[];
  partnerName: string;
  colors: { mine: string; partner: string };
  isExpanded: boolean;
  onToggle: () => void;
  elementId: (id: string) => string;
}) => {
  const shown = shownHistoryOf(gifts, isExpanded);
  return (
    <section className="mt-6">
      <h2 className="px-1 font-bold">주고받은 기록</h2>
      {gifts.length === 0 ? (
        <p className="mt-2.5 rounded-3xl border border-line bg-card px-5 py-4 text-center text-[0.85rem] text-muted">아직 주고받은 선물이 없어요</p>
      ) : (
        <div className="mt-2.5 rounded-3xl border border-line bg-card px-4">
          <ul className="flex flex-col">
            {shown.map(gift => (
              <li
                key={gift.id}
                id={gift.fromMe || gift.used ? elementId(gift.id) : undefined}
                className="flex items-start gap-2.5 border-b border-line py-2.5 last:border-b-0"
              >
                <GiftArt kind={gift.kind} small accent={gift.fromMe ? colors.mine : colors.partner} className="size-8 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-[0.85rem] break-keep">
                    {gift.fromMe ? `${partnerName}님에게 ${josa(gift.name, "을", "를")} 보냈어요` : `${partnerName}님이 ${gift.name} 선물을 보냈어요`}
                  </p>
                  {gift.note && <p className="mt-0.5 text-[0.85rem] break-keep [overflow-wrap:anywhere]">“{gift.note}”</p>}
                  <p className="mt-0.5 text-[0.75rem] text-muted">{[formatRelativeTime(gift.createdAt), statusOf(gift)].filter(Boolean).join(" · ")}</p>
                </div>
              </li>
            ))}
          </ul>
          {gifts.length > PREVIEW && (
            <button
              type="button"
              aria-expanded={isExpanded}
              onClick={onToggle}
              className={cx("w-full border-t border-line py-2 text-center text-[0.8rem] text-muted hover:text-ink active:opacity-60", TAP_AREA_Y)}
            >
              {isExpanded ? "접기" : `더보기 ${gifts.length - shown.length}개`}
            </button>
          )}
        </div>
      )}
    </section>
  );
};
