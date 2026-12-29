# Tidemark

A trading journal: dashboard, trade log, analytics, prop firm tracking, strategies, study notes, share cards, AI coach, chart review from screenshots and a community feed. Plain HTML, CSS and JavaScript, with no build step.

## Run it

```bash
python3 -m http.server 8123
```

Then open http://localhost:8123. Data is kept in that browser. When the page is published as a Claude artifact, each person's journal syncs privately to their account, and the AI coach and shared community feed switch on.

## Files

- `js/core.js`: trade maths, account rules, CSV reading, sample data
- `js/mt5.js`: MetaTrader 5 report reader (HTML and Excel)
- `js/store.js`: saving, syncing, pictures, downloads
- `js/ui.js`: charts, dialogs, side panels, themes
- `js/pages.js`: every page and form
- `js/review.js`: chart review from screenshots
- `js/share.js`: share cards and video
- `js/main.js`: routing and actions

## Telegram bot

`telegram-bot/` holds a separate crypto trading bot for Telegram. See its own README.

## Tests

```bash
node --test tests/core.test.js
```

```bash
node tests/e2e.js
```

```bash
node --test tests/mt5.test.js
```

```bash
node tests/e2e-mt5.js
```

```bash
node tests/e2e-review.js
```

The `e2e` ones need the server above running, and Playwright.

## Limits

- No automatic broker sync. That needs a server holding broker logins. Trades come in by hand, quick log, a MetaTrader 5 report or CSV.
- Drawdown is worked out from closed trades, so open losses are not included.
- Price charts need a CSV of price bars, since there is no market data feed.
