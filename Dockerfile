FROM node:24-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=4000
ENV SIMULATOR_ENABLED=true
ENV DB_PATH=/app/data/krikbuzz.db

RUN mkdir -p /app/data

EXPOSE 4000

CMD ["node", "server/index.js"]
