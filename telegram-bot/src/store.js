const fs = require('fs'), path = require('path');
const DIR = process.env.BOT_DATA || path.join(__dirname, '..', 'data');
const file = n => path.join(DIR, n);
const read = (n, d) => { try { return JSON.parse(fs.readFileSync(file(n), 'utf8')); } catch (e) { if (e.code == 'ENOENT') return d; throw Error(`${file(n)} is damaged: ${e.message}`); } };
// Written to a second file first, so a power cut cannot leave half a file.
const write = (n, o) => { fs.mkdirSync(DIR, { recursive: true }); const t = file(n) + '.tmp', fd = fs.openSync(t, 'w', 0o600); fs.writeSync(fd, JSON.stringify(o, null, 1)); fs.fsyncSync(fd); fs.closeSync(fd); fs.renameSync(t, file(n)); };
module.exports = { DIR, read, write };
