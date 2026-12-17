/** 늘 km로, 소수점 한 자리까지 천 단위 쉼표를 붙여 보여 준다(0.2km, 328.6km, 1,234.5km) */
export const formatDistance = (km: number) => `${km.toLocaleString("ko-KR", { maximumFractionDigits: 1 })}km`;
