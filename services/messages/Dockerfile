FROM node:24-alpine
WORKDIR /app
COPY package*.json ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi
COPY . .
ENV PORT=8080
EXPOSE 8080
USER node
CMD ["npm", "start"]
