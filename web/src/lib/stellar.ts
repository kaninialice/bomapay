import {
  Account,
  Address,
  BASE_FEE,
  Contract,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { STELLAR_CONFIG } from "./config";

const READ_SOURCE_ADDRESS =
  "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

export type PotStatusLabel = "Active" | "Released" | "Cancelled";

export interface OnChainPot {
  id: number;
  creator: string;
  recipient: string;
  token: string;
  title: string;
  category: string;
  targetAmount: string; // i128 stroops as decimal string
  totalContributed: string; // i128 stroops as decimal string
  deadline: number; // unix seconds (0 = none)
  status: PotStatusLabel;
  createdAt: number;
  releasedAt: number;
  contributorCount: number;
}

export interface OnChainContributionRecord {
  contributor: string;
  amount: string; // i128 stroops
  timestamp: number;
  note: string;
}

export function getRpcServer(): rpc.Server {
  return new rpc.Server(STELLAR_CONFIG.sorobanRpcUrl, {
    allowHttp: STELLAR_CONFIG.sorobanRpcUrl.startsWith("http://"),
  });
}

function normalizeStatus(raw: unknown): PotStatusLabel {
  if (raw === 1 || raw === 1n || raw === "Released") return "Released";
  if (raw === 2 || raw === 2n || raw === "Cancelled") return "Cancelled";
  if (Array.isArray(raw) && raw.length > 0) {
    return normalizeStatus(raw[0]);
  }
  return "Active";
}

function normalizePot(raw: Record<string, unknown>): OnChainPot {
  return {
    id: Number(raw.id ?? 0),
    creator: String(raw.creator ?? ""),
    recipient: String(raw.recipient ?? ""),
    token: String(raw.token ?? ""),
    title: String(raw.title ?? ""),
    category: String(raw.category ?? ""),
    targetAmount: BigInt((raw.target_amount as bigint | string | number) ?? 0).toString(),
    totalContributed: BigInt(
      (raw.total_contributed as bigint | string | number) ?? 0
    ).toString(),
    deadline: Number(raw.deadline ?? 0),
    status: normalizeStatus(raw.status),
    createdAt: Number(raw.created_at ?? 0),
    releasedAt: Number(raw.released_at ?? 0),
    contributorCount: Number(raw.contributor_count ?? 0),
  };
}

function normalizeContributionRecord(
  raw: Record<string, unknown>
): OnChainContributionRecord {
  return {
    contributor: String(raw.contributor ?? ""),
    amount: BigInt((raw.amount as bigint | string | number) ?? 0).toString(),
    timestamp: Number(raw.timestamp ?? 0),
    note: String(raw.note ?? ""),
  };
}

/**
 * Executes a read-only Soroban contract simulation and decodes the native return value.
 */
export async function simulateRead<T>(
  contractId: string,
  method: string,
  args: xdr.ScVal[] = []
): Promise<T> {
  if (!contractId) {
    throw new Error("Contract ID is not configured.");
  }
  const server = getRpcServer();
  const contract = new Contract(contractId);
  const source = new Account(READ_SOURCE_ADDRESS, "0");
  const tx = new TransactionBuilder(source, {
    fee: BASE_FEE,
    networkPassphrase: STELLAR_CONFIG.networkPassphrase,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(30)
    .build();

  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    throw new Error(sim.error || `Simulation failed for ${method}`);
  }
  if (!sim.result?.retval) {
    throw new Error(`No return value from ${method}`);
  }
  return scValToNative(sim.result.retval) as T;
}

export async function fetchPotCount(): Promise<number> {
  const count = await simulateRead<bigint | number>(
    STELLAR_CONFIG.potContractId,
    "get_pot_count"
  );
  return Number(count);
}

export async function fetchOnChainPots(
  startId = 1,
  limit = 50
): Promise<OnChainPot[]> {
  const rawList = await simulateRead<Record<string, unknown>[]>(
    STELLAR_CONFIG.potContractId,
    "list_pots",
    [
      nativeToScVal(BigInt(startId), { type: "u64" }),
      nativeToScVal(limit, { type: "u32" }),
    ]
  );
  return (rawList || []).map(normalizePot).reverse();
}

export async function fetchOnChainPot(potId: number): Promise<OnChainPot> {
  const raw = await simulateRead<Record<string, unknown>>(
    STELLAR_CONFIG.potContractId,
    "get_pot",
    [nativeToScVal(BigInt(potId), { type: "u64" })]
  );
  return normalizePot(raw);
}

export async function fetchPotHistory(
  potId: number
): Promise<OnChainContributionRecord[]> {
  const raw = await simulateRead<Record<string, unknown>[]>(
    STELLAR_CONFIG.potContractId,
    "get_history",
    [nativeToScVal(BigInt(potId), { type: "u64" })]
  );
  return (raw || []).map(normalizeContributionRecord).reverse();
}

export async function fetchPotContributors(potId: number): Promise<string[]> {
  const raw = await simulateRead<string[]>(
    STELLAR_CONFIG.potContractId,
    "get_contributors",
    [nativeToScVal(BigInt(potId), { type: "u64" })]
  );
  return (raw || []).map(String);
}

export async function fetchContributorBalance(
  potId: number,
  contributor: string
): Promise<string> {
  const raw = await simulateRead<bigint | number>(
    STELLAR_CONFIG.potContractId,
    "get_contribution",
    [
      nativeToScVal(BigInt(potId), { type: "u64" }),
      new Address(contributor).toScVal(),
    ]
  );
  return BigInt(raw ?? 0).toString();
}

export async function fetchUsdcBalance(address: string): Promise<string> {
  if (!STELLAR_CONFIG.usdcContractId || !address) return "0";
  const raw = await simulateRead<bigint | number>(
    STELLAR_CONFIG.usdcContractId,
    "balance",
    [new Address(address).toScVal()]
  );
  return BigInt(raw ?? 0).toString();
}

/**
 * Builds and prepares (simulates + attaches Soroban auth/footprint) a contract transaction.
 */
export async function prepareContractTx(params: {
  sourceAddress: string;
  contractId: string;
  method: string;
  args: xdr.ScVal[];
}): Promise<string> {
  const server = getRpcServer();
  const account = await server.getAccount(params.sourceAddress);
  const contract = new Contract(params.contractId);

  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: STELLAR_CONFIG.networkPassphrase,
  })
    .addOperation(contract.call(params.method, ...params.args))
    .setTimeout(120)
    .build();

  const prepared = await server.prepareTransaction(tx);
  return prepared.toXDR();
}

export interface SubmittedTxResult {
  hash: string;
  ledger?: number;
  returnValue?: unknown;
}

/**
 * Submits a signed transaction XDR to Stellar Testnet Soroban RPC and waits for confirmation.
 */
export async function submitSignedTx(
  signedXdr: string
): Promise<SubmittedTxResult> {
  const server = getRpcServer();
  const tx = TransactionBuilder.fromXDR(
    signedXdr,
    STELLAR_CONFIG.networkPassphrase
  );

  const sendRes = await server.sendTransaction(tx);
  if (sendRes.status === "ERROR") {
    throw new Error(
      `Transaction rejected by Stellar Testnet: ${sendRes.errorResult?.toXDR("base64") || "unknown error"}`
    );
  }

  const hash = sendRes.hash;
  for (let attempt = 0; attempt < 30; attempt++) {
    await new Promise((r) => setTimeout(r, 1200));
    const txRes = await server.getTransaction(hash);
    if (txRes.status === "SUCCESS") {
      let returnValue: unknown = undefined;
      if (txRes.returnValue) {
        try {
          returnValue = scValToNative(txRes.returnValue);
        } catch {
          returnValue = undefined;
        }
      }
      return {
        hash,
        ledger: txRes.ledger,
        returnValue,
      };
    }
    if (txRes.status === "FAILED") {
      throw new Error(`Transaction failed on-chain (hash: ${hash})`);
    }
  }

  throw new Error(`Transaction timed out waiting for confirmation (${hash})`);
}

/**
 * Verifies a transaction hash against Soroban RPC with Horizon fallback for older ledgers.
 */
export async function verifyTxOnChain(hash: string): Promise<{
  verified: boolean;
  status: "confirmed" | "failed" | "not_found";
  ledger?: number;
  createdAt?: string;
}> {
  try {
    const server = getRpcServer();
    const res = await server.getTransaction(hash);
    if (res.status === "SUCCESS") {
      return {
        verified: true,
        status: "confirmed",
        ledger: res.ledger,
      };
    }
    if (res.status === "FAILED") {
      return { verified: false, status: "failed", ledger: res.ledger };
    }
  } catch {
    // Fall through to Horizon
  }

  try {
    const horizonRes = await fetch(
      `${STELLAR_CONFIG.horizonUrl}/transactions/${hash}`,
      { cache: "no-store" }
    );
    if (horizonRes.ok) {
      const data = (await horizonRes.json()) as {
        successful?: boolean;
        ledger?: number;
        created_at?: string;
      };
      return {
        verified: Boolean(data.successful),
        status: data.successful ? "confirmed" : "failed",
        ledger: data.ledger,
        createdAt: data.created_at,
      };
    }
  } catch {
    // Ignore network error
  }

  return { verified: false, status: "not_found" };
}

export function buildCreatePotArgs(params: {
  creator: string;
  recipient: string;
  token: string;
  title: string;
  category: string;
  targetStroops: bigint;
  deadlineUnix: number;
}): xdr.ScVal[] {
  return [
    new Address(params.creator).toScVal(),
    new Address(params.recipient).toScVal(),
    new Address(params.token).toScVal(),
    nativeToScVal(params.title, { type: "string" }),
    nativeToScVal(params.category, { type: "string" }),
    nativeToScVal(params.targetStroops, { type: "i128" }),
    nativeToScVal(BigInt(params.deadlineUnix), { type: "u64" }),
  ];
}

export function buildContributeArgs(params: {
  potId: number;
  contributor: string;
  amountStroops: bigint;
  note: string;
}): xdr.ScVal[] {
  return [
    nativeToScVal(BigInt(params.potId), { type: "u64" }),
    new Address(params.contributor).toScVal(),
    nativeToScVal(params.amountStroops, { type: "i128" }),
    nativeToScVal(params.note, { type: "string" }),
  ];
}

export function buildPotActionArgs(
  potId: number,
  actorAddress: string
): xdr.ScVal[] {
  return [
    nativeToScVal(BigInt(potId), { type: "u64" }),
    new Address(actorAddress).toScVal(),
  ];
}

export function buildFaucetArgs(
  recipientAddress: string,
  amountStroops: bigint
): xdr.ScVal[] {
  return [
    new Address(recipientAddress).toScVal(),
    nativeToScVal(amountStroops, { type: "i128" }),
  ];
}
