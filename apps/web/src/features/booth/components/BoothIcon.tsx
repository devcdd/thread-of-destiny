import { Doodle } from "@/features/pet/components/PetIcons";

/** 네컷 바로가기. 살짝 기운 세로 필름 한 줄에 사진 칸 넷과 아래 하트를 그린다 */
export const BoothIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <g transform="rotate(-8 24 24)">
      <path d="M15.4 4.2h17.2c1 0 1.8.8 1.8 1.8v36c0 1-.8 1.8-1.8 1.8H15.4c-1 0-1.8-.8-1.8-1.8V6c0-1 .8-1.8 1.8-1.8Z" fill="#2f2c29" />
      <path d="M17.2 7.6h13.6v6.6H17.2ZM17.2 16.4h13.6V23H17.2ZM17.2 25.2h13.6v6.6H17.2Z" fill="#f6c9d2" strokeWidth={1.8} />
      <path d="M17.2 34h13.6v3.4H17.2Z" fill="#fffdf7" strokeWidth={1.8} />
      <path d="M24 41.2c-1.6-1-2.6-1.9-2.6-3 0-.8.6-1.3 1.3-1.3.6 0 1 .3 1.3.9.3-.6.7-.9 1.3-.9.7 0 1.3.5 1.3 1.3 0 1.1-1 2-2.6 3Z" fill="#e0675c" stroke="none" />
    </g>
    <path d="M38.6 9.4l1.2 2.6 2.6 1.2-2.6 1.2-1.2 2.6-1.2-2.6-2.6-1.2 2.6-1.2Z" fill="#f6d16b" strokeWidth={1.6} />
  </Doodle>
);
