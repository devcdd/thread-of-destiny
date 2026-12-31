import type { IPet } from "@/features/pet/api";
import { Character, CharacterPlaceholder, sanitizeCharacter } from "@/features/pet/components/Character";
import { HomeArt } from "@/features/pet/components/HomeArt";
import { sanitizeHome, WALLS } from "@/features/pet/home";
import { moodFaceOf, moodInfoOf } from "@/features/pet/mood";
import { ChevronIcon, cx } from "@/shared/ui/ui";

const STAGE_SIZE = 148;
/** 방 그림에서 카드에 보일 자리. 창문과 벽에 건 것, 캐릭터가 설 바닥이 같이 보인다 */
const ROOM_VIEW = [2, 50, 356, 218] as const;

/**
 * 연인 키우기로 가는 카드. 상대의 방에 상대의 캐릭터가 서 있고, 연인 키우기 화면처럼 고른 상태나 배고픔, 졸림을 표정에 담는다.
 * spec이 undefined면 아직 받는 중이라 캐릭터 자리만 비워 둔다
 */
export const PetCard = ({
  spec,
  pet,
  partnerName,
  hasReward,
  onOpen,
}: {
  spec: unknown;
  pet: IPet | undefined;
  partnerName: string;
  /** 받지 않은 애정 레벨 보상이 있는지 */
  hasReward: boolean;
  onOpen: () => void;
}) => {
  const { collapsed = false, ...face } = pet ? moodFaceOf(pet.stats, moodInfoOf(pet.mood?.mood)) : {};
  const home = sanitizeHome(pet?.home);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="relative isolate block aspect-[356/218] max-h-60 w-full overflow-hidden rounded-3xl border border-line text-left transition-transform active:scale-[0.985]"
      style={{ background: WALLS[home.wall].color }}
    >
      {pet && <HomeArt home={home} saved={pet.homeItems} view={ROOM_VIEW} className="absolute inset-0 -z-1 object-[50%_70%] dark:brightness-90 motion-safe:animate-[fade-in_240ms_ease-out]" />}
      <span className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
        <span className="relative flex h-8 min-w-0 items-center rounded-full bg-card px-3.5 font-bold">
          <span className="truncate">{partnerName} 키우기</span>
          {hasReward && <span role="img" aria-label="받을 애정 레벨 보상이 있어요" className="absolute -top-0.5 right-0.5 size-2.5 rounded-full bg-thread ring-2 ring-card" />}
        </span>
        <span className="flex h-8 shrink-0 items-center rounded-full bg-card pr-1.5 pl-3 text-[0.85rem] text-muted">
          돌보러 가기
          <ChevronIcon direction="right" />
        </span>
      </span>
      <span className="absolute inset-x-0 bottom-[3%] flex justify-center">
        <span aria-hidden className="absolute bottom-1 h-4 w-28 rounded-[50%] bg-[radial-gradient(closest-side,rgb(72_42_48/0.34),transparent)]" />
        {spec === null ? (
          <CharacterPlaceholder label={`${partnerName}의 캐릭터, 아직 성별을 고르지 않았어요`} size={STAGE_SIZE} />
        ) : (
          spec !== undefined && (
            <Character
              spec={{ ...sanitizeCharacter(spec), ...face }}
              label={`${partnerName}의 캐릭터`}
              size={STAGE_SIZE}
              collapsed={collapsed}
              className={cx("relative origin-bottom", !collapsed && "animate-[character-bob_2.4s_ease-in-out_infinite]")}
            />
          )
        )}
      </span>
    </button>
  );
};
