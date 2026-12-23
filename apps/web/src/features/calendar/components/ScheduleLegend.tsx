// 물결 한 번이 13px이고 두 번 이어진다. 뒤집은 물결과 겹치면 두 실이 꼬인 모양이 된다.
const STRAND = "M1.5 6q6.5-7 13 0t13 0";
const FLIPPED_STRAND = "M1.5 6q6.5 7 13 0t13 0";

const Yarn = ({ strands }: { strands: { path: string; color: string }[] }) => (
  <svg viewBox="0 0 29 12" fill="none" strokeWidth={3} strokeLinecap="round" className="h-3 w-[1.8125rem] shrink-0">
    {strands.map(({ path, color }) => (
      <path key={path} d={path} stroke={color} />
    ))}
  </svg>
);

/**
 * 달력 이름표의 색이 누구의 일정인지 알리는 범례. 이름표와 같은 모양이면 날짜 없는 일정처럼 보여서 색실로 그린다.
 * 화면 읽기 프로그램은 칸마다 누구의 일정인지 따로 읽어서 범례는 숨긴다
 */
export const ScheduleLegend = ({ colors, myName, partnerName }: { colors: { mine: string; partner: string }; myName: string; partnerName: string }) => (
  <p aria-hidden className="mt-2.5 flex justify-center gap-5 px-2 text-[0.85rem] leading-tight">
    <span className="flex shrink-0 items-center gap-1.5">
      <Yarn
        strands={[
          { path: STRAND, color: colors.mine },
          { path: FLIPPED_STRAND, color: colors.partner },
        ]}
      />
      함께
    </span>
    <span className="flex min-w-0 items-center gap-1.5">
      <Yarn strands={[{ path: STRAND, color: colors.mine }]} />
      <span className="truncate">{myName}</span>
    </span>
    <span className="flex min-w-0 items-center gap-1.5">
      <Yarn strands={[{ path: STRAND, color: colors.partner }]} />
      <span className="truncate">{partnerName}</span>
    </span>
  </p>
);
