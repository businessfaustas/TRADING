const { Wallet, isAddress, getAddress, parseEther } = require('ethers'), nets = require('./networks'), { read, write, DIR } = require('./store'), { Telegram } = require('./telegram'), { ask, secret, close, findToken, clipboard } = require('./ask');
const until = async (f, ok, msg) => { for (; ;) { const v = await f(); if (await ok(v)) return v; console.log(msg); } }, yes = s => /^y(es)?$/i.test(s), good = s => { try { return parseEther(s) > 0n; } catch { return false; } };
(async () => {
  const old = read('config.json', {}); console.log('\nTidemark bot setup. Press Enter to keep the value in [brackets].\n');
  const mode = await until(() => ask('Mode: "practice" uses real prices and pretend money, "live" trades for real', old.mode || 'practice'), v => ['practice', 'live'].includes(v), 'Type practice or live.');
  const network = await until(() => ask('Network: base, ethereum or base-sepolia (free test network)', old.network || 'base'), v => nets[v], 'Type one of those three.'), n = nets[network];
  console.log(`\nNow the bot token. In Telegram, open @BotFather and copy the token.\n${process.platform == 'win32' ? 'Then come back here and just press Enter. I will read it from your clipboard, so there is no need to paste.' : 'Paste it here and press Enter. It will not be shown.'}`);
  const token = await until(async () => {
    const v = (await secret(`Bot token${old.token ? ' (type keep to use the saved one)' : ''}`)).trim(); if (/^keep$/i.test(v) && old.token) return old.token; if (v) { console.log(`Received ${v.length} characters.`); return findToken(v) || v; }
    const c = findToken(clipboard()); if (c) { console.log(`Read a token from your clipboard, starting with ${c.split(':')[0]}.`); return c; } return old.token || '';
  }, async v => {
    if (!v) { console.log('No token found. In @BotFather send /mybots, choose your bot, press API Token, and copy the code with the colon in it.'); return false; }
    try { const me = await new Telegram(v, process.env.TG_BASE).call('getMe', {}, 1); console.log(`Found @${me.username}.\n`); return true; } catch (e) { console.log(e.code == 401 ? 'Telegram says this token is not valid. If you revoked it, copy the new one.' : e.code == 404 ? 'That is not a complete token.' : e.message); return false; }
  }, 'Copy it again, then press Enter here.');
  const maxTrade = await until(() => ask('Most to spend on one trade, in ETH', old.maxTrade || '0.01'), good, 'Type an amount such as 0.01.'), dailyLimit = await until(() => ask('Most to spend in 24 hours, in ETH', old.dailyLimit || '0.05'), good, 'Type an amount such as 0.05.');
  const rpc = await ask('Blockchain connection address', old.network == network && old.rpc || n.rpc);
  let withdrawTo = old.withdrawTo || '', autoLive = !!old.autoLive;
  if (mode == 'live') {
    if (!n.test) { console.log('\nLIVE MODE uses real money. Most small tokens lose nearly all their value, and nobody can reverse a trade.'); if (!yes(await ask('Type yes to continue', 'no'))) { console.log('Nothing was changed.'); return close(); } }
    withdrawTo = await until(() => ask('Withdrawal address: your own main wallet. Telegram cannot change it', withdrawTo), isAddress, 'That is not a wallet address.'); withdrawTo = getAddress(withdrawTo);
    autoLive = yes(await ask('Allow autopilot to trade real money on its own, without asking? (yes/no)', autoLive ? 'yes' : 'no'));
    let w = null; if (read('wallet.json', null)) { if (yes(await ask('A bot wallet already exists. Show its private key for a backup?', 'no'))) { try { w = await Wallet.fromEncryptedJson(JSON.stringify(read('wallet.json')), await secret('Password')); console.log(`\n${w.privateKey}\n`); } catch { console.log('Wrong password.'); } } }
    else {
      const k = (await secret('Press Enter to create a new wallet (best), or paste the private key of one used only for this bot')).trim(); w = k ? new Wallet(k) : Wallet.createRandom();
      const pw = await until(() => secret('Choose a password for the key file, 10 characters or more'), v => v.length >= 10, 'Too short.'); await until(() => secret('Type it again'), v => v == pw, 'The two do not match. Try again.');
      if (!k) { console.log(`\nYour private key, shown so you can write it down:\n\n${w.privateKey}\n\nWhoever has it has the money. Never send it to anyone or type it into Telegram.`); await until(() => ask('Type saved when you have written it down'), v => v == 'saved', 'Write it down first.'); }
      write('wallet.json', JSON.parse(await w.encrypt(pw))); console.log(`Bot wallet: ${w.address}`);
    }
  }
  write('config.json', { amounts: ['0.005', '0.01', '0.05'], paperStart: '1', maxLoss: .15, maxImpact: .1, maxSlip: .1, minLiq: n.minLiq, gasReserve: n.gasReserve, maxGas: n.maxGas, ...(old.network == network ? old : {}), mode, network, token, maxTrade, dailyLimit, rpc, withdrawTo, autoLive, owner: old.token == token ? old.owner : undefined });
  console.log(`\nSaved in ${DIR}. Now run start.bat.`); close();
})().catch(e => { console.error(e.message); process.exit(1); });
