# --- Сборка ---
FROM node:22-alpine AS build
WORKDIR /app

RUN npm install -g pnpm@11

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .

# Ключ Яндекс.Карт прокидывается при сборке (иначе используется fallback из кода)
ARG VITE_YANDEX_MAPS_API_KEY
ENV VITE_YANDEX_MAPS_API_KEY=$VITE_YANDEX_MAPS_API_KEY

# Номер счётчика Яндекс.Метрики
ARG VITE_YANDEX_METRICA_ID
ENV VITE_YANDEX_METRICA_ID=$VITE_YANDEX_METRICA_ID

RUN pnpm run build

# --- Раздача ---
FROM nginx:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
