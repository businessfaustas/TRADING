// Autopilot: watches the tokens trending on GeckoTerminal, buys the ones that pass the checks and are rising, and sells by fixed rules.
// It can never have more at risk than the budget, and every purchase still goes through the engine's limits.
const { parseEther, getAddress } = require('ethers');
const { Refused, eth, pct } = require('./engine');
const B = BigInt;
const RULES = { watchMin: 5, rise: .01, minLiq: '5', tp: .06, sl: .05, arm: .03, trail: .02, holdMin: 120, maxOpen: 5 };

// Scores what the list says about a token. null means: not now. A score ranks candidates, it does not make any of them safe.
// Only long-lived tokens with a lot of money in the pool. A trap that blocks its buyers rarely lasts that long.
const PICK = { liq: 200000, vol: 1000, buyers: 8, days: 90 };
function judge(s) {
  if (!(s.liq >= PICK.liq && s.vol >= PICK.vol && s.buyers >= PICK.buyers && s.days >= PICK.days)) return null; // too small or too new
  if (!(s.buyers > s.sellers && s.h1 > .5 && s.h1 < 25 && s.h6 > -10 && s.m5 > -2)) return null; // not rising, already spiked, or turning
  return Math.min(s.buyers / Math.max(s.sellers, 1), 2) - 1 + s.h1 / 25 + Math.min(s.vol / s.liq, 1) + Math.min(s.liq / 5e5, 1) / 2;
}
const why = s => `up ${s.h1.toFixed(1)}% in an hour, ${s.buyers} buyers against ${s.sellers} sellers, $${Math.round(s.liq / 1000)}k in the pool`;

// GeckoTerminal's free lists. Only tokens with a Uniswap v2 or v3 pool against ETH can be traded here. One list is read a minute.
function gecko(net, base = process.env.GECKO_BASE || 'https://api.geckoterminal.com') {
  if (!net.gecko) return null; const n = `${base}/api/v2/networks/${net.gecko}`, w = net.weth.toLowerCase(), skip = [w, (net.usdc || '').toLowerCase()]; let i = 0;
  const lists = [`${n}/trending_pools?page=1`, `${n}/dexes/${net.geckoDex[0]}/pools?sort=h24_tx_count_desc`, `${n}/trending_pools?page=2`, `${n}/dexes/${net.geckoDex[1]}/pools?sort=h24_tx_count_desc`, `${n}/dexes/${net.geckoDex[0]}/pools?sort=h24_volume_usd_desc`, `${n}/dexes/${net.geckoDex[1]}/pools?sort=h24_volume_usd_desc`];
  return async () => {
    const r = await fetch(lists[i++ % lists.length], { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15000) }); if (!r.ok) throw Error('GeckoTerminal ' + r.status);
    return (await r.json()).data.flatMap(x => {
      if (!net.geckoDex.includes(x.relationships?.dex?.data?.id)) return []; const [a, b] = ['base_token', 'quote_token'].map(k => String(x.relationships[k]?.data?.id || '').split('_').pop().toLowerCase());
      const t = a == w ? b : b == w ? a : ''; if (!/^0x[0-9a-f]{40}$/.test(t) || skip.includes(t)) return []; const q = x.attributes || {}, ch = q.price_change_percentage || {}, tx = q.transactions?.h1 || {};
      // Price changes in the list are for its first token. When that is ETH they say nothing about the other one.
      const stats = a == w ? null : { m5: +ch.m5, h1: +ch.h1, h6: +ch.h6, buyers: +tx.buyers, sellers: +tx.sellers, vol: +q.volume_usd?.h1, liq: +q.reserve_in_usd, days: (Date.now() - Date.parse(q.pool_created_at)) / 864e5 };
      return [{ token: getAddress(t), stats }];
    });
  };
}

class Autopilot {
  constructor(eng, feed) { this.e = eng; this.feed = feed; this.fails = 0; this.seen = {}; this.r = { ...RULES, ...(eng.cfg.auto || {}) }; const a = eng.s.auto ??= {}; const d = { on: false, budget: '0', pnl: '0', watch: {}, cool: {}, fetched: 0, looked: 0, bought: 0, sold: 0, won: 0 }; for (const k in d) a[k] ??= d[k]; }
  get a() { return this.e.s.auto; }
  held() { return Object.entries(this.e.s.pos).filter(([, p]) => p.auto && !p.blocked); }
  size() { const s = B(this.a.budget) / B(this.r.maxOpen); return s < this.e.maxTrade ? s : this.e.maxTrade; }
  // Profits are not put back in. Losses shrink what may be used.
  free() { const lost = B(this.a.pnl) < 0n ? B(this.a.pnl) : 0n, out = this.held().reduce((s, [, p]) => s + B(p.cost), 0n); return B(this.a.budget) + lost - out; }

  start(budget) {
    if (!this.feed) throw new Refused('There is no list of trending tokens for this network, so autopilot is not available here.');
    if (this.e.live && !this.e.cfg.autoLive) throw new Refused('Autopilot with real money is switched off. You can allow it on your PC with setup.bat.');
    if (budget < parseEther('0.005')) throw new Refused('Give it at least 0.005 ETH.');
    Object.assign(this.a, { on: true, budget: String(budget), pnl: '0', watch: {}, cool: {}, fetched: 0, looked: 0, bought: 0, sold: 0, won: 0, told: '' }); this.e.save();
  }
  off(why) { this.a.on = false; this.a.watch = {}; this.e.save(); return why; }

  async tick() {
    const t = this.e.now(), gap = t - (this.a.last || t);
    if (gap > 6e5 && (this.a.on || this.held().length)) await this.e.say(`I was not working for ${Math.round(gap / 6e4)} minutes. Nothing was bought or sold in that time. Check that your PC does not sleep.`);
    this.a.last = t; if (t - (this.savedAt || 0) > 6e4) { this.savedAt = t; this.e.save(); }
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
      let drained = false;
      if (v.route && this.e.now() - (p.liqAt || 0) >= 15000) { p.liqAt = this.e.now(); const l = await this.e.chain.balance(this.e.chain.net.weth, v.route.pool); if (!p.liq || p.pool != v.route.pool) { p.liq = String(l); p.pool = v.route.pool; } else drained = l < B(p.liq) * 3n / 4n; }
      const m = this.seen[token], selling = m && this.e.now() - m.t < 36e4 && m.s.sellers > m.s.buyers * 1.2 && m.s.m5 < 0;
      let why = null, sure = false;
      if (drained) { why = 'money is leaving the pool'; sure = true; }
      else if (now >= 1 + this.r.tp) { why = 'take profit'; sure = true; }
      else if (now <= 1 - this.r.sl) why = 'stop loss';
      else if (p.hi >= 1 + this.r.arm && now <= p.hi * (1 - this.r.trail)) why = 'trailing stop';
      else if (selling && now >= 1.02) why = 'buyers are leaving, taking the profit';
      else if (selling && now <= .96) why = 'sellers have taken over';
      else if (age >= this.r.holdMin) { why = 'time limit'; sure = true; }
      if (!why) { p.low = 0; continue; } if (!sure && (p.low = (p.low || 0) + 1) < 2) continue;
      try { const r = await this.e.sell(token, 1, { why: 'Autopilot' }); await this.e.say(`Autopilot, ${why}: ${r.text}`, r); }
      catch (e) { if (!(e instanceof Refused)) throw e; if (this.e.s.pending) return; p.fails = (p.fails || 0) + 1; if (p.fails >= 3) p.stuck = true; this.e.save(); await this.e.say(`Autopilot could not sell ${p.sym}. ${e.message}${p.stuck ? ' I have stopped trying. Check it under /positions.' : ''}`); }
    }
  }

  async discover() {
    const now = this.e.now(); if (now - this.a.fetched < 60000) return; this.a.fetched = now; let list;
    try { list = await this.feed(); this.fails = 0; } catch (e) { console.log('Trending list:', e.message); if (++this.fails == 8) await this.e.say('Autopilot cannot get the list of trending tokens. It keeps trying. Selling is not affected.'); return; }
    const best = {}; for (const x of list) { const i = typeof x == 'string' ? { token: x } : x; if (!best[i.token] || (i.stats?.liq || 0) > (best[i.token].stats?.liq || 0)) best[i.token] = i; }
    for (const { token: t, stats } of Object.values(best)) {
      if (stats) this.seen[t] = { s: stats, t: now };
      if (this.e.s.pos[t] || this.a.cool[t] > now) continue; const score = stats === undefined ? 0 : stats ? judge(stats) : null; if (score == null) { delete this.a.watch[t]; continue; }
      if (!this.a.watch[t]) { this.a.watch[t] = { next: 0 }; this.a.looked++; } Object.assign(this.a.watch[t], { t: now, score, why: stats ? why(stats) : '' });
    }
    for (const [k, w] of Object.entries(this.a.watch)) if (now - w.t > 36e5) delete this.a.watch[k]; for (const [k, t] of Object.entries(this.a.cool)) if (t < now) delete this.a.cool[k];
    const W = Object.keys(this.a.watch).sort((a, b) => this.a.watch[b].t - this.a.watch[a].t); for (const k of W.slice(60)) delete this.a.watch[k];
  }

  async consider() {
    const now = this.e.now(), size = this.size(), window = this.r.watchMin * 6e4; let looked = 0;
    for (const [token, w] of Object.entries(this.a.watch).sort((a, b) => a[1].next - b[1].next || (b[1].score || 0) - (a[1].score || 0))) {
      if (w.next > now || looked >= 2) continue; looked++; w.next = now + 60000; // few at a time, the free connection is limited
      const q = await this.e.chain.quote(token, true, size); if (!q) { this.cool(token, 6); continue; }
      const liq = await this.e.chain.balance(this.e.chain.net.weth, q.route.pool);
      if (liq < parseEther(this.r.minLiq)) { this.cool(token, 1); continue; }
      w.sym = (await this.e.chain.token(token)).sym; w.now = w.first ? Number(w.first) / Number(q.out) - 1 : 0;
      if (!w.first || now - w.since > 2 * window) { w.first = String(q.out); w.liq = String(liq); w.since = now; continue; } // the price to measure from
      if (now - w.since < window) continue;
      const rise = Number(w.first) / Number(q.out) - 1; // fewer tokens for the same ETH means the price went up
      if (rise < this.r.rise || liq < B(w.liq) * 9n / 10n) { w.first = String(q.out); w.liq = String(liq); w.since = now; continue; }
      const cash = await this.e.cash(), reserve = this.e.live ? parseEther(this.e.cfg.gasReserve) : 0n;
      const short = this.e.s.stopped ? 'buying is stopped (/resume)' : this.e.left() < size ? 'your 24-hour limit is used up' : cash < size + reserve ? 'the wallet balance is too low' : '';
      if (short) { if (this.a.told != short) { this.a.told = short; await this.e.say(`Autopilot is not buying: ${short}.`); } continue; }
      if (this.held().length >= this.r.maxOpen || this.free() < size) continue;
      this.cool(token, 6); // one try, then leave it alone for a while
      try { const r = await this.e.buy(token, size, { why: 'Autopilot', auto: true }); if (!r.failed) this.a.bought++; this.a.told = ''; await this.e.say(`Autopilot: ${r.text} It rose ${pct(rise).slice(1)} while I watched.${w.why ? ` Picked for: ${w.why}.` : ''}\n${token}`, r); }
      catch (e) { if (!(e instanceof Refused)) throw e; console.log(`Autopilot skipped ${token}: ${e.message}`); } // failed a safety check: leave it
      if (this.e.s.pending) return;
    }
    this.e.save();
  }
  cool(token, hours) { delete this.a.watch[token]; this.a.cool[token] = this.e.now() + hours * 36e5; }

  // What it is waiting for, so that silence can be told apart from a fault.
  waiting() {
    const W = Object.values(this.a.watch).filter(w => w.sym).sort((x, y) => (y.now || 0) - (x.now || 0)).slice(0, 5);
    const list = this.fails ? `\nThe trending list failed ${this.fails} times in a row.` : '';
    return list + (W.length ? `\n\nWatching now (buys at +${(this.r.rise * 100).toFixed(1)}% within ${this.r.watchMin * 2} min):\n${W.map(w => `${w.sym} ${w.now >= 0 ? '+' : ''}${((w.now || 0) * 100).toFixed(1)}%`).join('\n')}` : '\n\nNo token on the list is good enough right now.');
  }

  report() {
    const a = this.a, pnl = B(a.pnl), h = this.held();
    return `Autopilot is ${a.on ? 'ON' : 'off'}\nBudget ${eth(a.budget)}, ${eth(this.size())} a trade\nTrending tokens checked ${a.looked}, watching ${Object.keys(a.watch).length}\nBought ${a.bought}, sold ${a.sold} (${a.won} in profit), open ${h.length}\nClosed result ${pnl < 0n ? '-' : '+'}${eth(pnl < 0n ? -pnl : pnl)}${a.on ? this.waiting() : ''}`;
  }
}
module.exports = { Autopilot, RULES, gecko, judge };
