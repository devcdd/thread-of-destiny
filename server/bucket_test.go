package main

import (
	"slices"
	"testing"
)

func TestCleanBucketCategories(t *testing.T) {
	got, err := cleanCategories([]string{"do", "eat", "do"}, bucketCategories)
	if err != nil || !slices.Equal(got, []string{"eat", "do"}) {
		t.Fatalf("cleanBucketCategories = %v, %v", got, err)
	}
	if got, err := cleanCategories(nil, bucketCategories); err != nil || got == nil || len(got) != 0 {
		t.Fatalf("빈 카테고리는 빈 배열이어야 합니다: %v, %v", got, err)
	}
	if _, err := cleanCategories([]string{"sleep"}, bucketCategories); err == nil {
		t.Fatal("모르는 카테고리를 받아들였습니다")
	}
}

func TestPushKindsIncludeBucket(t *testing.T) {
	if !slices.Contains(pushKinds, pushBucket) {
		t.Fatal("pushKinds에 bucket이 없습니다")
	}
}
