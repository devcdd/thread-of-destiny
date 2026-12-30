/** 캐릭터 머리 위의 이름표 */
export const NameTag = ({ name }: { name: string }) => (
  <p className="game-key flex h-6 max-w-40 items-center rounded-full px-2.5 text-[0.78rem] font-bold whitespace-nowrap">
    <span className="truncate select-text">{name}</span>
  </p>
);
