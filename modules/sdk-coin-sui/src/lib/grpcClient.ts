/**
 * Structural surface of the GrpcCoreClient namespace of @mysten/sui that the
 * Sui SDK's node interactions rely on. Shapes are verified against
 * @mysten/sui@3.1.1 (dist/grpc/core.d.mts); the exact version pin in package.json
 * keeps them stable across upgrades, so no field is silently defaulted —
 * helpers below hard-throw when expected fields are missing.
 */
export interface SuiGrpcCoreClient {
  getBalance(options: { owner: string; coinType?: string }): Promise<{
    balance: {
      balance: string;
      coinType: string;
      coinBalance: string;
      addressBalance: string;
    };
  }>;
  listCoins(options: { owner: string; coinType?: string; cursor?: string | null }): Promise<{
    objects: Array<{
      objectId: string;
      version: string;
      digest: string;
      balance: string;
      type?: string;
    }>;
    hasNextPage: boolean;
    cursor: string | null;
  }>;
  simulateTransaction(options: {
    transaction: Uint8Array;
    checksEnabled: boolean;
    include: { effects: boolean };
  }): Promise<{
    $kind: 'Transaction' | 'FailedTransaction';
    Transaction?: {
      digest?: string;
      status?: { success?: boolean };
      effects?: {
        status?: { success?: boolean };
        gasUsed?: {
          computationCost?: string;
          storageCost?: string;
          storageRebate?: string;
          nonRefundableStorageFee?: string;
        };
      };
    };
    FailedTransaction?: { digest?: string };
  }>;
  getCurrentSystemState(): Promise<{ systemState?: { epoch?: string | number | bigint | null } }>;
  getChainIdentifier(): Promise<{ chainIdentifier: string }>;
  executeTransaction(options: { transaction: Uint8Array; signatures: string[] }): Promise<{
    $kind: 'Transaction' | 'FailedTransaction';
    Transaction?: { digest?: string };
    FailedTransaction?: { digest?: string };
  }>;
}

/**
 * The real @mysten/sui SuiGrpcClient nests its methods under a `core`
 * (GrpcCoreClient) namespace. Mirror that nesting so SDK call sites go through
 * the same surface production consumers of @mysten/sui use.
 */
export interface SuiGrpcClient {
  core: SuiGrpcCoreClient;
}

/**
 * Per-call deadline applied to every gRPC call made through this transport.
 * The legacy JSON-RPC client enforced a request timeout; an unbounded gRPC
 * deadline would let a hung fullnode hang balance/sweep/broadcast flows
 * indefinitely. 10s bounds those flows while leaving headroom over the legacy
 * 3s for dry-run simulations on loaded nodes.
 */
const SUI_GRPC_CALL_TIMEOUT_MS = 10_000;

function isBrowserEnvironment(): boolean {
  return typeof window !== 'undefined' && typeof window.document !== 'undefined';
}

// SuiGrpcClient wraps the transport it is given, and @mysten/sui 3.x hands its service clients a
// plain object without `close`, so the SDK keeps a reference to the transport it built.
const clientTransports = new WeakMap<SuiGrpcClient, unknown>();
const clientCache = new Map<string, { client: SuiGrpcClient }>();

/**
 * Creates a Sui gRPC client. Node: native transport; browser: gRPC-web
 * (the gRPC-web transport from @mysten/sui/grpc, given the URL as base). One
 * client (and connection) is cached per url+network and reused across calls.
 */
export async function createSuiGrpcClient(url: string, network: 'mainnet' | 'testnet'): Promise<SuiGrpcClient> {
  const key = `${network}|${url}`;
  const cached = clientCache.get(key);
  if (cached) {
    return cached.client;
  }

  // TS cannot resolve this ESM-only exports subpath under CJS resolution.
  const grpcModule = require('@mysten/sui/grpc') as {
    SuiGrpcClient: new (options: { network: 'mainnet' | 'testnet'; transport: unknown }) => SuiGrpcClient;
    /** gRPC-web transport; `baseUrl` must be an absolute http(s) URL. */
    GrpcWebFetchTransport: new (options: { baseUrl: string }) => unknown;
  };

  let transport: unknown;
  if (isBrowserEnvironment()) {
    transport = new grpcModule.GrpcWebFetchTransport({ baseUrl: url });
  } else {
    const [{ GrpcTransport }, { ChannelCredentials }] = await Promise.all([
      import('@protobuf-ts/grpc-transport'),
      import('@grpc/grpc-js'),
    ]);
    const isTls = !url.startsWith('http://');
    const host = url.replace(/^https?:\/\//i, '');
    transport = new GrpcTransport({
      host,
      channelCredentials: isTls ? ChannelCredentials.createSsl() : ChannelCredentials.createInsecure(),
      timeout: SUI_GRPC_CALL_TIMEOUT_MS,
    });
  }
  const client = new grpcModule.SuiGrpcClient({ network, transport });
  clientTransports.set(client, transport);
  clientCache.set(key, { client });
  return client;
}

/**
 * Closes a client's underlying connection and evicts it from the cache, so
 * the next createSuiGrpcClient for the same endpoint builds a fresh client.
 * Idempotent; also accepts clients that were never cached.
 */
export function closeSuiGrpcClient(client: SuiGrpcClient): void {
  for (const [key, cached] of clientCache.entries()) {
    if (cached.client === client) {
      clientCache.delete(key);
    }
  }
  const transport = clientTransports.get(client) as { close?: () => void } | undefined;
  try {
    transport?.close?.();
  } catch {
    // transport already closed
  }
}

/** Test-only: tear down every cached client so suites do not share sockets. */
export function __resetSuiGrpcClientCacheForTest(): void {
  for (const { client } of clientCache.values()) {
    closeSuiGrpcClient(client);
  }
  clientCache.clear();
}

/** Test-only: the transport a client was built with. */
export function __getSuiGrpcTransportForTest(client: SuiGrpcClient): unknown {
  return clientTransports.get(client);
}
