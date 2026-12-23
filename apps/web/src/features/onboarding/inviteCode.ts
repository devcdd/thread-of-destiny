export const inviteUrl = (code: string) => `${location.origin}/invite?code=${code}`;

// 서버 newInviteCode가 만드는 코드는 숫자와 영문 대문자다. 예전 코드는 길이가 달라서 길이는 넉넉히 받는다.
const BARE_CODE = /^[0-9A-Z]{4,16}$/;

// ?code=… 와, 앱 링크처럼 주소가 한 번 더 감싸여 %3Fcode%3D… 로 들어 있는 것을 같이 찾는다.
const CODE_IN_LINK = /(?:[?&]|%3F|%26)code(?:=|%3D)([0-9A-Za-z]+)/i;

/**
 * 붙여 넣은 글에서 초대 코드를 꺼낸다. 초대 링크, 앱 링크, 링크가 든 카카오톡 메시지 전체, 코드만 넣은 것을 모두 받는다.
 * 코드만 넣었으면 띄어쓰기와 하이픈은 버린다. 찾지 못하면 undefined다
 */
export const inviteCodeFrom = (text: string) => {
  const inLink = CODE_IN_LINK.exec(text)?.[1];
  if (inLink) return inLink.toUpperCase();
  const bare = text.replace(/[\s-]/g, "").toUpperCase();
  return BARE_CODE.test(bare) ? bare : undefined;
};
