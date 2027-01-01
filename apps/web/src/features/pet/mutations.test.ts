import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "@/shared/api/queryClient";
import * as api from "./api";
import type { IPet } from "./api";
import { useCarePetMutation, useClaimPetLevelRewardMutation, useKeepMeetPhotoMutation, usePutPartnerCharacterMutation } from "./mutations";

vi.mock("./api");

/** 밖에서 답을 주는 때를 정하는 요청 */
const held = <T>() => {
  let answer!: (value: T) => void;
  let fail!: (error: Error) => void;
  const promise = new Promise<T>((resolve, reject) => ([answer, fail] = [resolve, reject]));
  return { promise, answer, fail };
};

const affectionOf = (xp: number, level = 1, claimed = false) => ({ level, xp, levelXp: 0, nextXp: 130, rewards: [{ level: 2, points: 100, claimed, bonus: false }] });
const petOf = (rest: object) => ({ affection: affectionOf(0), points: 0, character: { hair: ["old"] }, ...rest }) as unknown as IPet;
const stateOf = (xp: number, level = 1) => ({ affection: affectionOf(xp, level) }) as unknown as Awaited<ReturnType<typeof api.carePet>>;

/** 화면 없이 훅이 돌려주는 것을 꺼낸다 */
const setUp = <T>(useIt: () => T, pet = petOf({})) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { networkMode: "always" } } });
  client.setQueryData(queryKeys.pet, pet);
  let got!: T;
  const Probe = () => {
    got = useIt();
    useQuery({ queryKey: queryKeys.pet, queryFn: api.getPet, enabled: false });
    return null;
  };
  renderToString(createElement(QueryClientProvider, { client }, createElement(Probe)));
  const readPet = () => client.getQueryData<IPet>(queryKeys.pet)!;
  const refetch = () => void client.fetchQuery({ queryKey: queryKeys.pet, queryFn: api.getPet, staleTime: 0 }).catch(() => undefined);
  return { client, got, readPet, refetch };
};

const settle = () => new Promise(resolve => setTimeout(resolve, 10));

afterEach(() => void vi.resetAllMocks());

describe("pet을 다시 받는 중에 쓰기의 답이 왔을 때", () => {
  it("받은 레벨 보상이 다시 받기 전 모습으로 돌아가지 않는다", async () => {
    const stale = held<IPet>();
    vi.mocked(api.getPet).mockReturnValueOnce(stale.promise);
    vi.mocked(api.claimPetLevelReward).mockResolvedValue({ affection: affectionOf(200, 2, true), points: 100, claimed: 100 } as never);
    const { got, readPet, refetch } = setUp(useClaimPetLevelRewardMutation, petOf({ affection: affectionOf(200, 2) }));
    refetch();
    await got.mutateAsync(2);
    stale.answer(petOf({ affection: affectionOf(200, 2) }));
    await settle();
    expect(readPet().affection?.rewards?.[0]?.claimed).toBe(true);
    expect(readPet().points).toBe(100);
  });

  it("방금 저장한 외형이 예전 외형으로 돌아가지 않는다", async () => {
    const stale = held<IPet>();
    vi.mocked(api.getPet).mockReturnValueOnce(stale.promise);
    vi.mocked(api.putPartnerCharacter).mockResolvedValue({ character: { hair: ["new"] } });
    const { got, readPet, refetch } = setUp(usePutPartnerCharacterMutation);
    refetch();
    await got.mutateAsync({ hair: ["new"] });
    stale.answer(petOf({}));
    await settle();
    expect(readPet().character).toEqual({ hair: ["new"] });
  });
});

// 화면 없이 꺼낸 훅이라, mutate에 넘긴 콜백은 화면이 닫힌 뒤처럼 불리지 않는다.
it("사진을 남기는 사이에 찍는 화면이 닫혀도 남기지 못한 것을 알린다", async () => {
  vi.mocked(api.keepMeetPhoto).mockRejectedValue(new Error("사진첩이 가득 찼어요"));
  const [onKept, onFailed] = [vi.fn(), vi.fn()];
  const { got } = setUp(() => useKeepMeetPhotoMutation({ onKept, onFailed }));
  const onError = vi.fn();
  got.mutate({} as never, { onError });
  await settle();
  expect(onError).not.toHaveBeenCalled();
  expect(onFailed.mock.calls[0]?.[0]).toMatchObject({ message: "사진첩이 가득 찼어요" });
});

describe("useCarePetMutation", () => {
  it("잇달아 돌봐도 차례로 보내서 늦게 온 앞의 답이 뒤의 답을 덮지 않는다", async () => {
    const [first, second] = [held<ReturnType<typeof stateOf>>(), held<ReturnType<typeof stateOf>>()];
    vi.mocked(api.carePet).mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const onXp = vi.fn();
    const { got, readPet } = setUp(() => useCarePetMutation({ onXp }));
    const both = [got.mutateAsync({ action: "feed" }), got.mutateAsync({ action: "hug" })];
    second.answer(stateOf(30));
    await settle();
    first.answer(stateOf(10));
    await Promise.all(both);
    expect(readPet().affection?.xp).toBe(30);
    expect(onXp.mock.calls).toEqual([["feed", 10], ["hug", 20]]);
  });

  it("답보다 먼저 다시 받은 pet에 오른 레벨이 들어 있어도 레벨 축하를 알린다", async () => {
    const care = held<ReturnType<typeof stateOf>>();
    vi.mocked(api.carePet).mockReturnValueOnce(care.promise);
    const [onXp, onLevelUp] = [vi.fn(), vi.fn()];
    const { client, got } = setUp(() => useCarePetMutation({ onXp, onLevelUp }), petOf({ affection: affectionOf(120) }));
    const sent = got.mutateAsync({ action: "feed" });
    await settle();
    client.setQueryData(queryKeys.pet, petOf({ affection: affectionOf(150, 2) }));
    care.answer(stateOf(150, 2));
    await sent;
    expect(onLevelUp).toHaveBeenCalledWith(2);
    expect(onXp).toHaveBeenCalledWith("feed", 30);
  });

  it("거절당하면 게이지와 남은 시간을 다시 받게 한다", async () => {
    vi.mocked(api.carePet).mockRejectedValue(new Error("아직 배불러요"));
    const { client, got } = setUp(useCarePetMutation);
    await expect(got.mutateAsync({ action: "feed" })).rejects.toThrow();
    expect(client.getQueryState(queryKeys.pet)?.isInvalidated).toBe(true);
  });
});
