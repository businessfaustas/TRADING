// Contract addresses come from Uniswap's own @uniswap/sdk-core package. The bot also checks them against the chain when it starts.
module.exports = {
  base: { name: 'Base', id: 8453, coin: 'ETH', rpc: 'https://mainnet.base.org', scan: 'https://basescan.org', gasReserve: '0.0003', maxGas: '0.001', minLiq: '3', gecko: 'base', geckoDex: ['uniswap-v2-base', 'uniswap-v3-base'],
    weth: '0x4200000000000000000000000000000000000006', usdc: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
    v2: '0x4752ba5DBc23f44D87826276BF6Fd6b1C372aD24', v2f: '0x8909Dc15e40173Ff4699343b6eB8132c65e18eC6',
    v3: '0x2626664c2603336E57B271c5C0b26F421741e481', v3f: '0x33128a8fC17869897dcE68Ed026d694621f6FDfD', q: '0x3d4e44Eb1374240CE5F1B871ab261CD16335B76a' },
  ethereum: { name: 'Ethereum', id: 1, coin: 'ETH', rpc: 'https://ethereum-rpc.publicnode.com', send: 'https://rpc.flashbots.net/fast', scan: 'https://etherscan.io', gasReserve: '0.004', maxGas: '0.01', minLiq: '5', gecko: 'eth', geckoDex: ['uniswap_v2', 'uniswap_v3'],
    weth: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', usdc: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
    v2: '0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D', v2f: '0x5C69bEe701ef814a2B6a3EDD4B1652CB9cc5aA6f',
    v3: '0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45', v3f: '0x1F98431c8aD98523631AE4a59f267346ea31F984', q: '0x61fFE014bA17989E743c5F6cB21bF9697530B21e' },
  'base-sepolia': { name: 'Base Sepolia (test network)', id: 84532, coin: 'test ETH', rpc: 'https://sepolia.base.org', scan: 'https://sepolia.basescan.org', gasReserve: '0.0003', maxGas: '0.001', minLiq: '0.01', test: true,
    weth: '0x4200000000000000000000000000000000000006',
    v2: '0x1689E7B1F10000AE47eBfE339a4f69dECd19F602', v2f: '0x7Ae58f10f7849cA6F5fB71b7f45CB416c9204b1e',
    v3: '0x94cC0AaC535CCDB3C01d6787D6413C739ae12bc4', v3f: '0x4752ba5DBc23f44D87826276BF6Fd6b1C372aD24', q: '0xC5290058841028F1614F3A6F0F5816cAd0df5E27' },
};
