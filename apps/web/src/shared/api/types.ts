export interface IUser {
  id: string;
  nickname: string;
  /** 서버 기준 경로다. 이미지가 없으면 null */
  avatarUrl: string | null;
  /** #rrggbb. 고르지 않았으면 null */
  color: string | null;
  /** 탈퇴를 신청했으면 계정과 기록이 완전히 지워지는 날(YYYY-MM-DD). 예전 서버는 보내지 않는다 */
  leavingOn?: string | null;
  /** 상대가 탈퇴하거나 둘 중 한 사람이나 운영자가 연결을 끊어서 함께 쓴 기록이 지워진 날(YYYY-MM-DD). 예전 서버는 보내지 않는다 */
  partnerLeftOn?: string | null;
  /** 생일(YYYY-MM-DD). 등록하지 않았으면 null이고 예전 서버는 보내지 않는다 */
  birthday?: string | null;
  /** 두 사람 가운데 높은 쪽 등급. 예전 서버는 보내지 않고 그때는 general로 본다. 등급으로 기능을 가릴 때는 `@/shared/lib/premium`의 hasPremiumLevel을 쓴다 */
  premiumLevel?: TPremiumLevel;
}

/** general(일반) < premium(프리미엄) < super(슈퍼 프리미엄) 순서다 */
export type TPremiumLevel = "general" | "premium" | "super";

/** 등록한 위치. 좌표는 서버가 소수 넷째 자리(약 11m)까지 줄여 둔 값이고, 예전 서버는 보내지 않는다 */
export interface ILocation {
  label: string;
  lat?: number;
  lng?: number;
}

export interface ICouple {
  startedOn: string;
  /** 초대를 받아 이어진 날(YYYY-MM-DD). 이 값을 남기기 전에 이어진 커플과 예전 서버는 보내지 않는다 */
  linkedOn?: string;
  /** 이어진 뒤 처음 여는 화면(LinkedScreen)을 아직 보지 않았는지 */
  justLinked?: boolean;
  /** 내가 끄적끄적을 한 번이라도 남겼는지 */
  hasWritten?: boolean;
  /** 신청해 둔 연결 끊기. 신청하지 않았거나 예전 서버면 없다 */
  unlink?: IUnlink;
}

export interface IUnlink {
  /** 상대가 동의하지 않아도 연결이 끊기고 둘의 기록이 지워지는 날(YYYY-MM-DD) */
  on: string;
  /** 내가 신청했는지. 신청한 사람은 취소하고 상대는 동의할 수 있다 */
  mine: boolean;
}

export interface IMe {
  user: IUser;
  partner: IUser | null;
  couple: ICouple | null;
  passes: { granted: number; used: number; left: number } | null;
  /** 한국 시간 기준 오늘(YYYY-MM-DD) */
  today: string;
  /** 내가 아직 답하지 않았거나 상대가 남긴 새 대화가 있는 소곤소곤 질문 수 */
  waitingQuestions: number;
  /** 소곤소곤 채팅에서 아직 읽지 않은 메시지 수. 예전 서버는 보내지 않는다 */
  unreadChats?: number;
  /** 설정에서 끈 알림 종류. 예전 서버는 보내지 않는다 */
  pushMuted?: TPushKind[];
  /** 살금살금 모드. 켜 두면 내가 무엇을 해도 상대에게 푸시가 가지 않는다. 예전 서버는 보내지 않는다 */
  quietMode?: boolean;
  /** 상대가 일정 알림을 꺼 뒀는지. 예전 서버는 보내지 않는다 */
  partnerReminderMuted?: boolean;
  /** 밤에는 조용히 받기. 켜 두면 밤에 온 것은 일정 알림만 빼고 푸시 없이 받은 소식에만 남는다. 예전 서버는 보내지 않는다 */
  nightQuiet?: boolean;
  /** 내 위치와 상대 위치. 등록하지 않았거나 예전 서버면 없다 */
  location?: ILocation | null;
  partnerLocation?: ILocation | null;
  /** 두 사람 모두 위치를 등록했을 때만 있는 둘 사이 거리(km) */
  distanceKm?: number | null;
  /** 어드민 화면을 열 수 있는 계정인지. 예전 서버는 보내지 않는다 */
  isAdmin?: boolean;
}

/** 주소 검색 결과 한 곳 */
export interface IPlace {
  label: string;
  /** 도로명 주소. 없으면 빈 문자열 */
  address: string;
  lat: number;
  lng: number;
  /** 찾을 때 보낸 내 위치에서 떨어진 거리(m). 위치를 보내 가게 이름으로 찾은 곳에만 있다 */
  distanceM?: number;
}

/** grant(운영자 지급)와 couple(탈퇴 신청처럼 둘의 연결이 바뀌는 소식)은 드물고 꼭 알아야 해서, thanks는 푸시 없이 받은 소식에만 남아서 설정에서 끄는 목록에 없다 */
export type TPushKind = "poke" | "question" | "answer" | "diary" | "comment" | "like" | "schedule" | "chat" | "reminder" | "anniversary" | "gift" | "thanks" | "pet" | "map" | "flag" | "grant" | "couple" | "bucket" | "food" | "play" | "booth";

export interface ILatLng {
  lat: number;
  lng: number;
}
