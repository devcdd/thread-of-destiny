// Package dotenv는 .env 파일을 읽어 환경 변수로 넣는다.
package dotenv

import (
	"bufio"
	"os"
	"strings"
)

// Load는 .env 파일의 값을 환경 변수로 넣는다. 셸이나 배포 환경에서 이미 정한 값이 이긴다.
// 서버는 server 폴더에서 켜지만 설정은 저장소 루트 .env 하나로 모아서 두 곳을 차례로 본다.
func Load(paths ...string) {
	for _, path := range paths {
		file, err := os.Open(path)
		if err != nil {
			continue
		}
		for key, value := range parse(bufio.NewScanner(file)) {
			if _, exists := os.LookupEnv(key); !exists {
				os.Setenv(key, value)
			}
		}
		file.Close()
	}
}

func parse(scanner *bufio.Scanner) map[string]string {
	values := map[string]string{}
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		key, value, ok := strings.Cut(strings.TrimPrefix(line, "export "), "=")
		if !ok {
			continue
		}
		key, value = strings.TrimSpace(key), strings.TrimSpace(value)
		if len(value) >= 2 && (value[0] == '"' || value[0] == '\'') && value[len(value)-1] == value[0] {
			value = value[1 : len(value)-1]
		}
		values[key] = value
	}
	return values
}
