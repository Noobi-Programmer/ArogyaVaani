FROM oven/bun:1-alpine AS base
WORKDIR /app

# Install dependencies cleanly
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# Copy application source and build Next.js production bundle (starts without secret keys)
COPY . .
RUN bun run build

EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["bun", "run", "start"]
