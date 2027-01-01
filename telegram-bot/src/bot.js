// Telegram menus. Nothing here can show the private key, change the limits or pick a withdrawal address: those are only set on the PC.
const { parseEther, formatEther, isAddress, getAddress } = require('ethers'), { randomBytes, timingSafeEqual } = require('crypto');
const { Refused, SELL, NAME, eth, amt, pct, short } = require('./engine');
const h = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])), code = s => `<code>${h(s)}</code>`, b = (text, data) => ({ text, callback_data: data });
const num = s => { s = String(s).trim().replace(',', '.'); return /^\d{1,9}(\.\d{1,18})?$/.test(s) ? s : null; };
const HELP = `<b>What I can do</b>
Send a token's contract address to check it and buy.
/positions: what you hold, sell, stop loss, take profit
/orders: waiting orders
/auto AMOUNT: let me find and trade trending tokens with that budget
/launch ADDRESS AMOUNT: buy as soon as a new token's pool opens
/copy: follow another wallet's trades
/wallet: balance and limits
/history: recent trades and result
/settings: slippage
/stop: no new buying (stop losses keep working)
/resume: allow buying again

Limits, your key and the withdrawal address can only be changed on your PC.`;

class Bot {
  constructor({ tg, eng, owner, setOwner, now = Date.now }) { Object.assign(this, { tg, eng, owner, setOwner, now }); this.ok = new Map(); this.ask = null; this.bad = 0; this.pair = owner ? null : randomBytes(5).toString('hex').toUpperCase(); this.off = 0; }
  get tag() { const c = this.eng.cfg; return c.mode == 'live' ? (this.eng.chain.net.test ? '🧪 TEST NETWORK' : '🔴 REAL MONEY') : '📝 PRACTICE, no real money'; }
  send(text, rows) { return this.owner ? this.tg.call('sendMessage', { chat_id: this.owner, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, ...(rows ? { reply_markup: { inline_keyboard: rows } } : {}) }) : null; }
  async say(text, r = {}) { try { await this.send(h(text) + this.link(r.hash), r.kind == 'buy' && this.eng.s.pos[r.token] ? [[b('Set stop loss', 'o:sl:' + r.token), b('Take profit', 'o:tp:' + r.token)], [b('View position', 'p:' + r.token)]] : null); } catch (e) { console.error('Message not delivered:', e.message); } }
  link(x) { return x ? `\n<a href="${this.eng.chain.net.scan}/tx/${x}">See it on the explorer</a>` : ''; }

  async update(u) {
    const m = u.message, q = u.callback_query, from = (m || q)?.from, chat = m?.chat || q?.message?.chat; if (!from || chat?.type != 'private') return;
    if (!this.owner) return this.claim(from.id, m?.text || ''); if (from.id != this.owner) return; // strangers get silence
    try { if (q) { await this.tg.call('answerCallbackQuery', { callback_query_id: q.id }).catch(() => {}); await this.press(q.data || ''); } else if (m.text) await this.text(m.text.trim()); }
    catch (e) { if (!(e instanceof Refused)) console.error(e.message); await this.send(e instanceof Refused ? h(e.message) : 'That did not work, probably a connection problem. Check /positions before trying again.').catch(() => {}); }
  }
  async claim(id, t) {
    const c = Buffer.from((t.match(/^\/start (\w{10})$/) || [])[1]?.toUpperCase() || ''), w = Buffer.from(this.pair || ''); if (!w.length || c.length != w.length) return;
    if (!timingSafeEqual(c, w)) { if (++this.bad >= 5) { this.pair = null; console.log('Too many wrong codes. Restart the bot to get a new one.'); } return; }
    this.owner = id; this.pair = null; this.setOwner(id); console.log('Linked to your Telegram account.'); await this.send(`Linked. Only you can use this bot.\n${this.tag}\n\n${HELP}`);
  }

  async text(t) {
    const [c, ...a] = t.split(/\s+/), cmd = c.toLowerCase().replace(/@\w+$/, '');
    if (cmd[0] == '/') { this.ask = null; const f = { '/start': () => this.home(), '/help': () => this.send(HELP), '/menu': () => this.home(), '/wallet': () => this.wallet(), '/positions': () => this.positions(), '/orders': () => this.orders(), '/copy': () => this.leaders(), '/history': () => this.history(), '/settings': () => this.settings(), '/launch': () => this.launch(a), '/auto': () => this.auto(a[0]), '/stop': () => this.stop(true), '/resume': () => this.stop(false) }[cmd]; return f ? f() : this.send(HELP); }
    if (isAddress(t)) { if (this.ask?.addr) { const f = this.ask.f; this.ask = null; return f(getAddress(t)); } this.ask = null; return this.token(getAddress(t)); }
    if (this.ask) { const f = this.ask.f; this.ask = null; return f(t); } return this.send(HELP);
  }
  q(text, f, addr) { this.ask = { f, addr }; return this.send(text); }
  confirm(text, yes, f) { const k = randomBytes(8).toString('hex'); for (const [i, x] of this.ok) if (x.t < this.now()) this.ok.delete(i); this.ok.set(k, { f, t: this.now() + 60000 }); return this.send(`${this.tag}\n${text}\n\nThis offer lasts 60 seconds.`, [[b(yes, 'y:' + k), b('Cancel', 'n:' + k)]]); }

  async press(d) {
    const [k, x, y] = d.split(':'), e = this.eng; this.ask = null;
    if (k == 'y') { const o = this.ok.get(x); this.ok.delete(x); if (!o || o.t < this.now()) return this.send('That offer has expired. Nothing was done.'); await this.send('Working on it…'); const r = await o.f(); return r?.text && this.say(r.text, r); }
    if (k == 'n') { this.ok.delete(x); return this.send('Cancelled. Nothing was done.'); }
    const go = { auto: () => this.auto(), aon: () => this.q('What budget, in ETH? For example 0.05', v => this.auto(v)), aoff: () => this.auto('off'), asell: () => this.auto('sell'), home: () => this.home(), pos: () => this.positions(), ord: () => this.orders(), wal: () => this.wallet(), cp: () => this.leaders(), his: () => this.history(), set: () => this.settings(), stop: () => this.stop(true), go: () => this.stop(false), help: () => this.send(HELP),
      t: () => this.token(x), p: () => this.position(x), b: () => y ? this.buy(x, y) : this.q('How much ETH? For example 0.01', v => this.buy(x, v)),
      s: () => y ? this.sell(x, +y / 100) : this.q('What percent of it? For example 30', v => { v = num(v); if (!(v > 0 && v <= 100)) throw new Refused('Send a number from 1 to 100.'); return this.sell(x, v / 100); }),
      o: () => this.askOrder(x, y), d: () => this.dip(x), x: () => { const o = e.s.orders.find(o => o.id == x); e.take({ id: +x }); e.save(); return this.send(o ? 'Order removed.' : 'That order is already gone.'); }, r: () => { const o = e.s.orders.find(o => o.id == x); if (o) { o.paused = false; o.fails = 0; e.save(); } return this.send(o ? 'Watching that order again.' : 'That order is already gone.'); },
      ca: () => this.addLeader(), cx: () => { e.s.leaders = e.s.leaders.filter(l => l.addr != x); e.save(); return this.send('Stopped copying that wallet. Anything already bought is still yours to sell.'); },
      sl: () => { const v = +x; if (!(v >= .5 && v <= e.cfg.maxSlip * 100)) return; e.s.slip = v / 100; e.save(); return this.settings(); }, w: () => this.withdraw() }[k]; return go?.();
  }

  async home() { const e = this.eng; return this.send(`<b>Tidemark bot</b> on ${h(e.chain.net.name)}\n${this.tag}\n\nBalance ${eth(await e.cash())}\n${Object.keys(e.s.pos).length} positions, ${e.s.orders.length} orders${e.s.stopped ? '\n<b>Buying is stopped.</b>' : ''}\n\nSend a token's contract address to check it.`, [[b('Positions', 'pos'), b('Orders', 'ord')], [b('Wallet', 'wal'), b('Copy trading', 'cp')], [b('History', 'his'), b('Settings', 'set')], [b('Autopilot', 'auto')], [e.s.stopped ? b('Allow buying', 'go') : b('Stop buying', 'stop'), b('Help', 'help')]]); }
  async usd(wei) { const u = this.eng.chain.net.usdc; if (!u) return ''; if (!this.px || this.now() - this.px.t > 60000) { const q = await this.eng.chain.quote(u, true, 10n ** 17n).catch(() => null); if (!q) return ''; this.px = { t: this.now(), v: Number(q.out) / 1e5 }; } return ` ($${(Number(formatEther(wei)) * this.px.v).toLocaleString('en-US', { maximumFractionDigits: 2 })})`; }

  async token(a) {
    const e = this.eng, wei = e.maxTrade < 10n ** 16n ? e.maxTrade : 10n ** 16n, c = await e.check(a, wei); if (!c.t) return this.send(h(c.problems[0]));
    const L = [`<b>${code(c.t.sym)}</b>\n${code(a)}`]; if (c.out) { const per = Number(wei) / 1e18 / (Number(c.expect) / 10 ** c.t.dec || 1); L.push(`Price ${short(per)} ETH\nPool holds ${eth(c.liq)}${await this.usd(c.liq)}\nTax: buy ${pct(c.buyTax).replace('+', '')}, sell ${c.stage == 2 ? pct(c.sellTax).replace('+', '') : 'unknown'}`); }
    if (c.problems.length) return this.send(`${L.join('\n\n')}\n\n⛔ <b>I will not buy this.</b>\n${c.problems.map(h).join('\n')}`, [[b('Check again', 't:' + a)], ...(e.s.pos[a] ? [[b('Your position', 'p:' + a)]] : [])]);
    L.push(`✅ A test buy and sale both worked.${c.notes.length ? '\n⚠️ ' + c.notes.map(h).join('\n') : ''}\nIt cannot tell whether the token will block you after you buy, which new tokens sometimes do. A passing test does not make a token a good buy.`);
    const A = e.cfg.amounts.filter(x => parseEther(x) <= e.maxTrade); return this.send(L.join('\n\n'), [A.map(x => b(x + ' ETH', `b:${a}:${x}`)), [b('Other amount', 'b:' + a), b('Buy if it drops', 'd:' + a)], ...(e.s.pos[a] ? [[b('Your position', 'p:' + a)]] : [])]);
  }
  wei(v) { v = num(v); if (!v || !(+v > 0)) throw new Refused('Send an amount in ETH, such as 0.01.'); return parseEther(v); }
  async buy(a, v) {
    const e = this.eng, wei = this.wei(v); if (wei > e.maxTrade) throw new Refused(`That is over your limit of ${formatEther(e.maxTrade)} per trade.`); const c = await e.check(a, wei); if (c.problems.length) throw new Refused(c.problems.join(' ')); const min = e.min(c);
    return this.confirm(`Buy ${code(c.t.sym)} with <b>${eth(wei)}</b>${await this.usd(wei)}?\nAbout ${amt(c.expect, c.t.dec)}, at least ${amt(min, c.t.dec)}\nPrice impact ${(c.impact * 100).toFixed(1)}%`, 'Buy', () => e.buy(a, wei, { min }));
  }
  async sell(a, f) { const e = this.eng, p = e.s.pos[a]; if (!p) throw new Refused('You do not hold that token.'); const q = BigInt(p.qty) * BigInt(Math.round(f * 1e6)) / 1000000n, v = await e.value(a, q, true); if (!v) throw new Refused('No pool will take this token right now, so it cannot be sold.'); return this.confirm(`Sell ${Math.round(f * 100)}% of ${code(p.sym)}?\nAbout <b>${eth(v.net)}</b>${await this.usd(v.net)}`, 'Sell', () => e.sell(a, f)); }

  async positions() {
    const e = this.eng, P = Object.entries(e.s.pos); if (!P.length) return this.send(this.eng.auto?.a.on ? 'You hold nothing right now. Autopilot is on and finds tokens itself. /auto shows what it is watching.' : 'You hold nothing yet. Send a token address to start.'); let sum = 0n; const L = [], K = [];
    for (const [a, p] of P.slice(0, 30)) { const v = await e.value(a, BigInt(p.qty)), c = BigInt(p.cost); if (v) sum += v.net; L.push(`${code(p.sym)}  ${v ? `${eth(v.net)}  <b>${pct(c ? Number(v.net - c) / Number(c) : 0)}</b>` : '<b>cannot be sold now</b>'}`); K.push([b(p.sym, 'p:' + a)]); }
    return this.send(`${this.tag}\n<b>Positions</b>, worth ${eth(sum)}${await this.usd(sum)}\n\n${L.join('\n')}`, K);
  }
  async position(a) {
    const e = this.eng, p = e.s.pos[a]; if (!p) return this.send('You no longer hold that token.'); const v = await e.value(a, BigInt(p.qty), true), c = BigInt(p.cost), O = e.s.orders.filter(o => o.token == a && SELL.includes(o.kind));
    return this.send(`<b>${code(p.sym)}</b>\n${code(a)}\n\nYou hold ${amt(p.qty, p.dec)}\nPaid ${eth(c)}\n${v ? `Would sell for ${eth(v.net)}${await this.usd(v.net)}\nResult <b>${pct(c ? Number(v.net - c) / Number(c) : 0)}</b>` : '<b>No pool will buy it right now.</b>'}\n\n${O.length ? O.map(o => this.line(o)).join('\n') : 'No stop loss is set.'}`,
      [[25, 50, 100].map(x => b(`Sell ${x}%`, `s:${a}:${x}`)).concat(b('Other', 's:' + a)), [b('Stop loss', 'o:sl:' + a), b('Take profit', 'o:tp:' + a), b('Trailing', 'o:trail:' + a)]]);
  }
  line(o) { const x = Math.round(o.x * 100); return h({ sl: `Stop loss: sell ${o.pct * 100}% if down ${x}%`, tp: `Take profit: sell ${o.pct * 100}% if up ${x}%`, trail: `Trailing stop: sell ${o.pct * 100}% if it drops ${x}% from its best`, dip: `Buy with ${formatEther(o.wei || 0)} ETH if it drops ${x}%`, launch: `Buy with ${formatEther(o.wei || 0)} ETH when its pool opens` }[o.kind]) + (o.paused ? ' (<b>stopped after 3 failures</b>)' : ''); }
  askOrder(kind, a) {
    const e = this.eng; if (!SELL.includes(kind) || !e.s.pos[a]) throw new Refused('You no longer hold that token.');
    const eg = { sl: 'How far down before I sell? For example <b>20</b> sells everything at -20%.', tp: 'How far up before I sell? For example <b>50</b> sells everything at +50%. Send <b>50 40</b> to sell only 40% of it.', trail: 'How far may it fall from its best? For example <b>15</b>.' }[kind];
    return this.q(eg, t => { const [x, y] = t.replace(/[%+-]/g, '').trim().split(/\s+/), v = +num(x || ''), part = y ? +num(y) : 100; if (!(v > 0) || kind != 'tp' && v >= 100 || !(part > 0 && part <= 100)) throw new Refused('Send a percent, such as 20.'); if (!e.s.pos[a]) throw new Refused('You no longer hold that token.'); const o = e.addOrder({ kind, token: a, sym: e.s.pos[a].sym, x: v / 100, pct: part / 100 }); return this.send(`${this.line(o)}.\nMeasured from what you paid, after fees. It only works while this bot is running, and a fast drop can sell lower.`); });
  }
  dip(a) { const e = this.eng; return this.q('Send the drop and the amount. For example <b>10 0.01</b> buys with 0.01 ETH if the price falls 10%.', async t => { const [x, y] = t.replace('%', '').split(/\s+/), v = +num(x || ''), wei = this.wei(y || ''); if (!(v > 0 && v < 95)) throw new Refused('The drop must be between 1 and 95.'); if (wei > e.maxTrade) throw new Refused(`That is over your limit of ${formatEther(e.maxTrade)} per trade.`); const c = await e.check(a, wei); if (c.problems.length) throw new Refused(c.problems.join(' ')); const o = e.addOrder({ kind: 'dip', token: a, sym: c.t.sym, x: v / 100, wei: String(wei), want: String(c.out * 10000n / BigInt(Math.round((1 - v / 100) * 10000))), till: this.now() + 7 * 864e5 }); return this.send(`${this.line(o)}. It expires in 7 days.`); }); }
  async launch([a, v]) { const e = this.eng; if (!isAddress(a || '')) return this.send('Send it like this: /launch ADDRESS 0.01'); a = getAddress(a); const wei = this.wei(v || ''); if (wei > e.maxTrade) throw new Refused(`That is over your limit of ${formatEther(e.maxTrade)} per trade.`); const t = await e.chain.token(a); if (!t) throw new Refused('That address is not a token on this network.');
    return this.confirm(`Buy ${code(t.sym)} with <b>${eth(wei)}</b> as soon as its pool opens and passes the checks?\nNew tokens are the riskiest thing here. Most lose nearly all their value.\nI will not ask again before buying. It expires in 24 hours.`, 'Set launch buy', () => { e.addOrder({ kind: 'launch', token: a, sym: t.sym, wei: String(wei), till: this.now() + 864e5 }); return { text: 'Launch buy is set.' }; }); }
  auto(v) {
    const e = this.eng, A = e.auto, r = A.r;
    if (/^off$/i.test(v || '')) { A.off(); return this.send('Autopilot is off. It will not buy. It still sells what it holds by its rules.'); }
    if (/^sell$/i.test(v || '')) { if (!A.held().length) return this.send('Autopilot holds nothing.'); return this.confirm('Switch autopilot off and sell everything it holds?', 'Sell all', async () => { A.off(); const out = []; for (const [t, p] of A.held()) { try { out.push((await e.sell(t, 1, { why: 'You' })).text); } catch (x) { if (!(x instanceof Refused)) throw x; out.push(`${p.sym}: ${x.message}`); } } return { text: out.join('\n') }; }); }
    if (!v) return this.send(`${this.tag}\n${h(A.report())}\n\nIt ranks trending tokens by buyers against sellers, volume and pool size, then buys the best that pass the safety checks and rose ${r.rise * 100}% or more over ${r.watchMin} minutes. It sells at +${r.tp * 100}%, at -${r.sl * 100}%, on a ${r.trail * 100}% fall from a good high, when money leaves the pool or sellers take over, or after ${r.holdMin} minutes.`, [A.a.on ? [b('Turn off', 'aoff')] : [b('Start', 'aon')], ...(A.held().length ? [[b('Sell all and stop', 'asell')]] : [])]);
    const budget = this.wei(v), size = budget / BigInt(r.maxOpen) < e.maxTrade ? budget / BigInt(r.maxOpen) : e.maxTrade;
    return this.confirm(`Start autopilot with a budget of <b>${eth(budget)}</b>?\n${eth(size)} a trade, up to ${r.maxOpen} at once. It buys and sells without asking, and stops if it loses half the budget.\nYour 24-hour limit of ${formatEther(e.daily)} ETH still applies.\n\n<b>Meme tokens can fall very fast.</b> Selling rules cannot help when a pool is emptied in one go.`, 'Start', () => { A.start(budget); return { text: 'Autopilot is on. It watches prices first, so the first trade can take 10 minutes or several hours. /auto shows what it is doing.' }; });
  }
  orders() { const O = this.eng.s.orders; return O.length ? this.send(`<b>Orders</b>\n\n${O.map(o => `${o.id}. ${code(o.sym)} ${this.line(o)}`).join('\n')}`, O.map(o => [b(`Remove ${o.id}`, 'x:' + o.id), ...(o.paused ? [b(`Retry ${o.id}`, 'r:' + o.id)] : [])])) : this.send('No orders are waiting.'); }

  leaders() { const L = this.eng.s.leaders; return this.send(`<b>Copy trading</b>\n${L.length ? L.map(l => `${h(l.name)}, up to ${l.max} ETH a trade\n${code(l.addr)}`).join('\n') : 'You are not copying anyone.'}\n\nI buy after them, so usually at a worse price. I copy trades made with ETH, once per token, and sell the same share when they sell.`, [[b('Copy a wallet', 'ca')], ...L.map(l => [b('Stop ' + l.name, 'cx:' + l.addr)])]); }
  addLeader() { const e = this.eng; if (e.s.leaders.length >= 5) throw new Refused('You can copy up to 5 wallets.'); return this.q("Send the wallet's address.", a => { if (!isAddress(a)) throw new Refused('That is not a wallet address.'); a = getAddress(a); if (e.s.leaders.some(l => l.addr == a)) throw new Refused('You already copy that wallet.'); return this.q('The most to spend on each copied trade, in ETH? For example 0.005', v => { const wei = this.wei(v); if (wei > e.maxTrade) throw new Refused(`That is over your limit of ${formatEther(e.maxTrade)} per trade.`); return this.confirm(`Copy ${code(a)} with up to <b>${eth(wei)}</b> a trade?\nTrades happen without asking you, up to your 24-hour limit of ${formatEther(e.daily)} ETH.`, 'Start copying', () => { e.s.leaders.push({ addr: a, name: a.slice(0, 6) + '…' + a.slice(-4), max: formatEther(wei) }); e.save(); return { text: 'Copying started. Only new trades from now on count.' }; }); }); }, true); }

  async wallet() { const e = this.eng, c = e.cfg, l = `\n\n<b>Limits, set on your PC</b>\nPer trade ${c.maxTrade} ETH\nPer 24 hours ${c.dailyLimit} ETH, ${eth(e.left())} left`, bal = await e.cash(); return this.send(`${this.tag}\nBalance <b>${eth(bal)}</b>${await this.usd(bal)}${e.live ? `\n\nYour bot wallet on ${h(e.chain.net.name)}:\n${code(e.me)}\nSend only what you can afford to lose.\n\nWithdrawals go to:\n${c.withdrawTo ? code(c.withdrawTo) : 'not set'}` : ''}${l}`, e.live && c.withdrawTo ? [[b('Withdraw', 'w')]] : null); }
  withdraw() { const e = this.eng; return this.q('How much ETH? Send <b>all</b> for everything except network fees.', v => { const wei = /^all$/i.test(v) ? null : this.wei(v); return this.confirm(`Withdraw <b>${wei == null ? 'everything' : eth(wei)}</b> to ${code(e.cfg.withdrawTo)}?`, 'Withdraw', () => e.withdraw(wei)); }); }
  history() { const S = this.eng.s.trades, sells = S.filter(x => x.side == 'sell'), sum = sells.reduce((a, x) => a + BigInt(x.pnl), 0n), w = sells.filter(x => BigInt(x.pnl) > 0n).length; return this.send(S.length ? `${this.tag}\n<b>Closed result ${eth(sum)}</b>\n${sells.length} sales, ${w} in profit\n\n${S.slice(-12).reverse().map(x => `${new Date(x.t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} ${x.side == 'buy' ? 'Bought' : 'Sold'} ${code(x.sym)} ${eth(x.wei)}${x.pnl ? `, ${BigInt(x.pnl) < 0n ? 'loss' : 'profit'} ${eth(x.pnl.replace('-', ''))}` : ''} <i>${h(x.why)}</i>`).join('\n')}` : 'No trades yet.'); }
  settings() { const e = this.eng; return this.send(`<b>Slippage ${(e.s.slip * 100).toFixed(1)}%</b>\nHow much worse than the quoted price you accept. Higher goes through more often and costs more.`, [[1, 2, 3, 5, 10].filter(x => x <= e.cfg.maxSlip * 100).map(x => b(x + '%', 'sl:' + x))]); }
  stop(on) { this.eng.s.stopped = on; this.eng.save(); return this.send(on ? 'Buying is stopped, including copies and waiting buys. Stop losses and take profits still work.' : 'Buying is allowed again.'); }

  async listen() { for (; ;) { try { const U = await this.tg.call('getUpdates', { offset: this.off, timeout: 50, allowed_updates: ['message', 'callback_query'] }, 0); for (const u of U) { this.off = u.update_id + 1; this.update(u).catch(e => console.error(e.message)); } } catch (e) { if (e.code == 401) throw Error('Telegram rejected the bot token. Run setup again.'); if (e.code == 409) throw Error('This bot is already running somewhere else. Close the other one first.'); console.error(e.message); await new Promise(r => setTimeout(r, 4000)); } } }
}
module.exports = { Bot };
