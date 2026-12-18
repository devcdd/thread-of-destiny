import { useQuery } from "@tanstack/react-query";
import { getAdminActions, type TAdminActionKind } from "@/features/admin/api";
import { queryKeys } from "@/shared/api/queryClient";
import { formatAdminTime } from "@/features/admin/format";

const ACTION_LABELS: Record<TAdminActionKind, string> = {
  passes: "이용권",
  points: "실타래",
  premium: "프리미엄 등급",
  withdraw: "탈퇴 처리",
  restore: "탈퇴 취소",
  purge: "즉시 삭제",
  "sign-out": "모든 기기 로그아웃",
  unlink: "연결 해제",
  "patch-note-save": "패치노트 저장",
  "patch-note-delete": "패치노트 삭제",
  "special-day-save": "기념일 저장",
  "special-day-delete": "기념일 삭제",
};

/** 누가 언제 무엇을 했는지. 지워진 계정은 닉네임 대신 ID만 남는다 */
export const AdminActionLog = () => {
  const actions = useQuery({ queryKey: [...queryKeys.admin, "actions"], queryFn: getAdminActions });
  if (actions.isPending) return <p className="text-muted">불러오는 중</p>;
  if (actions.isError) return <p className="text-[0.9rem] text-thread">{actions.error.message}</p>;
  if (actions.data.length === 0) return <p className="text-[0.9rem] text-muted">아직 없어요</p>;
  return (
    <ul className="flex flex-col rounded-2xl border border-line bg-card px-4">
      {actions.data.map(action => (
        <li key={action.id} className="flex items-baseline gap-3 border-b border-line py-2.5 text-[0.85rem] last:border-b-0">
          <span className="w-28 shrink-0 font-bold">{ACTION_LABELS[action.action] ?? action.action}</span>
          <span className="min-w-0 flex-1 break-all">
            {action.action !== "passes" && action.targetId && (action.target ?? <span className="text-muted">지워진 계정 {action.targetId.slice(0, 8)}</span>)}
            {action.detail && <span className="text-muted"> {action.detail}</span>}
            <span className="block text-[0.75rem] text-muted">{action.admin ?? "지워진 관리자"}</span>
          </span>
          <span className="shrink-0 text-[0.75rem] text-muted">{formatAdminTime(action.createdAt)}</span>
        </li>
      ))}
    </ul>
  );
};
