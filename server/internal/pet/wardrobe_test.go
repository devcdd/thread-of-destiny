package pet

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
		if !ok || !slices.Contains([]string{"hat", "glasses", "top", "bottom", "held", "haircolor", "hatcolor", "glassescolor", "topcolor", "accent", "bottomcolor", "shoes", "home", "wall", "pattern", "floor", "curtain"}, slot) {
			t.Errorf("%s의 칸이 이상합니다", item.ID)
		}
		// 요술봉은 일부러 99999로 둔 장난 가격이라 50 단위에서 뺀다.
		if item.Price < 500 || (item.Price%50 != 0 && item.ID != "held:wand") {
			t.Errorf("%s 가격 %d는 500 이상이고 50 단위여야 합니다", item.ID, item.Price)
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

func TestWornGlasses(t *testing.T) {
	cases := []struct {
		name, spec    string
		items, colors []string
	}{
		{"예전에 켠 안경은 동글 안경", `{"glasses":true}`, []string{"glasses:round"}, []string{"shoes:white"}},
		{"예전에 끈 안경", `{"glasses":false}`, nil, []string{"shoes:white"}},
		{"빈 값", `{"glasses":null}`, nil, []string{"shoes:white"}},
		{"색을 고른 선글라스", `{"glasses":["aviator","#b98a62"]}`, []string{"glasses:aviator"}, []string{"glassescolor:brown", "shoes:white"}},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			items, err := wornItemsOf([]byte(c.spec))
			if err != nil || !slices.Equal(items, c.items) {
				t.Errorf("wornItemsOf = %v, %v, want %v", items, err, c.items)
			}
			colors, err := wornColorsOf([]byte(c.spec))
			if err != nil || !slices.Equal(colors, c.colors) {
				t.Errorf("wornColorsOf = %v, %v, want %v", colors, err, c.colors)
			}
		})
	}
	if missing := missingItemsOf([]string{"glasses:round", "glasses:aviator", "glassescolor:black"}, nil); !slices.Equal(missing, []string{"glasses:aviator"}) {
		t.Fatalf("동글 안경과 검은 테만 공짜여야 합니다: %v", missing)
	}
	if _, err := wornItemsOf([]byte(`{"glasses":"round"}`)); err == nil {
		t.Fatal("배열이 아닌 안경 값을 받았습니다")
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

func TestWornColors(t *testing.T) {
	colors, err := wornColorsOf([]byte(`{"hair":["fringe","#7a5238"],"hat":["cap","#e8695a"],"top":["sweater","#f7b2c4","#E8695A"],"bottom":["skirt","#7f9ccb"]}`))
	if err != nil {
		t.Fatal(err)
	}
	if want := []string{"haircolor:brown", "hatcolor:red", "topcolor:pink", "accent:red", "bottomcolor:blue", "shoes:white"}; !slices.Equal(colors, want) {
		t.Fatalf("wornColorsOf = %v, want %v", colors, want)
	}
	if missing := missingItemsOf(colors, map[string]bool{}); !slices.Equal(missing, []string{"haircolor:brown", "topcolor:pink"}) {
		t.Fatalf("기본색만 공짜여야 합니다: %v", missing)
	}
	colors, _ = wornColorsOf([]byte(`{"hair":["bowl","#3a312b"],"top":["tee","#123456"],"bottom":["none"],"shoes":"#44567a"}`))
	if want := []string{"haircolor:black", "topcolor:#123456", "shoes:navy"}; !slices.Equal(colors, want) {
		t.Fatalf("wornColorsOf = %v, want %v", colors, want)
	}
}
