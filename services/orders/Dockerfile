FROM golang:1-alpine AS goose
RUN CGO_ENABLED=0 go install -tags='no_clickhouse no_mssql no_mysql no_sqlite3 no_libsql no_vertica no_ydb' github.com/pressly/goose/v3/cmd/goose@v3.24.3

FROM scratch AS migrations
COPY --from=goose /go/bin/goose /goose
COPY migrations /migrations
ENV GOOSE_DRIVER=postgres GOOSE_DBSTRING=connect_timeout=5 GOOSE_MIGRATION_DIR=/migrations
USER 65532:65532
ENTRYPOINT ["/goose"]
CMD ["up"]

FROM golang:1-alpine AS dev
RUN go install github.com/air-verse/air@v1.61.7
WORKDIR /app
CMD ["air", "-c", "src/.air.toml"]

FROM golang:1-alpine AS build
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY internal ./internal
COPY main.go http.go ./
COPY docs ./docs
RUN CGO_ENABLED=0 go build -o /orders .

FROM scratch
COPY --from=build /orders /orders
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/orders"]
