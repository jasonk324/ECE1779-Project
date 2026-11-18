FROM node:24-alpine AS build
WORKDIR /app/ui
COPY ui/package.json ./
RUN npm install --no-audit --no-fund
COPY ui/index.html ui/vite.config.js ./
COPY ui/src ./src
COPY common /app/common
RUN npm run build

FROM nginx:stable-alpine
COPY --from=build /app/ui/dist /usr/share/nginx/html
EXPOSE 80
