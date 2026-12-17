package decide

import (
	"errors"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"
)

const (
	questionTitleMaxRunes = 100
	optionMaxRunes        = 30
	optionMaxCount        = 10
	messageMaxRunes       = 500
	// 같은 질문은 이 간격 안에 다시 찌를 수 없다. 푸시를 붙이면 상대 휴대폰이 계속 울리지 않게 하려는 값이다.
	pokeInterval = time.Hour
)

func validKind(kind string) bool { return kind == "choice" || kind == "text" }
func validMode(mode string) bool { return mode == "each" || mode == "together" }

// answersRevealed는 상대 답을 보여 줄지 정한다. 각자 답하기는 둘 다 답해야 열리고, 같이 정하기는 늘 열려 있다.
func answersRevealed(mode string, mineAnswered, partnerAnswered bool) bool {
	return mode == "together" || (mineAnswered && partnerAnswered)
}

// canChangeAnswer는 각자 답하기에서 공개된 뒤에는 답을 못 바꾸게 한다. 상대 답을 보고 고치면 각자 답하기의 의미가 없다.
func canChangeAnswer(mode string, mineAnswered, partnerAnswered bool) bool {
	return mode == "together" || !(mineAnswered && partnerAnswered)
}

func checkPoke(partnerAnswered bool, lastPoke *time.Time, now time.Time) error {
	if partnerAnswered {
		return errors.New("상대가 이미 답했어요")
	}
	if lastPoke != nil && now.Sub(*lastPoke) < pokeInterval {
		return errors.New("조금 있다가 다시 찔러 주세요")
	}
	return nil
}

// cleanOptions는 앞뒤 공백을 지우고 빈 칸과 겹치는 선택지를 뺀다.
func cleanOptions(labels []string) ([]string, error) {
	seen := map[string]bool{}
	var out []string
	for _, label := range labels {
		label = strings.TrimSpace(label)
		if label == "" || seen[label] {
			continue
		}
		if utf8.RuneCountInString(label) > optionMaxRunes {
			return nil, fmt.Errorf("선택지는 %d자까지 쓸 수 있습니다", optionMaxRunes)
		}
		seen[label] = true
		out = append(out, label)
	}
	if len(out) > optionMaxCount {
		return nil, fmt.Errorf("선택지는 %d개까지 둘 수 있습니다", optionMaxCount)
	}
	return out, nil
}
