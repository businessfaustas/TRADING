const { JsonRpcProvider, Wallet } = require('ethers'), nets = require('./networks'), { read, write } = require('./store'), { Chain } = require('./chain'), { Engine } = require('./engine'), { Telegram } = require('./telegram'), { Bot } = require('./bot'), { Autopilot, gecko } = require('./auto'), keepRunning = require('./console');
(async () => {
  const cfg = read('config.json', null); if (!cfg) throw Error('Run setup first.'); const net = { ...nets[cfg.network], ...(cfg.netOverride || {}) };
  await new Promise((r, j) => require('net').createServer().on('error', () => j(Error('The bot is already running on this PC.'))).listen(cfg.port ?? 47813, '127.0.0.1', r)); // one copy at a time
  const provider = u => new JsonRpcProvider(u, net.id, { staticNetwork: true, batchMaxCount: 10, cacheTimeout: -1 }), chain = new Chain(net, provider(cfg.rpc)); let signer = null;
  if (cfg.mode == 'live') { const w = read('wallet.json', null), { secret, close } = require('./ask'); if (!w) throw Error('No wallet yet. Run setup.'); for (let i = 0; !signer; i++) { try { signer = await Wallet.fromEncryptedJson(JSON.stringify(w), await secret('Password for the key file')); } catch { if (i >= 4) throw Error('Wrong password.'); console.log('Wrong password.'); } } close(); }
  console.log(`Checking ${net.name}...`); await chain.verify();
  const f = `state-${cfg.mode}-${cfg.network}.json`, state = read(f, {}), tg = new Telegram(cfg.token, process.env.TG_BASE); let bot;
  const eng = new Engine({ chain, cfg, state, signer, sender: net.send ? provider(net.send) : null, save: () => write(f, state), say: (t, r) => bot.say(t, r) });
  eng.auto = new Autopilot(eng, gecko(net));
  bot = new Bot({ tg, eng, owner: cfg.owner, setOwner: id => { cfg.owner = id; write('config.json', cfg); } }); const me = await tg.call('getMe');
  await tg.call('setMyCommands', { commands: [['start', 'Main menu'], ['auto', 'Autopilot'], ['positions', 'What you hold'], ['orders', 'Waiting orders'], ['launch', 'Buy a new token when it opens'], ['copy', 'Copy a wallet'], ['wallet', 'Balance and limits'], ['history', 'Recent trades'], ['settings', 'Slippage'], ['stop', 'Stop buying'], ['resume', 'Allow buying'], ['help', 'Help']].map(([command, description]) => ({ command, description })) }).catch(() => {});
  keepRunning();
  console.log(`\n@${me.username} is running. ${bot.tag}\nKeep this window open. Stop losses only work while it is running.`); if (bot.pair) console.log(`\nIn Telegram, open https://t.me/${me.username} and send this:\n\n   /start ${bot.pair}\n`); else await bot.say(`I am running. ${bot.tag}`);
  (async () => { for (; ;) { await eng.tick(); await new Promise(r => setTimeout(r, cfg.every || 4000)); } })(); await bot.listen();
})().catch(e => { console.error('\n' + e.message); process.exit(1); });
