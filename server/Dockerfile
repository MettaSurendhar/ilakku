# Ilakku import server, for Hugging Face Spaces (or any container host).
FROM node:24-slim

ENV NODE_ENV=production SERVER_PORT=7860
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY index.js ./
COPY lib ./lib
COPY public ./public

# Spaces run as user 1000, who needs to write job files and OCR language data.
RUN mkdir -p .data && chown -R 1000:1000 /app
USER 1000

EXPOSE 7860
CMD ["node", "index.js"]
