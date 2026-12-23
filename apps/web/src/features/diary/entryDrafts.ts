import { useCallback, useState } from "react";
import { clearDraft, readDraft, saveDraft } from "@/shared/lib/drafts";
import type { IEntryDraft } from "./api";
import { decodeRich, EMPTY_RICH, encodeRich, sameRich, trimRich, type IRichText } from "./richText";

// 한 사람이 휴대폰과 PC에서 같은 날 글을 쓰면 글이 둘로 갈린다. 화면에는 하나만 보여서, 나머지는 버리지 않고 이 기기에 따로 둔다.
// 서버에 있던 글을 덮어쓴 기기는 덮인 글을, 화면에서 밀려난 글이 있는 기기는 그 글을 맡는다.

export const newEntryKey = (day: string) => `entry.${day}`;
export const editEntryKey = (entryId: string) => `entry-edit.${entryId}`;
const asideKey = (day: string) => `entry-aside.${day}`;

/** 서버에 있는 내 글. 새 글을 쓰는 중이면 임시저장한 글이고, 고치는 중이면 남긴 글이다 */
export interface IRemoteText {
  text: IRichText;
  /** 마지막으로 저장한 때. 이 값이 바뀌면 다른 기기에서 저장한 것이다 */
  at: string;
}

export const remoteOfDraft = (draft: IEntryDraft | null | undefined): IRemoteText | undefined =>
  draft ? { text: { body: draft.body, marks: draft.marks ?? [] }, at: draft.savedAt } : undefined;

/** 서버가 앞뒤 공백을 잘라 저장해서, 공백만 다르면 같은 글로 본다 */
export const isSameText = (a: IRichText, b: IRichText) => sameRich(trimRich(a), trimRich(b));

/** 이 기기에 남은 초안을 두고 서버 글을 아직 보지 못했는지. 내용이 같으면 볼 것이 없다 */
export const isUnseenRemote = (key: string, remote: IRemoteText | undefined) => {
  const device = readDraft(key);
  return Boolean(device && remote && device.base !== remote.at && !isSameText(decodeRich(device.value), remote.text));
};

/** 글이 어디에 있던 것인지. 이 기기의 입력칸, 서버의 임시저장, 이미 남긴 글 가운데 하나다 */
export type TAsideKind = "device" | "draft" | "entry";

export interface IAsideText {
  text: IRichText;
  /** 마지막으로 쓰거나 저장한 때(epoch ms) */
  at: number;
  kind: TAsideKind;
}

/** 새 글 카드에 보여 줄 글. 이 기기에 남은 것과 임시저장한 것 가운데 나중 것이다. savedAt은 이 글을 임시저장한 때다 */
export const pickEntryText = (day: string, remote: IRemoteText | undefined): IAsideText & { savedAt?: string } => {
  const key = newEntryKey(day);
  const device = readDraft(key);
  const isUnseen = isUnseenRemote(key, remote);
  // 이 기기에서 저장했거나 불러온 임시저장에서 이어 쓴 글이면, 기기 시계가 어긋나 있어도 이 기기의 글이 나중 것이다.
  const isRemoteLater = remote !== undefined && isUnseen && Date.parse(remote.at) > (device?.savedAt ?? 0);
  if (device && !isRemoteLater) return { text: decodeRich(device.value), at: device.savedAt, kind: "device", savedAt: isUnseen ? undefined : remote?.at };
  return { text: remote?.text ?? EMPTY_RICH, at: remote ? Date.parse(remote.at) : 0, kind: "draft", savedAt: remote?.at };
};

interface IStoredAside extends Omit<IAsideText, "text"> {
  value: string;
}

export const readAsides = (day: string): IAsideText[] => {
  const stored = readDraft(asideKey(day));
  if (!stored) return [];
  try {
    return (JSON.parse(stored.value) as IStoredAside[]).map(({ value, at, kind }) => ({ text: decodeRich(value), at, kind }));
  } catch {
    return [];
  }
};

const writeAsides = (day: string, asides: IAsideText[]) => {
  if (asides.length === 0) clearDraft(asideKey(day));
  else saveDraft(asideKey(day), JSON.stringify(asides.map(({ text, at, kind }) => ({ value: encodeRich(text), at, kind }) satisfies IStoredAside)));
};

/** 글을 따로 둔다. 빈 글은 두지 않고, 같은 글이 이미 있으면 새것만 남긴다 */
export const putAside = (day: string, aside: IAsideText) => {
  if (!aside.text.body.trim()) return;
  writeAsides(day, [aside, ...readAsides(day).filter(each => !isSameText(each.text, aside.text))]);
};

export const dropAside = (day: string, aside: IAsideText) =>
  writeAsides(
    day,
    readAsides(day).filter(each => !isSameText(each.text, aside.text)),
  );

/** key의 초안을 따로 두고 자리를 비운다. 화면에 보이는 글(shown)과 같으면 비우기만 한다. 따로 둔 글이 있으면 true */
export const setAsideDraft = (day: string, key: string, shown?: IRichText) => {
  const device = readDraft(key);
  if (!device) return false;
  const text = decodeRich(device.value);
  const isKept = Boolean(text.body.trim()) && !(shown && isSameText(text, shown));
  if (isKept) putAside(day, { text, at: device.savedAt, kind: "device" });
  clearDraft(key);
  return isKept;
};

/** 그날 따로 둔 글과 그 글을 넣고 빼는 함수. setAsideDraft처럼 화면 밖에서 바꿨으면 refresh로 다시 읽는다 */
export const useAsides = (day: string) => {
  const [asides, setAsides] = useState(() => readAsides(day));
  const refresh = useCallback(() => setAsides(readAsides(day)), [day]);
  const put = useCallback(
    (aside: IAsideText) => {
      putAside(day, aside);
      refresh();
    },
    [day, refresh],
  );
  const drop = useCallback(
    (aside: IAsideText) => {
      dropAside(day, aside);
      refresh();
    },
    [day, refresh],
  );
  return { asides, put, drop, refresh };
};

/** 따로 둔 글 가운데 지금 보이는 글(shown)과 다른 것. 같은 글은 알릴 것이 없다 */
export const asidesBeside = (asides: IAsideText[], shown: IRichText) => asides.filter(aside => !isSameText(aside.text, shown));
