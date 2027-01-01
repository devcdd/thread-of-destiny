import { keepsakeColorOf, type TKeepsakeKind } from "@/features/pet/meet/keepsakes";
import { LoveLock, WishNote } from "@/features/pet/meet/venueArtBits";
import { cx } from "@/shared/ui/ui";
import { Doodle } from "./PetIcons";

interface IIconProps {
  className?: string;
}

/** 하트로 봉한 편지 */
export const LetterIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M7 13.4c0-1.4 1-2.4 2.4-2.5 9.8-.6 19.4-.6 29.2 0 1.4.1 2.4 1.1 2.4 2.5.4 7.4.4 14.4 0 21.6 0 1.4-1 2.4-2.4 2.5-9.8.6-19.4.6-29.2 0C8 37.4 7 36.4 7 35c-.4-7.2-.4-14.2 0-21.600Z" fill="#fffaf2" />
    <path d="M8 12.400C13.4 17.8 18.6 22.4 24 26.400c5.4-4 10.6-8.6 16-14" />
    <path d="M24 32.600c-3.8-2.8-5.8-4.6-5.8-7.2 0-2 1.4-3.4 3-3.4 1.2 0 2.2.8 2.8 2.2.6-1.4 1.6-2.2 2.8-2.2 1.6 0 3 1.4 3 3.4 0 2.6-2 4.4-5.8 7.200Z" fill="#e8695a" strokeWidth={2} />
  </Doodle>
);

/** 열어 본 편지. 봉투 위로 편지지가 나와 있다 */
const OpenedLetterIcon = ({ className }: IIconProps) => (
  <Doodle className={className}>
    <path d="M7.4 21.4 24 8l16.6 13.400Z" fill="#ecdcc3" />
    <path d="M12.4 12.800c7.8-.6 15.4-.6 23.2 0v17H12.400Z" fill="#fffaf2" />
    <path d="M17.6 18.400h12.800M17.6 23.400h8" strokeWidth={2} opacity={0.4} />
    <path d="M7.2 21.400c5.6 4.2 11.2 7.6 16.8 10 5.6-2.4 11.2-5.8 16.8-10 .4 5.8.3 10.4 0 16.2-.1 1.4-1 2.3-2.4 2.4-9.6.5-19.2.5-28.8 0-1.4-.1-2.3-1-2.4-2.4-.3-5.8-.4-10.4 0-16.200Z" fill="#f3d3b0" />
  </Doodle>
);

/** 글 하나의 그림. 쪽지와 자물쇠는 장면에 달린 것과 같은 그림, 같은 색이다 */
export const KeepsakeIcon = ({ kind, id, isOpened = false, className }: IIconProps & { kind: TKeepsakeKind; id: string; isOpened?: boolean }) => {
  if (kind === "letter") return isOpened ? <OpenedLetterIcon className={className} /> : <LetterIcon className={className} />;
  const color = keepsakeColorOf(kind, id);
  return (
    <Doodle className={className}>
      {kind === "wish" ? (
        <g transform="translate(24 2.5) scale(1.2)">
          <WishNote color={color} />
        </g>
      ) : (
        <g transform="translate(24 17) scale(1.6)">
          <LoveLock color={color} />
        </g>
      )}
    </Doodle>
  );
};

/** 안 읽은 편지가 있다는 작은 표시. className은 붙일 자리다 */
export const MailBadge = ({ className }: IIconProps) => (
  <span aria-hidden className={cx("game-float flex size-5.5 items-center justify-center rounded-full border-2 border-white bg-[#ffc2d1]", className)}>
    <LetterIcon className="size-4.5" />
  </span>
);
