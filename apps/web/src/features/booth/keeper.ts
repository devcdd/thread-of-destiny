interface IKept<T> {
  blob: Blob;
  generation: number;
  promise: Promise<T>;
  /** 이 업로드가 끝난 뒤 이 차례의 네컷 id. 실패했으면 앞 업로드의 것이다 */
  idAfter: Promise<string | undefined>;
  hasFailed: boolean;
  /** 올릴 때 앞서 넣은 네컷을 바꾸는 차례였는지. 실패하면 다음 업로드가 이 차례를 이어받는다 */
  isReplacing: boolean;
}

/**
 * 완성한 네컷을 보관함에 넣는 차례를 지킨다. 같은 차례에서 다시 완성한 것은 앞서 넣은 네컷을 바꾸고, startOver 뒤에는 새 네컷으로 넣는다.
 * 고쳐서 다시 완성한 것은 앞 업로드가 끝나야 바꿀 네컷 id를 알아서, 같은 차례의 업로드는 앞 것을 기다렸다 올린다.
 * seed를 주면 첫 차례는 보관함의 그 네컷을 바꾼다
 */
export const createSheetKeeper = <T extends { id: string }>(upload: (blob: Blob, replaces?: string) => Promise<T>, seed?: string) => {
  let generation = 0;
  let kept: IKept<T> | undefined;
  const target = () => (kept?.generation === generation ? kept.idAfter : Promise.resolve(generation === 0 ? seed : undefined));
  const isReplacing = (): boolean => (kept?.generation === generation ? !kept.hasFailed || kept.isReplacing : generation === 0 && seed !== undefined);
  return {
    /** 지금 다시 완성하면 바꿀 보관함의 네컷 id. 넣는 중이면 끝난 뒤에 준다 */
    target,
    /** 지금 완성하면 보관함에 새 네컷이 생기는지. 새 네컷만 실타래가 든다. 넣는 중인 것은 들어간다고 본다 */
    makesNew: () => !isReplacing(),
    /** onShown은 넣은 것이 아직 마지막으로 완성한 네컷일 때만 부른다. 같은 blob을 다시 주면 넣던 것을 기다리고, 실패했던 것이면 다시 넣는다 */
    keep(blob: Blob, onShown?: () => void): Promise<T> {
      if (kept?.blob === blob && !kept.hasFailed) return kept.promise;
      const current = generation;
      const before = target();
      const promise = before.then(replaces => upload(blob, replaces));
      const entry: IKept<T> = { blob, generation: current, promise, idAfter: promise.then(sheet => sheet.id, () => before), hasFailed: false, isReplacing: isReplacing() };
      kept = entry;
      promise.then(
        () => {
          if (kept === entry && generation === current) onShown?.();
        },
        () => {
          entry.hasFailed = true;
        },
      );
      return promise;
    },
    startOver() {
      generation += 1;
    },
  };
};
