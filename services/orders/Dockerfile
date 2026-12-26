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
