# Tidemark Telegram bot

A Telegram bot that buys and sells tokens on Base or Ethereum through Uniswap. It runs on your own PC. It starts in practice mode: real prices, pretend money.

## Start it on Windows

1. Install **Node.js LTS** from https://nodejs.org.
2. In Telegram, open **@BotFather**, send `/newbot`, follow the steps and copy the token it gives you.
3. Double-click **start.bat**. The first time, it asks a few questions. Press Enter to accept each suggestion. When it asks for the token, copy it in Telegram and just press Enter: it is read from your clipboard.
4. The window shows a line such as `/start 1A2B3C4D5E`. Send that to your bot. From then on it answers only you.

Keep the window open and stop the PC from sleeping. **Stop losses and other orders only work while the bot is running.**

## Use it

Send a token's contract address. The bot tests a purchase and a sale, shows the result, and offers amounts to buy. Every manual trade asks you to confirm.

`/positions` `/orders` `/launch` `/copy` `/wallet` `/history` `/settings` `/stop` `/resume`

Copy trades, launch buys, dip buys, stop losses and take profits run without asking once you have set them up.

## Autopilot

Send `/auto 0.05` to give it a budget of 0.05 ETH. It reads GeckoTerminal's lists of trending and busy tokens, and keeps those with a Uniswap v2 or v3 pool against ETH holding at least 5 ETH. It skips pools under $200,000, under 90 days old, with little trading, more sellers than buyers, or a price that already spiked, and ranks the rest. It buys one when it passes the safety checks and its price rose 1% or more over 5 to 10 minutes. Each trade is a fifth of the budget, never above your per-trade limit.

It sells at +6%, at -5%, on a 2% fall after being 3% up, or after 2 hours. On Windows it asks the PC not to sleep while it runs. It also sells early if a quarter of the money leaves the pool, or if sellers take over. It stops by itself after losing half the budget. None of this makes a token safe. If a token blocks your wallet after you buy it, no one can sell it: the bot says so, writes it off and switches autopilot off. `/auto` shows progress, `/auto off` stops buying, `/auto sell` sells everything.

It does not snipe brand-new launches: on Base those mostly start on Uniswap v4 and other exchanges this bot cannot trade on.

These rules are a starting point, not a proven strategy. Practice results are kinder than real ones: they ignore network fees, other bots and the delay before a trade lands. It cannot protect you when a pool is emptied in one transaction. With real money it stays off unless you allow it in setup. To change the rules, add an `"auto"` entry to `data/config.json`, for example `"auto": { "tp": 0.3, "sl": 0.1, "watchMin": 5 }`.

## Change limits or go live

Double-click **setup.bat**. Limits, the wallet key and the withdrawal address can only be changed here, never from Telegram. So someone who gets into your Telegram can trade within your limits, but cannot see your key or send money to their own address.

Before using real money, run practice mode for a few weeks. Then try `base-sepolia` in live mode, a test network with free test ETH. When you do go live, let the bot create a new wallet and put in only what you can afford to lose.

## What it protects against, and what it does not

- Refuses tokens that fail a test sale, lose over 15% on a buy and immediate sale, or have very small pools. A token can pass today and be changed tomorrow.
- Gives the exchange permission for the exact amount being sold, never unlimited.
- Slippage limits how far a price can move against you, but a crash can still sell far below your stop loss, or fail to sell at all.
- The key file is encrypted with your password. Malware on the PC could still steal it while the bot is unlocked.

## Limits

- Uniswap v2 and v3 pools against ETH only. Tokens that trade only on Aerodrome, Uniswap v4 or against USDC are not found.
- No Solana or BNB Chain.
- It checks every few seconds over a public connection, so professional snipers will be faster. A paid connection address can be set in setup.

## Tests

```bash
npm install
```

```bash
npm test
```

The tests run Uniswap's real contracts on a private blockchain, with a stand-in for Telegram. `data/` holds your settings, key file and trades. It is never committed. Back it up.
