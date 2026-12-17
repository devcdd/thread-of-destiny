/** 1000부터 K, 100만부터 M으로 줄인다. 한 자리 수일 때만 소수점 한 자리를 남긴다(1.2K, 12K) */
export const formatCount = (n: number) => {
  const shorten = (value: number, unit: string) => {
    const rounded = value < 10 ? Math.floor(value * 10) / 10 : Math.floor(value);
    return `${rounded}${unit}`;
  };
  if (n >= 1_000_000) return shorten(n / 1_000_000, "M");
  if (n >= 1000) return shorten(n / 1000, "K");
  return String(n);
};
