/** 태그 하나를 켜거나 끈다. 모두 켜지면 전체와 같아서 비운다. 순서는 ids를 따른다 */
export const toggleFilterTag = <T extends string>(ids: readonly T[], value: readonly T[], id: T): T[] => {
  const next = ids.filter(each => (each === id ? !value.includes(each) : value.includes(each)));
  return next.length === ids.length ? [] : next;
};

/** 쉼표로 이어 저장해 둔 태그 가운데 지금도 있는 것만 준다. 순서는 ids를 따른다 */
export const readFilterTags = <T extends string>(raw: string | null, ids: readonly T[]): T[] => {
  const kept = raw?.split(",") ?? [];
  return ids.filter(id => kept.includes(id));
};
