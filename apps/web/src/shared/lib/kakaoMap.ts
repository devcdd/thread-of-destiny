// 카카오 지도 JavaScript SDK. 지도 화면을 처음 열 때만 불러온다.
// 카카오 개발자 콘솔에서 JavaScript 키의 [JavaScript SDK 도메인]에 이 사이트를 등록하고 [카카오맵 > 사용 설정]을 켜야 지도가 뜬다.
import { KAKAO_JS_KEY } from "./kakaoShare";

export interface IKakaoLatLng {
  getLat: () => number;
  getLng: () => number;
  /** 지도가 그림을 그리는 평면의 좌표. 두 곳을 이은 선은 이 평면에서 곧다 */
  toCoords: () => IKakaoCoords;
}

interface IKakaoCoords {
  getX: () => number;
  getY: () => number;
  toLatLng: () => IKakaoLatLng;
}

export interface IKakaoMap {
  /** 작을수록 확대한 것이다(1~14) */
  getLevel: () => number;
  setLevel: (level: number, options?: { anchor?: IKakaoLatLng }) => void;
  setCenter: (point: IKakaoLatLng) => void;
  /** 가까운 곳이면 부드럽게 옮겨 간다 */
  panTo: (point: IKakaoLatLng) => void;
  /** 가운데와 확대 단계를 한 번에 바꾼다. animate를 주면 300ms 동안 확대하며 옮겨 간다 */
  jump: (center: IKakaoLatLng, level: number, options?: { animate?: boolean }) => void;
  /** 지도를 담은 요소의 크기가 바뀌면 불러야 한다. 창 크기가 바뀔 때는 SDK가 알아서 부른다 */
  relayout: () => void;
  /** 주어진 영역이 다 보이게 중심과 확대 단계를 맞춘다. 여백은 px이다 */
  setBounds: (bounds: IKakaoBounds, top?: number, right?: number, bottom?: number, left?: number) => void;
  getCenter: () => IKakaoLatLng;
  getProjection: () => { containerPointFromCoords: (point: IKakaoLatLng) => { x: number; y: number } };
}

interface IKakaoBounds {
  extend: (point: IKakaoLatLng) => void;
}

export interface IKakaoShape {
  /** null을 주면 지도에서 뺀다 */
  setMap: (map: IKakaoMap | null) => void;
}

interface IKakaoOverlay extends IKakaoShape {
  setPosition: (point: IKakaoLatLng) => void;
  setZIndex: (zIndex: number) => void;
}

export interface IKakaoMaps {
  /** autoload=false로 불러온 SDK가 준비되면 callback을 부른다 */
  load: (callback: () => void) => void;
  LatLng: new (lat: number, lng: number) => IKakaoLatLng;
  Coords: new (x: number, y: number) => IKakaoCoords;
  LatLngBounds: new () => IKakaoBounds;
  event: {
    addListener: (target: IKakaoMap, type: "dragstart" | "zoom_changed" | "idle" | "click", handler: () => void) => void;
    removeListener: (target: IKakaoMap, type: "dragstart" | "zoom_changed" | "idle" | "click", handler: () => void) => void;
  };
  Map: new (container: HTMLElement, options: { center: IKakaoLatLng; level: number }) => IKakaoMap;
  CustomOverlay: new (options: {
    map: IKakaoMap;
    position: IKakaoLatLng;
    content: HTMLElement;
    /** 내용의 어디를 좌표에 맞출지(0~1). 기본은 가운데인 0.5 */
    xAnchor?: number;
    yAnchor?: number;
    zIndex?: number;
    /** true면 내용을 누를 때 지도가 끌리거나 눌리지 않는다 */
    clickable?: boolean;
  }) => IKakaoOverlay;
}

declare global {
  interface Window {
    kakao?: { maps: IKakaoMaps };
  }
}

/** 지도 보기를 쓸 수 있는지. 키가 없는 빌드에서는 지도 보기 버튼을 숨긴다 */
export const HAS_KAKAO_MAP = Boolean(KAKAO_JS_KEY);

const LOAD_ERROR = "지도를 불러오지 못했어요. 잠시 뒤에 다시 열어 주세요.";

let loading: Promise<IKakaoMaps> | undefined;

export const loadKakaoMaps = () => {
  loading ??= new Promise<IKakaoMaps>((resolve, reject) => {
    if (!KAKAO_JS_KEY) {
      loading = undefined;
      reject(new Error("카카오 JavaScript 키가 없어서 지도를 열 수 없어요."));
      return;
    }
    const script = document.createElement("script");
    // 다시 시도하면 새로 불러오게 실패한 태그와 기억해 둔 약속을 치운다.
    const fail = () => {
      loading = undefined;
      script.remove();
      reject(new Error(LOAD_ERROR));
    };
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${KAKAO_JS_KEY}&autoload=false`;
    script.onload = () => {
      const maps = window.kakao?.maps;
      if (!maps) return fail();
      maps.load(() => resolve(maps));
    };
    script.onerror = fail;
    document.head.append(script);
  });
  return loading;
};
