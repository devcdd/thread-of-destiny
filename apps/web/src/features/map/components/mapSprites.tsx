import type { ComponentProps, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HeadingCone, LOCATION_BLUE, MeetingHeartsRise, MyLocationDot, MeetingPill, PinFace, PlaceMark, TailMark, TripIcon, TripLabel } from "./mapMarkers";
import { PreviewPin } from "./PlacePreview";
import type { IPin, ITripLabel } from "@/features/map/mapTrip";
import type { TIcon } from "./TravelIcons";
import type { IUser } from "@/shared/api/types";

// 앱의 네이티브 지도는 마커를 직접 그리지 않고, 여기서 만든 HTML을 웹과 같은 CSS로 그려서 그림으로 뜬다(iOS는 MapSprites.swift, Android는 MapSprites.kt).
// 맨 바깥의 크기 없는 상자가 지도 좌표에 놓이고, 그 안은 카카오 JavaScript 지도의 마커와 같은 자리에 놓는다.

export interface ISprite {
  /** 같은 HTML이면 같은 값이다. 앱은 이미 뜬 그림이면 다시 뜨지 않는다 */
  key: string;
  html: string;
}

const keyOf = (text: string) => {
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return `${hash.toString(36)}-${text.length}`;
};

const sprite = (node: ReactNode): ISprite => {
  const html = renderToStaticMarkup(
    <div data-sprite-skip className="absolute size-0">
      {node}
    </div>,
  );
  return { key: keyOf(html), html };
};

/** 카카오 지도의 CustomOverlay가 xAnchor로 상자를 옮기는 것과 같다. 좌표가 같은 두 사람은 좌우로 나란히 둔다 */
export const pinSprite = (pin: IPin, xAnchor: number) =>
  sprite(
    <div className="absolute top-0 left-0" style={{ transform: `translate(${-xAnchor * 100}%, -50%)` }}>
      <PinFace pin={pin} />
    </div>,
  );

/** 동그라미 가운데를 좌표에 둔다. 웹 마커가 CustomOverlay 가운데에 두는 것과 같다 */
export const placeSprite = (props: ComponentProps<typeof PlaceMark>) =>
  sprite(
    <div className="absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2">
      <PlaceMark {...props} />
    </div>,
  );

/** 고른 마커에서 실제 자리를 가리키는 선. 마커를 그린 자리를 좌표에 둔다 */
export const tailSprite = (props: ComponentProps<typeof TailMark>) => sprite(<TailMark {...props} />);

/** 검색이나 길게 누르기로 고른 곳의 임시 핀. 바늘 끝을 좌표에 둔다 */
export const spotSprite = () =>
  sprite(
    <div className="absolute bottom-0 left-0 -translate-x-1/2">
      <PreviewPin />
    </div>,
  );

export const myLocationSprite = (heading: number | undefined, color?: string, user?: Pick<IUser, "nickname" | "avatarUrl">) =>
  sprite(<MyLocationDot heading={heading} color={color} user={user} isStill />);

/** 북쪽을 가리키는 방향 부채꼴만 뜬 그림. 방향을 받는 앱은 이 그림을 한 번만 뜨고 지도에서 돌린다 */
export const headingConeSprite = (color = LOCATION_BLUE) => sprite(<HeadingCone heading={0} color={color} />);

// 웹 TripMarker의 버튼은 아이콘 크기(48px) 상자이고 가운데가 좌표에 놓인다. 이름표는 그 상자를 기준으로 자리를 잡아서 같은 상자를 깔아 둔다.
const TripBox = ({ children }: { children: ReactNode }) => (
  <div data-sprite-skip className="absolute size-12 -translate-x-1/2 -translate-y-1/2">
    {children}
  </div>
);

export const tripIconSprite = (props: { Icon: TIcon; isFlipped: boolean; isPaused: boolean; arrived: boolean; isBoosting: boolean }) =>
  sprite(
    <TripBox>
      <TripIcon {...props} />
    </TripBox>,
  );

export const tripLabelSprite = (props: { parts: ITripLabel; color: string; away: { x: number; y: number } | undefined; isClaim: boolean }) =>
  sprite(
    <TripBox>
      <TripLabel {...props} />
    </TripBox>,
  );

export const meetingHeartsSprite = () => sprite(<MeetingHeartsRise />);

export const meetingPillSprite = (leftSeconds: number) => sprite(<MeetingPill leftSeconds={leftSeconds} />);

/** 앱이 마커를 그릴 문서에 웹과 같은 스타일시트와 html 속성(테마, 글꼴)을 넣게 보낸다 */
export const spriteHead = () => ({
  links: [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map(link => link.href),
  styles: [...document.querySelectorAll("style")].map(style => style.textContent ?? ""),
  root: Object.fromEntries([...document.documentElement.attributes].map(attribute => [attribute.name, attribute.value])),
  // 테마를 기기 설정에 맡기면 html 속성은 그대로라서, 어두운 화면인지도 같이 보내 바뀌면 앱이 그림을 새로 뜨게 한다.
  dark: matchMedia("(prefers-color-scheme: dark)").matches,
});
