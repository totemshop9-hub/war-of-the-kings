// WAR OF THE KINGS — mint site configuration.
// Parent/deploy step: fill in contractAddress (and openSeaUrl / explorerBaseUrl
// when known), then redeploy this folder as-is. The site renders cleanly with
// an empty contractAddress: mint buttons stay disabled with the launch label.
//
// If the deployed contract's function names differ from the ABI below, update
// BOTH `abi` and `selectors`. A selector is the first 4 bytes of
// keccak256(signature), e.g. with ethers:
//   node -e "const {ethers}=require('ethers');console.log(ethers.id('mintFree()').slice(0,10))"
window.WOTK_CONFIG = {
  // TODO(parent): deployed WAR OF THE KINGS contract on Robinhood Chain.
  contractAddress: "",
  // TODO(parent): e.g. "https://opensea.io/collection/war-of-the-kings"
  openSeaUrl: "https://opensea.io/War-Of-The-King",
  // TODO(parent): block explorer base, e.g. "https://explorer.example" (no trailing slash).
  // Tx links are built as explorerBaseUrl + "/tx/" + hash. Empty = hash shown as text.
  explorerBaseUrl: "",
  // TODO(parent/backend builder): pre-register API base URL (no trailing slash).
  // Contract: POST {wallet, email} -> {ok, count, duplicate?} ; GET -> {count}.
  // Empty = form shows an honest "not open yet" message and sends nothing.
  preregisterApiUrl: "",

  chainId: 4663,
  chainIdHex: "0x1237",
  chainName: "Robinhood Chain",
  rpcUrl: "https://rpc.mainnet.chain.robinhood.com",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },

  // Free mint opens 24 Dec 2026, 18:00 WIB (UTC+7) = 11:00 UTC.
  mintOpensAt: "2026-12-24T11:00:00Z",
  totalSupply: 1000,
  paidPriceUsd: 0.50,
  maxPaidPerWallet: 5,

  // Assumed contract interface. phase(): 0 closed, 1 free, 2 paid, 3 ended
  // (see phaseValues). paidPrice() returns the per-token price in wei.
  // freeMinted/paidMinted are optional reads; the site ignores them if absent.
  abi: [
    "function phase() view returns (uint8)",
    "function totalSupply() view returns (uint256)",
    "function maxSupply() view returns (uint256)",
    "function paidPrice() view returns (uint256)",
    "function freeMinted(address) view returns (uint256)",
    "function paidMinted(address) view returns (uint256)",
    "function mintFree()",
    "function mintPaid(uint256 quantity) payable"
  ],
  selectors: {
    phase: "0xb1c9fe6e",        // phase()
    totalSupply: "0x18160ddd",  // totalSupply()
    maxSupply: "0xd5abeb01",    // maxSupply()
    paidPrice: "0xf1da76a7",    // paidPrice()
    mintPrice: "0x6817c76c",    // mintPrice() — fallback if paidPrice() is absent
    freeMinted: "0x389fcf06",   // freeMinted(address)
    paidMinted: "0xe3abce25",   // paidMinted(address)
    mintFree: "0x8ab53447",     // mintFree()
    mintPaid: "0x26c7f77c"      // mintPaid(uint256)
  },
  phaseValues: { closed: 0, free: 1, paid: 2, ended: 3 }
};
