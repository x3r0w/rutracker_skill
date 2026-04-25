# rutracker-tv-search

Скилл для openclaw / [agentskills.io](https://agentskills.io) — позволяет агенту искать сериалы на Rutracker, скачивать торрент-файлы и отслеживать появление новых серий.

## Возможности

- Поиск раздач по названию сериала и сезону
- Скачивание `.torrent` файла по ID раздачи
- Отслеживание изменений раздачи — новые серии, завершённость раздачи

## Установка

Для агента:
https://docs.openclaw.ai/tools/clawhub#download-new-skills

Скрипты:
```bash
npm install
cp .env.example .env
# вписать в .env логин и пароль от rutracker.org
```

## Скрипты

### Поиск

```bash
node scripts/search.js "<запрос>"
```

```bash
node scripts/search.js "Игра престолов сезон 1"
```

Возвращает JSON со списком раздач, отсортированных по числу сидеров.

### Скачивание торрента

```bash
node scripts/download.js <id> [путь/к/файлу.torrent]
```

```bash
node scripts/download.js 5719299 ~/Downloads/got.torrent
```

### Отслеживание изменений

```bash
node scripts/track.js <id>
```

```bash
node scripts/track.js 5719299
```

При первом запуске сохраняет состояние раздачи. При повторном — показывает что изменилось (новые серии, обновлённый заголовок). Состояние хранится в `.track/<id>.json`.

## Переменные окружения

| Переменная | Описание |
|---|---|
| `RUTRACKER_USERNAME` | Логин на rutracker.org |
| `RUTRACKER_PASSWORD` | Пароль на rutracker.org |

## Требования

- Node.js >= 6
- Аккаунт на [rutracker.org](https://rutracker.org)
