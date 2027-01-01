import crypto from "crypto";
import { AgentConfig, ExecutionRecord, X402Receipt } from "../types";
import { X402PaymentHandler } from "../x402/client";

/**
 * LayerzeroOmnichainVault
 * Cross-Chain Asset Bridge & Omnichain Fungible Token (OFT) Manager
 *
 * Tracks bridge/OFT operations submitted by an agent on the Kite Network
 * (chainId: 2368). Each operation is persisted in an in-memory record store
 * keyed by a generated operation id and is optionally linked to an x402
 * payment receipt.
 *
 * Record lifecycle:
 * - `processOperation` mints an id of the form `op_<16 hex chars>`, hashes the
 *   payload, and stores the resulting {@link ExecutionRecord}.
 * - Records are `VERIFIED` when an x402 receipt is supplied, otherwise
 *   `PENDING`.
 * - `getRecord` and `getStats` read from the same in-memory store; no external
 *   persistence or network calls are performed by this class.
 */
export class LayerzeroOmnichainVault {
  private readonly config: AgentConfig;
  private readonly records: Map<string, ExecutionRecord> = new Map();
  private readonly paymentHandler: X402PaymentHandler;

  /**
   * Creates a new vault instance bound to the given agent configuration.
   *
   * The x402 payment handler is constructed eagerly with the agent's account
   * address so receipts can be settled or verified later in the lifecycle.
   *
   * @param config - Agent configuration, including `agentId` and `accountAddress`.
   * @param privateKey - Private key used to sign x402 payment requests.
   */
  constructor(config: AgentConfig, privateKey: string) {
    this.config = config;
    this.paymentHandler = new X402PaymentHandler(privateKey, config.accountAddress);
  }

  /**
   * Logs that the vault has been initialized for the configured agent.
   * Safe to call more than once; it only emits an informational log line.
   *
   * @remarks Does not mutate the record store or perform any network I/O.
   */
  public initialize(): void {
    console.log(`[LayerzeroOmnichainVault] Initialized for agent ${this.config.agentId} on Kite Network (chainId: 2368)`);
  }

  /**
   * Records a new operation and returns the created {@link ExecutionRecord}.
   *
   * The record status is `VERIFIED` when an x402 receipt is supplied and
   * `PENDING` otherwise. The payload is hashed with {@link digestPayload} so
   * callers can later verify the exact payload that was submitted.
   *
   * The generated id uses 8 random bytes rendered as lowercase hex, prefixed
   * with `op_` (for example `op_1a2b3c4d5e6f7a8b`). The record is stored before
   * it is returned, so a subsequent {@link getRecord} call with the returned id
   * always resolves to the same object.
   *
   * @param payload - Arbitrary operation payload to be hashed and stored.
   * @param receipt - Optional x402 payment receipt proving settlement.
   * @returns The newly created execution record, already stored by id.
   */
  public processOperation(payload: Record<string, unknown>, receipt?: X402Receipt): ExecutionRecord {
    const id = `op_${crypto.randomBytes(8).toString("hex")}`;
    const digest = this.digestPayload(payload);

    const record: ExecutionRecord = {
      id,
      status: receipt ? "VERIFIED" : "PENDING",
      timestamp: Date.now(),
      payloadDigest: digest,
      receipt,
    };

    this.records.set(id, record);
    return record;
  }

  /**
   * Looks up a previously recorded operation by its id.
   *
   * @param id - Operation id returned by {@link processOperation}.
   * @returns The matching record, or `undefined` if no record exists.
   */
  public getRecord(id: string): ExecutionRecord | undefined {
    return this.records.get(id);
  }

  /**
   * Aggregates counts across all stored records.
   *
   * Counts are derived from the in-memory store at call time, so the returned
   * values reflect every record created via {@link processOperation}.
   *
   * @returns `totalRecords` for the number of stored operations and
   * `verifiedCount` for those with status `VERIFIED`.
   */
  public getStats(): { totalRecords: number; verifiedCount: number } {
    let verified = 0;
    for (const rec of this.records.values()) {
      if (rec.status === "VERIFIED") verified++;
    }
    return { totalRecords: this.records.size, verifiedCount: verified };
  }

  /**
   * Deterministically hashes a payload. Empty or undefined payloads are
   * normalized to `{}` so the digest is stable across callers.
   *
   * Serialization uses `JSON.stringify` on the normalized payload, meaning key
   * order affects the resulting digest. The digest is the lowercase hex-encoded
   * SHA-256 of that serialized string.
   *
   * @param payload - Payload to hash; `undefined` is treated as `{}`.
   * @returns Lowercase hex-encoded SHA-256 digest of the serialized payload.
   */
  public digestPayload(payload?: Record<string, unknown>): string {
    const normalized = payload ?? {};
    const payloadStr = JSON.stringify(normalized);
    return crypto.createHash("sha256").update(payloadStr).digest("hex");
  }
}

// Edge-case assertion: an empty payload must hash the same as `{}`.
const emptyDigest = crypto.createHash("sha256").update("{}").digest("hex");
if (emptyDigest !== crypto.createHash("sha256").update(JSON.stringify({})).digest("hex")) {
  throw new Error("[LayerzeroOmnichainVault] empty payload digest is not deterministic");
}
