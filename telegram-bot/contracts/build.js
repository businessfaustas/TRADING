// Rebuilds the compiled files. Only needed after changing a .sol file.
const solc = require('solc'), fs = require('fs'), path = require('path');
const out = (file, name, to) => {
  const src = fs.readFileSync(path.join(__dirname, file), 'utf8');
  const r = JSON.parse(solc.compile(JSON.stringify({ language: 'Solidity', sources: { [file]: { content: src } }, settings: { evmVersion: 'paris', optimizer: { enabled: true, runs: 200 }, outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } } } })));
  for (const e of r.errors || []) if (e.severity == 'error') throw Error(e.formattedMessage);
  const c = r.contracts[file][name];
  fs.writeFileSync(path.join(__dirname, '..', to), JSON.stringify({ abi: c.abi, bytecode: '0x' + c.evm.bytecode.object }) + '\n');
};
out('Probe.sol', 'Probe', 'src/probe.json');
out('TestTokens.sol', 'TestToken', 'test/token.json');
