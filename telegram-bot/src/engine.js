// Decides and carries out trades, in practice or for real. All limits live here, so every kind of order obeys them.
const { parseEther, formatEther, formatUnits, keccak256, getAddress } = require('ethers');
const { T, same } = require('./chain');
const DAY = 864e5, B = BigInt, sleep = ms => new Promise(r => setTimeout(r, ms));
class Refused extends Error {} // a plain-language reason that is safe to show
const cut = (n, frac) => n * B(Math.round((1 - frac) * 1e6)) / 1000000n;

class Engine {
  // cfg.live needs a signer. save() stores state. say(text) reaches the owner.
  constructor({ chain, cfg, state, save, say, signer, sender, now = Date.now, wait = 90000, poll = 1500 }) {
    Object.assign(this, { chain, cfg, save, say, signer, now, wait, poll }); this.sender = sender || chain.p;
    this.s = state; const d = { cash: String(parseEther(cfg.paperStart || '1')), pos: {}, orders: [], leaders: [], spends: [], trades: [], pending: null, stopped: false, slip: .02, seq: 1 }; for (const k in d) this.s[k] ??= d[k];
    this.lim = { maxLoss: cfg.maxLoss, maxImpact: cfg.maxImpact, minLiq: parseEther(cfg.minLiq) }; this.maxTrade = parseEther(cfg.maxTrade); this.daily = parseEther(cfg.dailyLimit); this.chainOf = Promise.resolve(); this.down = 0;
  }
  get live() { return this.cfg.mode == 'live'; }
  get me() { return this.signer?.address; }
  lock(f) { const r = this.chainOf.then(f); this.chainOf = r.catch(() => {}); return r; }
  spent() { this.s.spends = this.s.spends.filter(x => this.now() - x.t < DAY); return this.s.spends.reduce((a, x) => a + B(x.wei), 0n); }
  left() { const l = this.daily - this.spent(); return l > 0n ? l : 0n; }
  async cash() { return this.live ? this.chain.p.getBalance(this.me) : B(this.s.cash); }
  check(token, wei) { return this.chain.check(token, wei, this.lim); }
  min(c) { return cut(c.expect, this.s.slip); }

  buy(token, wei, o = {}) { return this.lock(async () => {
    token = getAddress(token); this.ready();
    if (this.s.stopped) throw new Refused('Buying is stopped. Send /resume to allow it again.');
    if (wei <= 0n) throw new Refused('The amount must be more than zero.');
    if (wei > this.maxTrade) throw new Refused(`That is over your limit of ${formatEther(this.maxTrade)} per trade.`);
    if (wei > this.left()) throw new Refused(`That would pass your 24-hour limit of ${formatEther(this.daily)}. ${formatEther(this.left())} is left.`);
    const reserve = this.live ? parseEther(this.cfg.gasReserve) : 0n; if (await this.cash() < wei + reserve) throw new Refused(`Not enough balance.${this.live ? ` Keep ${this.cfg.gasReserve} aside for network fees.` : ''}`);
    const c = await this.check(token, wei); if (c.problems.length) { const e = new Refused(c.problems.join(' ')); e.blocked = true; throw e; }
    let min = this.min(c); if (o.min) { if (c.expect < o.min) throw new Refused('The price moved while you were deciding. Nothing was bought. Check the new price.'); if (o.min > min) min = o.min; }
    const m = { kind: 'buy', token, sym: c.t.sym, dec: c.t.dec, wei: String(wei), sellTax: c.sellTax, why: o.why || 'You', leader: o.leader, order: o.order, auto: o.auto };
    this.s.spends.push({ t: this.now(), wei: String(wei) });
    if (!this.live) { this.s.cash = String(B(this.s.cash) - wei); this.take(m.order); const r = this.bought(m, c.expect, 0n); this.save(); return r; }
    try { return await this.send(this.chain.buyTx(token, c.route, wei, min, this.me, this.till()), m); } catch (e) { if (!this.s.pending) { this.s.spends.pop(); this.save(); } throw e; }
  }); }

  sell(token, pct, o = {}) { return this.lock(async () => {
    try { return await this.sellNow(token, pct, o); } catch (e) { if (this.live && e instanceof Refused && await this.blocks(getAddress(token))) throw new Refused(this.lockedOut(getAddress(token))); throw e; }
  }); }

  // Some tokens stop a buyer from moving them after the purchase. Moving one unit shows it: a refusal means nothing can sell it.
  async blocks(token) {
    if (!this.s.pos[token]) return false;
    try { await this.chain.p.call({ from: this.me, to: token, data: '0xa9059cbb' + 'dead'.padStart(64, '0') + '1'.padStart(64, '0') }); return false; } catch (e) { return e.code == 'CALL_EXCEPTION'; }
  }
  // Writes the holding off, stops retrying it, and stops the autopilot so it cannot walk into another.
  lockedOut(token) {
    const p = this.s.pos[token], a = this.s.auto; let stopped = '';
    if (!p.blocked) { p.blocked = true; this.s.orders = this.s.orders.filter(x => x.token != token); if (p.auto && a) { a.pnl = String(B(a.pnl) - B(p.cost)); if (a.on) { a.on = false; a.watch = {}; stopped = ' I have switched autopilot off.'; } } this.save(); }
    return `${p.sym} is blocking your wallet from moving it. Nothing can sell it, so treat the money in it as lost. Do not pay anyone who offers to unlock it.${stopped}`;
  }

  async sellNow(token, pct, o) {
    token = getAddress(token); this.ready(); const p = this.s.pos[token]; if (!p) throw new Refused('You do not hold that token.');
    let qty = pct >= 1 ? B(p.qty) : B(p.qty) * B(Math.round(pct * 1e6)) / 1000000n;
    if (this.live) { const have = await this.chain.balance(token, this.me); if (have < qty) qty = have; } if (qty <= 0n) throw new Refused('There is nothing left to sell.');
    const v = await this.value(token, qty, true); if (!v) throw new Refused('No pool will take this token right now, so it cannot be sold.');
    const m = { kind: 'sell', token, sym: p.sym, dec: p.dec, qty: String(qty), all: pct >= 1, why: o.why || 'You', order: o.order };
    if (!this.live) { this.take(m.order); this.s.cash = String(B(this.s.cash) + v.net); const r = this.sold(m, qty, v.net, 0n); this.save(); return r; }
    const to = this.chain.router(v.route), ok = await this.chain.allowance(token, this.me, to);
    if (ok < qty) { if (ok > 0n) await this.sendDone(this.chain.approveTx(token, to, 0n), { kind: 'approve', token, sym: p.sym }); await this.sendDone(this.chain.approveTx(token, to, qty), { kind: 'approve', token, sym: p.sym }); m.fresh = true; } // only ever this amount
    return this.send(this.chain.sellTx(token, v.route, qty, cut(v.net, this.s.slip), this.me, this.till()), m);
  }

  withdraw(wei) { return this.lock(async () => {
    this.ready(); if (!this.live) throw new Refused('There is nothing to withdraw in practice mode.'); const to = this.cfg.withdrawTo; if (!to) throw new Refused('No withdrawal address is set. Add one on your PC with setup.');
    const have = await this.cash(), res = parseEther(this.cfg.gasReserve); if (wei == null) wei = have - res; if (wei <= 0n || wei + res > have) throw new Refused('Not enough balance after network fees.');
    return this.send({ to, value: wei, data: '0x' }, { kind: 'withdraw', wei: String(wei), to });
  }); }

  // What a holding would fetch after pool fees, price impact and the token's own tax.
  async value(token, qty, fresh) {
    const q = await this.chain.quote(token, false, qty); if (!q) return null; const p = this.s.pos[token]; let tax = p?.tax || 0;
    if (fresh) { const r = await this.chain.probe(token, q.route, 10n ** 14n); if (r.stage == 2) { tax = r.sellTax; if (p) p.tax = tax; } } return { ...q, net: cut(q.out, tax) };
  }

  till() { return Math.floor(this.now() / 1000) + 300; }
  ready() { if (this.s.pending) throw new Refused('An earlier transaction is still being confirmed. Try again in a moment.'); }
  take(order) { if (order) this.s.orders = this.s.orders.filter(x => x.id != order.id); }

  async send(tx, m) {
    const p = this.chain.p; let gas; for (let i = 0; gas == null; i++) try { gas = await p.estimateGas({ ...tx, from: this.me }); } catch (e) { if (e.code == 'CALL_EXCEPTION' && m.fresh && i < 3) { await sleep(this.poll); continue; } if (e.code == 'CALL_EXCEPTION') throw new Refused('The exchange refused this trade in a test run, so nothing was sent. The price may have moved.'); if (e.code == 'INSUFFICIENT_FUNDS') throw new Refused('Not enough balance for the network fee.'); throw e; }
    const [block, count] = await Promise.all([p.getBlock('latest'), p.getTransactionCount(this.me, 'latest')]), nonce = Math.max(count, this.s.next || 0), base = block.baseFeePerGas || 0n; let tip = 10n ** 6n; try { tip = B(await p.send('eth_maxPriorityFeePerGas', [])); } catch { }
    gas = gas * 3n / 2n + 60000n; const fee = gas * (base + tip); if (fee > parseEther(this.cfg.maxGas)) throw new Refused(`The network fee is about ${formatEther(fee).slice(0, 8)}, over your limit of ${this.cfg.maxGas}. Nothing was sent.`);
    // A pool writes extra price records when time has passed since the estimate, hence the wide gas margin. Unused gas is not charged.
    const raw = await this.signer.signTransaction({ ...tx, type: 2, chainId: this.chain.net.id, nonce, gasLimit: gas, maxPriorityFeePerGas: tip, maxFeePerGas: base * 2n + tip }), hash = keccak256(raw);
    this.take(m.order); this.s.pending = { hash, raw, nonce, m, t: this.now(), gone: 0 }; this.save(); // recorded before it is sent, so a crash cannot lose track of it
    try { await this.sender.send('eth_sendRawTransaction', [raw]); } catch (e) { if (/insufficient funds/i.test(e.message)) { this.s.pending = null; this.putBack(m); this.save(); throw new Refused('Not enough balance for the network fee.'); } }
    for (let t = 0; t < this.wait; t += this.poll) { const r = await this.settle().catch(() => null); if (r) return r; await sleep(this.poll); }
    return { kind: 'waiting', hash, text: 'Sent, but not confirmed yet. I will message you when it is.' };
  }
  async sendDone(tx, m) { const r = await this.send(tx, m); if (r.kind == 'waiting') throw new Refused('The permission step is still being confirmed. Try the sale again in a moment.'); if (r.failed) throw new Refused('The token refused permission to sell.'); }

  // Finishes the recorded transaction if the chain has decided it. Also used after a restart.
  async settle() {
    const x = this.s.pending; if (!x) return null; const p = this.chain.p, rc = await p.getTransactionReceipt(x.hash);
    if (!rc) { if (await p.getTransactionCount(this.me, 'latest') > x.nonce) { if (++x.gone < 4) return null; this.s.pending = null; this.putBack(x.m); this.undo(x.m); this.save(); return { failed: true, hash: x.hash, text: 'That transaction was replaced by another one from the same wallet. Nothing was traded.' }; }
      if (this.now() - x.t > 20000) await this.sender.send('eth_sendRawTransaction', [x.raw]).catch(() => {}); return null; }
    const gas = rc.gasUsed * rc.gasPrice, m = x.m; this.s.next = x.nonce + 1; // public connections can lag behind, so remember our own count
    if (!rc.status) { this.s.pending = null; this.undo(m); this.putBack(m); this.save(); return { failed: true, hash: x.hash, text: `The ${m.kind} was rejected on the chain, usually because the price moved past your slippage. You paid ${formatEther(gas).slice(0, 10)} in network fees.` }; }
    let r; if (m.kind == 'buy') { const got = this.chain.moved(rc, m.token, this.me), bal = await this.chain.balance(m.token, this.me), had = B(this.s.pos[m.token]?.qty || 0); r = this.bought(m, had + got > bal ? (bal > had ? bal - had : 0n) : got, gas); }
    else if (m.kind == 'sell') r = this.sold(m, B(m.qty), this.chain.unwrapped(rc, [this.chain.net.v2, this.chain.net.v3]), gas);
    else r = { kind: m.kind, text: m.kind == 'withdraw' ? `Withdrawal of ${formatEther(m.wei)} sent.` : 'Done.' };
    this.s.pending = null; this.save(); return { ...r, hash: x.hash };
  }
  undo(m) { if (m.kind == 'buy') { const i = this.s.spends.findLastIndex(x => x.wei == m.wei); if (i >= 0) this.s.spends.splice(i, 1); } }
  putBack(m) { if (m.order && !this.s.orders.some(x => x.id == m.order.id)) { const fails = (m.order.fails || 0) + 1; this.s.orders.push({ ...m.order, fails, paused: fails >= 3 }); } }

  bought(m, got, gas) {
    const p = this.s.pos[m.token] ??= { sym: m.sym, dec: m.dec, qty: '0', cost: '0', t: this.now(), leader: m.leader }; p.qty = String(B(p.qty) + got); p.cost = String(B(p.cost) + B(m.wei) + gas); p.tax = m.sellTax; if (m.auto) p.auto = true; else delete p.auto; // buying more by hand takes it over
    this.log({ side: 'buy', sym: m.sym, token: m.token, qty: String(got), wei: m.wei, gas: String(gas), why: m.why });
    return { kind: 'buy', token: m.token, text: `Bought ${amt(got, m.dec)} ${m.sym} for ${eth(m.wei)}.` };
  }
  sold(m, qty, wei, gas) {
    const p = this.s.pos[m.token], all = B(p?.qty || qty), part = all > 0n ? B(p?.cost || 0) * qty / all : 0n, pnl = wei - gas - part;
    if (p?.auto && this.s.auto) { this.s.auto.pnl = String(B(this.s.auto.pnl) + pnl); if (m.all || all <= qty) { this.s.auto.sold++; if (pnl > 0n) this.s.auto.won++; } }
    if (p) { p.qty = String(all - qty); p.cost = String(B(p.cost) - part); if (m.all || all <= qty) { delete this.s.pos[m.token]; this.s.orders = this.s.orders.filter(o => o.token != m.token || !SELL.includes(o.kind)); } }
    this.log({ side: 'sell', sym: m.sym, token: m.token, qty: String(qty), wei: String(wei), gas: String(gas), pnl: String(pnl), why: m.why });
    return { kind: 'sell', token: m.token, pnl, text: `Sold ${amt(qty, m.dec)} ${m.sym} for ${eth(wei)}. ${pnl < 0n ? 'Loss' : 'Profit'} ${eth(pnl < 0n ? -pnl : pnl)}${part > 0n ? ` (${pct(Number(pnl) / Number(part))})` : ''}.` };
  }
  log(x) { this.s.trades.push({ t: this.now(), ...x }); if (this.s.trades.length > 5000) this.s.trades.shift(); }

  addOrder(o) { if (this.s.orders.length >= 40) throw new Refused('You have 40 orders, which is the most allowed.'); const x = { id: this.s.seq++, t: this.now(), fails: 0, ...o }; this.s.orders.push(x); this.save(); return x; }

  /* Called every few seconds. */
  async tick() {
    if (this.busy) return; this.busy = true;
    try {
      if (this.s.pending) { const r = await this.lock(() => this.settle()); if (r) await this.say(r.text, r); if (this.s.pending) return; }
      const by = o => SELL.includes(o.kind) ? 0 : 1; for (const o of this.s.orders.slice().sort((a, b) => by(a) - by(b))) { if (o.paused || !this.s.orders.includes(o)) continue; await this.order(o); if (this.s.pending) return; }
      try { await this.copy(); this.copyDown = 0; } catch (e) { console.log('Copy trading:', e.shortMessage || e.message); if ((this.copyDown = (this.copyDown || 0) + 1) == 8) await this.say('I cannot read the wallets you copy right now. I keep trying. Stop losses still work.'); }
      if (this.auto) { if (this.s.pending) return; await this.auto.tick(); } if (this.down > 4) await this.say('Connection is back. Orders are being watched again.'); this.down = 0;
    } catch (e) { console.log('Connection:', e.shortMessage || e.message); if (++this.down == 5) await this.say('I cannot reach the blockchain. Stop losses and other orders are NOT being watched until this is fixed. I keep trying.'); this.err = e.message; } finally { this.busy = false; }
  }

  async order(o) {
    let hit = false;
    if (SELL.includes(o.kind)) {
      const p = this.s.pos[o.token]; if (!p) { this.take(o); return this.save(); }
      const v = await this.value(o.token, B(p.qty)); if (!v) { if (!o.dry) { o.dry = true; this.save(); await this.say(`No pool will buy ${p.sym} right now. Its money may have been pulled out.`); } return; } o.dry = false;
      const now = Number(v.net) / Number(B(p.cost) || 1n); if (o.kind == 'tp') hit = now >= 1 + o.x; if (o.kind == 'sl') hit = now <= 1 - o.x; if (o.kind == 'trail') { if (!(o.hi >= now)) { o.hi = now; this.save(); } hit = now <= o.hi * (1 - o.x); }
      if (!hit) { o.seen = 0; return; } if ((o.seen = (o.seen || 0) + 1) < 2) return; // two readings in a row, so one odd price does not sell you out
    } else {
      if (this.s.stopped) return; if (this.now() > o.till) { this.take(o); this.save(); return this.say(`An order to buy ${o.sym || o.token} expired without buying.`); }
      const q = await this.chain.quote(o.token, true, B(o.wei)); hit = q && (o.kind == 'launch' || q.out >= B(o.want)); if (!hit) return;
    }
    try { const r = SELL.includes(o.kind) ? await this.sell(o.token, o.pct, { why: NAME[o.kind], order: o }) : await this.buy(o.token, B(o.wei), { why: NAME[o.kind], order: o }); await this.say(`${NAME[o.kind]}: ${r.text}`, r); }
    catch (e) {
      if (!(e instanceof Refused)) throw e; if (this.s.pending) return;
      if (o.kind == 'launch' && e.blocked) { if (o.told != e.message) { o.told = e.message; this.save(); await this.say(`Launch buy is waiting. ${e.message}`); } return; } // trading often opens a little after the pool
      o.fails++; if (o.fails >= 3) o.paused = true; this.save(); await this.say(`${NAME[o.kind]} for ${o.sym || o.token} did not go through. ${e.message}${o.paused ? ' It failed three times, so I stopped trying. Look at this one yourself.' : ' I will try again.'}`);
    }
  }

  async copy() {
    const L = this.s.leaders; if (!L.length) { this.at = null; this.n = {}; return; } const p = this.chain.p, head = await p.getBlockNumber(); this.at ??= head; this.n ??= {};
    for (const l of L) this.n[l.addr] ??= await p.getTransactionCount(l.addr, this.at); if (head <= this.at) return;
    let from = this.at + 1; if (head - from > 300) { from = head; await this.say('I was offline for a while, so I skipped older trades from the wallets you copy. Check your copied positions.'); } const to = Math.min(head, from + 29);
    // A wallet's transaction count only moves when it sends something, so blocks are read only then.
    const count = await Promise.all(L.map(x => p.getTransactionCount(x.addr, to))), active = L.filter((x, i) => count[i] > this.n[x.addr]).map(x => x.addr.toLowerCase()), hashes = [];
    if (active.length) for (let n = from; n <= to; n++) { const block = await p.send('eth_getBlockByNumber', ['0x' + n.toString(16), true]); if (!block) throw Error('Block not ready.'); for (const t of block.transactions) if (active.includes(t.from.toLowerCase())) hashes.push(t.hash); }
    // Read everything first: if the connection drops here, the same blocks are read again.
    const txs = await Promise.all(hashes.map(h => Promise.all([p.getTransaction(h), p.getTransactionReceipt(h)]))); this.at = to; L.forEach((x, i) => this.n[x.addr] = count[i]);
    for (const [tx, rc] of txs) {
      const l = tx && rc?.status && L.find(x => same(x.addr, tx.from)); if (!l) continue; // only what the wallet itself sent, so faked transfers are ignored
      const w = this.chain.net.weth, paid = tx.value + (d => d < 0n ? -d : 0n)(this.chain.moved(rc, w, l.addr));
      for (const t of new Set(rc.logs.filter(x => x.topics[0] == T.transfer && x.topics.length == 3).map(x => getAddress(x.address)))) {
        if (same(t, w) || this.chain.net.usdc && same(t, this.chain.net.usdc)) continue; const d = this.chain.moved(rc, t, l.addr), held = this.s.pos[t];
        try {
          if (d > 0n && paid > 0n && !held && !this.s.stopped) { const cap = parseEther(l.max), r = await this.buy(t, paid < cap ? paid : cap, { why: `Copying ${l.name}`, leader: l.addr }); await this.say(`Copying ${l.name}: ${r.text}`, r); }
          else if (d < 0n && held?.leader && same(held.leader, l.addr)) { if (!rc.logs.some(x => SWAPS.includes(x.topics[0]))) continue; const left = await this.chain.balance(t, l.addr), f = Number(-d) / Number(left - d), r = await this.sell(t, f > .98 ? 1 : f, { why: `Copying ${l.name}` }); await this.say(`Copying ${l.name}: ${r.text}`, r); }
        } catch (e) { await this.say(`${l.name} ${d > 0n ? 'bought' : 'sold'} a token and I did not copy it. ${e instanceof Refused ? e.message : 'The connection failed.'}${d < 0n ? ' You still hold it.' : ''}`, { token: t }); }
      }
    }
  }
}
const SELL = ['tp', 'sl', 'trail'], NAME = { tp: 'Take profit', sl: 'Stop loss', trail: 'Trailing stop', dip: 'Dip buy', launch: 'Launch buy' };
const SWAPS = [require('ethers').id('Swap(address,uint256,uint256,uint256,uint256,address)'), require('ethers').id('Swap(address,address,int256,int256,uint160,uint128,int24)'), require('ethers').id('Swap(bytes32,address,int128,int128,uint160,uint128,int24,uint24)')];
const short = x => { const n = +x, a = Math.abs(n); return a == 0 ? '0' : a >= 1e6 ? n.toLocaleString('en-US', { maximumFractionDigits: 0 }) : a >= 1 ? n.toLocaleString('en-US', { maximumFractionDigits: 4 }) : a < 1e-6 ? n.toExponential(2) : n.toFixed(Math.min(12, 3 - Math.floor(Math.log10(a)))).replace(/0+$/, ''); };
const eth = w => short(formatEther(w)) + ' ETH', amt = (n, d) => short(formatUnits(n, d)), pct = x => (x > 0 ? '+' : '') + (x * 100).toFixed(1) + '%';
module.exports = { Engine, Refused, SELL, NAME, eth, amt, pct, short };
