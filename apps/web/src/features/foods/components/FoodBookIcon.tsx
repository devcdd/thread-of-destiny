import { Doodle } from "@/features/pet/components/PetIcons";

/** 이것저것 탭의 먹도감 버튼. 표지에 포크와 숟가락을 그린 책에 빨간 실 갈피가 끼워져 있다 */
export const FoodBookIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M13.4 6.4h21.2c1.8 0 3 1.2 3 3v26.2H13.6c-2.4 0-4.2 1.6-4.2 3.8V10.6c0-2.4 1.6-4.2 4-4.2Z" fill="#f6b26b" />
    <path d="M9.4 39.4c0-2.2 1.8-3.8 4.2-3.8h24v7.6h-24c-2.4 0-4.2-1.6-4.2-3.8Z" fill="#fffdf7" />
    <path d="M18.6 13.2v4c0 1.6 1 2.6 2.4 2.6s2.4-1 2.4-2.6v-4M21 13.4v15.2" strokeWidth={2.2} />
    <path d="M29 20.6v8M29 12.8c1.8 0 3 1.8 3 4s-1.2 3.8-3 3.8-3-1.6-3-3.8 1.2-4 3-4Z" fill="#fffdf7" strokeWidth={2.2} />
    <path d="M29.6 35.8v9l2.4-2 2.4 2v-9" fill="#d2453b" strokeWidth={2} />
  </Doodle>
);
