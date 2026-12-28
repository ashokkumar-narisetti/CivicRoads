FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY . .
RUN npm ci --no-audit && npm run generate -w @repo/database && npm run build -w @repo/api
ENV NODE_ENV=production CIVIC_HOSTED=1
USER node
EXPOSE 3000
CMD ["node_modules/.bin/tsx","backend/dist/index.js"]
