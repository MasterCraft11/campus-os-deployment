# Next.js application container. Face recognition runs in its own Render service
# so the OpenCV model does not compete with Next.js for the same 512 MB free RAM.
FROM node:22-bookworm-slim

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
COPY scripts/ ./scripts/
RUN npm ci --include=dev

COPY . .
RUN npm run build:render

EXPOSE 10000
CMD ["sh", "-c", "npm run start -- --hostname 0.0.0.0 --port ${PORT:-10000}"]
