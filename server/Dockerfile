# 빌드 맥락: server 폴더(Go 모듈 하나). schema.sql은 go:embed라 실행 파일에 들어간다.
FROM golang:1.27-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /server . \
  && mkdir -p /out/data/photos

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /server /server
# 사진 볼륨을 처음 붙일 때 이 폴더의 주인(nonroot)이 그대로 넘어가서 서버가 쓸 수 있다.
COPY --from=build --chown=65532:65532 /out/data /data
ENV PHOTO_DIR=/data/photos ADDR=:8080
EXPOSE 8080
ENTRYPOINT ["/server"]
