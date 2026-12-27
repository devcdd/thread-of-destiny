import { describe, expect, it, vi } from "vitest";
import { createSheetKeeper } from "./keeper";

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
};

/** 올린 순서대로 끝낼 수 있는 가짜 업로드 */
const fakeUpload = () => {
  const calls: { replaces?: string; done: ReturnType<typeof deferred<{ id: string }>> }[] = [];
  const upload = vi.fn((_blob: Blob, replaces?: string) => {
    const done = deferred<{ id: string }>();
    calls.push({ replaces, done });
    return done.promise;
  });
  return { upload, calls };
};

const flush = () => new Promise(resolve => setTimeout(resolve, 0));

describe("createSheetKeeper", () => {
  it("앞 업로드가 끝나기 전에 다시 완성하면 기다렸다가 앞 네컷을 바꾼다", async () => {
    const { upload, calls } = fakeUpload();
    const keeper = createSheetKeeper(upload);
    void keeper.keep(new Blob(["a"]));
    void keeper.keep(new Blob(["b"]));
    await flush();
    expect(calls).toHaveLength(1);
    calls[0]!.done.resolve({ id: "A" });
    await flush();
    expect(calls).toHaveLength(2);
    expect(calls[1]!.replaces).toBe("A");
  });

  it("처음부터 다시 만든 뒤에 앞 업로드가 끝나도 새 네컷은 앞 것을 바꾸지 않는다", async () => {
    const { upload, calls } = fakeUpload();
    const keeper = createSheetKeeper(upload);
    const shown = vi.fn();
    void keeper.keep(new Blob(["a"]), shown);
    keeper.startOver();
    await flush();
    calls[0]!.done.resolve({ id: "A" });
    await flush();
    expect(shown).not.toHaveBeenCalled();
    void keeper.keep(new Blob(["b"]));
    await flush();
    expect(calls[1]!.replaces).toBeUndefined();
  });

  it("실패한 것은 다시 넣고, 실패한 뒤의 업로드는 그 앞에 넣은 네컷을 바꾼다", async () => {
    const { upload, calls } = fakeUpload();
    const keeper = createSheetKeeper(upload);
    const a = new Blob(["a"]);
    void keeper.keep(a);
    await flush();
    calls[0]!.done.resolve({ id: "A" });
    const b = new Blob(["b"]);
    const failed = keeper.keep(b);
    await flush();
    calls[1]!.done.reject(new Error("끊김"));
    await expect(failed).rejects.toThrow("끊김");
    void keeper.keep(b);
    await flush();
    expect(calls).toHaveLength(3);
    expect(calls[2]!.replaces).toBe("A");
  });

  it("같은 blob은 한 번만 올리고, seed를 주면 첫 네컷이 그것을 바꾼다", async () => {
    const { upload, calls } = fakeUpload();
    const keeper = createSheetKeeper(upload, "OLD");
    const a = new Blob(["a"]);
    const first = keeper.keep(a);
    expect(keeper.keep(a)).toBe(first);
    await flush();
    expect(calls).toHaveLength(1);
    expect(calls[0]!.replaces).toBe("OLD");
    keeper.startOver();
    void keeper.keep(new Blob(["b"]));
    await flush();
    expect(calls[1]!.replaces).toBeUndefined();
  });

  it("target은 다음 완성이 바꿀 네컷을 알려 준다", async () => {
    const { upload, calls } = fakeUpload();
    const keeper = createSheetKeeper(upload, "OLD");
    expect(await keeper.target()).toBe("OLD");
    void keeper.keep(new Blob(["a"]));
    const pending = keeper.target();
    await flush();
    calls[0]!.done.resolve({ id: "A" });
    expect(await pending).toBe("A");
    keeper.startOver();
    expect(await keeper.target()).toBeUndefined();
  });

  it("makesNew는 다음 완성이 보관함에 새 네컷을 만드는지 알려 준다", async () => {
    const { upload, calls } = fakeUpload();
    const keeper = createSheetKeeper(upload);
    expect(keeper.makesNew()).toBe(true);
    const failed = keeper.keep(new Blob(["a"]));
    expect(keeper.makesNew()).toBe(false);
    await flush();
    calls[0]!.done.reject(new Error("모자람"));
    await expect(failed).rejects.toThrow("모자람");
    expect(keeper.makesNew()).toBe(true);
    void keeper.keep(new Blob(["b"]));
    await flush();
    calls[1]!.done.resolve({ id: "B" });
    await flush();
    expect(keeper.makesNew()).toBe(false);
    keeper.startOver();
    expect(keeper.makesNew()).toBe(true);
  });

  it("seed가 있으면 첫 완성은 그 네컷을 바꿔서 새로 만들지 않는다", async () => {
    const { upload, calls } = fakeUpload();
    const keeper = createSheetKeeper(upload, "OLD");
    expect(keeper.makesNew()).toBe(false);
    const failed = keeper.keep(new Blob(["a"]));
    await flush();
    calls[0]!.done.reject(new Error("끊김"));
    await expect(failed).rejects.toThrow("끊김");
    expect(keeper.makesNew()).toBe(false);
  });
});
