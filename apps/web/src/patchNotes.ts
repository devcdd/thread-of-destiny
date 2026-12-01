export interface IPatchNote {
  /** YYYY-MM-DD */
  day: string;
  items: string[];
}

/** 새것이 위로 오게 쌓는다. 쓰는 사람이 알아챌 만한 변화만 적는다 */
export const PATCH_NOTES: IPatchNote[] = [
  {
    day: "2026-12-01",
    items: [
      "가운데 캘린더 탭에서 둘의 일정을 등록하고, 100일 단위 기념일과 n주년을 함께 볼 수 있어요.",
      "일정을 등록할 때 내 일정인지, 둘이 함께하는 일정인지 고를 수 있어요. 함께하는 일정은 두 사람 색으로 보여요.",
      "일정을 .ics로 내려받거나 구독 주소로 휴대폰 캘린더에 연결할 수 있어요.",
      "우리 이거 정하자에서 질문을 목록 맨 위에 고정하거나 보관함으로 옮길 수 있어요.",
      "일상 기록을 남기기 전에 임시저장해 두고 다른 기기에서 이어 쓸 수 있어요.",
      "쓴 날에는 내 일상 기록을 삭제할 수 있어요.",
      "내 위치를 등록하면 두 사람 사이 거리를 '운명의 실'로 보여 줘요.",
      "내 댓글을 수정하고 삭제할 수 있어요. 수정한 댓글에는 '수정함'이 붙어요.",
      "사진을 두 손가락으로 벌리거나 두 번 탭해서 크게 볼 수 있어요.",
      "콕 찌르기를 여러 번 누르면 모아서 한 번에 보내고, 알림에 찌른 횟수가 나와요.",
      "좋아요를 보내면 보낸 하트 수를 알려 줘요. 하트 모양도 더 또렷하게 바꿨어요.",
      "일상 기록에서 좌우로 밀면 전날과 다음 날로 넘어가요.",
      "설정에서 손글씨 글꼴을 고를 수 있어요. 설정 창은 넓은 화면에서 더 넓게 열려요.",
      "질문 목록에서 누가 답했는지 점으로 보여 주고, 답 칸은 답한 사람 색으로 칠해요.",
      "일기 카드에 쓴 사람 색이 은은하게 들어가요.",
      "질문 화면 위쪽 제목을 눌러도 뒤로 가요. '이야기'는 '대화'로 이름을 바꿨어요.",
      "함께한 날 수를 날짜 아래 띠로 옮기고, 화면마다 위쪽 아이콘 자리를 맞췄어요.",
      "화면 맨 아래에서 패치노트를 볼 수 있어요. 새 소식이 있으면 빨간 점이 떠요.",
    ],
  },
  {
    day: "2026-11-30",
    items: [
      "운명의 실을 시작했어요. 일상 기록과 우리 이거 정하자를 쓸 수 있어요.",
      "카카오와 애플로 로그인하고, 초대 링크로 상대와 연결해요.",
      "일상 기록에 사진을 올리고 좋아요와 댓글을 남길 수 있어요.",
      "콕 찌르기와 알림을 보내고, 받을 알림 종류를 고를 수 있어요.",
      "어두운 화면을 지원하고, 쓰던 글은 새로고침해도 남아 있어요.",
    ],
  },
];

const SEEN_KEY = "tod.patchNotesSeen";

/** 날짜가 YYYY-MM-DD라 문자열 비교로 새 패치노트인지 가린다 */
export const hasUnseenPatch = (seenDay: string | null, notes: IPatchNote[] = PATCH_NOTES) => {
  const latest = notes[0]?.day;
  return latest !== undefined && (seenDay === null || seenDay < latest);
};

export const readPatchNotesSeen = () => {
  try {
    return localStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
};

export const markPatchNotesSeen = () => {
  const latest = PATCH_NOTES[0]?.day;
  if (latest === undefined) return;
  try {
    localStorage.setItem(SEEN_KEY, latest);
  } catch {
    // 저장하지 못하면 다음에 점이 한 번 더 보일 뿐이다.
  }
};
