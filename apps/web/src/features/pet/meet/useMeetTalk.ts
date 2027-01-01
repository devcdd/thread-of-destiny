import { useMutationState } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import type { IMeetTalk } from "@/features/pet/api";
import { SEND_TALK_KEY, useSendMeetTalkMutation, type ITalkInput } from "@/features/pet/mutations";
import { useMeetTalks } from "@/features/pet/queries";
import { newId } from "@/shared/lib/newId";
import { talkSeen } from "./seen";
import { talksOf, unreadOf } from "./talk";

/** 만나기 화면이 떠 있는 동안의 대화. isWatching은 대화가 열려 있고 화면이 보이는지다 */
export const useMeetTalk = ({ myId, isWatching, onSaid, onFailed }: { myId: string; isWatching: boolean; onSaid: (talk: IMeetTalk) => void; onFailed: (error: Error, body: string) => void }) => {
  const query = useMeetTalks();
  const talks = useMemo(() => talksOf(query.data), [query.data]);
  const { mutate } = useSendMeetTalkMutation({ onSaid, onFailed });
  const sending = useMutationState({ filters: { mutationKey: SEND_TALK_KEY, status: "pending" }, select: mutation => mutation.state.variables as ITalkInput });
  const [seen, setSeen] = useState(() => talkSeen.read(myId));
  const lastSeq = talks.at(-1)?.seq ?? 0;
  useEffect(() => {
    if (!isWatching || lastSeq <= seen) return;
    setSeen(lastSeq);
    talkSeen.write(myId, lastSeq);
  }, [isWatching, lastSeq, seen, myId]);

  return {
    query,
    talks,
    /** 아직 답을 받지 못한 말 */
    sending,
    unread: isWatching ? 0 : unreadOf(talks, myId, seen),
    send: (body: string) => mutate({ id: newId(), body, createdAt: new Date().toISOString() }),
  };
};

export type TMeetTalk = ReturnType<typeof useMeetTalk>;
