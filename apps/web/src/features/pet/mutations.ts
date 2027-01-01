import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { askPet, callMeet, carePet, checkoutPetItems, claimPetBadges, claimPetLevelReward, deleteMeetKeepsake, deleteMeetPhoto, drainPetGauge, editSharedRoom, harvestGarden, keepMeetPhoto, pickPetGender, pickSeed, postMeetFind, postMeetKeepsake, postMinigame, putPartnerCharacter, putPartnerHome, readMeetLetter, renamePet, replyPetMood, sendMeetTalk, setPetMood, swapPetGender, tellPetTask, thankPetMakeover, waterGarden, type IMeetTalk, type IPet, type TPetAction, type TPetGender, type TPetMood, type TPetMoodReply } from "./api";
import { type IGifts } from "@/features/gifts/api";
import { readyCountOf, type IBadges } from "@/features/pet/badges";
import { withFound, type IFind } from "@/features/pet/meet/finds";
import type { IGarden } from "@/features/pet/meet/garden";
import { withoutPhoto, withPhoto, type TMeetPhotoPages } from "@/features/pet/meet/photos";
import { countedWith, withKeepsake, withoutKeepsake, withReadLetter, type IKeepsakeCounts, type TKeepsakeKind, type TKeepsakePages } from "@/features/pet/meet/keepsakes";
import { withTalk, type TTalkPages } from "@/features/pet/meet/talk";
import { sanitizeRoom, type IRoom, type IRoomEdit } from "@/features/pet/room/roomPlan";
import { emitTaskDone } from "@/features/pet/taskBus";
import type { ITaskNews, ITasks } from "@/features/pet/tasks";
import { queryKeys } from "@/shared/api/queryClient";

const refetchPet = (client: QueryClient) => client.invalidateQueries({ queryKey: queryKeys.pet });

/**
 * 쓰기의 답으로 pet을 고친다. 고치기 전에 시작된 다시 받기는 예전 값을 들고 와서 덮을 수 있어서, 버리고 새로 받는다.
 * 답에 waitSeconds가 없으면 updatedAt에 pet을 받은 시각을 그대로 넘긴다. 화면은 그 시각부터 남은 시간을 센다
 */
const changePet = async (client: QueryClient, patch: (pet: IPet) => IPet, updatedAt?: number) => {
  const wasFetching = client.isFetching({ queryKey: queryKeys.pet }) > 0;
  if (wasFetching) await client.cancelQueries({ queryKey: queryKeys.pet });
  client.setQueryData<IPet>(queryKeys.pet, prev => (prev ? patch(prev) : prev), { updatedAt });
  if (wasFetching) void refetchPet(client);
};

/** waitSeconds가 없는 응답으로 pet을 고친다 */
const patchPet = (client: QueryClient, patch: (pet: IPet) => IPet) => changePet(client, patch, client.getQueryState(queryKeys.pet)?.dataUpdatedAt);

/** 실타래를 받거나 쓴 뒤에 부른다. 실타래 수와 주고받은 기록, 캐릭터 모습은 gifts에도 있어서 수는 바로 고치고 나머지는 다시 받는다 */
const syncGifts = (client: QueryClient, points: number) => {
  client.setQueryData<IGifts>(queryKeys.gifts, prev => (prev ? { ...prev, points } : prev));
  void client.invalidateQueries({ queryKey: queryKeys.gifts });
};

/** 방금 한 일로 센 오늘의 할 일을 캐시에 넣고, 해낸 것이 있으면 카드를 띄우는 화면에 알린다 */
const applyTask = async (client: QueryClient, news: (ITasks & Partial<ITaskNews>) | undefined) => {
  if (!news) return;
  const { done, earned = 0, points, ...tasks } = news;
  // 세기 전에 시작된 다시 받기가 예전 횟수로 덮지 않게 버린다. 답에 지금 상태가 다 들어 있어서 새로 받지 않는다.
  await client.cancelQueries({ queryKey: queryKeys.petTasks });
  client.setQueryData<ITasks>(queryKeys.petTasks, tasks);
  if (!done || points === undefined) return;
  await patchPet(client, prev => ({ ...prev, points }));
  syncGifts(client, points);
  emitTaskDone({ ...tasks, done, earned, points });
};

/** 내 요청의 답이 아니라 변경 스트림으로 온 오늘의 할 일을 넣는다 */
export const useApplyTask = () => {
  const client = useQueryClient();
  return useCallback((news: ITaskNews) => applyTask(client, news), [client]);
};

/**
 * 돌봐서 애정 레벨이 오르면 onLevelUp을, 경험치가 쌓이면 onXp를 부른다. 화면을 떠난 뒤 보낸 연타 묶음에도 불려야 해서 mutate가 아니라 훅에 받는다.
 * 막 시작한 캐릭터나 기념일에는 오른 게이지와 경험치가 달라서 화면이 셈하지 않고 답에서 읽는다
 */
export const useCarePetMutation = ({ onLevelUp, onXp }: { onLevelUp?: (level: number) => void; onXp?: (action: TPetAction, xp: number) => void } = {}) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ action, count = 1 }: { action: TPetAction; count?: number }) => {
      // 답을 기다리는 사이에 다시 받은 pet에 이번에 오른 경험치가 먼저 들어 있을 수 있어서, 보내기 전의 것과 견준다.
      const before = client.getQueryData<IPet>(queryKeys.pet)?.affection;
      return { ...(await carePet(action, count)), before };
    },
    // 답이 뒤바뀌어 오면 먼저 한 돌보기의 답이 나중 것을 덮어서 차례로 보낸다.
    scope: { id: "pet-care" },
    onSuccess: async ({ task, before, ...next }, { action }) => {
      await changePet(client, prev => ({ ...prev, ...next }));
      if (before && next.affection && next.affection.xp > before.xp) onXp?.(action, next.affection.xp - before.xp);
      if (before && next.affection && next.affection.level > before.level) onLevelUp?.(next.affection.level);
      await applyTask(client, task);
    },
    // 다른 기기에서 먼저 돌봐서 거절됐으면 게이지와 남은 시간이 화면이 아는 것과 다르다.
    onError: () => void refetchPet(client),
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
    onSuccess: async result => {
      await patchPet(client, prev => ({ ...prev, affection: result.affection, points: result.points }));
      syncGifts(client, result.points);
    },
    onError: () => void refetchPet(client),
  });
};

/** 배지를 받는다. 배지의 id를 빼면 받을 수 있는 것을 모두 받는다 */
export const useClaimPetBadgesMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (badge?: string) => claimPetBadges(badge),
    onSuccess: async ({ got: _got, earned: _earned, points, ...state }) => {
      // 받기 전에 시작된 다시 받기가 예전 단계로 덮지 않게 버린다. 답에 지금 상태가 다 들어 있다.
      await client.cancelQueries({ queryKey: queryKeys.petBadges });
      client.setQueryData<IBadges>(queryKeys.petBadges, state);
      await patchPet(client, prev => ({ ...prev, points, badgesReady: readyCountOf(state.badges) }));
      syncGifts(client, points);
    },
    // 다른 기기에서 먼저 받았으면 받은 모습으로 다시 그린다.
    onError: () => {
      void client.invalidateQueries({ queryKey: queryKeys.petBadges });
      void refetchPet(client);
    },
  });
};

export const usePutPartnerHomeMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: putPartnerHome,
    onSuccess: ({ home, homeItems }) => patchPet(client, prev => ({ ...prev, home, homeItems })),
  });
};

export const usePutPartnerCharacterMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: putPartnerCharacter,
    onSuccess: async ({ character }) => {
      await patchPet(client, prev => ({ ...prev, character }));
      void client.invalidateQueries({ queryKey: queryKeys.gifts });
    },
  });
};

export const useSwapPetGenderMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (to: TPetGender) => swapPetGender(to),
    onSuccess: async result => {
      await patchPet(client, prev => ({ ...prev, gender: result.gender, character: result.character, points: result.points }));
      syncGifts(client, result.points);
    },
    // 답을 받지 못한 앞선 요청으로 이미 바뀌어 있으면 그 성별로 다시 받는다.
    onError: () => void refetchPet(client),
  });
};

export const usePickPetGenderMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (gender: TPetGender) => pickPetGender(gender),
    onSuccess: async result => {
      await patchPet(client, prev => ({ ...prev, gender: result.gender, character: result.character, stats: result.stats }));
      void client.invalidateQueries({ queryKey: queryKeys.gifts });
    },
    // 다른 기기에서 먼저 골랐으면 그 성별로 다시 받는다.
    onError: () => void refetchPet(client),
  });
};

export const useRenamePetMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: renamePet,
    onSuccess: async result => {
      await patchPet(client, prev => ({ ...prev, name: result.name, points: result.points, renamePrice: result.renamePrice }));
      syncGifts(client, result.points);
    },
  });
};

export const useSetPetMoodMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (mood: TPetMood | null) => setPetMood(mood),
    onSuccess: result => patchPet(client, prev => (prev.mine ? { ...prev, mine: { ...prev.mine, mood: result.mood } } : prev)),
  });
};

export const useReplyPetMoodMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ mood, reply }: { mood: TPetMood; reply: TPetMoodReply }) => replyPetMood(mood, reply),
    onSuccess: (_, { reply }) => patchPet(client, prev => (prev.mood ? { ...prev, mood: { ...prev.mood, replies: [...new Set([...(prev.mood.replies ?? []), reply])] } } : prev)),
    // 그새 상태가 바뀌었으면 새 상태를 보여 준다.
    onError: () => void refetchPet(client),
  });
};

export const useAskPetMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: askPet,
    onSuccess: () => patchPet(client, prev => (prev.mine ? { ...prev, mine: { ...prev.mine, asked: true } } : prev)),
    // 다른 기기에서 먼저 불렀거나 날짜가 바뀌었으면 화면이 아는 것과 다르다.
    onError: () => void refetchPet(client),
  });
};

export const useCallMeetMutation = () => useMutation({ mutationFn: callMeet });

/** 보내는 중인 말. createdAt은 답이 오기 전까지 화면에 보일 때다 */
export interface ITalkInput {
  id: string;
  body: string;
  createdAt: string;
}

export const SEND_TALK_KEY = ["send-meet-talk"] as const;

/** 만나기에서 한 말을 남긴다. 창을 닫은 뒤에 답이 와도 말풍선이 떠야 해서 onSaid와 onFailed를 훅에 받는다 */
export const useSendMeetTalkMutation = ({ onSaid, onFailed }: { onSaid: (talk: IMeetTalk) => void; onFailed: (error: Error, body: string) => void }) => {
  const client = useQueryClient();
  return useMutation({
    mutationKey: SEND_TALK_KEY,
    mutationFn: (input: ITalkInput) => sendMeetTalk(input),
    scope: { id: "meet-talk" },
    onSuccess: async ({ task, ...talk }) => {
      // 보내기 전에 시작된 다시 받기는 방금 한 말을 빼고 와서 덮을 수 있다. 버리고 아래에서 새로 받는다.
      const wasFetching = client.isFetching({ queryKey: queryKeys.meetTalks }) > 0;
      if (wasFetching) await client.cancelQueries({ queryKey: queryKeys.meetTalks });
      client.setQueryData<TTalkPages>(queryKeys.meetTalks, data => data && withTalk(data, talk));
      if (wasFetching) void client.invalidateQueries({ queryKey: queryKeys.meetTalks });
      onSaid(talk);
      await applyTask(client, task);
    },
    onError: (error, { body }) => onFailed(error, body),
  });
};

/** 만나기에서 놀 것을 써서 무엇을 찾았는지 묻는다. 놀이는 화면에서 이미 끝나서 실패해도 알리지 않는다 */
export const useMeetFindMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: postMeetFind,
    // 꽃 구경하기처럼 오늘의 할 일이기도 한 놀 것은 아래의 알리기와 잇달아 보낸다. 두 답이 뒤바뀌어 오면 예전 횟수와 실타래가 남아서 한 줄로 세운다.
    scope: { id: "pet-task" },
    onSuccess: async ({ task, ...found }) => {
      // 찾기 전에 시작된 다시 받기는 방금 찾은 것을 빼고 와서 덮을 수 있다. 버리고 아래에서 새로 받는다.
      const wasFetching = client.isFetching({ queryKey: queryKeys.meetFinds }) > 0;
      if (wasFetching) await client.cancelQueries({ queryKey: queryKeys.meetFinds });
      client.setQueryData<IFind[]>(queryKeys.meetFinds, finds => finds && withFound(finds, found, new Date().toISOString()));
      if (wasFetching) void client.invalidateQueries({ queryKey: queryKeys.meetFinds });
      if (found.reward > 0) {
        await patchPet(client, prev => ({ ...prev, points: found.points }));
        syncGifts(client, found.points);
      }
      await applyTask(client, task);
    },
  });
};

/**
 * 내가 바꾼 글을 목록과 수에 바로 넣고 다시 받는다. 시트가 닫히자마자 나무에 달리는 것이 보여야 해서 답을 기다리지 않는다.
 * 바꾸기 전에 시작된 다시 받기는 방금 바꾼 것을 빼고 와서 덮을 수 있어서 버린다
 */
const syncKeepsakes = async (client: QueryClient, kind: TKeepsakeKind, change: { list: (data: TKeepsakePages) => TKeepsakePages; counts: (counts: IKeepsakeCounts) => IKeepsakeCounts }) => {
  await client.cancelQueries({ queryKey: queryKeys.meetKeepsakes });
  client.setQueryData<TKeepsakePages>(queryKeys.meetKeepsakesOf(kind), data => data && change.list(data));
  client.setQueryData<IKeepsakeCounts>(queryKeys.meetKeepsakeCounts, counts => counts && change.counts(counts));
  void client.invalidateQueries({ queryKey: queryKeys.meetKeepsakes });
};

/** 만나기에 소원 쪽지나 자물쇠, 편지를 남긴다 */
export const useLeaveKeepsakeMutation = (kind: TKeepsakeKind) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; body: string }) => postMeetKeepsake({ ...input, kind }),
    onSuccess: async ({ task, ...item }) => {
      await syncKeepsakes(client, kind, { list: data => withKeepsake(data, item), counts: counts => countedWith(counts, kind, item.id, 1) });
      await applyTask(client, task);
    },
  });
};

/** 받은 편지를 열어 본다 */
export const useReadLetterMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: readMeetLetter,
    onSuccess: letter =>
      syncKeepsakes(client, "letter", {
        list: data => withReadLetter(data, letter),
        counts: counts => ({ ...counts, letter: { ...counts.letter, unread: Math.max(0, counts.letter.unread - 1) } }),
      }),
    // 보낸 사람이 그 사이에 지운 편지면 목록에서도 빠져야 한다.
    onError: () => void client.invalidateQueries({ queryKey: queryKeys.meetKeepsakes }),
  });
};

/** 내가 남긴 글을 지운다 */
export const useDeleteKeepsakeMutation = (kind: TKeepsakeKind) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: deleteMeetKeepsake,
    onSuccess: (_, id) => syncKeepsakes(client, kind, { list: data => withoutKeepsake(data, id), counts: counts => countedWith(counts, kind, id, -1) }),
  });
};

/** 텃밭이 바뀐 답을 캐시에 넣는다. 바꾸기 전에 시작된 다시 받기가 예전 모습으로 덮지 않게 버린다 */
const syncGarden = async (client: QueryClient, garden: IGarden) => {
  await client.cancelQueries({ queryKey: queryKeys.meetGarden });
  client.setQueryData<IGarden>(queryKeys.meetGarden, garden);
};

/** 상대가 먼저 거뒀거나 다른 기기에서 물을 줘서 안 됐을 수 있어서, 실패하면 지금 모습을 다시 받는다 */
const refetchGarden = (client: QueryClient) => client.invalidateQueries({ queryKey: queryKeys.meetGarden });

/** 텃밭에 물을 준다 */
export const useWaterGardenMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: waterGarden,
    onSuccess: async ({ task, ...garden }) => {
      await syncGarden(client, garden);
      await applyTask(client, task);
    },
    onError: () => void refetchGarden(client),
  });
};

/** 텃밭에서 다 자란 것을 거둔다 */
export const useHarvestGardenMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: harvestGarden,
    onSuccess: async ({ task, points, ...garden }) => {
      await syncGarden(client, garden);
      await patchPet(client, prev => ({ ...prev, points }));
      syncGifts(client, points);
      await applyTask(client, task);
    },
    onError: () => void refetchGarden(client),
  });
};

/** 텃밭에 심긴 씨앗을 바꾼다 */
export const usePickSeedMutation = () => {
  const client = useQueryClient();
  return useMutation({ mutationFn: pickSeed, onSuccess: garden => syncGarden(client, garden), onError: () => void refetchGarden(client) });
};

/** 내가 남기거나 지운 사진을 사진첩에 바로 반영하고 다시 받는다. 바꾸기 전에 시작된 다시 받기는 덮어쓸 수 있어서 버린다 */
const syncPhotos = async (client: QueryClient, change: (data: TMeetPhotoPages) => TMeetPhotoPages) => {
  await client.cancelQueries({ queryKey: queryKeys.meetPhotos });
  client.setQueryData<TMeetPhotoPages>(queryKeys.meetPhotos, data => data && change(data));
  void client.invalidateQueries({ queryKey: queryKeys.meetPhotos });
};

/** 만나기에서 찍은 사진을 사진첩에 남긴다. 남기는 사이에 미니게임이 열리면 찍는 화면이 가려져서, 결과를 그 뒤에도 알리게 훅에 받는다 */
export const useKeepMeetPhotoMutation = ({ onKept, onFailed }: { onKept: (id: string) => void; onFailed: (error: Error) => void }) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: keepMeetPhoto,
    onSuccess: async (photo, { id }) => {
      await syncPhotos(client, data => withPhoto(data, photo));
      onKept(id);
    },
    onError: onFailed,
  });
};

/** 내가 찍은 사진을 사진첩에서 지운다 */
export const useDeleteMeetPhotoMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: deleteMeetPhoto,
    onSuccess: (_, id) => syncPhotos(client, data => withoutPhoto(data, id)),
    // 다른 기기에서 먼저 지운 사진이면 목록에서도 빠져야 한다.
    onError: () => void client.invalidateQueries({ queryKey: queryKeys.meetPhotos }),
  });
};

/** 놀 것을 썼거나 손을 잡은 것처럼 서버가 모르는 일을 알려서 오늘의 할 일로 센다. 놀이는 화면에서 이미 끝나서 실패해도 알리지 않는다 */
export const useTellPetTaskMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: tellPetTask,
    scope: { id: "pet-task" },
    onSuccess: news => applyTask(client, news),
  });
};

export const EDIT_ROOM_KEY = ["edit-shared-room"] as const;

/** 우리 방에서 바꾼 것을 저장한다. 가구를 놓을 때마다 부르고, 꾸미기를 닫은 뒤에 실패해도 알려야 해서 onFailed를 훅에 받는다 */
export const useEditRoomMutation = ({ onFailed }: { onFailed: (error: Error) => void }) => {
  const client = useQueryClient();
  return useMutation({
    mutationKey: EDIT_ROOM_KEY,
    mutationFn: async (edit: IRoomEdit) => sanitizeRoom(await editSharedRoom(edit)),
    // 같은 가구를 잇달아 옮겨도 마지막에 놓은 자리가 남게 차례로 보낸다.
    scope: { id: "shared-room" },
    onSuccess: async room => {
      // 저장하기 전에 시작된 다시 받기는 방금 바꾼 것을 빼고 와서 덮을 수 있다. 버리고 아래에서 새로 받는다.
      const wasFetching = client.isFetching({ queryKey: queryKeys.sharedRoom }) > 0;
      if (wasFetching) await client.cancelQueries({ queryKey: queryKeys.sharedRoom });
      client.setQueryData<IRoom>(queryKeys.sharedRoom, room);
      if (wasFetching) void client.invalidateQueries({ queryKey: queryKeys.sharedRoom });
    },
    onError: error => {
      // 상대가 먼저 놓았거나 치운 것이라, 지금 방을 다시 받아야 다음에 무엇을 할 수 있는지 안다.
      void client.invalidateQueries({ queryKey: queryKeys.sharedRoom });
      onFailed(error);
    },
  });
};

/** 판은 서버에 하나뿐이고 만나기 소식으로도 와서 캐시에 두지 않고 onTable로 넘긴다 */
export const useMinigameMutation = ({ onTable }: { onTable: (raw: unknown) => void }) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: postMinigame,
    // 카드 두 장을 빠르게 눌러도 누른 차례대로 뒤집는다.
    scope: { id: "minigame" },
    onSuccess: async answer => {
      onTable(answer);
      await applyTask(client, answer.task);
    },
  });
};

export const useThankPetMakeoverMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: thankPetMakeover,
    onSuccess: () => patchPet(client, prev => (prev.mine ? { ...prev, mine: { ...prev.mine, makeover: null } } : prev)),
    // 다른 기기에서 먼저 고맙다고 했으면 그 줄을 치운다.
    onError: () => void refetchPet(client),
  });
};

export const usePetCheckoutMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: checkoutPetItems,
    onSuccess: async ({ points, owned, mineOwned, character, home, homeItems }) => {
      await patchPet(client, prev => ({
        ...prev,
        points,
        owned,
        mine: prev.mine && { ...prev.mine, owned: mineOwned },
        ...(character !== undefined && { character }),
        ...(home !== undefined && { home, homeItems }),
      }));
      syncGifts(client, points);
      // 선물했으면 채팅에 선물 카드가 올라간다.
      void client.invalidateQueries({ queryKey: queryKeys.chat });
    },
    // 다른 기기에서 먼저 산 것처럼 화면이 모르는 변화가 있으면 실패하니, 다시 받아 지금 상태로 맞춘다.
    onError: () => void refetchPet(client),
  });
};
