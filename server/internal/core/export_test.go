package core

// NewTestAPNS는 애플 대신 url로 보내는 알림 클라이언트를 만든다. DB를 쓰는 core_test 패키지의 테스트가 쓴다.
func NewTestAPNS(rawKey, url string) (*apnsClient, error) {
	c, err := NewAPNSClient("KEY", "TEAM", "topic", rawKey)
	if err == nil {
		c.hosts = map[string]string{"sandbox": url}
	}
	return c, err
}
