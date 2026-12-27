package decide

import (
	"context"
	"errors"
	"fmt"
	"log"
	"slices"
	"strings"
	"time"

	"thread-of-destiny/server/internal/core"
)

const (
	answerChangePrefix   = "답을 바꿨어요: "
	decisionChangePrefix = "결론을 바꿨어요: "
)

// answerEdit은 같이 정하기에서 둘 다 답한 뒤에 답을 한 번 바꾼 것이다. 모았다가 조용해지면 처음 바꾸기 전과 지금을 견줘 알림 하나로 보낸다.
type answerEdit struct {
	from       core.User
	questionID string
	before     questionAnswer
	// 살금살금 모드로 바꿨는지
	quiet bool
}

// addedOption은 상대가 이미 답한 질문에 더한 선택지다. 먼저 답한 사람은 알리지 않으면 고를 것이 늘어난 줄 모른다.
type addedOption struct {
	from       core.User
	questionID string
	label      string
}

// questionEdit은 만든 사람이 상대가 답하기 전에 질문을 한 번 고친 것이다. 먼저 간 새 질문 알림과 내용이 달라져서 알린다.
type questionEdit struct {
	from   core.User
	before questionDetail
}

func (a *Service) queueQuestionEdit(ctx context.Context, u core.User, before questionDetail) {
	if !before.PartnerAnswered && !a.IsQuiet(ctx, u) {
		a.questionEdits.Add(before.ID, questionEdit{from: u, before: before}, a.Now(), a.sendQuestionEdit)
	}
}

// sendQuestionEdit은 처음 고치기 전과 지금을 견줘 알린다. 그사이 지웠거나 되돌렸거나 상대가 답했으면 알리지 않는다.
func (a *Service) sendQuestionEdit(edits []questionEdit) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	from, before := edits[0].from, edits[0].before
	d, err := loadQuestion(ctx, a.DB, before.ID, from)
	if err != nil {
		if !errors.Is(err, errQuestionNotFound) {
			log.Printf("question push: %v", err)
		}
		return
	}
	if d.PartnerAnswered {
		return
	}
	var changed []string
	if d.Title != before.Title {
		changed = append(changed, "질문")
	}
	if d.form() != before.form() {
		changed = append(changed, "종류")
	}
	if !slices.EqualFunc(d.Options, before.Options, func(x, y questionOption) bool { return x.Label == y.Label }) {
		changed = append(changed, "선택지")
	}
	if len(changed) == 0 {
		return
	}
	a.NotifyPartner(from, core.PushNote{Kind: core.PushQuestion, Title: from.Nickname + "님이 질문을 수정했어요", Body: core.Clip(d.Title) + " (" + strings.Join(changed, ", ") + ")", Path: questionPath(d.ID), Thread: "decide"})
}

// batchKey는 한 사람이 한 질문에서 잇달아 한 일을 묶는 key다.
func batchKey(questionID, userID string) string { return questionID + " " + userID }

func questionPath(id string) string { return "/decide/" + id }

func answerNote(from core.User, d questionDetail, body string) core.PushNote {
	return core.PushNote{Kind: core.PushAnswer, Title: from.Nickname + " · " + core.Clip(d.Title), Body: body, Path: questionPath(d.ID), Thread: "decide"}
}

func (a *Service) sendAnswerEdit(edits []answerEdit) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	edit := edits[0]
	edit.quiet = edits[len(edits)-1].quiet
	if err := a.tellAnswerEdit(ctx, edit); err != nil && !errors.Is(err, errQuestionNotFound) {
		log.Printf("answer push: %v", err)
	}
}

func (a *Service) tellAnswerEdit(ctx context.Context, edit answerEdit) error {
	d, err := loadQuestion(ctx, a.DB, edit.questionID, edit.from)
	if err != nil {
		return err
	}
	if d.Mine == nil {
		return nil
	}
	// 바꿨다가 되돌렸으면 상대가 알던 답 그대로라 알리지 않고, 이름표에 붙은 "바꿈"도 떼어 낸다.
	if d.Mine.sameAs(edit.before) {
		if _, err := a.DB.Exec(ctx, `update question_answers set changed_at = $3 where question_id::text = $1 and user_id::text = $2`,
			d.ID, edit.from.ID, edit.before.ChangedAt); err != nil {
			return err
		}
		a.Changes.Bump(*edit.from.CoupleID, "", a.Now(), core.AreaDecide)
		return nil
	}
	if edit.quiet {
		return nil
	}
	// 남은 소식은 correctAnswerNotes가 지금 답으로 고쳐 두어서 새 소식과 겹친다. 살금살금 모드면 새 소식이 가지 않으니 그대로 둔다.
	if _, err := a.DB.Exec(ctx, `delete from inbox_items i using users f where f.id = i.from_user_id and not f.quiet_mode
		and f.id::text = $1 and i.kind = $2 and i.path = $3 and i.body = $4`,
		edit.from.ID, core.PushAnswer, questionPath(d.ID), answerNoteBody(d, d.Mine.OptionID, d.Mine.Body)); err != nil {
		return err
	}
	a.NotifyPartner(edit.from, answerNote(edit.from, d, answerChangeNoteBody(d, edit.before, *d.Mine)))
	return nil
}

func (a *Service) sendAddedOptions(options []addedOption) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	from := options[0].from
	d, err := loadQuestion(ctx, a.DB, options[0].questionID, from)
	if err != nil {
		if !errors.Is(err, errQuestionNotFound) {
			log.Printf("option push: %v", err)
		}
		return
	}
	labels := make([]string, len(options))
	for i, o := range options {
		labels[i] = o.label
	}
	a.NotifyPartner(from, answerNote(from, d, optionNoteBody(labels)))
}

func optionNoteBody(labels []string) string {
	if len(labels) == 1 {
		return core.Clip("선택지를 더했어요: " + labels[0])
	}
	return core.Clip(fmt.Sprintf("선택지 %d개를 더했어요: %s", len(labels), strings.Join(labels, ", ")))
}

// correctAnswerNotes는 상대의 종 목록에 남은 이 질문의 답 소식을 지금 답으로 고친다. 받은 때는 그대로라서 새 소식으로 다시 뜨지 않는다.
func correctAnswerNotes(ctx context.Context, db core.Execer, from core.User, d questionDetail, before, now questionAnswer) error {
	return rewriteAnswerNotes(ctx, db, from, d.ID, answerNoteBody(d, before.OptionID, before.Body), answerNoteBody(d, now.OptionID, now.Body))
}

func rewriteAnswerNotes(ctx context.Context, db core.Execer, from core.User, questionID, was, now string) error {
	_, err := db.Exec(ctx, `update inbox_items set body = $5
		where from_user_id::text = $1 and kind = $2 and path = $3 and (body = $4 or starts_with(body, $6))`,
		from.ID, core.PushAnswer, questionPath(questionID), was, now, answerChangePrefix)
	return err
}

// fixAnswerNotes는 만든 사람이 질문을 고친 뒤에, 상대의 종 목록에 남은 만든 사람의 답 소식을 고친 질문에 맞춘다. 답이 지워졌으면 소식도 뺀다.
// 답을 가리는 종류로 바꾸면 소식에 적힌 답도 가려야 한다. 맞출 것이 있었으면 true다.
func fixAnswerNotes(ctx context.Context, db core.Execer, from core.User, before, after questionDetail) (bool, error) {
	if before.Mine == nil {
		return false, nil
	}
	was := answerNoteBody(before, before.Mine.OptionID, before.Mine.Body)
	if after.Mine == nil {
		_, err := db.Exec(ctx, `delete from inbox_items where from_user_id::text = $1 and kind = $2 and path = $3 and (body = $4 or starts_with(body, $5))`,
			from.ID, core.PushAnswer, questionPath(before.ID), was, answerChangePrefix)
		return true, err
	}
	now := answerNoteBody(after, after.Mine.OptionID, after.Mine.Body)
	if was == now {
		return false, nil
	}
	return true, rewriteAnswerNotes(ctx, db, from, before.ID, was, now)
}

// decisionNoteBody는 결론을 label로 정했다는 알림 문장이다. d는 정하기 전의 질문이다.
func decisionNoteBody(d questionDetail, label string) string {
	if d.Decision != nil {
		if was, ok := d.labelOf(d.Decision.OptionID); ok {
			return core.Clip(decisionChangePrefix + was + "에서 " + core.JosaRo(label))
		}
	}
	return core.Clip(core.JosaRo(label) + " 정했어요")
}

// dropDecisionNotes는 두 사람의 종 목록에서 앞의 결론을 알린 소식을 뺀다. 결론이 바뀐 뒤에 남아 있으면 틀린 말이 된다.
func dropDecisionNotes(ctx context.Context, db core.Execer, d questionDetail) error {
	if d.Decision == nil {
		return nil
	}
	label, _ := d.labelOf(d.Decision.OptionID)
	_, err := db.Exec(ctx, `delete from inbox_items where kind = $1 and path = $2 and (body = $3 or starts_with(body, $4))`,
		core.PushAnswer, questionPath(d.ID), core.Clip(core.JosaRo(label)+" 정했어요"), decisionChangePrefix)
	return err
}

func answerChangeNoteBody(d questionDetail, before, now questionAnswer) string {
	text, _ := d.answerText(now)
	// 글로 쓴 답은 길어서 앞의 글까지 넣으면 바뀐 글이 잘린다.
	if was, ok := d.answerText(before); ok && now.OptionID != nil {
		text = was + "에서 " + core.JosaRo(text)
	}
	return core.Clip(answerChangePrefix + text)
}
