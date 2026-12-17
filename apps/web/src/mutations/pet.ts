import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  buyCharacterItem,
  carePet,
  claimPetLevelReward,
  drainPetGauge,
  pickPetGender,
  putPartnerCharacter,
  putPartnerHome,
  renamePet,
  setPetMood,
  swapPetGender,
  type IPet,
  type TPetAction,
  type TPetGender,
  type TPetMood,
} from "../api";
import { queryKeys } from "../queries";

const patchPet = (client: QueryClient, patch: (pet: IPet) => IPet) => client.setQueryData<IPet>(queryKeys.pet, prev => (prev ? patch(prev) : prev));

const refetchPet = (client: QueryClient) => client.invalidateQueries({ queryKey: queryKeys.pet });

/** 돌봐서 애정 레벨이 오르면 onLevelUp을 부른다. 화면을 떠난 뒤 보낸 연타 묶음에도 불려야 해서 mutate가 아니라 훅에 받는다 */
export const useCarePetMutation = ({ onLevelUp }: { onLevelUp?: (level: number) => void } = {}) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ action, count = 1 }: { action: TPetAction; count?: number }) => carePet(action, count),
    onSuccess: async next => {
      // 돌보는 사이에 시작된 다시 받기는 돌보기 전 값을 들고 와서 방금 돌본 결과를 덮을 수 있다. 버리고 아래에서 새로 받는다.
      const wasFetching = client.isFetching({ queryKey: queryKeys.pet }) > 0;
      if (wasFetching) await client.cancelQueries({ queryKey: queryKeys.pet });
      const before = client.getQueryData<IPet>(queryKeys.pet)?.affection?.level;
      patchPet(client, prev => ({ ...prev, ...next }));
      if (before && next.affection && next.affection.level > before) onLevelUp?.(next.affection.level);
      if (wasFetching) void refetchPet(client);
    },
  });
};

export const useDrainPetGaugeMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ whose, gauge }: { whose: "partner" | "mine"; gauge: keyof IPet["stats"] }) => drainPetGauge(whose, gauge),
    onSuccess: () => refetchPet(client),
  });
};

export const useClaimPetLevelRewardMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (level?: number) => claimPetLevelReward(level),
    onSuccess: result => patchPet(client, prev => ({ ...prev, affection: result.affection, points: result.points })),
    onError: () => void refetchPet(client),
  });
};

export const usePutPartnerHomeMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: putPartnerHome,
    onSuccess: result => patchPet(client, prev => ({ ...prev, home: result.home })),
  });
};

export const usePutPartnerCharacterMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: putPartnerCharacter,
    onSuccess: ({ character }) => {
      patchPet(client, prev => ({ ...prev, character }));
      void client.invalidateQueries({ queryKey: queryKeys.gifts });
    },
  });
};

export const useSwapPetGenderMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: swapPetGender,
    onSuccess: result => patchPet(client, prev => ({ ...prev, gender: result.gender, character: result.character, points: result.points })),
  });
};

export const usePickPetGenderMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (gender: TPetGender) => pickPetGender(gender),
    onSuccess: result => patchPet(client, prev => ({ ...prev, gender: result.gender, character: result.character })),
    // 다른 기기에서 먼저 골랐으면 그 성별로 다시 받는다.
    onError: () => void refetchPet(client),
  });
};

export const useRenamePetMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: renamePet,
    onSuccess: result => patchPet(client, prev => ({ ...prev, name: result.name, points: result.points, renamePrice: result.renamePrice })),
  });
};

export const useSetPetMoodMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (mood: TPetMood | null) => setPetMood(mood),
    onSuccess: result => client.setQueryData<IPet>(queryKeys.pet, prev => (prev?.mine ? { ...prev, mine: { ...prev.mine, mood: result.mood } } : prev)),
  });
};

/** 선물은 상대가 키우는 내 캐릭터의 옷장으로 가서, 내가 키우는 캐릭터의 옷장과 차림은 그대로 둔다 */
export const useBuyCharacterItemMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, gift = false }: { id: string; gift?: boolean }) => buyCharacterItem(id, gift),
    onSuccess: (result, { id, gift }) =>
      patchPet(client, prev =>
        gift
          ? { ...prev, points: result.points, mine: prev.mine && { ...prev.mine, owned: [...(prev.mine.owned ?? []), id] } }
          : { ...prev, points: result.points, owned: result.owned },
      ),
  });
};
