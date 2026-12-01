export const STELLAR_CONFIG = {
  network: "TESTNET" as const,
  networkPassphrase:
    process.env.NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE ||
    "Test SDF Network ; September 2015",
  sorobanRpcUrl:
    process.env.NEXT_PUBLIC_SOROBAN_RPC_URL ||
    "https://soroban-testnet.stellar.org",
  horizonUrl:
    process.env.NEXT_PUBLIC_HORIZON_URL ||
    "https://horizon-testnet.stellar.org",
  friendbotUrl: "https://friendbot.stellar.org",
  potContractId:
    process.env.NEXT_PUBLIC_BOMAPAY_POT_CONTRACT_ID ||
    "CDNZLR3V62ULLLNWWPUGZAFDWEZHQJ7W3B2RKEIJUJZDT47F6M6ZRBHL",
  usdcContractId:
    process.env.NEXT_PUBLIC_TEST_USDC_CONTRACT_ID ||
    "CATKECNFQ4CA3WVRVPCLVT2YGDS2DVAGSPRQ4WTD57LLPCBN2XUX5YPC",
  explorerBaseUrl: "https://stellar.expert/explorer/testnet",
};

export function txExplorerUrl(hash: string): string {
  return `${STELLAR_CONFIG.explorerBaseUrl}/tx/${hash}`;
}

export function contractExplorerUrl(contractId: string): string {
  return `${STELLAR_CONFIG.explorerBaseUrl}/contract/${contractId}`;
}

export function accountExplorerUrl(address: string): string {
  return `${STELLAR_CONFIG.explorerBaseUrl}/account/${address}`;
}
