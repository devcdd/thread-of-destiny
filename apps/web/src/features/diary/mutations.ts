import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/shared/api/client";
import {
  addAnswer,
  addComment,
  addLikes,
  addVoiceComment,
  deleteAnswer,
  deleteComment,
  deleteEntry,
  deleteEntryDraft,
  saveEntry,
  saveEntryDraft,
  setAnswerLike,
  setCommentLike,
  updateAnswer,
  updateComment,
  type IDay,
  type IEntry,
  type IEntryPhotoChange,
} from "./api";
import { queryKeys, useInvalidate } from "@/shared/api/queryClient";
import type { IRichText } from "./richText";

export const useSaveEntryMutation = (day: string) => {
  const queryClient = useQueryClient();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({
      text,
      base,
      photos,
    }: {
      text: IRichText;
      base: Parameters<typeof saveEntry>[2];
      photos: IEntryPhotoChange;
    }) => saveEntry(day, text, base, photos),
    onSuccess: ({ pointsEarned }, { photos }) => {
      // 붙인 사진은 이제 글의 사진이다. 다시 받기 전에 고치기를 열어도 올려 둔 사진으로 또 보이지 않게 캐시에서 뺀다.
      queryClient.setQueryData<IDay>(queryKeys.day(day), old =>
        old ? { ...old, myDraftPhotos: (old.myDraftPhotos ?? []).filter(photo => !photos.draftPhotoIds.includes(photo.id)) } : old,
      );
      void invalidate.day(day);
      if (pointsEarned) void queryClient.invalidateQueries({ queryKey: queryKeys.gifts });
    },
    onError: reason => {
      // 화면을 켜 둔 채 자정이 지났거나(412) 고치던 글을 쓴 날이 지났거나(403) 붙이려던 사진이 맞지 않으면(422) 오늘과 그날 글을 다시 받는다.
      if (reason instanceof ApiError && [403, 412, 422].includes(reason.status)) void invalidate.day(day);
    },
  });
};

export const useDeleteEntryMutation = (day: string) => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: () => deleteEntry(day), onSuccess: () => void invalidate.day(day) });
};

export const useSaveEntryDraftMutation = (day: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (text: IRichText) => saveEntryDraft(day, text),
    // 탭을 옮겼다 돌아와도 방금 임시저장한 글을 다른 기기의 것으로 보지 않게 캐시에도 넣는다.
    onSuccess: ({ body, marks, savedAt }) => queryClient.setQueryData<IDay>(queryKeys.day(day), old => (old ? { ...old, myDraft: { body, marks, savedAt } } : old)),
  });
};

export const useDeleteEntryDraftMutation = (day: string) => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: () => deleteEntryDraft(day), onSuccess: () => void invalidate.day(day) });
};

export const useAddCommentMutation = (day: string) => {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ entryId, body }: { entryId: string; body: string }) => addComment(entryId, body),
    onSuccess: () => void invalidate.day(day),
  });
};

export const useAddVoiceCommentMutation = (day: string) => {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ entryId, blob, durationMs, wave }: { entryId: string; blob: Blob; durationMs: number; wave?: string }) =>
      addVoiceComment(entryId, blob, durationMs, wave),
    onSuccess: () => void invalidate.day(day),
  });
};

export const useUpdateCommentMutation = (day: string) => {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: string }) => updateComment(id, body),
    onSuccess: () => void invalidate.day(day),
  });
};

export const useDeleteCommentMutation = (day: string) => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => deleteComment(id), onSuccess: () => void invalidate.day(day) });
};

const mapEntries = (day: IDay, change: (entry: IEntry) => IEntry): IDay => ({
  ...day,
  mine: day.mine && change(day.mine),
  partner: day.partner && change(day.partner),
});

/** 날짜를 옮겼다 바로 돌아와도 방금 누른 하트가 보이게 캐시에도 넣는다 */
export const useAddLikesMutation = (day: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ entryId, count, keepalive }: { entryId: string; count: number; keepalive: boolean }) => addLikes(entryId, count, keepalive),
    onSuccess: ({ likes, myLikes }, { entryId }) =>
      queryClient.setQueryData<IDay>(
        queryKeys.day(day),
        old => old && mapEntries(old, entry => (entry.id === entryId ? { ...entry, likes, myLikes } : entry)),
      ),
  });
};

export const useSetCommentLikeMutation = (day: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, liked, keepalive }: { id: string; liked: boolean; keepalive: boolean }) => setCommentLike(id, liked, keepalive),
    onSuccess: ({ liked }, { id }) =>
      queryClient.setQueryData<IDay>(
        queryKeys.day(day),
        old =>
          old &&
          mapEntries(old, entry => ({
            ...entry,
            comments: entry.comments.map(comment => (comment.id === id ? { ...comment, liked } : comment)),
          })),
      ),
  });
};

export const useAddAnswerMutation = (day: string) => {
  const queryClient = useQueryClient();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: string) => addAnswer(day, body),
    // 한 번만 답할 수 있어서, 다시 받는 동안 빈 입력칸이 남아 또 답할 수 있는 것처럼 보이지 않게 캐시에도 넣는다.
    onSuccess: answer =>
      queryClient.setQueryData<IDay>(
        queryKeys.day(day),
        old => old && { ...old, answers: [...(old.answers ?? []).filter(each => each.id !== answer.id), answer] },
      ),
    // 다른 기기에서 먼저 답했거나(409) 저장은 됐는데 응답을 못 받았을 때도 남긴 답이 보이게 다시 받는다.
    onSettled: () => void invalidate.day(day),
  });
};

export const useUpdateAnswerMutation = (day: string) => {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: string }) => updateAnswer(id, body),
    // 남긴 날이 지나 거절되면(403) 고치기 버튼이 사라지게 다시 받는다.
    onSettled: () => void invalidate.day(day),
  });
};

export const useDeleteAnswerMutation = (day: string) => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => deleteAnswer(id), onSettled: () => void invalidate.day(day) });
};

export const useSetAnswerLikeMutation = (day: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, liked, keepalive }: { id: string; liked: boolean; keepalive: boolean }) => setAnswerLike(id, liked, keepalive),
    onSuccess: ({ liked }, { id }) =>
      queryClient.setQueryData<IDay>(
        queryKeys.day(day),
        old => old && { ...old, answers: old.answers?.map(answer => (answer.id === id ? { ...answer, liked } : answer)) },
      ),
  });
};
