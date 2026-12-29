import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { getAdminChatKey } from "@/features/admin/api";
import { formatAdminTime } from "@/features/admin/format";
import { useAdminIssueChatKeyMutation, useAdminRevokeChatKeyMutation } from "@/features/admin/mutations";
import { queryKeys } from "@/shared/api/queryClient";
import { copyText } from "@/shared/lib/nativeApp";
import { useToast } from "@/shared/ui/Toast";
import { Button, Modal } from "@/shared/ui/ui";
import { ConfirmModal } from "./ConfirmModal";

/** 앱 밖에서 내 채팅을 쓰는 key를 발급하고 없앤다. 서버에 해시만 남아서 key는 발급한 직후에만 보인다 */
export const AdminChatKey = () => {
  const toast = useToast();
  const chatKey = useQuery({ queryKey: [...queryKeys.admin, "chat-key"], queryFn: getAdminChatKey });
  const issueKey = useAdminIssueChatKeyMutation();
  const revokeKey = useAdminRevokeChatKeyMutation();
  const [confirming, setConfirming] = useState<"reissue" | "revoke">();
  const [issued, setIssued] = useState<string>();

  if (chatKey.isPending) return <p className="text-muted">불러오는 중</p>;
  if (chatKey.isError) return <p className="text-[0.9rem] text-thread">{chatKey.error.message}</p>;

  const { createdAt } = chatKey.data;
  const issue = async () => setIssued((await issueKey.mutateAsync()).key);

  return (
    <div className="flex items-center gap-2 rounded-2xl border border-line bg-card px-4 py-3 text-[0.85rem]">
      <p className="min-w-0 flex-1 text-muted">{createdAt ? `${formatAdminTime(createdAt)} 발급` : "발급 안 함"}</p>
      {createdAt ? (
        <>
          <Button size="sm" onClick={() => setConfirming("reissue")}>
            다시 발급
          </Button>
          <Button size="sm" variant="ghost" className="text-thread" onClick={() => setConfirming("revoke")}>
            없애기
          </Button>
        </>
      ) : (
        <Button size="sm" disabled={issueKey.isPending} onClick={() => void issue().catch((error: Error) => toast(error.message))}>
          발급
        </Button>
      )}
      {confirming === "reissue" && (
        <ConfirmModal title="API key 다시 발급" confirmLabel="다시 발급" onClose={() => setConfirming(undefined)} onConfirm={issue}>
          지금 쓰는 key는 바로 못 쓰게 됩니다.
        </ConfirmModal>
      )}
      {confirming === "revoke" && (
        <ConfirmModal
          title="API key 없애기"
          confirmLabel="없애기"
          onClose={() => setConfirming(undefined)}
          onConfirm={async () => {
            await revokeKey.mutateAsync();
            toast("API key를 없앴어요");
          }}
        >
          이 key로 연결한 곳에서는 더 이상 채팅을 쓸 수 없습니다.
        </ConfirmModal>
      )}
      {issued && (
        <Modal label="채팅 API key" title="채팅 API key" onClose={() => setIssued(undefined)}>
          <p className="text-[0.9rem] break-keep text-muted">창을 닫으면 다시 볼 수 없습니다. 이 key로 내 채팅을 읽고 보낼 수 있으니 다른 사람에게 주지 마세요.</p>
          <p className="mt-3 rounded-xl border border-line bg-paper px-3 py-2 font-mono text-[0.8rem] break-all select-all">{issued}</p>
          <div className="mt-5 flex justify-end">
            <Button
              variant="primary"
              onClick={() =>
                void copyText(issued)
                  .then(() => toast("복사했어요"))
                  .catch(() => toast("복사하지 못했어요. key를 길게 눌러 복사해 주세요"))
              }
            >
              복사하기
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
};
