import type { IChatInput, IChatMessage, IChatPage } from "./api";

export interface IChatState {
  room: string;
  rev: number;
  /** 보낸 차례 */
  messages: IChatMessage[];
  /** 위로 더 받을 지난 대화가 있는지 */
  hasOlder: boolean;
  partnerReadSeq: number;
  myReadSeq: number;
  notice: IChatMessage | null;
}

/** 아직 서버에 남지 않은 메시지. 보내는 동안과 보내지 못했을 때 맨 아래에 보인다 */
export interface IOutgoing extends IChatInput {
  createdAt: string;
  status: "sending" | "failed";
}

export const stateOfPage = ({ room, rev, messages, hasMore, partnerReadSeq, myReadSeq, notice }: IChatPage): IChatState => ({
  room,
  rev,
  messages,
  hasOlder: hasMore,
  partnerReadSeq,
  myReadSeq,
  notice,
});

const newerNotice = (known: IChatMessage | null, next: IChatMessage | null) => (next && next.seq > (known?.seq ?? 0) ? next : known);

/** 보내거나 바꾼 뒤 답으로 온 메시지 하나를 넣는다. rev는 올리지 않는다. 올리면 그 앞 번호로 온 상대의 메시지를 못 받고 지나친다 */
export const storeMessage = (state: IChatState, message: IChatMessage): IChatState => ({
  ...state,
  messages: mergeMessages(state.messages, [message]),
  notice: message.kind === "notice" ? newerNotice(state.notice, message) : state.notice,
});

/** 서버의 답을 기다리지 않고 하트를 먼저 바꿔 보여 준다 */
export const markLiked = (state: IChatState, id: string, liked: boolean): IChatState => ({
  ...state,
  messages: state.messages.map(message => (message.id === id ? { ...message, liked } : message)),
});

/** 받은 메시지를 합친다. 내가 보낸 응답과 변경 알림이 어느 쪽부터 와도 rev가 큰 쪽이 남는다 */
export const mergeMessages = (messages: readonly IChatMessage[], incoming: readonly IChatMessage[]) => {
  const byId = new Map(messages.map(message => [message.id, message]));
  for (const message of incoming) {
    const known = byId.get(message.id);
    if (!known || known.rev < message.rev) byId.set(message.id, message);
  }
  return [...byId.values()].sort((a, b) => a.seq - b.seq);
};

/**
 * since로 받은 변경을 합친다. 아직 위로 올려 받지 않은 오래된 메시지를 수정하거나 지운 것이면 버린다.
 * 넣으면 그 사이 대화가 빠진 채로 이어져 보이고, 위로 올리면 바뀐 내용으로 받는다
 */
export const applyChanges = (state: IChatState, page: IChatPage): IChatState => {
  const oldestSeq = state.hasOlder ? (state.messages[0]?.seq ?? 0) : 0;
  return {
    ...state,
    rev: Math.max(state.rev, page.rev),
    messages: mergeMessages(state.messages, page.messages.filter(message => message.seq >= oldestSeq)),
    partnerReadSeq: Math.max(state.partnerReadSeq, page.partnerReadSeq),
    myReadSeq: Math.max(state.myReadSeq, page.myReadSeq),
    notice: newerNotice(state.notice, page.notice),
  };
};

export const prependOlder = (state: IChatState, page: IChatPage): IChatState => ({
  ...state,
  messages: mergeMessages(state.messages, page.messages),
  hasOlder: page.hasMore,
});

/** 읽었다고 알릴 차례. 상대가 보낸 것 가운데 아직 읽지 않은 것이 없으면 undefined다 */
export const readSeqOf = (state: IChatState | undefined, myId: string) => {
  const last = state?.messages.findLast(message => message.authorId !== myId);
  return state && last && last.seq > state.myReadSeq ? last.seq : undefined;
};

/** 상대가 보냈고 내가 아직 읽지 않은 것 가운데 마지막 효과. 여러 개가 쌓여 있어도 하나만 띄운다 */
export const unseenEffectOf = (state: IChatState | undefined, myId: string, sinceSeq: number) =>
  state?.messages.findLast(message => message.authorId !== myId && message.effect && !message.deletedAt && message.seq > sinceSeq);

/** 화면이 만드는 메시지 id. crypto.randomUUID는 같은 와이파이의 http 주소로 연 개발 화면에서 쓸 수 없다 */
export const newMessageId = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
};
