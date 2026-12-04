FROM node:24-alpine
WORKDIR /app
COPY backend/src/gateway/package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY backend/src/gateway/gateway.js ./
USER node
EXPOSE 8080
CMD ["node", "gateway.js"]
