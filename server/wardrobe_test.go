package main

import (
	"slices"
	"strings"
	"testing"
)

func TestShopCatalog(t *testing.T) {
	seen := map[string]bool{}
	for _, item := range shopCatalog {
		if seen[item.ID] {
			t.Fatalf("옷이 겹칩니다: %s", item.ID)
		}
		seen[item.ID] = true
		slot, _, ok := strings.Cut(item.ID, ":")
		if !ok || !slices.Contains([]string{"hat", "top", "bottom", "held", "home", "wall", "pattern", "floor", "curtain"}, slot) {
			t.Errorf("%s의 칸이 이상합니다", item.ID)
		}
		if item.Price <= 0 || item.Price%50 != 0 {
			t.Errorf("%s 가격 %d는 50 단위 양수여야 합니다", item.ID, item.Price)
		}
		if freeItems[item.ID] {
			t.Errorf("%s는 기본 옷인데 상점에도 있습니다", item.ID)
		}
	}
}

func TestWornAndMissingItems(t *testing.T) {
	worn, err := wornItemsOf([]byte(`{"hair":["bowl","#000000"],"hat":["cap","#ffffff"],"top":["tee","#ffffff"],"bottom":["skirt"],"right":["donut"],"both":null}`))
	if err != nil {
		t.Fatal(err)
	}
	if want := []string{"hat:cap", "top:tee", "bottom:skirt", "held:donut"}; !slices.Equal(worn, want) {
		t.Fatalf("wornItemsOf = %v, want %v", worn, want)
	}
	if missing := missingItemsOf(worn, map[string]bool{"hat:cap": true}); !slices.Equal(missing, []string{"held:donut"}) {
		t.Fatalf("missingItemsOf = %v", missing)
	}
	if _, err := wornItemsOf([]byte(`{"top":"tee"}`)); err == nil {
		t.Fatal("배열이 아닌 파츠 값을 받았습니다")
	}
}

func TestHomeItemsOf(t *testing.T) {
	items, err := homeItemsOf([]byte(`{"wall":"pink","pattern":"none","floor":"wood","curtain":"sky","furniture":["plant","rug"]}`))
	want := []string{"wall:pink", "pattern:none", "floor:wood", "curtain:sky", "home:plant", "home:rug"}
	if err != nil || !slices.Equal(items, want) {
		t.Fatalf("homeItemsOf = %v, %v", items, err)
	}
	owned := map[string]bool{"wall:pink": true, "home:plant": true}
	if missing := missingItemsOf(items, owned); !slices.Equal(missing, []string{"curtain:sky", "home:rug"}) {
		t.Fatalf("missingItemsOf = %v", missing)
	}
}
