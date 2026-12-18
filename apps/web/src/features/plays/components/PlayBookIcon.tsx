import { Doodle } from "@/features/pet/components/PetIcons";

/** 이것저것 탭의 놀도감 버튼. 먹도감과 같은 책 모양인데 표지가 탁한 분홍이고 눈이 그려져 있다 */
export const PlayBookIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M13.4 6.4h21.2c1.8 0 3 1.2 3 3v26.2H13.6c-2.4 0-4.2 1.6-4.2 3.8V10.6c0-2.4 1.6-4.2 4-4.2Z" fill="#d4a3ab" />
    <path d="M9.4 39.4c0-2.2 1.8-3.8 4.2-3.8h24v7.6h-24c-2.4 0-4.2-1.6-4.2-3.8Z" fill="#fffdf7" />
    <path d="M14.4 21c2.6-4.2 5.8-6.2 9.2-6.2s6.6 2 9.2 6.2c-2.6 4.2-5.8 6.2-9.2 6.2s-6.6-2-9.2-6.2Z" fill="#fffdf7" strokeWidth={2.2} />
    <circle cx="23.6" cy="21" r="3.4" fill="#6b4650" strokeWidth={1.8} />
    <circle cx="24.8" cy="19.8" r="1" fill="#fffdf7" stroke="none" />
    <path d="M17.4 14.6l-1.2-1.8M23.6 13v-2.2M29.8 14.6l1.2-1.8" strokeWidth={2} />
    <path d="M29.6 35.8v9l2.4-2 2.4 2v-9" fill="#8a5d7a" strokeWidth={2} />
  </Doodle>
);
