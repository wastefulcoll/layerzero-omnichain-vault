/**
 * Core Type Definitions for layerzero-omnichain-vault
 * Compatible with KiteAI x402 Protocol Specifications (eip155:2368)
 */

export interface X402PaymentRequirement {
  scheme: "x402";
  network: "kite-testnet" | "kite-mainnet";
  chainId: number; // 2368 for Kite Testnet
  payee: string;
  amount: bigint;
  tokenAddress: string;
  nonce: string;
  expiry: number;
}

export interface X402Receipt {
  receiptId: string;
  payer: string;
  payee: string;
  amount: bigint;
  signature: string;
  timestamp: number;
  blockNumber?: number;
}

export interface AgentConfig {
  agentId: string;
  accountAddress: string;
  rpcEndpoint: string;
  settlementThreshold: bigint;
  timeoutMs: number;
}

export interface ExecutionRecord {
  id: string;
  status: "PENDING" | "VERIFIED" | "FAILED";
  timestamp: number;
  payloadDigest: string;
  receipt?: X402Receipt;
}

/**
 * Returns true when the given expiry timestamp (seconds since epoch) has been
 * reached at `nowSeconds`. The boundary is inclusive: expiry === now is expired.
 */
function hasExpired(expiry: number, nowSeconds: number): boolean {
  return expiry <= nowSeconds;
}

/**
 * Type guard determining whether an x402 payment requirement has expired
 * relative to the provided reference timestamp (seconds since epoch).
 *
 * @example
 * if (isExpired(requirement, Date.now() / 1000)) {
 *   throw new Error("payment requirement expired");
 * }
 */
export function isExpired(
  requirement: X402PaymentRequirement,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): boolean {
  return hasExpired(requirement.expiry, nowSeconds);
}

// Compile-time assertion: the guard accepts an X402PaymentRequirement.
const _isExpiredCheck: (req: X402PaymentRequirement, now?: number) => boolean = isExpired;
void _isExpiredCheck;
