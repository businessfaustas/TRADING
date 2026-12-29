const t = require('node:test'), a = require('node:assert/strict'), { parseEther: E, Wallet } = require('ethers'), world = require('./world'), { Chain } = require('../src/chain'), { Engine } = require('../src/engine'), { Autopilot } = require('../src/auto');
const CFG = { mode: 'practice', maxTrade: '0.1', dailyLimit: '5', maxLoss: .15, maxImpact: .1, minLiq: '3', gasReserve: '0.01', maxGas: '0.05', paperStart: '10' };
let w, chain; t.before(async () => { w = await world(); chain = new Chain(w.net, w.p); }); t.after(() => w.close());
const mk = (cfg = {}) => { const said = []; let time = Date.now(); const e = new Engine({ chain, cfg: { ...CFG, ...cfg }, state: {}, save() {}, say: async x => said.push(x), signer: cfg.mode == 'live' ? new Wallet(w.bot.privateKey) : null, poll: 20, wait: 3000, now: () => time }); e.auto = new Autopilot(e); e.said = said; e.pass = async min => { time += min * 6e4; chain.pools.clear(); await e.tick(); }; return e; };
const up = (x, n = '20') => w.swap(w.other, x, true, E(n));
const fresh = async (s, mode = 0, eth = 100) => { const x = await w.token(s, mode); await w.pool2(x, eth); return x; };

t('buys only rising tokens that pass the checks, then takes profit and cuts losses', async () => {
  const e = mk(); e.auto.start(E('0.5')); await e.pass(0); // earlier pools are looked at too
  const good = await fresh('GOOD'), flat = await fresh('FLAT'), trap = await fresh('TRAP', 1), thin = await fresh('THIN', 0, 2), v3 = await w.token('THREE'); await w.pool3(v3);
  await e.pass(0); await e.pass(1); await e.pass(1); a.equal(e.said.length, 0); for (const x of [good, trap, thin]) await up(x, x == thin ? '0.5' : '20');
  for (let i = 0; i < 6; i++) await e.pass(5); const held = () => e.auto.held().map(([k]) => k.toLowerCase());
  a.deepEqual(held(), [good.addr.toLowerCase()]); a.equal(e.said.filter(s => /^Autopilot: Bought/.test(s)).length, 1); a.equal(e.s.pos[good.addr].cost, String(E('0.1')));
  await up(good, '40'); await e.pass(1); a.match(e.said.at(-1), /take profit: Sold.*Profit/); a.equal(e.auto.a.won, 1); a.equal(e.auto.held().length, 0); await e.pass(10); a.equal(e.auto.held().length, 0, 'not bought twice');
  const bad = await fresh('BAD'); await e.pass(0); await e.pass(1); await up(bad); await e.pass(11); a.equal(e.auto.held().length, 1); await bad.do('transfer', [w.other.address, E('70000')]); await w.swap(w.other, bad, false, E('60000')); await e.pass(1); a.equal(e.auto.held().length, 1, 'one reading is not enough'); await e.pass(1); a.match(e.said.at(-1), /stop loss: Sold.*Loss/); });
t('sells after the time limit, and switching off stops buying but not selling', async () => {
  const e = mk(); e.auto.start(E('0.5')); await e.pass(0); e.auto.a.watch = {}; const x = await fresh('SLOW'); await e.pass(0); await e.pass(1); await up(x); await e.pass(11); a.equal(e.auto.held().length, 1);
  e.auto.off(); const y = await fresh('LATE'); await e.pass(61); a.match(e.said.at(-1), /time limit: Sold/); await up(y); await e.pass(30); a.equal(e.auto.held().length, 0); });
t('never more at risk than the budget, and stops after losing half', async () => {
  const e = mk({ auto: { maxOpen: 2 } }); e.auto.start(E('0.1')); await e.pass(0); e.auto.a.watch = {}; const X = []; for (const s of ['B1', 'B2', 'B3', 'B4']) X.push(await fresh(s)); await e.pass(0); await e.pass(1); for (const x of X) await up(x); for (let i = 0; i < 4; i++) await e.pass(6);
  a.equal(e.auto.held().length, 2); a.ok(e.auto.free() < e.auto.size()); e.auto.a.pnl = String(-E('0.06')); await e.pass(1); a.ok(!e.auto.a.on); a.ok(e.said.some(s => /lost half/.test(s))); });
t('your own limits and /stop still apply', async () => {
  const e = mk({ dailyLimit: '0.05' }); e.auto.start(E('0.5')); await e.pass(0); e.auto.a.watch = {}; const x = await fresh('LIM'); await e.pass(0); await e.pass(1); await up(x); await e.pass(11); await e.pass(1); a.equal(e.auto.held().length, 0); a.equal(e.said.filter(s => /24-hour limit/.test(s)).length, 1); });
t('real money needs the switch on the PC, and then trades on the chain', async () => {
  a.throws(() => mk({ mode: 'live' }).auto.start(E('0.5')), /switched off/); const e = mk({ mode: 'live', autoLive: true }); e.auto.start(E('0.5')); await e.pass(0); e.auto.a.watch = {}; const x = await fresh('REAL'); await e.pass(0); await e.pass(1); await up(x); await e.pass(11); a.equal(e.auto.held().length, 1); a.ok(await x.get('balanceOf', [w.bot.address]) > 0n); await up(x, '40'); await e.pass(1); a.equal(await x.get('balanceOf', [w.bot.address]), 0n); a.ok(BigInt(e.auto.a.pnl) > 0n); });
