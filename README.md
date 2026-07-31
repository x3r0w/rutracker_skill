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
# вписать в .env куки из браузера (см. раздел «Cloudflare» ниже)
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
| `RUTRACKER_COOKIES` | **Рекомендуется.** Куки из браузера: `bb_session=...; cf_clearance=...` |
| `RUTRACKER_USER_AGENT` | User-Agent браузера, из которого взяты куки (cf_clearance привязан к нему) |
| `RUTRACKER_USERNAME` | Логин на rutracker.org (запасной вариант) |
| `RUTRACKER_PASSWORD` | Пароль на rutracker.org (запасной вариант) |
| `RUTRACKER_DEBUG` | `1` — логировать каждый HTTP-запрос в stderr (статус, cf-mitigated, cf-ray) |

## Cloudflare

rutracker.org закрыт Cloudflare challenge, поэтому вход по логину/паролю из скрипта
обычно блокируется (403, `cf-mitigated: challenge`). Рабочий способ — куки:

1. Залогиньтесь на rutracker.org в браузере.
2. DevTools → Application → Cookies → скопируйте `bb_session` и `cf_clearance`.
3. Запишите их в `RUTRACKER_COOKIES` в формате `bb_session=...; cf_clearance=...`
   и User-Agent того же браузера в `RUTRACKER_USER_AGENT`.

Важно: `cf_clearance` живёт недолго (десятки минут) и привязан к IP и User-Agent.
Если скрипт вдруг начал отвечать `Cloudflare challenge blocked the request` —
просто скопируйте свежие куки из браузера ещё раз. Скрипты сами читают `.env`
из корня скилла, экспортировать переменные в shell не нужно.

Если скрипт отвечает ошибкой — перезапустите с `RUTRACKER_DEBUG=1`: в stderr будут
статусы ответов и признаки челленджа Cloudflare.

## Требования

- Node.js >= 6
- Аккаунт на [rutracker.org](https://rutracker.org)
