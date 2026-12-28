import { DEFAULT_CAPTION, type ICaption } from "@/features/booth/caption";
import type { TLayoutId } from "@/features/booth/frames";
import type { IFilterChoice } from "@/features/booth/looks";
import type { IBoothPhoto } from "@/features/booth/photos";
import type { IPlacement } from "@/features/booth/placement";
import type { IBoothStart, TBoothStep } from "@/features/booth/recipe";

// 만들던 네컷을 기기에 남겨서 앱이 꺼지거나 새 버전으로 다시 불러와도 이어 만든다. 가져온 사진은 Blob이라 localStorage 대신 IndexedDB에 둔다.
// 저절로 남기는 것은 사람마다 하나로 열쇠가 userId고, 임시 저장한 것은 여러 개라 열쇠가 `userId/id`다.
const DB_NAME = "tod-booth";
const STORE = "drafts";
// 저절로 남긴 것이 오래되면 이어 만들 일이 드물어서 사흘이 지나면 버린다.
const KEEP_MS = 3 * 24 * 60 * 60 * 1000;

/** 남겨 둘 만드는 중의 상태 */
export interface IBoothDraftState {
  step: TBoothStep;
  picks: IBoothPhoto[];
  localPhotos: IBoothPhoto[];
  layout: TLayoutId;
  cells: (IBoothPhoto | null)[];
  places: IPlacement[];
  filter: IFilterChoice;
  frameId: string;
  tone: number;
  caption: ICaption;
  /** 다시 꾸미던 것이면 바꿀 보관함의 네컷 */
  seed?: string;
  /** 같이 찍기를 꾸미던 것이면 그 같이 찍기 */
  jam?: string;
  /** 다시 꾸미던 네컷에 적힌 날 */
  day?: string;
  /** 임시 저장한 것을 이어 만들던 것이면 그 id */
  savedId?: string;
}

interface IStoredPhoto {
  key: string;
  w: number;
  h: number;
  /** 서버 사진의 주소. 가져온 사진은 blob이 대신한다 */
  src?: string;
  thumb?: string;
  blob?: Blob;
}

export interface IStoredDraft {
  v: 1;
  savedAt: number;
  photos: IStoredPhoto[];
  picks: string[];
  local: string[];
  cells: (string | null)[];
  step: Exclude<TBoothStep, "done">;
  layout: TLayoutId;
  places: IPlacement[];
  filter: IFilterChoice;
  frameId: string;
  tone: number;
  caption: ICaption;
  seed?: string;
  jam?: string;
  day?: string;
  savedId?: string;
}

export const toStoredDraft = (state: IBoothDraftState, now: number): IStoredDraft => {
  const photos = new Map<string, IStoredPhoto>();
  for (const photo of [...state.localPhotos, ...state.picks, ...state.cells]) {
    if (!photo || photos.has(photo.key)) continue;
    photos.set(photo.key, photo.blob ? { key: photo.key, w: photo.w, h: photo.h, blob: photo.blob } : { key: photo.key, w: photo.w, h: photo.h, src: photo.src, thumb: photo.thumb });
  }
  return {
    v: 1,
    savedAt: now,
    photos: [...photos.values()],
    picks: state.picks.map(photo => photo.key),
    local: state.localPhotos.map(photo => photo.key),
    cells: state.cells.map(cell => cell?.key ?? null),
    // 다 만든 것은 보관함에 들어가서 남기지 않지만, 넣기 전에 꺼졌으면 프레임 고르기부터 다시 완성한다.
    step: state.step === "done" ? "frame" : state.step,
    layout: state.layout,
    places: state.places,
    filter: state.filter,
    frameId: state.frameId,
    tone: state.tone,
    caption: state.caption,
    seed: state.seed,
    jam: state.jam,
    day: state.day,
    savedId: state.savedId,
  };
};

export interface IFoundDraft {
  start: IBoothStart;
  seed?: string;
  jam?: string;
  savedId?: string;
}

/** 남긴 것을 시작 상태로 되돌린다. 가져온 사진은 makeUrl로 다시 주소를 만든다. keepMs보다 오래됐거나 담은 사진이 없으면 undefined다 */
export const fromStoredDraft = (stored: IStoredDraft | undefined, now: number, makeUrl: (blob: Blob) => string, keepMs = KEEP_MS): IFoundDraft | undefined => {
  if (stored?.v !== 1 || now - stored.savedAt > keepMs || stored.picks.length === 0) return undefined;
  const photos = new Map<string, IBoothPhoto>();
  for (const each of stored.photos) {
    if (each.blob) {
      const url = makeUrl(each.blob);
      photos.set(each.key, { key: each.key, src: url, thumb: url, w: each.w, h: each.h, blob: each.blob });
    } else if (each.src) photos.set(each.key, { key: each.key, src: each.src, thumb: each.thumb ?? each.src, w: each.w, h: each.h });
  }
  const pick = (keys: string[]) => keys.flatMap(key => photos.get(key) ?? []);
  return {
    seed: stored.seed,
    jam: stored.jam,
    savedId: stored.savedId,
    start: {
      step: stored.step,
      picks: pick(stored.picks),
      localPhotos: pick(stored.local),
      layout: stored.layout,
      cells: stored.cells.map(key => (key ? (photos.get(key) ?? null) : null)),
      places: stored.places,
      filter: stored.filter,
      frameId: stored.frameId,
      tone: stored.tone,
      // 글꼴을 고르기 전에 남긴 것도 이어 만들 수 있게 빠진 값은 기본값으로 채운다.
      caption: { ...DEFAULT_CAPTION, ...stored.caption },
      day: stored.day,
    },
  };
};

const openDb = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const run = async <T,>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) => {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
};

// 저장소를 막은 브라우저(사파리 개인 정보 보호 모드 등)에서는 남기지 못해도 만들기는 그대로 한다.
export const saveBoothDraft = (userId: string, state: IBoothDraftState) => run("readwrite", store => store.put(toStoredDraft(state, Date.now()), userId)).catch(() => undefined);

export const loadBoothDraft = async (userId: string) => {
  try {
    return fromStoredDraft(await run<IStoredDraft | undefined>("readonly", store => store.get(userId)), Date.now(), blob => URL.createObjectURL(blob));
  } catch {
    return undefined;
  }
};

export const clearBoothDraft = (userId: string) => run("readwrite", store => store.delete(userId)).catch(() => undefined);

const savedKeyOf = (userId: string, id: string) => `${userId}/${id}`;

/** 임시 저장한다. 이어 만들던 것이면 그것을 바꾼다. 저절로 남긴 것과 달리 못 남기면 reject해서 화면이 알리게 한다 */
export const saveDraftForLater = async (userId: string, state: IBoothDraftState) => {
  const savedId = state.savedId ?? crypto.randomUUID();
  try {
    await run("readwrite", store => {
      const request = store.put(toStoredDraft({ ...state, savedId }, Date.now()), savedKeyOf(userId, savedId));
      store.delete(userId);
      return request;
    });
  } catch {
    throw new Error("이 기기에 임시 저장하지 못했어요. 저장 공간이 넉넉한지 확인해 주세요");
  }
};

export interface ISavedDraft extends IStoredDraft {
  savedId: string;
}

/** 이 기기에 임시 저장한 것을 최근 것부터 준다 */
export const listSavedDrafts = async (userId: string): Promise<ISavedDraft[]> => {
  try {
    const all = await run<IStoredDraft[]>("readonly", store => store.getAll(IDBKeyRange.bound(savedKeyOf(userId, ""), savedKeyOf(userId, "\uffff"))));
    return all.filter((each): each is ISavedDraft => each.savedId !== undefined).sort((a, b) => b.savedAt - a.savedAt);
  } catch {
    return [];
  }
};

export const loadSavedDraft = async (userId: string, id: string) => {
  try {
    return fromStoredDraft(await run<IStoredDraft | undefined>("readonly", store => store.get(savedKeyOf(userId, id))), Date.now(), blob => URL.createObjectURL(blob), Infinity);
  } catch {
    return undefined;
  }
};

export const deleteSavedDraft = (userId: string, id: string) => run("readwrite", store => store.delete(savedKeyOf(userId, id)));
