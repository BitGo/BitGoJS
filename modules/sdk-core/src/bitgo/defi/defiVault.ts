/**
 * @prettier
 */
import * as t from 'io-ts';
import { CoinFeature } from '@bitgo/statics';
import { GetVaultResponse, VaultProtocol, VaultProtocolType } from '@bitgo/public-types';
import {
  ConcreteDepositResult,
  Erc4626DepositResult,
  DefiOperation,
  DefiOperationListResult,
  DepositResult,
  DepositToVaultOptions,
  GetOperationOptions,
  GetVaultConfigOptions,
  IDefiVault,
  ResumeDepositResult,
  ListOperationsOptions,
  ResumeDepositOptions,
  WithdrawFromVaultOptions,
  WithdrawResult,
  WrapOptions,
  WrapResult,
} from './iDefiVault';
import { IWallet } from '../wallet';
import { BitGoBase } from '../bitgoBase';
import { ApiResponseError } from '../errors';
import { decodeWithCodec } from '../utils';

/**
 * Error thrown when a concurrent active deposit already exists for the
 * (wallet, vault) pair.
 *
 * Carries everything needed to resume seamlessly — catch it and call
 * {@link DefiVault.resumeDeposit} with the error's own fields, no extra
 * API calls:
 *
 * ```ts
 * try {
 *   result = await wallet.defi.depositToVault({ vaultId, amount, walletPassphrase });
 * } catch (e) {
 *   if (e instanceof ActiveOperationExistsError) {
 *     // same amount already in flight → finish it; different amount → ask the user
 *     result = await wallet.defi.resumeDeposit({
 *       operationId: e.operationId,
 *       vaultId: e.vaultId,
 *       walletPassphrase,
 *     });
 *   } else {
 *     throw e;
 *   }
 * }
 * ```
 *
 * The result has the standard deposit shape either way, so the caller's flow
 * is identical for fresh and resumed deposits.
 */
export class ActiveOperationExistsError extends Error {
  public readonly operationId: string;
  /** The vault the in-flight operation belongs to. */
  public readonly vaultId: string;
  /** The in-flight amount, to compare against what the user asked for. */
  public readonly assetAmount: string;

  constructor(params: {
    operationId: string;
    vaultId: string;
    assetAmount: string;
    /** Overrides the default message — used by subclasses so the captured stack carries their message, not the base's. */
    message?: string;
  }) {
    super(params.message ?? `An active deposit operation already exists: ${params.operationId}`);
    this.name = 'ActiveOperationExistsError';
    this.operationId = params.operationId;
    this.vaultId = params.vaultId;
    this.assetAmount = params.assetAmount;
  }
}

/**
 * The D7 create-time stop: Wallet Platform refused the deposit-leg create
 * because the operation's approve leg still has an unresolved pending
 * approval (hot wallets). The deposit cannot exist until the approve PA is
 * approved and the approve transaction is signed — render the approve
 * approval state, do **not** auto-resume yet.
 *
 * Extends {@link ActiveOperationExistsError} so existing catch blocks keep
 * working; narrow with `instanceof DepositStoppedForApproveApprovalError`
 * for the explicit approve-PA screen.
 */
export class DepositStoppedForApproveApprovalError extends ActiveOperationExistsError {
  /** The approve leg's pending approval id — the approval the user must grant. */
  public readonly approvePendingApprovalId?: string;
  /** The original 409 response error, preserved for WP log correlation via its requestId. */
  public readonly cause?: unknown;

  constructor(params: {
    operationId: string;
    vaultId: string;
    assetAmount: string;
    approvePendingApprovalId?: string;
    /** The original 409, preserved for WP log correlation via its requestId. */
    cause?: unknown;
  }) {
    super({
      operationId: params.operationId,
      vaultId: params.vaultId,
      assetAmount: params.assetAmount,
      message: `DeFi deposit stopped until the approve leg signs (operation ${params.operationId})`,
    });
    this.name = 'DepositStoppedForApproveApprovalError';
    this.approvePendingApprovalId = params.approvePendingApprovalId;
    this.cause = params.cause;
  }
}

/**
 * Machine-readable error code Wallet Platform embeds in the 409 Conflict
 * body when the D7 create-time stop refuses a hot-wallet deposit create
 * (`result.code`). The stable contract between WP (DEFI-1511) and this SDK —
 * to be promoted into `@bitgo/public-types` when WP implements the stop so
 * both sides are compile-time checked against the same constant.
 */
export const DEPOSIT_STOPPED_APPROVE_PA_ERROR_CODE = 'defi_deposit_stopped_approve_pa';

/**
 * Stable message fragment Wallet Platform embeds in the 409 body's `error`
 * message field — the source of the SDK's `ApiResponseError.message`
 * (createResponseErrorString) — when the D7 create-time stop refuses a
 * hot-wallet deposit create. Secondary detection only: the authoritative
 * match is {@link DEPOSIT_STOPPED_APPROVE_PA_ERROR_CODE} in the response
 * body; this fragment covers error bodies without the code field.
 */
export const DEPOSIT_STOPPED_FOR_OPEN_APPROVE_PA = 'DeFi deposit stopped until the approve leg signs';

/**
 * Orchestrates ERC-4626 vault deposit and withdraw flows for a wallet.
 *
 * Exposed as `wallet.defi` on the Wallet class. See TDD §6.3.1 for the full
 * design: the SDK sequences two sendMany calls (approve + deposit) and
 * returns an operationId that the UI uses for status tracking and recovery.
 *
 * Uses wallet.sendMany() under the hood so that both custody wallets
 * (txRequest creation only) and hot wallets (create + sign + broadcast)
 * are handled by the existing infrastructure.
 */
export class DefiVault implements IDefiVault {
  private readonly wallet: IWallet;
  private readonly bitgo: BitGoBase;

  constructor(wallet: IWallet) {
    this.wallet = wallet;
    this.bitgo = wallet.bitgo;
  }

  /**
   * Minimal dispatch codec. The deposit path reads only `protocol` to choose
   * between the concrete, Morpho, and Aave flows, so it must not hard-fail on the
   * validity of unrelated response fields (e.g. `composition[]`) it never
   * consumes. A code path must not fail on the validity of data it does not
   * consume.
   */
  private static readonly VaultDispatch = t.type({ protocol: VaultProtocolType });

  /**
   * Fetch the raw vault config from defi-service. Shared by callers that
   * decode the full response and callers that decode only what they use.
   */
  private async fetchVaultRaw(vaultId: string): Promise<unknown> {
    if (!vaultId) {
      throw new Error('vaultId is required');
    }
    return await this.bitgo
      .get(this.bitgo.microservicesUrl(`/api/defi-service/v1/vaults/${vaultId}`))
      .set('enterprise-id', this.wallet.toJSON().enterprise)
      .result();
  }

  /**
   * Fetch vault config from defi-service. Used internally to determine
   * which deposit path to take (Concrete vs Morpho vs Aave V3).
   */
  async getVaultConfig(params: GetVaultConfigOptions): Promise<GetVaultResponse> {
    return decodeWithCodec(GetVaultResponse, await this.fetchVaultRaw(params.vaultId), 'getVaultConfig');
  }

  /**
   * Fetch only the vault protocol from defi-service. Decodes the minimal
   * `VaultDispatch` shape rather than the full `GetVaultResponse`, so callers
   * that need only the protocol are not hostage to the validity of unrelated
   * response fields (e.g. `composition[]`) they never consume.
   */
  async getVaultProtocol(params: GetVaultConfigOptions): Promise<VaultProtocol> {
    const { protocol } = decodeWithCodec(
      DefiVault.VaultDispatch,
      await this.fetchVaultRaw(params.vaultId),
      'vaultDispatch'
    );
    return protocol;
  }

  /**
   * Deposit an amount of underlying asset into a vault.
   *
   * Dispatches to the concrete, Morpho, or Aave V3 path based on vault provider.
   * The concrete path returns a pendingApproval (custodial wallet).
   * The Morpho and Aave V3 paths issue two sendMany calls (approve + deposit).
   *
   * @param params.vaultId - DeFi-service vault identifier
   * @param params.amount - amount in base units of the underlying asset
   * @param params.walletPassphrase - required for hot wallets, omit for custody
   */
  async depositToVault(params: DepositToVaultOptions): Promise<DepositResult> {
    if (!params.vaultId) {
      throw new Error('vaultId is required');
    }
    if (!params.amount) {
      throw new Error('amount is required');
    }
    this.assertDeFiSupportedWallet();

    const protocol = await this.getVaultProtocol({ vaultId: params.vaultId });

    if (protocol === VaultProtocol.CONCRETE_BTCCX) {
      return this.depositToConcreteVault(params);
    } else if (protocol === VaultProtocol.MORPHO || protocol === VaultProtocol.AAVE_V3) {
      return this.depositToErc4626Vault(params);
    } else {
      throw new Error(`Unsupported vault protocol: ${protocol}`);
    }
  }

  /**
   * Concrete BTC vault deposit path. The client BTC wallet is custodial, so
   * sendMany returns a pendingApproval rather than a signed transfer.
   * No recipients are sent — WP resolves the escrow destination server-side.
   */
  private async depositToConcreteVault(params: DepositToVaultOptions): Promise<ConcreteDepositResult> {
    const sendManyResult = await this.wallet.sendMany({
      type: 'defi-deposit',
      defiParams: {
        vaultId: params.vaultId,
        amount: params.amount,
        actionType: 'defi-deposit',
      },
      ...(params.walletPassphrase ? { walletPassphrase: params.walletPassphrase } : {}),
    });

    return this.extractConcreteDepositResult(sendManyResult);
  }

  /**
   * ERC-4626 vault deposit path (Morpho, Aave V3, ...). Issues two sendMany
   * calls (approve + deposit) and returns the operationId that links them.
   */
  private async depositToErc4626Vault(params: DepositToVaultOptions): Promise<Erc4626DepositResult> {
    // Pre-flight: a still-pending DEPOSIT for this wallet+vault means a
    // partially-completed (or in-flight) deposit — hand the caller everything
    // needed to resume it seamlessly (see ActiveOperationExistsError). A
    // pending WITHDRAW must not block a deposit, hence the type filter.
    const activeOps = await this.listOperations({
      vaultId: params.vaultId,
      walletId: this.wallet.id(),
      state: 'pending',
      type: 'DEPOSIT',
    });
    if (activeOps.operations.length > 0) {
      const op = activeOps.operations[0];
      throw new ActiveOperationExistsError({
        operationId: op.operationId,
        vaultId: op.vaultId,
        assetAmount: op.assetAmount,
      });
    }

    // Step 1: Approve txRequest via sendMany
    const approveResult = await this.wallet.sendMany({
      type: 'defiApprove',
      defiParams: {
        vaultId: params.vaultId,
        amount: params.amount,
      },
      ...(params.walletPassphrase ? { walletPassphrase: params.walletPassphrase } : {}),
    });

    const approveTxRequestId = this.extractTxRequestId(approveResult);
    const operationId = this.extractOperationId(approveResult);
    const approvePendingApprovalId = this.extractPendingApprovalId(approveResult);

    if (!operationId) {
      throw new Error('operationId not found in approve txRequest response');
    }

    // Step 2: Deposit txRequest via sendMany
    const depositResult = await this.sendDepositLeg(params, operationId, approvePendingApprovalId);
    const depositTxRequestId = this.extractTxRequestId(depositResult);
    const depositPendingApprovalId = this.extractPendingApprovalId(depositResult);

    return {
      operationId,
      txRequestIds: {
        approve: approveTxRequestId,
        deposit: depositTxRequestId,
      },
      ...((approvePendingApprovalId || depositPendingApprovalId) && {
        pendingApprovalIds: {
          ...(approvePendingApprovalId && { approve: approvePendingApprovalId }),
          ...(depositPendingApprovalId && { deposit: depositPendingApprovalId }),
        },
      }),
    };
  }

  /**
   * Issue the deposit leg of an erc4626 deposit. When Wallet Platform
   * refuses the create because the operation's approve leg has an
   * unresolved approval (hot wallets — the "D7" create-time stop in the
   * self-custody TDD), maps that one error to the typed
   * {@link DepositStoppedForApproveApprovalError} so callers render the
   * approve-approval state instead of surfacing a raw 409. Unrelated
   * errors propagate unchanged.
   */
  private async sendDepositLeg(
    params: DepositToVaultOptions,
    operationId: string,
    approvePendingApprovalId?: string
  ): Promise<Record<string, unknown>> {
    try {
      return await this.wallet.sendMany({
        type: 'defiDeposit',
        defiParams: {
          vaultId: params.vaultId,
          amount: params.amount,
          operationId,
        },
        ...(params.walletPassphrase ? { walletPassphrase: params.walletPassphrase } : {}),
      });
    } catch (e) {
      // The create-time stop: WP refuses the deposit create while the
      // operation's approve leg has an unresolved approval (hot wallets).
      // Detection is the machine-readable code in the response body
      // first, the stable message fragment second (bodies without the
      // code field).
      const result = e instanceof ApiResponseError ? (e.result as Record<string, unknown> | undefined) : undefined;
      const isDepositStoppedForApproveApproval =
        e instanceof ApiResponseError &&
        e.status === 409 &&
        (result?.code === DEPOSIT_STOPPED_APPROVE_PA_ERROR_CODE ||
          e.message.includes(DEPOSIT_STOPPED_FOR_OPEN_APPROVE_PA));
      if (isDepositStoppedForApproveApproval) {
        throw new DepositStoppedForApproveApprovalError({
          operationId,
          vaultId: params.vaultId,
          assetAmount: params.amount,
          // The resume path knows only the approve leg id (the operation
          // record carries no PA ids), so read the PA id from the 409 body
          // when the caller could not supply it.
          approvePendingApprovalId:
            approvePendingApprovalId ??
            (typeof result?.pendingApprovalId === 'string' ? result.pendingApprovalId : undefined),
          cause: e,
        });
      }
      throw e;
    }
  }

  /**
   * Resume a partially-completed deposit. Call this when the SDK process died
   * between the approve and deposit txRequest creation, or catch
   * {@link ActiveOperationExistsError} from {@link depositToVault} and pass
   * its fields straight through.
   *
   * Idempotent: for an operation that is already fully created (both legs
   * issued — e.g. a crash after both sendMany calls, still awaiting
   * approvals or on-chain confirmation), returns the existing leg ids
   * without issuing another deposit. Only an operation with no approve leg
   * at all is unrecoverable client-side and throws.
   *
   * Known limitation: the fully-created path returns leg ids only — the
   * operation record carries no pending-approval ids, so no
   * `pendingApprovalIds` are returned even when the legs are gated; callers
   * discover pending approvals via the wallet's pending-approval listing.
   *
   * Convergence loop under the D7 stop (hot wallets): while the approve leg
   * is not signed-or-later — an open PA, or approved-but-unsigned — resume
   * returns the approve-only state (an {@link ApproveOnlyResumeResult}: no
   * `txRequestIds.deposit`, and `pendingApprovalIds.approve` when the leg is
   * gated) instead of throwing. Resolve the approval and sign the approve
   * txRequest through the normal pending-approval / transaction-request
   * flows, then resume again — the deposit leg is created once the approve
   * is signed-or-later:
   *
   * ```ts
   * let result = await wallet.defi.resumeDeposit({ vaultId, operationId, walletPassphrase });
   * while (!('deposit' in result.txRequestIds)) {
   *   // e.g. render the approve screen from result.pendingApprovalIds.approve /
   *   // result.txRequestIds.approve, and re-enter resume when the user has
   *   // approved AND signed — not on a timer.
   *   await waitForApproveSigned(result.txRequestIds.approve);
   *   result = await wallet.defi.resumeDeposit({ vaultId, operationId, walletPassphrase });
   * }
   * ```
   *
   * Do not poll: every resume while the stop holds costs one operation read
   * and one refused deposit create (a 409 this SDK converts into the
   * approve-only state). Drive re-entry from approval/signing events.
   *
   * @param params.operationId - the operationId from the original depositToVault call
   * @param params.vaultId - the vault the operation belongs to (from the original call
   *   or from ActiveOperationExistsError)
   * @param params.walletPassphrase - required for hot wallets, omit for custody
   */
  async resumeDeposit(params: ResumeDepositOptions): Promise<ResumeDepositResult> {
    if (!params.vaultId || !params.operationId) {
      throw new Error('vaultId and operationId are required');
    }
    this.assertDeFiSupportedWallet();

    // Fetch the operation to get the vault and amount details
    const operation = await this.getOperation({ vaultId: params.vaultId, operationId: params.operationId });

    if (operation.vaultId !== params.vaultId) {
      throw new Error(`operation ${params.operationId} does not belong to vault ${params.vaultId}`);
    }

    if (operation.state === 'cancelled') {
      throw new Error(`operation ${params.operationId} is cancelled; nothing to resume`);
    }

    if (operation.walletId !== this.wallet.id()) {
      throw new Error(`operation ${params.operationId} does not belong to wallet ${this.wallet.id()}`);
    }

    // defi-service links the legs to the operation as (verified live):
    // associatedTxRequestId = the approve leg (set as soon as the approve leg
    // is created); txRequestId = the deposit leg (null until it is issued).
    const approveTxRequestId = operation.associatedTxRequestId;
    const depositTxRequestId = operation.txRequestId;

    if (depositTxRequestId && approveTxRequestId) {
      // Fully created already (crash after both sendMany calls, or the legs
      // are simply awaiting approvals/on-chain confirmation) — resume must
      // converge to the standard result shape, not dead-end.
      return {
        operationId: params.operationId,
        txRequestIds: {
          approve: approveTxRequestId,
          deposit: depositTxRequestId,
        },
      };
    }

    if (!approveTxRequestId) {
      throw new Error('Approve txRequest not found for this operation; cannot resume');
    }

    // Issue the deposit txRequest using the existing operation's details
    let depositResult: Record<string, unknown>;
    try {
      depositResult = await this.sendDepositLeg(
        {
          vaultId: operation.vaultId,
          amount: operation.assetAmount,
          walletPassphrase: params.walletPassphrase,
        },
        params.operationId
      );
    } catch (e) {
      // D7 stop: the approve leg is not signed-or-later yet (an open PA is
      // the concrete case), so the deposit cannot exist. Treat the stop as
      // "not yet", not an error: return the current state — approve leg
      // only — so the caller signs the approve and resumes again. Any other
      // error still propagates.
      if (e instanceof DepositStoppedForApproveApprovalError) {
        return {
          operationId: params.operationId,
          txRequestIds: {
            approve: approveTxRequestId,
          },
          // The stop error carries the approve PA id (from the 409 body when
          // the caller could not supply it) — keep it on the state so the
          // caller can render the approval to resolve without an extra fetch.
          ...(e.approvePendingApprovalId && {
            pendingApprovalIds: { approve: e.approvePendingApprovalId },
          }),
        };
      }
      throw e;
    }

    const depositPendingApprovalId = this.extractPendingApprovalId(depositResult);

    return {
      operationId: params.operationId,
      txRequestIds: {
        approve: approveTxRequestId,
        deposit: this.extractTxRequestId(depositResult),
      },
      ...(depositPendingApprovalId && { pendingApprovalIds: { deposit: depositPendingApprovalId } }),
    };
  }

  /**
   * Get the current state of a DeFi operation from the vault-scoped
   * defi-service route.
   *
   * @param params.vaultId - the vault the operation belongs to
   * @param params.operationId - the operation to retrieve
   */
  async getOperation(params: GetOperationOptions): Promise<DefiOperation> {
    if (!params.vaultId || !params.operationId) {
      throw new Error('vaultId and operationId are required');
    }

    return await this.bitgo
      .get(this.bitgo.microservicesUrl(`${this.operationsUrl(params.vaultId)}/${params.operationId}`))
      .set('enterprise-id', this.wallet.toJSON().enterprise)
      .result();
  }

  /**
   * List operations for a vault from the vault-scoped defi-service route.
   *
   * @param params.vaultId - vault to list operations for
   * @param params.walletId - optional wallet filter
   * @param params.state - optional state filter (pending | completed | cancelled)
   * @param params.type - optional type filter (DEPOSIT | WITHDRAW)
   * @param params.limit - page size
   * @param params.nextCursor - pagination cursor from a previous response
   */
  async listOperations(params: ListOperationsOptions): Promise<DefiOperationListResult> {
    if (!params.vaultId) {
      throw new Error('vaultId is required');
    }

    const query: Record<string, string | number> = {};
    if (params.walletId) query.walletId = params.walletId;
    if (params.state) query.state = params.state;
    if (params.type) query.type = params.type;
    if (params.limit) query.limit = params.limit;
    if (params.nextCursor) query.nextCursor = params.nextCursor;

    return await this.bitgo
      .get(this.bitgo.microservicesUrl(this.operationsUrl(params.vaultId)))
      .query(query)
      .set('enterprise-id', this.wallet.toJSON().enterprise)
      .result();
  }

  /**
   * Withdraw vault shares from a DeFi vault.
   *
   * Issues a single sendMany call (defiWithdraw) and returns the operationId
   * and txRequestId. The operation the caller observes transitions through the
   * API states `pending → completed | cancelled` (lowercase).
   *
   * @param params.vaultId - DeFi-service vault identifier
   * @param params.amount - amount in base units of the vault share token
   * @param params.walletPassphrase - required for hot wallets, omit for custody
   */
  async withdrawFromVault(params: WithdrawFromVaultOptions): Promise<WithdrawResult> {
    if (!params.vaultId) {
      throw new Error('vaultId is required');
    }
    if (!params.amount) {
      throw new Error('amount is required');
    }
    this.assertDeFiSupportedWallet();

    const withdrawResult = await this.wallet.sendMany({
      type: 'defiWithdraw',
      defiParams: {
        vaultId: params.vaultId,
        amount: params.amount,
      },
      ...(params.walletPassphrase ? { walletPassphrase: params.walletPassphrase } : {}),
    });

    const txRequestId = this.extractTxRequestId(withdrawResult);
    const operationId = this.extractOperationId(withdrawResult);

    if (!operationId) {
      throw new Error('operationId not found in withdraw txRequest response');
    }

    const pendingApprovalId = this.extractPendingApprovalId(withdrawResult);
    return { operationId, txRequestId, ...(pendingApprovalId && { pendingApprovalId }) };
  }

  /**
   * Wrap native currency into its canonical wrapped-native ERC-20
   * (ETH → WETH via the WETH9 `deposit()` call).
   *
   * A thin orchestrator over a single sendMany, like {@link withdrawFromVault}.
   * WP builds the calldata and resolves the WETH9 address server-side from the
   * vault binding; the SDK only forwards vaultId and amount.
   *
   * @param params.vaultId - DeFi-service vault identifier. Required in v1: binding
   *   the wrap to a vault is what supplies the per-enterprise authorization gate
   *   and the address-whitelist path server-side (TDD §3.6). M7 makes it optional,
   *   which is backward-compatible.
   * @param params.amount - amount in base units of the native coin (18dp for ETH)
   * @param params.walletPassphrase - required for hot wallets, omit for custody
   */
  async wrap(params: WrapOptions): Promise<WrapResult> {
    return this.sendWrapIntent('wrapNative', params);
  }

  /**
   * Unwrap the canonical wrapped-native ERC-20 back to native currency
   * (WETH → ETH via the WETH9 `withdraw(uint256)` call).
   *
   * @param params.vaultId - DeFi-service vault identifier (see {@link wrap})
   * @param params.amount - amount in base units of the wrapped token (18dp for WETH)
   * @param params.walletPassphrase - required for hot wallets, omit for custody
   */
  async unwrap(params: WrapOptions): Promise<WrapResult> {
    return this.sendWrapIntent('unwrapNative', params);
  }

  // ── Internal helpers ────────────────────────────────────────────────

  /**
   * Shared body of {@link wrap} and {@link unwrap} — the two differ only in the
   * sendMany type they issue.
   *
   * Deliberately does not call {@link extractOperationId}: no operation is minted
   * for wrap/unwrap in v1, so it would only ever return undefined. Operation
   * tracking arrives in milestone M5.
   */
  private async sendWrapIntent(type: 'wrapNative' | 'unwrapNative', params: WrapOptions): Promise<WrapResult> {
    // Cold wallets can neither sign client-side nor be signed server-side —
    // reject before the amount/EVM validation or any network call.
    this.assertDeFiSupportedWallet();
    const vaultId = params.vaultId?.trim();
    if (!vaultId) {
      throw new Error('vaultId is required');
    }
    // The downstream BigIntFromString codec (wallet.ts) accepts anything JS's BigInt() constructor
    // does - negative amounts, hex strings like '0xabc', and zero - and this amount forwards
    // straight into a value-moving WETH9 deposit()/withdraw() call. Require a positive unsigned
    // decimal integer string here; zero is deliberately rejected too, since a zero-amount wrap/
    // unwrap has no on-chain effect but would still spend gas.
    if (!params.amount || !/^\d+$/.test(params.amount) || BigInt(params.amount) === 0n) {
      throw new Error('amount must be a positive unsigned decimal integer string');
    }
    // Wrapped-native vaults (WETH9 deposit()/withdraw()) only exist on EVM chains. Fail fast here
    // instead of letting an unsupported coin reach wallet-platform and return an opaque prebuild error.
    if (!this.wallet.baseCoin.getConfig().features.includes(CoinFeature.EVM_COIN)) {
      throw new Error(`wrap/unwrap is not supported for ${this.wallet.baseCoin.getFamily()} wallets`);
    }

    const result = await this.wallet.sendMany({
      type,
      defiParams: {
        vaultId,
        amount: params.amount,
      },
      ...(params.walletPassphrase ? { walletPassphrase: params.walletPassphrase } : {}),
    });

    return { txRequestId: this.extractTxRequestId(result) };
  }

  /**
   * Extract txRequestId from a sendMany result.
   * sendMany returns different shapes depending on wallet type:
   * - TSS full: { txRequest: { txRequestId } } or { pendingApproval, txRequest }
   * - TSS lite: result from tssUtils.sendTxRequest
   */
  private extractTxRequestId(sendManyResult: Record<string, unknown>): string {
    const txRequest = sendManyResult.txRequest as Record<string, unknown> | undefined;
    if (txRequest?.txRequestId) {
      return txRequest.txRequestId as string;
    }
    if (sendManyResult.txRequestId) {
      return sendManyResult.txRequestId as string;
    }
    throw new Error('txRequestId not found in sendMany response');
  }

  /**
   * DeFi vault flows require a wallet that can either sign client-side (hot
   * TSS) or be signed server-side (custodial/custody). Cold wallets can do
   * neither — reject before any network call. Read-only methods stay
   * unguarded: inspecting positions from any wallet is harmless.
   *
   * Keys off wallet type only. The isCold boolean on wallet data must NOT be
   * used: custodial wallets also report isCold: true (their keys are held in
   * cold custody), yet they sign server-side and are fully supported.
   */
  private assertDeFiSupportedWallet(): void {
    if (this.wallet.toJSON().type === 'cold') {
      throw new Error('DeFi vault flows are not supported for cold wallets');
    }
  }

  /**
   * Extract the pendingApproval id from a sendMany result, if the leg was
   * gated by wallet policy. Absent for un-gated legs — callers keep their
   * exact un-gated result shape.
   */
  private extractPendingApprovalId(sendManyResult: Record<string, unknown>): string | undefined {
    const pendingApproval = sendManyResult.pendingApproval as Record<string, unknown> | undefined;
    return pendingApproval?.id as string | undefined;
  }

  /**
   * Extract operationId from a sendMany result.
   *
   * The WP writes the defi-service-minted operationId into the built
   * transaction's `coinSpecific` (alongside `assignedNonce`), not into the
   * intent. Read it from there: the `full` apiVersion surfaces it at
   * `transactions[0].unsignedTx.coinSpecific.operationId`, the `lite` version
   * at `unsignedTxs[0].coinSpecific.operationId`. Fall back to
   * `intent.operationId` for forward-compat in case the WP later also
   * populates the intent.
   */
  private extractOperationId(sendManyResult: Record<string, unknown>): string | undefined {
    const txRequest = sendManyResult.txRequest as Record<string, unknown> | undefined;
    if (!txRequest) {
      return undefined;
    }

    // full apiVersion: transactions[0].unsignedTx.coinSpecific.operationId
    const transactions = txRequest.transactions as Array<Record<string, unknown>> | undefined;
    const fullUnsignedTx = transactions?.[0]?.unsignedTx as Record<string, unknown> | undefined;
    const fullCoinSpecific = fullUnsignedTx?.coinSpecific as Record<string, unknown> | undefined;
    if (fullCoinSpecific?.operationId) {
      return fullCoinSpecific.operationId as string;
    }

    // lite apiVersion: unsignedTxs[0].coinSpecific.operationId
    const unsignedTxs = txRequest.unsignedTxs as Array<Record<string, unknown>> | undefined;
    const liteCoinSpecific = unsignedTxs?.[0]?.coinSpecific as Record<string, unknown> | undefined;
    if (liteCoinSpecific?.operationId) {
      return liteCoinSpecific.operationId as string;
    }

    // forward-compat: intent.operationId (in case the WP later populates the intent)
    const intent = txRequest.intent as Record<string, unknown> | undefined;
    return intent?.operationId as string | undefined;
  }

  /**
   * Extracts {@link ConcreteDepositResult} from a custodial sendMany response.
   * Concrete BTC deposits return a `pendingApproval` instead of a txRequest —
   * throws if `pendingApproval.id` is absent, indicating an unexpected shape.
   */
  private extractConcreteDepositResult(sendManyResult: Record<string, unknown>): ConcreteDepositResult {
    const SendManyConcreteResponse = t.type({
      pendingApproval: t.intersection([t.type({ id: t.string }), t.partial({ state: t.string })]),
    });
    const decoded = decodeWithCodec(SendManyConcreteResponse, sendManyResult, 'defi-deposit sendMany response');
    return {
      pendingApprovalId: decoded.pendingApproval.id,
      state: decoded.pendingApproval.state ?? 'awaitingSignature',
    };
  }

  private operationsUrl(vaultId: string): string {
    return `/api/defi-service/v1/vaults/${vaultId}/operations`;
  }
}
