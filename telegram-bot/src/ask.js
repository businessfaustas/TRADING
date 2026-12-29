// Questions in the console. secret() does not show what is typed.
const { execFileSync } = require('child_process');
const rl = require('readline').createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY, historySize: 0 }); const got = [], wait = []; let hide = false;
rl.on('line', l => wait.length ? wait.shift()(l) : got.push(l)); rl.on('SIGINT', () => process.exit(0)); const out = rl._writeToOutput?.bind(rl); if (out) rl._writeToOutput = s => { if (!hide) out(s); };
const line = q => { rl.setPrompt(q); rl.prompt(); return got.length ? Promise.resolve(got.shift()) : new Promise(r => wait.push(r)); };
// Finds a Telegram bot token inside whatever was pasted: extra words, stray characters or the token twice.
const findToken = s => (String(s).match(/\d{6,12}:[\w-]{35}/) || [])[0] || '';
// Pasting is unreliable in some Windows consoles, so setup can read what was copied instead.
const clipboard = () => { if (process.platform != 'win32') return ''; try { return execFileSync('powershell.exe', ['-NoProfile', '-Command', 'Get-Clipboard -Raw'], { encoding: 'utf8', timeout: 15000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; } };
module.exports = { findToken, clipboard, ask: async (q, d = '') => (await line(d ? `${q} [${d}]: ` : `${q}: `)).trim() || d, secret: async q => { process.stdout.write(q + ':\n'); hide = true; const v = await line(''); hide = false; process.stdout.write('\n'); return v.replace(/[\x00-\x1f\x7f]/g, ''); }, close: () => rl.close() };
