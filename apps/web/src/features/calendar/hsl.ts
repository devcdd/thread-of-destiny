/** 색상은 0~360, 채도와 밝기는 0~100이다 */
export interface IHsl {
  hue: number;
  saturation: number;
  lightness: number;
}

/** hex는 #rrggbb여야 한다. 반올림하지 않아서 hslToHex로 되돌리면 같은 색이 나온다 */
export const hexToHsl = (hex: string): IHsl => {
  const value = Number.parseInt(hex.slice(1), 16);
  const r = (value >> 16) / 255;
  const g = ((value >> 8) & 255) / 255;
  const b = (value & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const gap = max - min;
  const lightness = (max + min) / 2;
  if (gap === 0) return { hue: 0, saturation: 0, lightness: lightness * 100 };
  const sector = max === r ? ((g - b) / gap + 6) % 6 : max === g ? (b - r) / gap + 2 : (r - g) / gap + 4;
  return { hue: sector * 60, saturation: (gap / (1 - Math.abs(2 * lightness - 1))) * 100, lightness: lightness * 100 };
};

export const hslToHex = ({ hue, saturation, lightness }: IHsl) => {
  const l = lightness / 100;
  const reach = (saturation / 100) * Math.min(l, 1 - l);
  const channel = (offset: number) => {
    const k = (offset + hue / 30) % 12;
    const value = l - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
};
