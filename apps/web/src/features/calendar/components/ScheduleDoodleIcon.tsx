import { Doodle } from "@/features/pet/components/PetIcons";

/** 지도에서 일정이 있는 자리를 알리는 달력. 빨간 머리띠에 고리 두 개가 걸려 있고 가운데에 하트를 그렸다 */
export const ScheduleDoodleIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M10.8 10.4c8.8-.6 17.6-.6 26.4 0 2.2.2 3.6 1.8 3.6 4v22.4c0 2.4-1.6 4-4 4.2-8.6.6-17.2.6-25.8 0-2.4-.2-4-1.8-4-4.2V14.4c0-2.2 1.6-3.8 3.8-4Z" fill="#fffdf7" />
    <path d="M10.8 10.4c8.8-.6 17.6-.6 26.4 0 2.2.2 3.6 1.8 3.6 4v4.4H7v-4.4c0-2.2 1.6-3.8 3.8-4Z" fill="#e7675a" />
    <path d="M16.4 6.4v7.2M31.6 6.4v7.2" strokeWidth={3} />
    <path d="M24 35.6c-4.4-3-7.4-5.6-7.4-9 0-2.2 1.6-3.8 3.6-3.8 1.6 0 3 1 3.8 2.8.8-1.8 2.2-2.8 3.8-2.8 2 0 3.6 1.6 3.6 3.8 0 3.4-3 6-7.4 9Z" fill="#f3a6b8" strokeWidth={2.2} />
  </Doodle>
);
