# Build from the repository root: docker build -f api/Dockerfile -t ondine-api .
FROM node:22-alpine
WORKDIR /app
COPY web/data.js web/data.js
COPY api/package.json api/package-lock.json* api/
RUN cd api && (npm ci --omit=dev || npm install --omit=dev)
COPY api/src api/src
USER node
ENV NODE_ENV=production PORT=8080
EXPOSE 8080
CMD ["node", "api/src/server.js"]
