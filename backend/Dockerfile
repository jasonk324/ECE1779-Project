FROM node:24-alpine

WORKDIR /app/backend

COPY backend/package.json ./package.json
RUN npm install --omit=dev --no-audit --no-fund

COPY backend/src ./src
COPY backend/db ./db

ENV NODE_ENV=production
EXPOSE 3000 4000

CMD ["node", "src/manager.js"]
