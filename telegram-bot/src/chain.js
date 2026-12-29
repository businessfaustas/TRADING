// Everything that reads the blockchain or builds a transaction. No keys here.
const { Contract, Interface, AbiCoder, ZeroAddress, concat, getAddress, toUtf8String, id } = require('ethers');
const probe = require('./probe.json');
const ERC20 = new Interface(['function symbol() view returns (string)', 'function decimals() view returns (uint8)', 'function balanceOf(address) view returns (uint256)', 'function allowance(address,address) view returns (uint256)', 'function approve(address,uint256) returns (bool)', 'function owner() view returns (address)']);
const V2 = new Interface(['function getAmountsOut(uint256,address[]) view returns (uint256[])', 'function factory() view returns (address)', 'function WETH() view returns (address)',
  'function swapExactETHForTokensSupportingFeeOnTransferTokens(uint256,address[],address,uint256) payable', 'function swapExactTokensForETHSupportingFeeOnTransferTokens(uint256,uint256,address[],address,uint256)']);
const V2F = new Interface(['function getPair(address,address) view returns (address)']);
const V3 = new Interface(['function exactInputSingle((address tokenIn,address tokenOut,uint24 fee,address recipient,uint256 amountIn,uint256 amountOutMinimum,uint160 sqrtPriceLimitX96)) payable returns (uint256)', 'function unwrapWETH9(uint256,address) payable', 'function multicall(uint256,bytes[]) payable returns (bytes[])', 'function factory() view returns (address)', 'function WETH9() view returns (address)']);
const V3F = new Interface(['function getPool(address,address,uint24) view returns (address)']);
const Q = new Interface(['function quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,uint24 fee,uint160 sqrtPriceLimitX96)) returns (uint256 amountOut,uint160,uint32,uint256)', 'function factory() view returns (address)']);
const T = { transfer: id('Transfer(address,address,uint256)'), withdrawal: id('Withdrawal(address,uint256)') };
const FEES = [100, 500, 3000, 10000], ROUTER_SELF = '0x0000000000000000000000000000000000000002';
const same = (a, b) => a.toLowerCase() == b.toLowerCase();
const reverted = e => e.code == 'CALL_EXCEPTION' || e.code == 'BAD_DATA';
const none = p => p.catch(e => { if (reverted(e)) return null; throw e; }); // a refusal by the contract is an answer; a network fault is not

class Chain {
  constructor(net, provider) { this.net = net; this.p = provider; this.pools = new Map(); this.info = new Map(); }
  c(addr, abi) { return new Contract(addr, abi, this.p); }

  async verify() {
    const n = this.net, id_ = Number(await this.p.send('eth_chainId', []));
    if (id_ != n.id) throw Error(`This connection is for network ${id_}, but ${n.name} is ${n.id}.`);
    const [a, b, d, e, f] = await Promise.all([this.c(n.v2, V2).factory(), this.c(n.v2, V2).WETH(), this.c(n.v3, V3).factory(), this.c(n.v3, V3).WETH9(), this.c(n.q, Q).factory()]);
    if (!same(a, n.v2f) || !same(b, n.weth) || !same(d, n.v3f) || !same(e, n.weth) || !same(f, n.v3f)) throw Error('The exchange contracts are not the ones expected. Stopping.');
  }

  async token(a) {
    a = getAddress(a); if (this.info.has(a)) return this.info.get(a);
    const c = this.c(a, ERC20), dec = await none(c.decimals()); if (dec == null) return null;
    let sym = await none(c.symbol()); if (sym == null) { const r = await none(this.p.call({ to: a, data: ERC20.encodeFunctionData('symbol') })); try { sym = toUtf8String(r).replace(/\0/g, ''); } catch { sym = ''; } }
    const o = { addr: a, dec: Number(dec), sym: String(sym || a.slice(0, 8)).replace(/[^\p{L}\p{N}$_-]/gu, '').slice(0, 16) || a.slice(0, 8) }; this.info.set(a, o); return o;
  }

  async routes(token) {
    const k = getAddress(token), h = this.pools.get(k); if (h && Date.now() - h.t < (h.r.length ? 60000 : 3000)) return h.r;
    const n = this.net, [pair, ...pools] = await Promise.all([this.c(n.v2f, V2F).getPair(k, n.weth), ...FEES.map(f => this.c(n.v3f, V3F).getPool(k, n.weth, f))]);
    const r = [{ fee: 0, pool: pair }, ...FEES.map((fee, i) => ({ fee, pool: pools[i] }))].filter(x => x.pool != ZeroAddress); this.pools.set(k, { t: Date.now(), r }); return r;
  }

  out(route, from, to, amount) {
    const n = this.net;
    return none(route.fee ? this.c(n.q, Q).quoteExactInputSingle.staticCall([from, to, amount, route.fee, 0]).then(r => r[0]) : this.c(n.v2, V2).getAmountsOut(amount, [from, to]).then(r => r[1]));
  }
  // Best price across the pools that exist, or null when there is nowhere to trade.
  async quote(token, buy, amount) {
    if (amount <= 0n) return null;
    const w = this.net.weth, rs = await this.routes(token), o = await Promise.all(rs.map(r => buy ? this.out(r, w, token, amount) : this.out(r, token, w, amount)));
    let best = null; o.forEach((x, i) => { if (x > 0n && (!best || x > best.out)) best = { route: rs[i], out: x }; }); return best;
  }

  // Runs a buy and a sell inside a call that changes nothing on the chain.
  async probe(token, route, wei) {
    const n = this.net, data = concat([probe.bytecode, AbiCoder.defaultAbiCoder().encode(['address', 'address', 'address', 'uint24'], [n.weth, token, route.fee ? n.v3 : n.v2, route.fee])]);
    const r = await none(this.p.call({ from: n.weth, data, value: wei, gasLimit: 8000000n })); if (!r || r == '0x') return { stage: 0, buyTax: 1, sellTax: 1, loss: 1 };
    const [stage, got, back] = AbiCoder.defaultAbiCoder().decode(['uint256', 'uint256', 'uint256'], r), q = await this.out(route, n.weth, token, wei), f = route.fee ? route.fee / 1e6 : .003;
    const ratio = (a, b) => b > 0n ? Number(a * 1000000n / b) / 1e6 : 0, buyTax = Math.max(0, 1 - ratio(got, q || 0n)), kept = ratio(back, wei);
    const tidy = x => x < .002 ? 0 : x;
    return { stage: Number(stage), got, back, buyTax: tidy(buyTax), sellTax: stage == 2n ? tidy(Math.max(0, 1 - kept / ((1 - buyTax) * (1 - f) ** 2 || 1))) : 1, loss: 1 - kept };
  }

  // problems block a purchase, notes are shown.
  async check(token, wei, lim) {
    const t = await this.token(token); if (!t) return { problems: ['That address is not a token on this network.'], notes: [] };
    const best = await this.quote(token, true, wei); if (!best) return { t, problems: ['No Uniswap pool against ETH was found for this token.'], notes: [], noPool: true };
    const tiny = wei / 1000n > 10n ** 12n ? wei / 1000n : 10n ** 12n;
    const [pr, liq, small, owner] = await Promise.all([this.probe(token, best.route, wei), this.balance(this.net.weth, best.route.pool), this.out(best.route, this.net.weth, token, tiny), none(this.c(token, ERC20).owner())]);
    const spot = small ? Number(small) / Number(tiny) : 0, impact = spot ? Math.max(0, 1 - Number(best.out) / Number(wei) / spot) : 0, problems = [], notes = [];
    if (pr.stage == 0) problems.push('A test purchase failed. Trading may not be open.');
    if (pr.stage == 1) problems.push('A test sale failed. You may not be able to sell this token.');
    if (pr.stage == 2 && pr.loss > lim.maxLoss) problems.push(`Buying and selling straight back would lose ${(pr.loss * 100).toFixed(0)}%, mostly token taxes.`);
    if (liq < lim.minLiq) problems.push('There is too little money in the pool to get out safely.');
    if (impact > lim.maxImpact) problems.push(`Your own order would move the price ${(impact * 100).toFixed(0)}%.`);
    if (owner && owner != ZeroAddress) notes.push('The token still has an owner, who may be able to change its rules.');
    return { t, ...best, ...pr, liq, impact, problems, notes, expect: best.out * BigInt(Math.round((1 - pr.buyTax) * 1e6)) / 1000000n };
  }

  balance(token, who) { return this.c(token, ERC20).balanceOf(who); }
  allowance(token, who, to) { return this.c(token, ERC20).allowance(who, to); }
  router(route) { return route.fee ? this.net.v3 : this.net.v2; }
  approveTx(token, to, n) { return { to: token, value: 0n, data: ERC20.encodeFunctionData('approve', [to, n]) }; }
  buyTx(token, route, wei, min, who, till) {
    const n = this.net;
    return { to: this.router(route), value: wei, data: route.fee ? V3.encodeFunctionData('multicall', [till, [V3.encodeFunctionData('exactInputSingle', [[n.weth, token, route.fee, who, wei, min, 0]])]]) : V2.encodeFunctionData('swapExactETHForTokensSupportingFeeOnTransferTokens', [min, [n.weth, token], who, till]) };
  }
  sellTx(token, route, qty, min, who, till) {
    const n = this.net;
    return { to: this.router(route), value: 0n, data: route.fee ? V3.encodeFunctionData('multicall', [till, [V3.encodeFunctionData('exactInputSingle', [[token, n.weth, route.fee, ROUTER_SELF, qty, 0, 0]]), V3.encodeFunctionData('unwrapWETH9', [min, who])]]) : V2.encodeFunctionData('swapExactTokensForETHSupportingFeeOnTransferTokens', [qty, min, [token, n.weth], who, till]) };
  }
  // What a finished transaction did to one wallet.
  moved(receipt, token, who) {
    let d = 0n; for (const l of receipt.logs) if (same(l.address, token) && l.topics[0] == T.transfer && l.topics.length == 3) { const [f, t] = [l.topics[1], l.topics[2]].map(x => '0x' + x.slice(26)); if (same(t, who)) d += BigInt(l.data); if (same(f, who)) d -= BigInt(l.data); } return d;
  }
  unwrapped(receipt, routers) { let d = 0n; for (const l of receipt.logs) if (same(l.address, this.net.weth) && l.topics[0] == T.withdrawal && routers.some(r => same(r, '0x' + l.topics[1].slice(26)))) d += BigInt(l.data); return d; }
}
module.exports = { Chain, T, same };
