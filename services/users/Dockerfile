FROM golang:1-alpine AS goose
RUN CGO_ENABLED=0 go install -tags='no_clickhouse no_mssql no_mysql no_sqlite3 no_libsql no_vertica no_ydb' github.com/pressly/goose/v3/cmd/goose@v3.24.3

FROM scratch AS migrations
COPY --from=goose /go/bin/goose /goose
COPY migrations /migrations
ENV GOOSE_DRIVER=postgres GOOSE_DBSTRING=connect_timeout=5 GOOSE_MIGRATION_DIR=/migrations
USER 65532:65532
ENTRYPOINT ["/goose"]
CMD ["up"]

FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS dev
USER node
CMD ["npm", "run", "dev"]

FROM deps AS build
COPY tsconfig.json server.ts worker.ts ./
COPY src ./src
RUN npm run build

FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
ENV PORT=8080
EXPOSE 8080
USER node
CMD ["node", "dist/server.js"]
