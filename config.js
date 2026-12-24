// WAR OF THE KINGS — official SeaDrop site configuration.
// Structure: FREE 750 public mint on OpenSea (cap 2/wallet) +
// TEAM KEEP 250 (IDs 1-250, already minted to Wallet 2). Total 1,000.
window.WOTK_CONFIG = {
  contractAddress: "0x4f90cf1608c5f83119f468b50e7bc174830db1bc",
  openSeaUrl: "https://opensea.io/collection/war-of-the-kings-196016985",
  explorerBaseUrl: "",
  preregisterApiUrl: "",
  chainId: 4663,
  chainIdHex: "0x1237",
  chainName: "Robinhood Chain",
  rpcUrl: "https://rpc.mainnet.chain.robinhood.com",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  mintOpensAt: "2026-12-24T11:00:00Z",
  totalSupply: 1000,
  freeSupply: 750,
  teamKeep: 250,
  maxFreePerWallet: 2,
  selectors: { totalSupply: "0x18160ddd", maxSupply: "0xd5abeb01" }
};
