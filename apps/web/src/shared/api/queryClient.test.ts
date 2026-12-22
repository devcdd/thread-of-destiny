import { MutationObserver, onlineManager } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./client";
import { queryClient } from "./queryClient";

afterEach(() => onlineManager.setOnline(true));

describe("queryClient", () => {
  it("오프라인에서 저장하면 붙잡아 두지 않고 바로 실패하고, 다시 연결돼도 보내지 않는다", async () => {
    onlineManager.setOnline(false);
    const save = vi.fn(() => Promise.reject(new ApiError(0, "인터넷 연결을 확인하고 다시 해 주세요")));
    const observer = new MutationObserver(queryClient, { mutationFn: save });
    await expect(observer.mutate()).rejects.toThrow("인터넷 연결을 확인하고 다시 해 주세요");
    expect(observer.getCurrentResult().isPaused).toBe(false);
    onlineManager.setOnline(true);
    await queryClient.resumePausedMutations();
    expect(save).toHaveBeenCalledTimes(1);
  });
});
