import assert from "assert";
import { LayerzeroOmnichainVault } from "../src/core/engine";
import { X402PaymentHandler } from "../src/x402/client";
import { X402PaymentRequirement } from "../src/types";

/**
 * End-to-end test suite for the LayerzeroOmnichainVault engine.
 *
 * Verifies three core flows:
 *  1. Unpaid operation processing produces a PENDING record with a generated id.
 *  2. x402 receipt generation and verification round-trips against a payment requirement.
 *  3. A verified receipt upgrades an operation to VERIFIED and is reflected in engine stats.
 */
function runTests() {
  console.log("Running test suite for layerzero-omnichain-vault...");

  // Shared engine configuration used across all test cases.
  const config = {
    agentId: "test-agent-001",
    accountAddress: "0x1111111111111111111111111111111111111111",
    rpcEndpoint: "https://rpc-testnet.gokite.ai",
    settlementThreshold: 1000000n,
    timeoutMs: 5000,
  };

  const engine = new LayerzeroOmnichainVault(config, "mock-private-key-12345");
  engine.initialize();

  // Test 1: Operation processing — unpaid operations start as PENDING with a generated id.
  const op = engine.processOperation({ action: "test_inference", query: "kite-protocol" });
  assert.strictEqual(op.status, "PENDING");
  assert.ok(op.id.startsWith("op_"));

  // Test 2: x402 receipt generation & verification — receipt should be attributable to the payer
  // and verify cleanly against the originating payment requirement.
  const handler = new X402PaymentHandler("test-key", config.accountAddress);
  const requirement: X402PaymentRequirement = {
    scheme: "x402",
    network: "kite-testnet",
    chainId: 2368,
    payee: "0x2222222222222222222222222222222222222222",
    amount: 500000n,
    tokenAddress: "0x0000000000000000000000000000000000000000",
    nonce: "nonce-9988",
    expiry: Date.now() + 60000,
  };

  const receipt = handler.generateReceipt(requirement);
  assert.strictEqual(receipt.payer, config.accountAddress);
  assert.ok(handler.verifyReceipt(receipt, requirement));

  // Test 3: Verified operation processing — supplying a valid receipt marks the operation VERIFIED.
  const verifiedOp = engine.processOperation({ action: "paid_execution" }, receipt);
  assert.strictEqual(verifiedOp.status, "VERIFIED");

  // Aggregate stats should reflect both operations, with exactly one verified.
  const stats = engine.getStats();
  assert.strictEqual(stats.totalRecords, 2);
  assert.strictEqual(stats.verifiedCount, 1);

  console.log("✅ All layerzero-omnichain-vault test assertions passed successfully!");
}

runTests();
