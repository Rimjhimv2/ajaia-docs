FROM node:22-slim AS base

# Build tools needed if better-sqlite3 compiles from source for target arch
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install dependencies cleanly
COPY package.json ./
COPY server/package.json ./server/
COPY client/package.json ./client/
RUN npm --prefix server install && npm --prefix client install

# Copy source and build production bundles
COPY . .
RUN npm run build

# Persist SQLite DB & uploaded attachments under /app/data
ENV NODE_ENV=production
ENV PORT=3001
ENV DATA_DIR=/app/data

RUN mkdir -p /app/data/uploads

EXPOSE 3001

CMD ["node", "server/dist/index.js"]
