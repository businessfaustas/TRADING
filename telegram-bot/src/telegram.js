// The small part of Telegram's Bot API this bot uses.
const sleep = ms => new Promise(r => setTimeout(r, ms));
class Telegram {
  constructor(token, base = 'https://api.telegram.org') { this.u = `${base}/bot${token}/`; }
  async call(m, body = {}, tries = 4) {
    for (let i = 0; ; i++) {
      let r; try { r = await (await fetch(this.u + m, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(65000) })).json(); }
      catch (e) { if (i >= tries) throw Error('Telegram could not be reached.'); await sleep(1000 * 2 ** i); continue; } // the address holds the bot token, so the original error is not passed on
      if (r.ok) return r.result; if (r.error_code == 429 && i < tries) { await sleep((r.parameters?.retry_after || 2) * 1000); continue; }
      const e = Error(`Telegram: ${r.description}`); e.code = r.error_code; throw e;
    }
  }
}
module.exports = { Telegram };
