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

// questionForm은 질문의 종류다. 화면은 이 조합을 세 가지로 줄여 보여 준다.
type questionForm struct {
	Kind, Mode    string
	AuthorAnswers bool
}

// cleanForm은 화면이 보낸 종류를 저장할 꼴로 다듬는다. hasAnswer는 만든 사람의 답이 이미 있는지이고, 있으면 묻기만 한 질문이 아니다.
func cleanForm(kind, mode string, authorAnswers *bool, hasAnswer bool) (questionForm, error) {
	if !validKind(kind) || !validMode(mode) {
		return questionForm{}, errors.New("질문 종류나 답하는 방식이 올바르지 않아요")
	}
	form := questionForm{Kind: kind, Mode: mode, AuthorAnswers: authorAnswers == nil || *authorAnswers || hasAnswer}
	// 만든 사람이 묻기만 하면 서로 가릴 답이 없다.
	if !form.AuthorAnswers {
		form.Mode = "together"
	}
	return form, nil
}

// chatIsAnswer는 대화를 남긴 것도 답한 것으로 볼지다. 직접 쓰기와 같이 정하기를 고른 질문은 답 칸과 대화가 하는 일이 같다. SQL 조건은 answeredCond에 있다.
func chatIsAnswer(kind, mode string) bool { return kind == "text" && mode == "together" }

// answersRevealed는 상대 답을 보여 줄지 정한다. 각자 답하기는 둘 다 답해야 열리고, 같이 정하기는 늘 열려 있다.
func answersRevealed(mode string, mineAnswered, partnerAnswered bool) bool {
	return mode == "together" || (mineAnswered && partnerAnswered)
}

// canChangeAnswer는 각자 답하기에서 공개된 뒤에는 답을 못 바꾸게 한다. 상대 답을 보고 고치면 각자 답하기의 의미가 없다.
func canChangeAnswer(mode string, mineAnswered, partnerAnswered bool) bool {
	return mode == "together" || !(mineAnswered && partnerAnswered)
}

// checkDecision은 결론을 고를 수 있는지 본다. matched는 둘의 답이 같은지이고, 둘 다 답하기 전이면 nil이다.
// base는 고르는 사람 화면에 보이던 결론이다. 지금 결론(current)이 그것과도 고른 것과도 다르면 상대가 먼저 고른 것이라 덮어쓰지 않는다.
func checkDecision(matched *bool, current, base *string, picked string) error {
	if matched == nil {
		return errors.New("둘 다 답한 뒤에 결론을 정할 수 있어요")
	}
	if *matched {
		return errors.New("둘이 같은 답을 골라서 이미 정해졌어요")
	}
	if !sameText(current, base) && !sameText(current, &picked) {
		return errors.New("방금 다른 결론이 정해졌어요. 바꾸려면 다시 골라 주세요")
	}
	return nil
}

// canEditQuestion은 만든 사람만, 상대가 답하기 전까지 질문을 고치거나 지울 수 있게 한다. 만든 사람이 먼저 답했어도 된다.
func canEditQuestion(authorID, userID string, partnerAnswered bool) bool {
	return authorID == userID && !partnerAnswered
}

func checkPoke(s questionSummary, lastPoke *time.Time, now time.Time) error {
	if s.PartnerAnswered {
		return errors.New("상대가 이미 답했어요")
	}
	if !s.AwaitsPartner {
		return errors.New("상대는 묻기만 해서 답을 기다리지 않아요")
	}
	// 답하지 않은 사람이 찌르면 물어본 사람이 자기 질문으로 재촉을 받는다. 묻기만 한 사람은 답할 것이 없어서 찌를 수 있다.
	if !s.MineAnswered && s.AuthorAnswers {
		return errors.New("내가 먼저 답한 뒤에 찌를 수 있어요")
	}
	if s.PartnerLaterAt != nil {
		return errors.New("상대가 이따 답한다고 해서 답할 때까지는 찌를 수 없어요")
	}
	if lastPoke != nil && now.Sub(*lastPoke) < pokeInterval {
		return errors.New("조금 있다가 다시 찔러 주세요")
	}
	return nil
}

// editedOption은 고치는 화면이 보낸 선택지다. 있던 선택지는 ID를 같이 보내고, 새로 적은 것은 ID가 비어 있다.
type editedOption struct {
	ID    string `json:"id"`
	Label string `json:"label"`
}

// cleanEditedOptions는 cleanOptions처럼 다듬고, existing에 없는 ID나 앞에서 이미 쓴 ID는 새 선택지로 본다.
func cleanEditedOptions(options []editedOption, existing []questionOption) ([]editedOption, error) {
	known := map[string]bool{}
	for _, o := range existing {
		known[o.ID] = true
	}
	labels := make([]string, len(options))
	for i, o := range options {
		labels[i] = o.Label
	}
	cleaned, err := cleanOptions(labels)
	if err != nil {
		return nil, err
	}
	// cleanOptions는 겹치는 것 가운데 앞의 것을 남겨서, 남은 글자마다 처음 나온 자리의 ID를 붙인다.
	idOf := map[string]string{}
	for _, o := range options {
		label := strings.TrimSpace(o.Label)
		if _, seen := idOf[label]; !seen {
			idOf[label] = o.ID
		}
	}
	out := make([]editedOption, len(cleaned))
	for i, label := range cleaned {
		id := idOf[label]
		if !known[id] {
			id = ""
		}
		delete(known, id)
		out[i] = editedOption{ID: id, Label: label}
	}
	return out, nil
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
			return nil, fmt.Errorf("선택지는 %d자까지 쓸 수 있어요", optionMaxRunes)
		}
		seen[label] = true
		out = append(out, label)
	}
	if len(out) > optionMaxCount {
		return nil, fmt.Errorf("선택지는 %d개까지 둘 수 있어요", optionMaxCount)
	}
	return out, nil
}
