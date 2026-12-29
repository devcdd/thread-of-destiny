import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { getAdminPassGrants, getAdminSummary, getAdminUsers, type IAdminSummary, type IAdminUser, type TAdminProvider } from "@/features/admin/api";
import { josa } from "@/shared/lib/josa";
import {
  useAdminPurgeUserMutation,
  useAdminRestoreUserMutation,
  useAdminSetUserPremiumMutation,
  useAdminSignOutUserMutation,
  useAdminUnlinkCoupleMutation,
  useAdminWithdrawUserMutation,
  useGrantCouplePassesMutation,
  useGrantUserPointsMutation,
} from "@/features/admin/mutations";
import { queryKeys } from "@/shared/api/queryClient";
import type { TPremiumLevel } from "@/shared/api/types";
import { AdminActionLog } from "./AdminActionLog";
import { AdminChatKey } from "./AdminChatKey";
import { AdminPatchNotes } from "./AdminPatchNotes";
import { AdminSpecialDays } from "./AdminSpecialDays";
import { AdminStatus } from "./AdminStatus";
import { AdminTrends } from "./AdminTrends";
import { ConfirmModal } from "./ConfirmModal";
import { formatAdminTime as formatDateTime } from "@/features/admin/format";
import { BackTitle, goBackOr, PageHeader } from "@/shared/ui/PageHeader";
import { useToast } from "@/shared/ui/Toast";
import { Button, cx, Modal, Segmented } from "@/shared/ui/ui";

const goBack = goBackOr("/settings");

const PROVIDER_LABELS: Record<TAdminProvider, string> = { apple: "애플", kakao: "카카오", email: "이메일", dev: "개발용" };

const LEVEL_LABELS: Record<TPremiumLevel, string> = { general: "일반", premium: "프리미엄", super: "슈퍼 프리미엄" };

const SUMMARY_TILES: { key: keyof IAdminSummary; label: string }[] = [
  { key: "users", label: "전체 가입자" },
  { key: "couples", label: "연결된 커플" },
  { key: "waitingPartner", label: "상대 기다리는 중" },
  { key: "signedUpWeek", label: "최근 7일 가입" },
  { key: "activeToday", label: "최근 24시간 접속" },
  { key: "activeWeek", label: "최근 7일 접속" },
  { key: "leaving", label: "탈퇴 대기" },
  { key: "deletedMonth", label: "최근 30일 계정 삭제" },
];

type TAdminTab = "overview" | "users" | "patch-notes" | "special-days" | "actions";

const TABS: { id: TAdminTab; label: string }[] = [
  { id: "overview", label: "현황" },
  { id: "users", label: "유저" },
  { id: "patch-notes", label: "패치노트" },
  { id: "special-days", label: "기념일" },
  { id: "actions", label: "작업 기록" },
];

/** 고객 요청을 처리하는 일. 연결 해제는 커플, 나머지는 한 사람이 대상이다 */
type TUserTask = { kind: "withdraw" | "restore" | "purge" | "sign-out"; user: IAdminUser } | { kind: "unlink"; members: IAdminUser[] };

/** 계정 현황과 이용권만 다룬다. 기록 내용은 서버가 보내지 않아서 건수만 보인다 */
export const AdminPage = () => {
  const [tab, setTab] = useState<TAdminTab>("overview");
  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader>
        <BackTitle title="어드민" onBack={goBack} />
      </PageHeader>
      <div className="mt-2 flex overflow-x-auto">
        <Segmented options={TABS} value={tab} onChange={setTab} />
      </div>
      <div className="mt-4">
        {tab === "overview" && <Overview />}
        {tab === "users" && <Users />}
        {tab === "patch-notes" && <AdminPatchNotes />}
        {tab === "special-days" && <AdminSpecialDays />}
        {tab === "actions" && <AdminActionLog />}
      </div>
    </main>
  );
};

const Overview = () => {
  const summary = useQuery({ queryKey: [...queryKeys.admin, "summary"], queryFn: getAdminSummary });
  return (
    <div className="flex flex-col gap-6">
      <section aria-label="요약" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {SUMMARY_TILES.map(({ key, label }) => (
          <div key={key} className="rounded-2xl border border-line bg-card px-4 py-3">
            <p className="text-[0.8rem] text-muted">{label}</p>
            <p className="mt-0.5 text-[1.4rem] font-bold tabular-nums">{summary.data ? summary.data[key].toLocaleString() : "–"}</p>
          </div>
        ))}
      </section>
      <section>
        <h2 className="mb-2 font-bold">최근 30일</h2>
        <AdminTrends />
      </section>
      <section>
        <h2 className="mb-2 font-bold">서버 상태</h2>
        <AdminStatus />
      </section>
      <section>
        <h2 className="mb-2 font-bold">채팅 API key</h2>
        <AdminChatKey />
      </section>
    </div>
  );
};

const Users = () => {
  const users = useQuery({ queryKey: [...queryKeys.admin, "users"], queryFn: getAdminUsers });
  const grants = useQuery({ queryKey: [...queryKeys.admin, "grants"], queryFn: getAdminPassGrants });
  const [search, setSearch] = useState("");
  const [granting, setGranting] = useState<IAdminUser[]>();
  const [task, setTask] = useState<TUserTask>();

  const groups = useMemo(() => groupByCouple(users.data ?? []), [users.data]);
  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword) return groups;
    // 한 사람만 맞아도 커플 카드째 보여서 상대를 함께 본다.
    return groups.filter(members =>
      members.some(
        user => user.nickname.toLowerCase().includes(keyword) || user.email?.toLowerCase().includes(keyword) || user.id.startsWith(keyword),
      ),
    );
  }, [groups, search]);
  const shownUsers = filtered.reduce((count, members) => count + members.length, 0);

  return (
    <>
      <section>
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-bold">
            유저 <span className="text-muted tabular-nums">{users.data ? shownUsers : ""}</span>
          </h2>
          <input
            type="search"
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="닉네임, 이메일, ID"
            className="h-10 w-48 min-w-0 rounded-xl border border-line bg-card px-3 text-[0.9rem] outline-none placeholder:text-muted/70 focus:border-ink/40"
          />
        </div>
        {users.isError && <p className="mt-3 text-[0.9rem] text-thread">{users.error.message}</p>}
        {users.isPending && <p className="mt-3 text-muted">불러오는 중</p>}
        <ul className="mt-3 flex flex-col gap-2">
          {filtered.map(members => (
            <UserGroupCard
              key={members[0]!.coupleId ?? members[0]!.id}
              members={members}
              onGrant={() => setGranting(members)}
              onTask={setTask}
            />
          ))}
        </ul>
      </section>

      <section className="mt-6">
        <h2 className="font-bold">이용권 부여 내역</h2>
        {grants.data?.length === 0 && <p className="mt-2 text-[0.9rem] text-muted">아직 없어요</p>}
        <ul className="mt-2 flex flex-col rounded-2xl border border-line bg-card px-4 empty:hidden">
          {grants.data?.map(grant => (
            <li key={grant.id} className="flex items-baseline gap-3 border-b border-line py-2.5 text-[0.9rem] last:border-b-0">
              <span className={cx("w-12 shrink-0 font-bold tabular-nums", grant.amount < 0 && "text-thread")}>
                {grant.amount > 0 ? `+${grant.amount}` : grant.amount}
              </span>
              <span className="min-w-0 flex-1 break-keep">
                {grant.nickname || "(닉네임 없음)"} <span className="text-muted">· {grant.reason}</span>
              </span>
              <span className="shrink-0 text-[0.8rem] text-muted">{formatDateTime(grant.createdAt)}</span>
            </li>
          ))}
        </ul>
      </section>

      {granting?.[0]?.coupleId && <GrantModal coupleId={granting[0].coupleId} members={granting} onClose={() => setGranting(undefined)} />}
      {task && <UserTaskModal task={task} onClose={() => setTask(undefined)} />}
    </>
  );
};

const nameOf = (user: IAdminUser) => user.nickname || "(닉네임 없음)";

/** 고객 요청 처리 확인 창. 되돌릴 수 없는 즉시 삭제와 연결 해제는 낱말을 직접 입력해야 한다 */
const UserTaskModal = ({ task, onClose }: { task: TUserTask; onClose: () => void }) => {
  const toast = useToast();
  const unlinkCouple = useAdminUnlinkCoupleMutation();
  const withdrawUser = useAdminWithdrawUserMutation();
  const restoreUser = useAdminRestoreUserMutation();
  const purgeUser = useAdminPurgeUserMutation();
  const signOutUser = useAdminSignOutUserMutation();
  if (task.kind === "unlink") {
    const names = task.members.map(nameOf).join(", ");
    return (
      <ConfirmModal
        title="연결 해제"
        confirmLabel="연결 해제"
        confirmWord="해제"
        onClose={onClose}
        onConfirm={async () => {
          await unlinkCouple.mutateAsync(task.members[0]!.coupleId!);
          toast(`${names}의 연결을 끊었어요`);
        }}
      >
        {names}의 연결을 끊고, 두 사람이 함께 쌓은 글, 사진, 댓글, 질문, 일정을 모두 지웁니다. 주고받은 선물과 연인 키우기의 외형, 레벨도 지워져서
        새 상대와 처음부터 다시 시작합니다. 이미 쓴 실타래는 돌아오지 않습니다. 두 계정은 남고, 다음에 들어오면 연결이 끊겼다는 안내를 봅니다. 지운
        기록은 되살릴 수 없습니다.
      </ConfirmModal>
    );
  }
  const { user } = task;
  const name = nameOf(user);
  if (task.kind === "withdraw") {
    return (
      <ConfirmModal
        title="탈퇴 처리"
        confirmLabel="탈퇴 처리"
        confirmWord="탈퇴"
        onClose={onClose}
        onConfirm={async () => {
          await withdrawUser.mutateAsync(user.id);
          toast(`${josa(name, "을", "를")} 탈퇴 처리했어요`);
        }}
      >
        {josa(name, "이", "가")} 직접 탈퇴를 신청한 것처럼 처리합니다. 모든 기기에서 로그아웃되고, 30일 뒤에 계정과 기록이 지워집니다.
        {user.coupleId && " 연결된 상대와 함께 쌓은 기록도 그때 함께 지워집니다."} 그 전에는 탈퇴 취소로 되돌릴 수 있습니다.
      </ConfirmModal>
    );
  }
  if (task.kind === "restore") {
    return (
      <ConfirmModal
        title="탈퇴 취소"
        confirmLabel="탈퇴 취소"
        onClose={onClose}
        onConfirm={async () => {
          await restoreUser.mutateAsync(user.id);
          toast(`${name}의 탈퇴 신청을 취소했어요`);
        }}
      >
        {name}의 탈퇴 신청을 취소합니다. 신청할 때 모든 기기에서 로그아웃됐으니, 다시 로그인하면 그대로 쓸 수 있습니다.
      </ConfirmModal>
    );
  }
  if (task.kind === "purge") {
    return (
      <ConfirmModal
        title="지금 삭제"
        confirmLabel="지금 삭제"
        confirmWord="삭제"
        onClose={onClose}
        onConfirm={async () => {
          await purgeUser.mutateAsync(user.id);
          toast(`${name} 계정을 지웠어요`);
        }}
      >
        {name} 계정을 {user.leavingOn}까지 기다리지 않고 지금 지웁니다.
        {user.coupleId && " 연결된 상대와 함께 쌓은 기록도 모두 지워지고, 상대 계정은 연결만 끊긴 채 남습니다."} 되살릴 수 없습니다.
      </ConfirmModal>
    );
  }
  return (
    <ConfirmModal
      title="모든 기기 로그아웃"
      confirmLabel="로그아웃"
      onClose={onClose}
      onConfirm={async () => {
        await signOutUser.mutateAsync(user.id);
        toast(`${name}의 모든 기기를 로그아웃했어요`);
      }}
    >
      {name}의 로그인 유지 정보와 알림 기기를 모두 지웁니다. 이미 열린 화면은 길어야 한 시간쯤 뒤에 로그인 화면으로 바뀝니다.
    </ConfirmModal>
  );
};

/** 연결된 두 사람을 한 묶음으로 모은다. 목록이 가입한 최신 순이라 묶음도 더 늦게 가입한 사람 자리에 선다 */
const groupByCouple = (users: IAdminUser[]) => {
  const groups: IAdminUser[][] = [];
  const byCouple = new Map<string, IAdminUser[]>();
  for (const user of users) {
    const existing = user.coupleId ? byCouple.get(user.coupleId) : undefined;
    if (existing) {
      existing.push(user);
      continue;
    }
    const group = [user];
    groups.push(group);
    if (user.coupleId) byCouple.set(user.coupleId, group);
  }
  return groups;
};

const UserGroupCard = ({ members, onGrant, onTask }: { members: IAdminUser[]; onGrant: () => void; onTask: (task: TUserTask) => void }) => {
  const first = members[0]!;
  return (
    <li className="rounded-2xl border border-line bg-card px-4 py-3 text-[0.85rem]">
      {first.coupleId ? (
        <div className="mb-3 flex items-center gap-3">
          <p className="min-w-0 flex-1 text-muted">
            커플 · {first.startedOn}부터{members.length < 2 && " · 상대가 떠남"}
          </p>
          <Button size="sm" onClick={onGrant}>
            이용권 주기
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onTask({ kind: "unlink", members })}>
            연결 해제
          </Button>
        </div>
      ) : (
        <p className="mb-3 text-muted">연결 전</p>
      )}
      <div className={cx("grid gap-4", members.length > 1 && "sm:grid-cols-2")}>
        {members.map(user => (
          <UserInfo key={user.id} user={user} onTask={onTask} />
        ))}
      </div>
    </li>
  );
};

const UserInfo = ({ user, onTask }: { user: IAdminUser; onTask: (task: TUserTask) => void }) => {
  const { activity } = user;
  const [isGrantingPoints, setIsGrantingPoints] = useState(false);
  const [isSettingLevel, setIsSettingLevel] = useState(false);
  return (
    <div className="min-w-0">
      <p className="text-[0.95rem] font-bold">
        {user.nickname || <span className="text-muted">(닉네임 없음)</span>}
        {user.premiumLevel && user.premiumLevel !== "general" && (
          <span className="ml-1.5 rounded-full border border-thread/40 px-2 py-0.5 align-middle text-[0.7rem] font-bold text-thread">
            {LEVEL_LABELS[user.premiumLevel]}
          </span>
        )}
      </p>
      {user.leavingOn && (
        <p className="mt-0.5 text-thread">
          {user.leavingRequestedAt && `${formatDateTime(user.leavingRequestedAt)} 탈퇴 신청 · `}
          {user.leavingOn} 삭제 예정
        </p>
      )}
      <p className="mt-0.5 break-all text-muted">
        {user.providers.map(provider => PROVIDER_LABELS[provider]).join(", ") || "로그인 수단 없음"}
        {user.email && ` · ${user.email}`}
      </p>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        <dt className="text-muted">가입</dt>
        <dd>{formatDateTime(user.createdAt)}</dd>
        <dt className="text-muted">마지막 접속</dt>
        <dd>{user.lastActive ? formatDateTime(user.lastActive) : "–"}</dd>
        {user.passes && (
          <>
            <dt className="text-muted">이용권</dt>
            <dd className="tabular-nums">
              {user.passes.left}장 남음 (받은 {user.passes.granted}장, 쓴 {user.passes.used}장
              {user.extraPasses !== 0 && `, 추가 ${user.extraPasses > 0 ? "+" : ""}${user.extraPasses}장`})
            </dd>
          </>
        )}
        {user.points !== undefined && (
          <>
            <dt className="text-muted">실타래</dt>
            <dd className="tabular-nums">{user.points.toLocaleString("ko-KR")}개</dd>
          </>
        )}
        {user.premiumLevel && user.premiumSince && (
          <>
            <dt className="text-muted">등급</dt>
            <dd>
              {LEVEL_LABELS[user.premiumLevel]} · {formatDateTime(user.premiumSince)}부터
            </dd>
          </>
        )}
        <dt className="text-muted">활동</dt>
        <dd className="tabular-nums">
          글 {activity.entries} · 사진 {activity.photos} · 댓글 {activity.comments} · 질문 {activity.questions} · 일정 {activity.schedules}
        </dd>
      </dl>
      <p className="mt-1.5 truncate font-mono text-[0.7rem] text-muted/70 select-all">{user.id}</p>
      {isGrantingPoints && <PointsModal user={user} onClose={() => setIsGrantingPoints(false)} />}
      {isSettingLevel && <PremiumModal user={user} onClose={() => setIsSettingLevel(false)} />}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {user.leavingOn && (
          <>
            <Button size="sm" onClick={() => onTask({ kind: "restore", user })}>
              탈퇴 취소
            </Button>
            <Button size="sm" onClick={() => onTask({ kind: "purge", user })}>
              지금 삭제
            </Button>
          </>
        )}
        {user.points !== undefined && (
          <Button size="sm" onClick={() => setIsGrantingPoints(true)}>
            실타래 주기
          </Button>
        )}
        {user.premiumLevel !== undefined && (
          <Button size="sm" onClick={() => setIsSettingLevel(true)}>
            등급 바꾸기
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={() => onTask({ kind: "sign-out", user })}>
          모든 기기 로그아웃
        </Button>
        {!user.leavingOn && (
          <Button size="sm" variant="ghost" className="text-thread" onClick={() => onTask({ kind: "withdraw", user })}>
            탈퇴 처리
          </Button>
        )}
      </div>
    </div>
  );
};

const GrantModal = ({ coupleId, members, onClose }: { coupleId: string; members: IAdminUser[]; onClose: () => void }) => {
  const toast = useToast();
  const grantPasses = useGrantCouplePassesMutation();
  const [amount, setAmount] = useState("1");
  const [reason, setReason] = useState("");
  const parsed = Number(amount);
  const isValid = Number.isInteger(parsed) && parsed !== 0 && reason.trim() !== "";
  const names = members.map(member => member.nickname).join(", ");

  const submit = () =>
    grantPasses.mutate(
      { coupleId, amount: parsed, reason: reason.trim() },
      {
        onSuccess: () => {
          toast(parsed > 0 ? `${names}에게 각각 ${parsed}장을 줬어요` : `${names}에게서 각각 ${-parsed}장을 거뒀어요`);
          onClose();
        },
      },
    );

  return (
    <Modal label="이용권 주기" title="이용권 주기" onClose={onClose}>
      <p className="text-[0.9rem] break-keep text-muted">두 명에게 이용권을 줍니다.</p>
      <ul className="mt-2 flex flex-col gap-0.5 text-[0.9rem]">
        {members.map(member => (
          <li key={member.id} className="break-all">
            {member.nickname || "(닉네임 없음)"} <span className="text-muted">{member.email ?? "이메일 없음"}</span>
          </li>
        ))}
      </ul>
      <label className="mt-4 block text-[0.85rem] text-muted">
        한 사람당 장 수
        <input
          type="number"
          inputMode="numeric"
          value={amount}
          onChange={event => setAmount(event.target.value)}
          className="mt-1 block h-12 w-full rounded-xl border border-line bg-card px-4 text-ink outline-none focus:border-ink/40"
        />
      </label>
      <label className="mt-3 block text-[0.85rem] text-muted">
        사유
        <input
          value={reason}
          maxLength={100}
          onChange={event => setReason(event.target.value)}
          placeholder="예: 오류 보상"
          className="mt-1 block h-12 w-full rounded-xl border border-line bg-card px-4 text-ink outline-none placeholder:text-muted/70 focus:border-ink/40"
        />
      </label>
      {grantPasses.error && <p className="mt-3 text-[0.85rem] text-thread">{grantPasses.error.message}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onClose}>취소</Button>
        <Button variant="primary" disabled={!isValid || grantPasses.isPending} onClick={submit}>
          {grantPasses.isPending ? "주는 중" : "주기"}
        </Button>
      </div>
    </Modal>
  );
};

/** 한 사람에게 실타래를 주거나(음수면) 거둔다. 남은 것보다 많이 거두면 서버가 막는다 */
const PointsModal = ({ user, onClose }: { user: IAdminUser; onClose: () => void }) => {
  const toast = useToast();
  const grantPoints = useGrantUserPointsMutation();
  const [amount, setAmount] = useState("100");
  const [reason, setReason] = useState("");
  const parsed = Number(amount);
  const isValid = Number.isInteger(parsed) && parsed !== 0 && reason.trim() !== "";
  const name = nameOf(user);

  const submit = () =>
    grantPoints.mutate(
      { userId: user.id, amount: parsed, reason: reason.trim() },
      {
        onSuccess: result => {
          toast(
            parsed > 0
              ? `${name}에게 실타래 ${parsed}개를 줬어요. 이제 ${result.points}개예요. 다음에 앱을 열면 팝업으로 알려요`
              : `${name}에게서 실타래 ${-parsed}개를 거뒀어요. 이제 ${result.points}개예요`,
          );
          onClose();
        },
      },
    );

  return (
    <Modal label="실타래 주기" title="실타래 주기" onClose={onClose}>
      <p className="text-[0.9rem] break-keep text-muted">
        {name}에게 실타래를 줍니다. 받은 사람은 앱을 열면 사유와 함께 팝업으로 봅니다. 음수를 넣으면 알리지 않고 거둡니다. 지금{" "}
        {(user.points ?? 0).toLocaleString("ko-KR")}개가 있습니다.
      </p>
      <label className="mt-4 block text-[0.85rem] text-muted">
        실타래 수
        <input
          type="number"
          inputMode="numeric"
          value={amount}
          onChange={event => setAmount(event.target.value)}
          className="mt-1 block h-12 w-full rounded-xl border border-line bg-card px-4 text-ink outline-none focus:border-ink/40"
        />
      </label>
      <label className="mt-3 block text-[0.85rem] text-muted">
        사유
        <input
          value={reason}
          maxLength={100}
          onChange={event => setReason(event.target.value)}
          placeholder="예: 이벤트 보상"
          className="mt-1 block h-12 w-full rounded-xl border border-line bg-card px-4 text-ink outline-none placeholder:text-muted/70 focus:border-ink/40"
        />
      </label>
      {grantPoints.error && <p className="mt-3 text-[0.85rem] text-thread">{grantPoints.error.message}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onClose}>취소</Button>
        <Button variant="primary" disabled={!isValid || grantPoints.isPending} onClick={submit}>
          {grantPoints.isPending ? "주는 중" : parsed < 0 ? "거두기" : "주기"}
        </Button>
      </div>
    </Modal>
  );
};

const LEVEL_CHOICES = (["general", "premium", "super"] as const).map(id => ({ id, label: LEVEL_LABELS[id] }));

/** 한 사람의 프리미엄 등급을 바꾼다. 슈퍼 프리미엄은 프리미엄 기능도 모두 쓴다 */
const PremiumModal = ({ user, onClose }: { user: IAdminUser; onClose: () => void }) => {
  const toast = useToast();
  const setPremium = useAdminSetUserPremiumMutation();
  const current = user.premiumLevel ?? "general";
  const [choice, setChoice] = useState<TPremiumLevel>(current);
  const name = nameOf(user);
  const label = LEVEL_LABELS[choice];

  const submit = () =>
    setPremium.mutate(
      { userId: user.id, level: choice },
      {
        onSuccess: () => {
          toast(`${josa(name, "을", "를")} ${label}으로 바꿨어요`);
          onClose();
        },
      },
    );

  return (
    <Modal label="등급 바꾸기" title="등급 바꾸기" onClose={onClose}>
      <p className="text-[0.9rem] break-keep text-muted">
        {name}의 등급을 바꿉니다. 슈퍼 프리미엄은 프리미엄 기능도 모두 쓸 수 있습니다. 두 사람의 등급이 다르면 둘 다 높은 쪽 기능을 씁니다.
      </p>
      <div className="mt-4 flex">
        <Segmented options={LEVEL_CHOICES} value={choice} onChange={setChoice} />
      </div>
      {setPremium.error && <p className="mt-3 text-[0.85rem] text-thread">{setPremium.error.message}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onClose}>취소</Button>
        <Button variant="primary" disabled={choice === current || setPremium.isPending} onClick={submit}>
          {setPremium.isPending ? "바꾸는 중" : "바꾸기"}
        </Button>
      </div>
    </Modal>
  );
};
