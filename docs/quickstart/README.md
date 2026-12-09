# Быстрый старт в новом чате

> «Выходные в Москве» · точка входа для нового чата / агента.
> Прочитайте это первым — дальше всё пойдёт быстро.

## 1. Прочитайте в таком порядке

1. [Состояние проекта](../status.md) — что сделано и что дальше.
2. [Доска проекта](../project-board.md) — этапы, направления, фокус.
3. [Ограничения](../limitations.md) — что нельзя и чего ещё нет.
4. [Дорожная карта](../roadmap.md) — версии и планы.

## 2. Проверьте состояние Git

```bash
git log --oneline -5
git status
```

- `main` = `origin/main` = `develop` = `origin/develop`.
- Рабочее дерево должно быть чистым.

## 3. Проверьте продакшн

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://weekendmos.ru/          # 200
curl -s -o /dev/null -w "%{http_code}\n" https://weekendmos.ru/report     # 200 (форма)
curl -s -o /dev/null -w "%{http_code}\n" https://weekendmos.ru/api/feedback/stats  # 401
```

## 4. Kaiten — актуальные задачи

- [Дорожная карта](https://vikhrevproject.kaiten.ru/space/956706/boards/2006672)
- [Задачи](https://vikhrevproject.kaiten.ru/space/956663/boards/2006600)
- [Волонтёры](https://vikhrevproject.kaiten.ru/space/956663/boards/2006697)
- [Баги](https://vikhrevproject.kaiten.ru/space/956663/boards/2006707)

## 5. Если нужно что-то сделать

- **Код:** `pnpm install`, `pnpm dev`, `pnpm run build`.
- **Данные:** `node scripts/data/parse.mjs --all`, `node scripts/data/sync-data.mjs`, `node scripts/data/validate-data.mjs`.
- **Деплой:** на сервере `cd /opt/vykhodnye-v-moskve && git pull --ff-only && docker compose up -d --build`.
- Подробнее: [commands.md](commands.md).

## 6. Правила

- Не коммитить секреты (`.env`, пароли, ключи).
- Деплой — через `git pull` + rebuild (не править файлы на сервере вручную).
- Перед push: `git status` и `git diff --cached`.
- Секреты — в `.env` на сервере и в документе доступов на флешке (не в репозитории).
- Перед длинной работой — обновлять [status.md](../status.md).

## 7. Ссылки

Все ссылки — в [links.md](links.md).
