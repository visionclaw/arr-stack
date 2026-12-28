FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json ./
COPY server ./server
COPY --from=builder /app/dist ./dist
EXPOSE 5275
CMD ["node", "server/index.mjs", "--host", "0.0.0.0", "--port", "5275"]
