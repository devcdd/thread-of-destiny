const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

const pad = (n: number) => String(n).padStart(2, "0");

/** 웹 빌드 값(VITE_APP_VERSION)은 배포마다 다른 빌드 시각(ISO)이라 한국 시간으로 읽기 좋게 바꾼다. 배포에서 시각이 아닌 값을 넣었으면 그대로 둔다 */
export const webBuildLabel = (raw: string) => {
  const ms = Date.parse(raw);
  if (!/^\d{4}-\d{2}-\d{2}T/.test(raw) || Number.isNaN(ms)) return raw;
  const kst = new Date(ms + KST_OFFSET_MS);
  return `${kst.getUTCFullYear()}.${pad(kst.getUTCMonth() + 1)}.${pad(kst.getUTCDate())} ${pad(kst.getUTCHours())}:${pad(kst.getUTCMinutes())}`;
};

/** 설정 맨 아래 버전 줄. 앱에서는 앱 버전과 빌드 번호를 앞에 둔다. 고객 지원에 문의할 때 이 줄을 그대로 붙여 넣는다 */
export const versionLabel = (app: { version: string; build: string } | undefined, web: string | undefined) =>
  [app && `앱 ${app.version} (${app.build})`, web && `웹 ${webBuildLabel(web)}`].filter(Boolean).join(", ");
