import { send, parse, request } from "@/shared/api/client";

/** 홈 화면 위젯이 쓸 토큰을 새로 받는다. 이 토큰으로는 위젯 요약을 읽고 콕 찌르기만 할 수 있다 */
export const issueWidgetToken = () => request<{ token: string }>("/api/widget/token", { method: "POST" });

/** 위젯 토큰을 버린다. 그 토큰으로 인증해서 로그아웃한 뒤에도 부를 수 있다 */
export const revokeWidgetToken = (token: string) =>
  send("/api/widget/token", { method: "DELETE", headers: { Authorization: `Bearer ${token}` } }).then(res => parse<void>(res));
