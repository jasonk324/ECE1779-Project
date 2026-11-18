FROM node:24-alpine
WORKDIR /app/services

COPY services/package.json ./
RUN npm install --omit=dev --no-audit --no-fund

COPY services/src ./src
COPY common /app/common
EXPOSE 3000
CMD ["node", "src/manager/manager.js"]
