/**
 * 인라인으로 넣는 SVG의 id와 그 id를 가리키는 url(#...)에 scope를 붙인다.
 * 같은 그림을 한 화면에 여러 번 넣으면 id가 겹쳐서 모두 첫 번째 것의 필터와 clipPath를 쓰는데,
 * 첫 번째 것이 그려지지 않는 자리에 있으면 나머지도 함께 깨진다
 */
export const scopeSvgIds = (svg: string, scope: string) => svg.replaceAll(' id="', ` id="${scope}-`).replaceAll("url(#", `url(#${scope}-`);
