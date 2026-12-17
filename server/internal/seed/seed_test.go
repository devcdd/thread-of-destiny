package seed

import (
	"slices"
	"strings"
	"testing"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/food"
)

func TestSeedFoodNamesAreUnique(t *testing.T) {
	seen := map[string]bool{}
	for _, f := range seedFoodList {
		name, err := food.CleanFoodName(f.name)
		if err != nil || name != f.name {
			t.Fatalf("시드 음식 이름 %q가 규칙에 맞지 않습니다: %v", f.name, err)
		}
		key := strings.ToLower(strings.ReplaceAll(name, " ", ""))
		if seen[key] {
			t.Fatalf("시드 음식 %q가 두 번 나옵니다", f.name)
		}
		seen[key] = true
		if got, err := core.CleanCategories(seedFoodCategories[f.name], food.FoodCategories); err != nil || len(got) != len(seedFoodCategories[f.name]) {
			t.Fatalf("시드 음식 %q의 카테고리가 올바르지 않습니다: %v", f.name, err)
		}
		if f.eatenDaysAgo > f.daysAgo {
			t.Fatalf("시드 음식 %q를 담기도 전에 먹었습니다", f.name)
		}
	}
}

func TestSeedFoodCategoriesNameSeedFoods(t *testing.T) {
	for name := range seedFoodCategories {
		if !slices.ContainsFunc(seedFoodList, func(f seedFood) bool { return f.name == name }) {
			t.Fatalf("seedFoodCategories의 %q가 시드 음식에 없습니다", name)
		}
	}
}
