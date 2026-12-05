import { defineConfig } from '@playwright/test'
// Адрес проверяемого приложения приходит снаружи: SDAI_BASE_URL (стенд self-developer-ai)
// или BASE_URL (запуск руками). Сами тесты приложение не поднимают — его кода здесь нет.
const baseURL = process.env.SDAI_BASE_URL ?? process.env.BASE_URL ?? 'http://127.0.0.1:3000'
export default defineConfig({
  testDir: './tests',
  reporter: 'list',
  // Тесты делят один запущенный сервер и очищают его заметки — файлы нельзя гонять параллельно.
  workers: 1,
  use: { baseURL },
})
