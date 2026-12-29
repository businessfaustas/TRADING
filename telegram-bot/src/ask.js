// Questions in the console. secret() does not show what is typed.
const rl = require('readline').createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY }); const got = [], wait = []; let hide = false;
rl.on('line', l => wait.length ? wait.shift()(l) : got.push(l)); rl.on('SIGINT', () => process.exit(0)); const out = rl._writeToOutput?.bind(rl); if (out) rl._writeToOutput = s => { if (!hide) out(s); };
const line = q => { process.stdout.write(q); return got.length ? Promise.resolve(got.shift()) : new Promise(r => wait.push(r)); };
module.exports = { ask: async (q, d = '') => (await line(d ? `${q} [${d}]: ` : `${q}: `)).trim() || d, secret: async q => { process.stdout.write(q + ': '); hide = true; const v = await line(''); hide = false; process.stdout.write('\n'); return v; }, close: () => rl.close() };
