// Autopilot: watches for new Uniswap pools, buys the ones that pass the checks and are rising, and sells by fixed rules.
// It can never have more at risk than the budget, and every purchase still goes through the engine's limits.
const { parseEther, formatEther, getAddress, zeroPadValue, id } = require('ethers');
const { Refused, eth, pct } = require('./engine');
const B = BigInt, V2 = id('PairCreated(address,address,address,uint256)'), V3 = id('PoolCreated(address,address,uint24,int24,address)');
const RULES = { watchMin: 10, forgetMin: 60, rise: .1, minLiq: '5', tp: .5, sl: .25, trail: .2, holdMin: 60, maxOpen: 5, lookback: 900 };

class Autopilot {
  constructor(eng) { this.e = eng; this.r = { ...RULES, ...(eng.cfg.auto || {}) }; const a = eng.s.auto ??= {}; const d = { on: false, budget: '0', pnl: '0', watch: {}, seen: {}, at: null, looked: 0, bought: 0, sold: 0, won: 0 }; for (const k in d) a[k] ??= d[k]; }
  get a() { return this.e.s.auto; }
  held() { return Object.entries(this.e.s.pos).filter(([, p]) => p.auto); }
  size() { const s = B(this.a.budget) / B(this.r.maxOpen); return s < this.e.maxTrade ? s : this.e.maxTrade; }
  // Profits are not put back in. Losses shrink what may be used.
  free() { const lost = B(this.a.pnl) < 0n ? B(this.a.pnl) : 0n, out = this.held().reduce((s, [, p]) => s + B(p.cost), 0n); return B(this.a.budget) + lost - out; }

  start(budget) {
    if (this.e.live && !this.e.cfg.autoLive) throw new Refused('Autopilot with real money is switched off. You can allow it on your PC with setup.bat.');
    if (budget < parseEther('0.005')) throw new Refused('Give it at least 0.005 ETH.');
    Object.assign(this.a, { on: true, budget: String(budget), pnl: '0', watch: {}, seen: {}, at: null, looked: 0, bought: 0, sold: 0, won: 0, told: '' }); this.e.save();
  }
  off(why) { this.a.on = false; this.a.watch = {}; this.e.save(); return why; }

  async tick() {
    await this.exits(); if (this.e.s.pending || !this.a.on) return;
    if (B(this.a.pnl) <= -B(this.a.budget) / 2n) return this.e.say(this.off('Autopilot switched itself off: it has lost half of the budget.'));
    await this.discover(); await this.consider();
  }

  async exits() {
    for (const [token, p] of this.held()) {
      if (this.e.s.pending) return; if (p.stuck) continue;
      const v = await this.e.value(token, B(p.qty));
      if (!v) { if (!p.dry) { p.dry = true; this.e.save(); await this.e.say(`Autopilot: nobody will buy ${p.sym} now. The money in its pool was probably pulled out.`); } continue; } p.dry = false;
      const now = Number(v.net) / Number(B(p.cost) || 1n), age = (this.e.now() - p.t) / 6e4; if (!(p.hi >= now)) p.hi = now;
      let why = null, sure = false;
      if (now >= 1 + this.r.tp) { why = 'take profit'; sure = true; }
      else if (now <= 1 - this.r.sl) why = 'stop loss';
      else if (p.hi >= 1.25 && now <= p.hi * (1 - this.r.trail)) why = 'trailing stop';
      else if (age >= this.r.holdMin) { why = 'time limit'; sure = true; }
      if (!why) { p.low = 0; continue; } if (!sure && (p.low = (p.low || 0) + 1) < 2) continue;
      try { const r = await this.e.sell(token, 1, { why: 'Autopilot' }); await this.e.say(`Autopilot, ${why}: ${r.text}`, r); }
      catch (e) { if (!(e instanceof Refused)) throw e; if (this.e.s.pending) return; p.fails = (p.fails || 0) + 1; if (p.fails >= 3) p.stuck = true; this.e.save(); await this.e.say(`Autopilot could not sell ${p.sym}. ${e.message}${p.stuck ? ' I have stopped trying. Check it under /positions.' : ''}`); }
    }
  }

  // New pools against ETH since the last look.
  async discover() {
    const n = this.e.chain.net, p = this.e.chain.p, head = await p.getBlockNumber(); let from = this.a.at == null ? head - this.r.lookback : this.a.at + 1; if (head - from > this.r.lookback) from = head - this.r.lookback; from = Math.max(0, from); if (from > head) return;
    const to = Math.min(head, from + 299), w = zeroPadValue(n.weth, 32);
    const logs = (await Promise.all([[null, w], [w]].map(t => p.getLogs({ address: [n.v2f, n.v3f], fromBlock: from, toBlock: to, topics: [[V2, V3], ...t] })))).flat();
    this.a.at = to; const age = (head - to) * 2000; // about two seconds a block
    for (const l of logs) {
      const [x, y] = [l.topics[1], l.topics[2]].map(t => getAddress('0x' + t.slice(26))), token = x.toLowerCase() == n.weth.toLowerCase() ? y : x;
      if (this.a.seen[token] || this.e.s.pos[token]) continue; this.a.seen[token] = 1; this.a.watch[token] = { t: this.e.now() - age, next: 0 }; this.a.looked++; this.e.chain.pools.delete(token);
    }
    const W = Object.keys(this.a.watch).sort((a, b) => this.a.watch[b].t - this.a.watch[a].t); for (const k of W.slice(60)) delete this.a.watch[k]; const S = Object.keys(this.a.seen); for (const k of S.slice(0, Math.max(0, S.length - 3000))) delete this.a.seen[k];
  }

  async consider() {
    const now = this.e.now(), size = this.size(); let looked = 0;
    for (const [token, w] of Object.entries(this.a.watch).sort((a, b) => a[1].next - b[1].next)) {
      if (now - w.t > this.r.forgetMin * 6e4) { delete this.a.watch[token]; continue; }
      if (w.next > now || looked >= 4) continue; looked++; w.next = now + 45000;
      const q = await this.e.chain.quote(token, true, size); if (!q) continue;
      const liq = await this.e.chain.balance(this.e.chain.net.weth, q.route.pool);
      if (liq < parseEther(this.r.minLiq)) { w.first = null; continue; }
      if (!w.first) { w.first = String(q.out); w.liq = String(liq); w.since = now; continue; } // first sighting of a price
      if (now - w.since < this.r.watchMin * 6e4) continue;
      const rise = Number(w.first) / Number(q.out) - 1; // fewer tokens for the same ETH means the price went up
      if (rise < this.r.rise || liq < B(w.liq) * 9n / 10n) continue;
      const cash = await this.e.cash(), reserve = this.e.live ? parseEther(this.e.cfg.gasReserve) : 0n;
      const short = this.e.s.stopped ? 'buying is stopped (/resume)' : this.e.left() < size ? 'your 24-hour limit is used up' : cash < size + reserve ? 'the wallet balance is too low' : '';
      if (short) { if (this.a.told != short) { this.a.told = short; await this.e.say(`Autopilot is not buying: ${short}.`); } continue; }
      if (this.held().length >= this.r.maxOpen || this.free() < size) continue;
      delete this.a.watch[token];
      try { const r = await this.e.buy(token, size, { why: 'Autopilot', auto: true }); if (!r.failed) this.a.bought++; this.a.told = ''; await this.e.say(`Autopilot: ${r.text} It rose ${pct(rise).slice(1)} while I watched.\n${token}`, r); }
      catch (e) { if (!(e instanceof Refused)) throw e; } // failed a safety check: leave it
      if (this.e.s.pending) return;
    }
    this.e.save();
  }

  report() {
    const a = this.a, pnl = B(a.pnl), h = this.held();
    return `Autopilot is ${a.on ? 'ON' : 'off'}\nBudget ${eth(a.budget)}, ${eth(this.size())} a trade\nNew tokens seen ${a.looked}, watching ${Object.keys(a.watch).length}\nBought ${a.bought}, sold ${a.sold} (${a.won} in profit), open ${h.length}\nClosed result ${pnl < 0n ? '-' : '+'}${eth(pnl < 0n ? -pnl : pnl)}`;
  }
}
module.exports = { Autopilot, RULES };
