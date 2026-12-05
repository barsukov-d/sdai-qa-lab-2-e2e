# sdai-qa-lab-2-e2e

[UIW-тест] Отдельный репозиторий автотестов команды к полигону заметок
[`sdai-qa-lab-2`](https://github.com/barsukov-d/sdai-qa-lab-2). Данные тестовые.

- `tests/api/` — проверки API (без браузера), `tests/ui/` — проверки страницы.
- Адрес приложения — из переменной `SDAI_BASE_URL` (или `BASE_URL`).
- Установка: `npm ci`. Запуск: `npx playwright test` (один файл — `npx playwright test tests/api/health.spec.js`).
