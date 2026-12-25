FROM golang:1-alpine AS build
WORKDIR /app
COPY go.mod main.go ./
RUN CGO_ENABLED=0 go build -o /orders .

FROM scratch
COPY --from=build /orders /orders
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/orders"]
