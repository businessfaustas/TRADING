const t = require('node:test'), a = require('node:assert/strict'), { parseEther: E, Wallet } = require('ethers'), world = require('./world'), { Chain } = require('../src/chain'), { Engine } = require('../src/engine'), { Autopilot, gecko, judge } = require('../src/auto');
const CFG = { mode: 'practice', maxTrade: '0.1', dailyLimit: '5', maxLoss: .15, maxImpact: .1, minLiq: '3', gasReserve: '0.01', maxGas: '0.05', paperStart: '10' };
let w, chain; t.before(async () => { w = await world(); chain = new Chain(w.net, w.p); }); t.after(() => w.close());
const mk = (cfg = {}) => { const said = []; let time = Date.now(); const e = new Engine({ chain, cfg: { ...CFG, ...cfg }, state: {}, save() {}, say: async x => said.push(x), signer: cfg.mode == 'live' ? new Wallet(w.bot.privateKey) : null, poll: 20, wait: 3000, now: () => time }); e.list = []; e.auto = new Autopilot(e, async () => e.list); e.said = said; e.pass = async min => { time += min * 6e4; chain.pools.clear(); await e.tick(); }; return e; };
const up = (x, n = '20') => w.swap(w.other, x, true, E(n));
const fresh = async (e, s, mode = 0, eth = 100) => { const x = await w.token(s, mode); await w.pool2(x, eth); e.list.push(require('ethers').getAddress(x.addr)); return x; };
const passes = async (e, n, min = 2) => { for (let i = 0; i < n; i++) await e.pass(min); };

t('buys only rising tokens that pass the checks, then takes profit and cuts losses', async () => {
  const e = mk(); e.auto.start(E('0.5'));
  const good = await fresh(e, 'GOOD'), flat = await fresh(e, 'FLAT'), trap = await fresh(e, 'TRAP', 1), thin = await fresh(e, 'THIN', 0, 2);
  await passes(e, 3); a.equal(e.said.length, 0); for (const x of [good, trap, thin]) await up(x, x == thin ? '0.3' : '5');
  await passes(e, 12); const held = () => e.auto.held().map(([k]) => k.toLowerCase());
  a.deepEqual(held(), [good.addr.toLowerCase()]); a.equal(e.said.filter(s => /^Autopilot: Bought/.test(s)).length, 1); a.equal(e.s.pos[good.addr].cost, String(E('0.1')));
  await up(good, '40'); await e.pass(1); a.match(e.said.at(-1), /take profit: Sold.*Profit/); a.equal(e.auto.a.won, 1); await up(good, '20'); await passes(e, 10); a.equal(e.auto.held().length, 0, 'not bought again straight away');
  const bad = await fresh(e, 'BAD'); await passes(e, 3); await up(bad, '5'); await passes(e, 8); a.equal(e.auto.held().length, 1); await bad.do('transfer', [w.other.address, E('70000')]); await w.swap(w.other, bad, false, E('10000')); await e.pass(1); a.equal(e.auto.held().length, 1, 'one reading is not enough'); await e.pass(1); a.match(e.said.at(-1), /stop loss: Sold.*Loss/); });
t('sells after the time limit, and switching off stops buying but not selling', async () => {
  const e = mk(); e.auto.start(E('0.5')); const x = await fresh(e, 'SLOW'); await passes(e, 3); await up(x, '5'); await passes(e, 8); a.equal(e.auto.held().length, 1);
  e.auto.off(); const y = await fresh(e, 'LATE'); await e.pass(241); a.match(e.said.at(-1), /time limit: Sold/); await up(y, '5'); await passes(e, 10); a.equal(e.auto.held().length, 0); });
t('never more at risk than the budget, and stops after losing half', async () => {
  const e = mk({ auto: { maxOpen: 2 } }); e.auto.start(E('0.1')); const X = []; for (const s of ['B1', 'B2', 'B3', 'B4']) X.push(await fresh(e, s)); await passes(e, 4); for (const x of X) await up(x, '5'); await passes(e, 16);
  a.equal(e.auto.held().length, 2); a.ok(e.auto.free() < e.auto.size()); e.auto.a.pnl = String(-E('0.06')); await e.pass(1); a.ok(!e.auto.a.on); a.ok(e.said.some(s => /lost half/.test(s))); });
t('your own limits still apply, and a broken list does not stop selling', async () => {
  const e = mk({ dailyLimit: '0.05' }); e.auto.start(E('0.5')); const x = await fresh(e, 'LIM'); await passes(e, 3); await up(x, '5'); await passes(e, 8); a.equal(e.auto.held().length, 0); a.equal(e.said.filter(s => /24-hour limit/.test(s)).length, 1);
  e.auto.feed = async () => { throw Error('429'); }; await passes(e, 10); a.equal(e.said.filter(s => /trending tokens/.test(s)).length, 1); a.equal(e.down, 0); a.throws(() => new Autopilot(e, null).start(E('0.5')), /not available/); });
t('real money needs the switch on the PC, and then trades on the chain', async () => {
  a.throws(() => mk({ mode: 'live' }).auto.start(E('0.5')), /switched off/); const e = mk({ mode: 'live', autoLive: true }); e.auto.start(E('0.5')); const x = await fresh(e, 'REAL'); await passes(e, 3); await up(x, '5'); await passes(e, 8); a.equal(e.auto.held().length, 1); a.ok(await x.get('balanceOf', [w.bot.address]) > 0n); await up(x, '40'); await e.pass(1); a.equal(await x.get('balanceOf', [w.bot.address]), 0n); a.ok(BigInt(e.auto.a.pnl) > 0n); });
t('the trending list keeps only tokens this bot can trade', async () => {
  const W = '0x4200000000000000000000000000000000000006', T = '0x' + '11'.repeat(20), U = '0x' + '22'.repeat(20), row = (dex, b, q) => ({ relationships: { dex: { data: { id: dex } }, base_token: { data: { id: 'base_' + b } }, quote_token: { data: { id: 'base_' + q } } } }), real = global.fetch;
  global.fetch = async () => ({ ok: true, json: async () => ({ data: [row('uniswap-v2-base', T, W), row('uniswap-v3-base', W, U), row('aero-slipstream-base', U, W), row('uniswap-v3-base', T, U), row('uniswap-v2-base', 'junk', W)] }) });
  try { a.deepEqual((await gecko({ gecko: 'base', weth: W, geckoDex: ['uniswap-v2-base', 'uniswap-v3-base'] })()).map(x => x.token.toLowerCase()), [T, U]); } finally { global.fetch = real; } a.equal(gecko({ weth: W }), null); });
const GOOD = { m5: 1, h1: 5, h6: 8, buyers: 60, sellers: 40, vol: 40000, liq: 400000, days: 120 };
t('ranking skips weak tokens and prefers stronger ones', () => {
  a.ok(judge(GOOD) > 0); a.ok(judge({ ...GOOD, buyers: 90 }) > judge(GOOD));
  for (const bad of [{ liq: 100000 }, { vol: 100 }, { buyers: 5 }, { days: 30 }, { h1: -3 }, { h1: 80 }, { h6: -30 }, { m5: -9 }, { h1: NaN }]) a.equal(judge({ ...GOOD, ...bad }), null, JSON.stringify(bad)); });
t('sells early when the pool drains or sellers take over', async () => {
  const e = mk(); e.auto.start(E('0.5')); const x = await fresh(e, 'DRAIN'), y = await fresh(e, 'FADE'), at = e.list.map(token => ({ token, stats: GOOD })); e.list = [...at];
  await passes(e, 3); await up(x, '5'); await up(y, '5'); await passes(e, 10); a.equal(e.auto.held().length, 2); a.match(e.said.join(), /Picked for: up 5\.0% in an hour/);
  await x.do('transfer', [w.other.address, E('200000')]); await w.swap(w.other, x, false, E('180000')); await e.pass(1); a.ok(e.said.some(s => /money is leaving the pool: Sold/.test(s)));
  await w.swap(w.other, y, true, E('3')); e.list = [{ token: at[1].token, stats: { ...GOOD, buyers: 10, sellers: 40, m5: -3 } }]; await passes(e, 3); a.match(e.said.at(-1), /buyers are leaving, taking the profit: Sold/); });
t('says what it is waiting for, and admits when it was not running', async () => {
  const e = mk(); e.auto.start(E('0.5')); await fresh(e, 'IDLE'); await passes(e, 2); a.match(e.auto.report(), /Watching now[\s\S]*IDLE \+0\.0%/); a.ok(!e.said.some(s => /not working/.test(s)));
  await e.pass(280); a.equal(e.said.filter(s => /I was not working for 280 minutes/.test(s)).length, 1); });
t('a token that blocks the bot after buying is written off and stops the autopilot', async () => {
  const e = mk({ mode: 'live', autoLive: true }); e.auto.start(E('0.5')); const x = await fresh(e, 'LOCK'); await passes(e, 3); await up(x, '5'); await passes(e, 8); a.equal(e.auto.held().length, 1);
  await x.do('blockHolder', [w.bot.address]); await up(x, '40'); await passes(e, 2); a.equal(e.said.filter(s => /blocking your wallet/.test(s)).length, 1); a.match(e.said.join(), /switched autopilot off/); a.ok(!e.auto.a.on); a.equal(e.auto.held().length, 0); a.ok(BigInt(e.auto.a.pnl) < 0n);
  const n = e.said.length; await passes(e, 5); a.equal(e.said.length, n); await a.rejects(e.sell(x.addr, 1), /Nothing can sell it/); });
