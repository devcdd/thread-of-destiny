import { Doodle } from "@/features/pet/components/PetIcons";

/** 버킷리스트. 체크한 목록 종이가 꽂힌 빨간 양동이에 하트를 그렸다. 먹도감 음식이나 깃발에 달면 버킷리스트와 이은 것이라는 표시다 */
export const BucketIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M15.6 5.4h17.2c1 0 1.8.8 1.8 1.8v17H13.8v-17c0-1 .8-1.8 1.8-1.8Z" fill="#fffdf7" />
    <path d="M17.8 11.8l1.8 1.8 3-3.4M26.2 12h4.8M17.8 18.4l1.8 1.8 3-3.4M26.2 18.6h4.8" stroke="#4a9a52" strokeWidth={2.2} />
    <path d="M8.6 23.8h30.8l-3.2 16.2c-.4 2-2 3.2-4 3.2H15.8c-2 0-3.6-1.2-4-3.2Z" fill="#e8695a" />
    <path d="M7 23.8h34" strokeWidth={3.2} />
    <path d="M20.2 33.6c-1.8-1.8-.4-4.4 1.8-3.8.9.2 1.6.9 2 1.8.4-.9 1.1-1.6 2-1.8 2.2-.6 3.6 2 1.8 3.8L24 37.4Z" fill="#fffdf8" strokeWidth={2} />
  </Doodle>
);
