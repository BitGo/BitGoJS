// FlareNetwork interface for Flare-family chains
export interface FlareNetwork extends BaseNetwork {
  name: string;
  family: CoinFamily;
  explorerUrl: string;
  accountExplorerUrl: string;
  chainId?: number;
  nativeCoinOperationHashPrefix?: string;
  batcherContractAddress?: string;
  forwarderFactoryAddress?: string;
  forwarderImplementationAddress?: string;
  blockchainID: string;
  cChainBlockchainID: string;
  networkID: number;
  hrp: string;
  alias: string;
  assetId: string;
  vm?: string;
  txFee: string;
  minImportToPFee: string;
  maxImportFee: string;
  createSubnetTx?: string;
  createChainTx?: string;
  creationTxFee?: string;
  minConsumption?: string;
  maxConsumption?: string;
  maxSupply?: string;
  minStake: string;
  minStakeDuration?: string;
  maxStakeDuration?: string;
  minDelegationStake?: string;
  minDelegationFee?: string;
  flarePublicUrl?: string;
  baseTxFee?: string;
  createAssetTxFee?: string;
  createSubnetTxFee?: string;
  transformSubnetTxFee?: string;
  createBlockchainTxFee?: string;
  addPrimaryNetworkValidatorFee?: string;
  addPrimaryNetworkDelegatorFee?: string;
  addSubnetValidatorFee?: string;
  addSubnetDelegatorFee?: string;
  xChainBlockchainID?: string;
}

import { CoinFamily } from './base';

export enum NetworkType {
  MAINNET = 'mainnet',
  TESTNET = 'testnet',
}

export abstract class BaseNetwork {
  public abstract readonly name: string;
  public abstract readonly type: NetworkType;
  public abstract readonly family: CoinFamily;
  public abstract readonly explorerUrl: string | undefined;
}

export interface UtxoNetwork extends BaseNetwork {
  // Network name as defined in @bitgo/utxo-lib networks.ts
  utxolibName: string;
  paygoAddressAttestationPubkey?: string;
}

export interface LightningNetwork extends UtxoNetwork {
  /**
   * The public key of the Lightning service, used for deriving the shared Elliptic Curve Diffie-Hellman (ECDH) secret
   * between the user's extended private key and the Lightning service. This key facilitates secure communication
   * by enabling the creation of a shared secret for encryption and decryption of data.
   */
  lightningServicePubKey: string;
  /**
   * The public key of the middleware service, used for deriving the shared Elliptic Curve Diffie-Hellman (ECDH) secret
   * between the user's extended private key and the middleware service.
   */
  middlewarePubKey: string;
  /**
   * The public key of the TAT service, used for deriving the shared Elliptic Curve Diffie-Hellman (ECDH) secret
   * between the user's extended private key and the TAT service.
   */
  tatPubKey: string;
}

export interface AdaNetwork extends BaseNetwork {
  // Network name as defined in @bitgo/utxo-lib networks.ts
  // maybe add network identifier / magic network number
  utxolibName: string;
  poolDeposit: number;
  stakeKeyDeposit: number;
  maxValueSize: number;
  maxTransactionSize: number;
  coinsPerUtxoWord: number;
  // bech32 HRP of Shelley payment addresses (CIP-5): `addr` on mainnet,
  // `addr_test` on testnet. Same concept as the cosmos-family
  // AccountNetwork.addressPrefix, but Cardano networks are AdaNetwork, not
  // AccountNetwork. Consumers strip it before address comparisons.
  addressPrefix?: string;
}

export interface AvalancheNetwork extends BaseNetwork {
  readonly alias: string;
  readonly blockchainID: string;
  readonly cChainBlockchainID: string;
  readonly networkID: number;
  readonly hrp: string;
  readonly vm: string;
  readonly creationTxFee: string;
  readonly createSubnetTx: string;
  readonly createChainTx: string;
  readonly minConsumption: string;
  readonly maxConsumption: string;
  readonly maxSupply: string;
  readonly minStake: string;
  readonly minStakeDuration: string;
  readonly maxStakeDuration: string;
  readonly minDelegationStake: string;
  readonly minDelegationFee: string;
  // current valid asset id is AVAX
  readonly avaxAssetID: string;
  readonly txFee: string;
  readonly maxImportFee: string; // 0.01 AVAX
}

export interface AccountNetwork extends BaseNetwork {
  // some chains pay fees via an enterprise gas task. The account explorer url
  // is a url that can be used to look up the account for the gas tank on-chain.
  readonly accountExplorerUrl?: string;
  readonly blockExplorerUrl?: string;
  // bech32 HRP for chains that use one (e.g. Cosmos-family coins)
  readonly addressPrefix?: string;
  // Literal prefix shared by every address on the network, with no checksum or encoding
  // (e.g. Hedera account IDs `0.0.<num>`: shard.realm). NOT a bech32 HRP, see addressPrefix.
  readonly constantAddressPrefix?: string;
}

export interface CosmosNetwork extends AccountNetwork {
  readonly addressPrefix: string;
  readonly validatorPrefix: string;
  readonly denom: string;
  readonly gasAmount: string;
  readonly gasLimit: number;
  readonly validDenoms: string[];
}

/**
 * Specification name type of the chain. Used in setting up the registry
 */
export type PolkadotSpecNameType = 'kusama' | 'polkadot' | 'westend' | 'statemint' | 'statemine' | 'westmint';

export type SubstrateSpecNameType =
  | 'kusama'
  | 'polkadot'
  | 'westend'
  | 'statemint'
  | 'statemine'
  | 'node-subtensor'
  | 'polymesh_testnet'
  | 'polymesh_mainnet';

export interface DotNetwork extends AccountNetwork {
  // some chains pay fees via an enterprise gas task. The account explorer url
  // is a url that can be used to look up the account for the gas tank on-chain.
  readonly specName: PolkadotSpecNameType;
  readonly genesisHash: string;
  readonly specVersion: number;
  readonly chainName: string;
  readonly txVersion: number;
}

export interface PolyxNetwork extends AccountNetwork {
  readonly specName: SubstrateSpecNameType;
  readonly genesisHash: string;
  readonly specVersion: number;
  readonly chainName: string;
  readonly txVersion: number;
  readonly v8SpecVersion: number;
  readonly v8TxVersion: number;
}

export interface EthereumNetwork extends AccountNetwork {
  // unique chain id used for replay-protecting transactions
  readonly chainId: number;
  readonly batcherContractAddress?: string;
  // forwarder configuration addresses used for calculating forwarder version 1 addresses
  readonly forwarderFactoryAddress?: string;
  readonly forwarderImplementationAddress?: string;
  readonly walletV2ForwarderFactoryAddress?: string;
  readonly walletV2ForwarderImplementationAddress?: string;
  readonly walletV4ForwarderFactoryAddress?: string;
  readonly walletV4ForwarderImplementationAddress?: string;
  readonly walletFactoryAddress?: string;
  readonly walletImplementationAddress?: string;
  readonly walletV2FactoryAddress?: string;
  readonly walletV2ImplementationAddress?: string;
  readonly walletV4FactoryAddress?: string;
  readonly walletV4ImplementationAddress?: string;
  readonly nativeCoinOperationHashPrefix?: string;
  readonly tokenOperationHashPrefix?: string;
  // Zama fhEVM ACL contract address — required for ERC-7984 confidential token delegation
  readonly zamaAclContractAddress?: string;
  // BitGo enterprise viewing key address (the ERC-7984 decryption delegate). When pinned,
  // enable-token verification binds every delegation's delegate to this address (CECHO-2720).
  readonly zamaViewingKeyAddress?: string;
}

export interface TronNetwork extends AccountNetwork {
  maxFeeLimit: string;
  contractCallFeeLimit: string;
}

export interface StacksNetwork extends AccountNetwork {
  readonly sendmanymemoContractAddress: string;
  readonly stakingContractAddress: string;
  readonly sbtcWithdrawalContractAddress: string;
  /**
   * Chain ID carried in the serialized transaction (bytes 1-4). Omitted for the stock Stacks
   * mainnet/testnet deployments, whose chain ID is implied by the network type.
   */
  readonly chainId?: number;
  /** Transaction version byte. Omitted for the stock Stacks mainnet/testnet deployments. */
  readonly transactionVersion?: number;
  /**
   * Non-canonical staking contract pairs (name + address) this network accepts **in addition to**
   * the canonical `stakingContractAddress`. Pair-scoped on purpose: a bare address would let a
   * canonical name (e.g. `pox-4`) bind to a third-party deployer. Temporary test-contract
   * allowance, self-expiring via `expiresAt`; remove together with the test contract.
   */
  readonly allowedStakingContracts?: ReadonlyArray<{ name: string; address: string; expiresAt?: string }>;
}

// eslint-disable-next-line @typescript-eslint/no-empty-interface
export interface OfcNetwork extends BaseNetwork {}

abstract class Mainnet extends BaseNetwork {
  type = NetworkType.MAINNET;
}

abstract class Testnet extends BaseNetwork {
  type = NetworkType.TESTNET;
}

class Algorand extends Mainnet implements AccountNetwork {
  name = 'Algorand';
  family = CoinFamily.ALGO;
  explorerUrl = 'https://allo.info/tx/';
}

class AlgorandTestnet extends Testnet implements AccountNetwork {
  name = 'AlgorandTestnet';
  family = CoinFamily.ALGO;
  explorerUrl = 'https://testnet.explorer.perawallet.app/tx/';
}

class Ada extends Mainnet implements AdaNetwork {
  name = 'AdaCardano';
  family = CoinFamily.ADA;
  utxolibName = 'cardano';
  addressPrefix = 'addr';
  poolDeposit = 500000000;
  stakeKeyDeposit = 2000000;
  explorerUrl = 'https://cardanoscan.io/transaction/';
  accountExplorerUrl = 'https://cardanoscan.io/address/';
  coinsPerUtxoWord = 34482;
  maxTransactionSize = 8000;
  maxValueSize = 4000;
}

class AdaTestnet extends Testnet implements AdaNetwork {
  name = 'AdaCardanoTestnet';
  family = CoinFamily.ADA;
  utxolibName = 'cardanoTestnet';
  addressPrefix = 'addr_test';
  explorerUrl = 'https://preprod.cardanoscan.io/transaction/';
  accountExplorerUrl = 'https://preprod.cardanoscan.io/address/';
  coinsPerUtxoWord = 34482;
  maxTransactionSize = 8000;
  maxValueSize = 4000;
  poolDeposit = 500000000;
  stakeKeyDeposit = 2000000;
}

class Apt extends Mainnet implements AccountNetwork {
  name = 'Apt';
  family = CoinFamily.APT;
  explorerUrl = 'https://explorer.aptoslabs.com/txn/?network=mainnet';
  accountExplorerUrl = 'https://explorer.aptoslabs.com/account/?network=mainnet';
  blockExplorerUrl = 'https://explorer.aptoslabs.com/block/?network=mainnet';
}

class AptTestnet extends Testnet implements AccountNetwork {
  name = 'Testnet Apt';
  family = CoinFamily.APT;
  explorerUrl = 'https://explorer.aptoslabs.com/txn/?network=testnet';
  accountExplorerUrl = 'https://explorer.aptoslabs.com/account/?network=testnet';
  blockExplorerUrl = 'https://explorer.aptoslabs.com/block/?network=testnet';
}

class Icp extends Mainnet implements AccountNetwork {
  name = 'Internet Computer';
  family = CoinFamily.ICP;
  explorerUrl = 'https://dashboard.internetcomputer.org/transaction/';
  accountExplorerUrl = 'https://dashboard.internetcomputer.org/account/';
}

class IcpTestnet extends Testnet implements AccountNetwork {
  name = 'Testnet Internet Computer';
  family = CoinFamily.ICP;
  explorerUrl = 'https://dashboard.internetcomputer.org/transaction/'; // ICP testnet explorer is not available, so using mainnet explorer
  accountExplorerUrl = 'https://dashboard.internetcomputer.org/account/';
}

export class KaspaMainnet extends Mainnet implements AccountNetwork {
  name = 'Kaspa';
  family = CoinFamily.KASPA;
  explorerUrl = 'https://explorer.kaspa.org/txs/';
  accountExplorerUrl = 'https://explorer.kaspa.org/addresses/';
}

export class KaspaTestnet extends Testnet implements AccountNetwork {
  name = 'Testnet Kaspa';
  family = CoinFamily.KASPA;
  explorerUrl = 'https://explorer-tn10.kaspa.org/txs/';
  accountExplorerUrl = 'https://explorer-tn10.kaspa.org/addresses/';
}

class Arbitrum extends Mainnet implements EthereumNetwork {
  name = 'Arbitrum';
  family = CoinFamily.ARBETH;
  explorerUrl = 'https://arbiscan.io/tx/';
  accountExplorerUrl = 'https://arbiscan.io/address/';
  chainId = 42161;
  nativeCoinOperationHashPrefix = '42161';
  tokenOperationHashPrefix = '42161-ERC20';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
  walletFactoryAddress = '0x809ee567e413543af1caebcdb247f6a67eafc8dd';
  walletImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
}

class ArbitrumTestnet extends Testnet implements EthereumNetwork {
  name = 'ArbitrumTestnet';
  family = CoinFamily.ARBETH;
  explorerUrl = 'https://sepolia.arbiscan.io/tx/';
  accountExplorerUrl = 'https://sepolia.arbiscan.io/address/';
  chainId = 421614;
  nativeCoinOperationHashPrefix = '421614';
  tokenOperationHashPrefix = '421614-ERC20';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
  walletFactoryAddress = '0x809ee567e413543af1caebcdb247f6a67eafc8dd';
  walletImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
}

class AvalancheC extends Mainnet implements AccountNetwork {
  // https://docs.avax.network/build/tutorials/smart-contracts/deploy-a-smart-contract-on-avalanche-using-remix-and-metamask#avalanche-mainnet-settings
  name = 'AvalancheC';
  family = CoinFamily.AVAXC;
  explorerUrl = 'https://subnets.avax.network/c-chain/tx/';
  accountExplorerUrl = 'https://subnets.avax.network/c-chain/address/';
  chainId = 43114;
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
}

class AvalancheCTestnet extends Testnet implements AccountNetwork {
  // https://docs.avax.network/build/tutorials/smart-contracts/deploy-a-smart-contract-on-avalanche-using-remix-and-metamask#avalanche-mainnet-settings
  name = 'AvalancheCTestnet';
  family = CoinFamily.AVAXC;
  explorerUrl = 'https://subnets-test.avax.network/c-chain/tx/';
  accountExplorerUrl = 'https://subnets-test.avax.network/c-chain/address/';
  chainId = 43113;
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
}

class AvalancheP extends Mainnet implements AvalancheNetwork {
  name = 'AvalancheP';
  family = CoinFamily.AVAXP;
  explorerUrl = 'https://subnets.avax.network/p-chain/tx/';
  accountExplorerUrl = 'https://subnets.avax.network/p-chain/address/';
  blockchainID = '11111111111111111111111111111111LpoYY';
  cChainBlockchainID = '2q9e4r6Mu3U68nU1fYjgbR6JvwrRx36CohpAX5UQxse55x1Q5';
  avaxAssetID = 'FvwEAhmxKfeiG8SnEvq42hc6whRyY3EFYAvebMqDNDGCgxN5Z';
  networkID = 1;
  hrp = 'avax';
  alias = 'P';
  vm = 'platformvm';
  txFee = '1000000'; // 1 MILLIAVAX
  maxImportFee = '10000000'; // 0.01 AVAX
  createSubnetTx = '1000000000'; // 1 AVAX
  createChainTx = '1000000000'; // 1 AVAX
  creationTxFee = '10000000'; // 1 CENTIAVAX
  minConsumption = '0.1';
  maxConsumption = '0.12';
  maxSupply = '720000000000000000'; // 720 mil tokens
  minStake = '2000000000000'; // 2000 AVAX
  minStakeDuration = '1209600'; // 2 weeks
  maxStakeDuration = '31536000'; // 1 year
  minDelegationStake = '25000000000'; // 25 AVAX
  minDelegationFee = '2';
}

class AvalanchePTestnet extends Testnet implements AvalancheNetwork {
  name = 'AvalanchePTestnet';
  family = CoinFamily.AVAXP;
  explorerUrl = 'https://subnets-test.avax.network/p-chain/tx/';
  accountExplorerUrl = 'https://subnets-test.avax.network/p-chain/address/';
  blockchainID = '11111111111111111111111111111111LpoYY';
  cChainBlockchainID = 'yH8D7ThNJkxmtkuv2jgBa4P1Rn3Qpr4pPr7QYNfcdoS6k6HWp';
  avaxAssetID = 'U8iRqJoiJm8xZHAacmvYyZVwqQx6uDNtQeP3CQ6fcgQk3JqnK';
  networkID = 5;
  alias = 'P';
  hrp = 'fuji';
  vm = 'platformvm';
  txFee = '1000000'; // 1 MILLIAVAX
  maxImportFee = '10000000'; // 0.01 AVAX
  createSubnetTx = '1000000000'; // 1 AVAX
  createChainTx = '1000000000'; // 1 AVAX
  creationTxFee = '10000000'; // 1 CENTIAVAX
  minConsumption = '0.1';
  maxConsumption = '0.12';
  maxSupply = '720000000000000000'; // 720 mil tokens
  minStake = '1000000000'; // 1 AVAX
  minStakeDuration = '86400'; // 1 day
  maxStakeDuration = '31536000'; // 1 year
  minDelegationStake = '1000000000'; // 1 AVAX
  minDelegationFee = '2';
}

class BinanceSmartChain extends Mainnet implements EthereumNetwork {
  name = 'BinanceSmartChain';
  family = CoinFamily.BSC;
  explorerUrl = 'https://bscscan.com/tx/';
  accountExplorerUrl = 'https://bscscan.com/address/';
  chainId = 56;
  nativeCoinOperationHashPrefix = '56';
  tokenOperationHashPrefix = '56-ERC20';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
}

class BinanceSmartChainTestnet extends Testnet implements EthereumNetwork {
  name = 'BinanceSmartChainTestnet';
  family = CoinFamily.BSC;
  explorerUrl = 'https://testnet.bscscan.com/tx/';
  accountExplorerUrl = 'https://testnet.bscscan.com/address/';
  chainId = 97;
  nativeCoinOperationHashPrefix = '97';
  tokenOperationHashPrefix = '97-ERC20';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
}

class OpBNB extends Mainnet implements EthereumNetwork {
  name = 'OpBNB';
  family = CoinFamily.OPBNB;
  explorerUrl = 'https://opbnbscan.com/tx/';
  accountExplorerUrl = 'https://opbnbscan.com/address/';
  chainId = 204;
  nativeCoinOperationHashPrefix = '204';
  tokenOperationHashPrefix = '204-ERC20';
}

class OpBNBTestnet extends Testnet implements EthereumNetwork {
  name = 'OpBNBTestnet';
  family = CoinFamily.OPBNB;
  explorerUrl = 'https://testnet.opbnbscan.com/tx/';
  accountExplorerUrl = 'https://testnet.opbnbscan.com/address/';
  chainId = 5611;
  nativeCoinOperationHashPrefix = '5611';
  tokenOperationHashPrefix = '5611-ERC20';
}

class Fantom extends Mainnet implements EthereumNetwork {
  name = 'Fantom';
  family = CoinFamily.FANTOM;
  explorerUrl = 'https://explorer.fantom.network/transactions/';
  accountExplorerUrl = 'https://explorer.fantom.network/address/';
  chainId = 250;
  nativeCoinOperationHashPrefix = '250';
  tokenOperationHashPrefix = '250-ERC20';
}

class FantomTestnet extends Testnet implements EthereumNetwork {
  name = 'FantomTestnet';
  family = CoinFamily.FANTOM;
  explorerUrl = 'https://explorer.fantom.network/transactions/';
  accountExplorerUrl = 'https://explorer.fantom.network/address/';
  chainId = 4002;
  nativeCoinOperationHashPrefix = '4002';
  tokenOperationHashPrefix = '4002-ERC20';
}

class Cotieth extends Mainnet implements EthereumNetwork {
  name = 'Cotieth';
  family = CoinFamily.COTIETH;
  explorerUrl = 'https://mainnet.cotiscan.io/tx/';
  accountExplorerUrl = 'https://mainnet.cotiscan.io/address/';
  chainId = 2632500;
  nativeCoinOperationHashPrefix = '2632500';
  tokenOperationHashPrefix = '2632500-ERC20';
}

class CotiethTestnet extends Testnet implements EthereumNetwork {
  name = 'CotiethTestnet';
  family = CoinFamily.COTIETH;
  explorerUrl = 'https://testnet.cotiscan.io/tx/';
  accountExplorerUrl = 'https://testnet.cotiscan.io/address/';
  chainId = 7082400;
  nativeCoinOperationHashPrefix = '7082400';
  tokenOperationHashPrefix = '7082400-ERC20';
}

class LightningBitcoin extends Mainnet implements LightningNetwork {
  name = 'LightningBitcoin';
  family = CoinFamily.LNBTC;
  utxolibName = 'bitcoin';
  explorerUrl = 'https://mempool.space/lightning';
  lightningServicePubKey = '0338508686f978ceffd7ce05404041b1a5b4f75a39bc92a6d355240ccc081f763e';
  middlewarePubKey = '020d52f6458b17b565bc03516568d1a65c8cbd131ce03f2207567e4cd3322e82f3';
  tatPubKey = '03953da20068c096858d3cca60f8c5b0e5a2f5d0383ecf9b6ab392d71e4f3e72df';
}

class LightningBitcoinTestnet extends Testnet implements LightningNetwork {
  name = 'LightningBitcoinTestnet';
  family = CoinFamily.LNBTC;
  utxolibName = 'testnet';
  explorerUrl = 'https://mempool.space/testnet/lightning';
  lightningServicePubKey = '024055021db1e7f019ebb783ab0b0810c21a819207d4cb1ec4a6e2150ac07f1482';
  middlewarePubKey = '027cb3bc6b49fc385d282b42a7be232a94ffcbaffc7818b603b17722582bbf539b';
  tatPubKey = '02e747c99c371eac9c14fb19913bec8a0e3e46e35ab1a45878e5b9afbb69899c1e';
}

class Bitcoin extends Mainnet implements UtxoNetwork {
  name = 'Bitcoin';
  family = CoinFamily.BTC;
  utxolibName = 'bitcoin';
  explorerUrl = 'https://mempool.space/tx/';
}

class BitcoinTestnet extends Testnet implements UtxoNetwork {
  name = 'BitcoinTestnet';
  family = CoinFamily.BTC;
  utxolibName = 'testnet';
  explorerUrl = 'https://mempool.space/testnet/tx/';
  // Add our pubkey for our paygo wallet
  paygoAddressAttestationPubkey =
    'xpub6BKRgmCPX5oQiJgJ6Vq6BF8tDvZhwQki5dVVQohckK2ZJXtxj8K6M9pavLwt9piW33hZz17SWmG8QWsjJ1tHdde2Fs5UA3DFbApCtbdaGKn';
}

class BitcoinPublicSignet extends Testnet implements UtxoNetwork {
  name = 'BitcoinPublicSignet';
  family = CoinFamily.BTC;
  utxolibName = 'bitcoinPublicSignet';
  explorerUrl = 'https://mempool.space/signet/tx/';
}

class BitcoinTestnet4 extends Testnet implements UtxoNetwork {
  name = 'BitcoinTestnet4';
  family = CoinFamily.BTC;
  utxolibName = 'bitcoinTestnet4';
  explorerUrl = 'https://mempool.space/testnet4/tx/';
}

class BitcoinBitGoSignet extends Testnet implements UtxoNetwork {
  name = 'BitcoinBitGoSignet';
  family = CoinFamily.BTC;
  utxolibName = 'bitcoinBitGoSignet';
  explorerUrl = 'https://mempool.space/notanetwork/tx/';
}

class BitcoinStx extends Testnet implements UtxoNetwork {
  name = 'BitcoinStx';
  family = CoinFamily.BTC;
  // Stacks regtest uses testnet transaction semantics in utxo-lib.
  utxolibName = 'testnet';
  explorerUrl = undefined;
}

class BitcoinStxPrivate1 extends BitcoinStx {
  name = 'BitcoinStxPrivate1';
  // Stacks private-1 regtest uses testnet transaction semantics in utxo-lib.
}

class BitcoinStxSignet extends Testnet implements UtxoNetwork {
  name = 'BitcoinStxSignet';
  family = CoinFamily.BTC;
  // Stacks staking-testnet runs on a private Bitcoin signet (BIP-325) with testnet address encoding.
  utxolibName = 'bitcoinPublicSignet';
  explorerUrl = undefined;
}

class BitcoinCash extends Mainnet implements UtxoNetwork {
  name = 'BitcoinCash';
  family = CoinFamily.BCH;
  utxolibName = 'bitcoincash';
  explorerUrl = 'https://www.blockchain.com/bch/tx/';
}

class BitcoinCashTestnet extends Testnet implements UtxoNetwork {
  name = 'BitcoinCashTestnet';
  family = CoinFamily.BCH;
  utxolibName = 'bitcoincashTestnet';
  explorerUrl = 'https://tbch.loping.net/tx/';
}
class BitcoinSV extends Mainnet implements UtxoNetwork {
  name = 'BitcoinSV';
  family = CoinFamily.BSV;
  utxolibName = 'bitcoinsv';
  explorerUrl = 'https://blockchair.com/bitcoin-sv/transaction/';
}

class BitcoinSVTestnet extends Testnet implements UtxoNetwork {
  name = 'BitcoinSVTestnet';
  family = CoinFamily.BSV;
  utxolibName = 'bitcoinsvTestnet';
  explorerUrl = undefined;
}

class BitcoinGold extends Mainnet implements UtxoNetwork {
  name = 'BitcoinGold';
  family = CoinFamily.BTG;
  utxolibName = 'bitcoingold';
  explorerUrl = 'https://btgexplorer.com/tx/';
}

class BitcoinGoldTestnet extends Testnet implements UtxoNetwork {
  name = 'BitcoinGoldTestnet';
  family = CoinFamily.BTG;
  utxolibName = 'bitcoingoldTestnet';
  explorerUrl = undefined;
}

class Dash extends Mainnet implements UtxoNetwork {
  name = 'Dash';
  family = CoinFamily.DASH;
  utxolibName = 'dash';
  explorerUrl = 'https://insight.dashevo.org/insight/tx/';
}

class DashTestnet extends Testnet implements UtxoNetwork {
  name = 'DashTestnet';
  family = CoinFamily.DASH;
  utxolibName = 'dashTest';
  explorerUrl = 'https://testnet-insight.dashevo.org/insight/tx/';
}

class Dogecoin extends Mainnet implements UtxoNetwork {
  name = 'Dogecoin';
  family = CoinFamily.DOGE;
  utxolibName = 'dogecoin';
  explorerUrl = 'https://blockchair.com/dogecoin/transaction/';
}

class DogecoinTestnet extends Testnet implements UtxoNetwork {
  name = 'DogecoinTestnet';
  family = CoinFamily.DOGE;
  utxolibName = 'dogecoinTest';
  explorerUrl = 'https://blockexplorer.one/dogecoin/testnet/tx/';
}

class ECash extends Mainnet implements UtxoNetwork {
  name = 'ECash';
  family = CoinFamily.BCHA;
  utxolibName = 'ecash';
  explorerUrl = 'https://blockchair.com/ecash';
}

class ECashTestnet extends Testnet implements UtxoNetwork {
  name = 'ECashTestnet';
  family = CoinFamily.BCHA;
  utxolibName = 'ecashTest';
  explorerUrl = undefined;
}

class PolkadotAssetHub extends Mainnet implements DotNetwork {
  name = 'PolkadotAssetHub';
  family = CoinFamily.DOT;
  explorerUrl = 'https://assethub-polkadot.subscan.io/extrinsic/';
  specName = 'statemint' as PolkadotSpecNameType;
  genesisHash = '0x68d56f15f85d3136970ec16946040bc1752654e906147f7e43e9d539d7c3de2f';
  specVersion = 1007001;
  chainName = 'Polkadot Asset Hub';
  txVersion = 15;
}

class WestendAssetHub extends Testnet implements DotNetwork {
  name = 'WestendAssetHub';
  family = CoinFamily.DOT;
  explorerUrl = 'https://assethub-westend.subscan.io/extrinsic/';
  specName = 'westmint' as PolkadotSpecNameType;
  genesisHash = '0x67f9723393ef76214df0118c34bbbd3dbebc8ed46a10973a8c969d48fe7598c9';
  specVersion = 1020000;
  chainName = 'Westend Asset Hub';
  txVersion = 16;
}

class Celo extends Mainnet implements EthereumNetwork {
  name = 'Celo';
  family = CoinFamily.CELO;
  explorerUrl = 'https://explorer.celo.org/tx/';
  accountExplorerUrl = 'https://explorer.celo.org/address/';
  chainId = 42220;
  nativeCoinOperationHashPrefix = 'CELO';
  tokenOperationHashPrefix = 'CELO-ERC20';
}

class CeloTestnet extends Testnet implements EthereumNetwork {
  name = 'CeloTestnet';
  family = CoinFamily.CELO;
  explorerUrl = 'https://sepolia.celoscan.io/tx/';
  accountExplorerUrl = 'https://sepolia.celoscan.io/address/';
  chainId = 11142220;
  nativeCoinOperationHashPrefix = 'CELO';
  tokenOperationHashPrefix = 'CELO-ERC20';
}

class Chiliz extends Mainnet implements EthereumNetwork {
  name = 'Chiliz';
  family = CoinFamily.CHILIZ;
  explorerUrl = 'https://chiliscan.com/tx/';
  accountExplorerUrl = 'https://chiliscan.com/address/';
  chainId = 88888;
  nativeCoinOperationHashPrefix = '88888';
  tokenOperationHashPrefix = '88888-ERC20';
}

class ChilizTestnet extends Testnet implements EthereumNetwork {
  name = 'ChilizTestnet';
  family = CoinFamily.CHILIZ;
  explorerUrl = 'https://testnet.chiliscan.com/tx/';
  accountExplorerUrl = 'https://testnet.chiliscan.com/address/';
  chainId = 88882;
  nativeCoinOperationHashPrefix = '88882';
  tokenOperationHashPrefix = '88882-ERC20';
}

class CodexEth extends Mainnet implements EthereumNetwork {
  name = 'Codex Ethereum';
  family = CoinFamily.CODEXETH;
  explorerUrl = 'https://explorer.codex.xyz/tx/';
  accountExplorerUrl = 'https://explorer.codex.xyz/address/';
  chainId = 81224;
  nativeCoinOperationHashPrefix = '81224';
}

class CodexEthTestnet extends Testnet implements EthereumNetwork {
  name = 'Testnet Codex Ethereum';
  family = CoinFamily.CODEXETH;
  explorerUrl = 'https://explorer.codex-stg.xyz/tx/';
  accountExplorerUrl = 'https://explorer.codex-stg.xyz/address/';
  chainId = 812242;
  nativeCoinOperationHashPrefix = '812242';
}

// TODO update explorerUrl STLX-1657
class Casper extends Mainnet implements AccountNetwork {
  name = 'Casper';
  family = CoinFamily.CSPR;
  explorerUrl = 'https://cspr.live/deploy/';
  accountExplorerUrl = 'https://cspr.live/account/';
}

class CasperTestnet extends Testnet implements AccountNetwork {
  name = 'CasperTestnet';
  family = CoinFamily.CSPR;
  explorerUrl = 'https://integration.cspr.live/deploy/';
  accountExplorerUrl = 'https://integration.cspr.live/account/';
}

class Ethereum extends Mainnet implements EthereumNetwork {
  name = 'Ethereum';
  family = CoinFamily.ETH;
  explorerUrl = 'https://etherscan.io/tx/';
  accountExplorerUrl = 'https://etherscan.io/address/';
  blockExplorerUrl = 'https://etherscan.io/block/';
  // from https://github.com/ethereumjs/ethereumjs-common/blob/a978f630858f6843176bb20b277569785914e899/src/chains/index.ts
  chainId = 1;
  batcherContractAddress = '0xebe27913fcc7510eadf10643a8f86bf5492a9541';
  forwarderFactoryAddress = '0xffa397285ce46fb78c588a9e993286aac68c37cd';
  forwarderImplementationAddress = '0x059ffafdc6ef594230de44f824e2bd0a51ca5ded';
  walletV2ForwarderFactoryAddress = '0x29Ef46035e9fA3D570c598d3266424Ca11413b0C';
  walletV2ForwarderImplementationAddress = '0x5397d0869aBA0D55e96D5716d383F6e1d8695ed7';
  walletV4ForwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  walletV4ForwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
  nativeCoinOperationHashPrefix = 'ETHER';
  tokenOperationHashPrefix = 'ERC20';
  walletFactoryAddress = '0x9a0d63911620f7fc15c3c020edbe4d7267ea3e4d';
  walletImplementationAddress = '0xe8e847cf573fc8ed75621660a36affd18c543d7e';
  walletV2FactoryAddress = '0xa7198f48C58E91f01317E70Cd24C5Cce475c1555';
  walletV2ImplementationAddress = '0xe5DcdC13B628c2df813DB1080367E929c1507Ca0';
  walletV4FactoryAddress = '0x809ee567e413543af1caebcdb247f6a67eafc8dd';
  walletV4ImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
  // https://github.com/zama-ai/sdk/blob/prerelease/packages/sdk/src/chains/configs.ts#L17
  zamaAclContractAddress = '0xca2e8f1f656cd25c01f05d0b243ab1ecd4a8ffb6';
}

class Ethereum2 extends Mainnet implements AccountNetwork {
  name = 'Ethereum2';
  family = CoinFamily.ETH2;
  explorerUrl = 'https://beaconscan.com/tx';
  accountExplorerUrl = 'https://beaconscan.com/address';
}

class EthereumW extends Mainnet implements EthereumNetwork {
  name = 'Ethereum PoW';
  family = CoinFamily.ETHW;
  explorerUrl = '';
  accountExplorerUrl = '';
  chainId = 10001;
  batcherContractAddress = '';
  forwarderFactoryAddress = '';
  forwarderImplementationAddress = '';
  nativeCoinOperationHashPrefix = 'ETHER';
  tokenOperationHashPrefix = 'ERC20';
}

class XtzEvm extends Mainnet implements EthereumNetwork {
  name = 'Etherlink';
  family = CoinFamily.XTZEVM;
  explorerUrl = 'https://explorer.etherlink.com/tx/';
  accountExplorerUrl = 'https://explorer.etherlink.com/address/';
  chainId = 42793;
  nativeCoinOperationHashPrefix = '42793';
}

class XtzEvmTestnet extends Testnet implements EthereumNetwork {
  name = 'Testnet Etherlink';
  family = CoinFamily.XTZEVM;
  explorerUrl = 'https://shadownet.explorer.etherlink.com/tx/';
  accountExplorerUrl = 'https://shadownet.explorer.etherlink.com/address/';
  chainId = 127823;
  nativeCoinOperationHashPrefix = '127823';
}

class Pyrmont extends Testnet implements AccountNetwork {
  name = 'Pyrmont';
  family = CoinFamily.ETH2;
  explorerUrl = 'https://beaconscan.com/pyrmont/tx';
  accountExplorerUrl = 'https://beaconscan.com/pyrmont/address';
}

class Kovan extends Testnet implements EthereumNetwork {
  name = 'Kovan';
  family = CoinFamily.ETH;
  explorerUrl = 'https://kovan.etherscan.io/tx/';
  accountExplorerUrl = 'https://kovan.etherscan.io/address/';
  // from https://github.com/ethereumjs/ethereumjs-common/blob/a978f630858f6843176bb20b277569785914e899/src/chains/index.ts
  chainId = 42;
  batcherContractAddress = '0xc0aaf2649e7b0f3950164681eca2b1a8f654a478';
  forwarderFactoryAddress = '0xa79a485294d226075ee65410bc94ea454f3e409d';
  forwarderImplementationAddress = '0xa946e748f25a5ec6878eb1a9f2e902028174c0b3';
  nativeCoinOperationHashPrefix = 'ETHER';
  tokenOperationHashPrefix = 'ERC20';
}

class Goerli extends Testnet implements EthereumNetwork {
  name = 'Goerli';
  family = CoinFamily.ETH;
  explorerUrl = 'https://goerli.etherscan.io/tx/';
  accountExplorerUrl = 'https://goerli.etherscan.io/address/';
  blockExplorerUrl = 'https://goerli.etherscan.io/block/';
  // from https://github.com/ethereumjs/ethereumjs-common/blob/a978f630858f6843176bb20b277569785914e899/src/chains/index.ts
  chainId = 5;
  batcherContractAddress = '0xe8e847cf573fc8ed75621660a36affd18c543d7e';
  forwarderFactoryAddress = '0xf5caa5e3e93afbc21bd19ef4f2691a37121f7917';
  forwarderImplementationAddress = '0x80d5c91e8cc21df69fc4d64f21dc2d83121c3999';
  nativeCoinOperationHashPrefix = 'ETHER';
  tokenOperationHashPrefix = 'ERC20';
}

class Holesky extends Testnet implements EthereumNetwork {
  name = 'Holesky';
  family = CoinFamily.ETH;
  explorerUrl = 'https://holesky.etherscan.io/tx/';
  accountExplorerUrl = 'https://holesky.etherscan.io/address/';
  blockExplorerUrl = 'https://holesky.etherscan.io/block/';
  // https://chainlist.org/chain/17000
  chainId = 17000;
  batcherContractAddress = '0xebe27913fcc7510eadf10643a8f86bf5492a9541';
  forwarderFactoryAddress = '0xffa397285ce46fb78c588a9e993286aac68c37cd';
  forwarderImplementationAddress = '0x059ffafdc6ef594230de44f824e2bd0a51ca5ded';
  nativeCoinOperationHashPrefix = 'ETHER';
  tokenOperationHashPrefix = 'ERC20';
  walletV4ForwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  walletV4ForwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
}

class Hoodi extends Testnet implements EthereumNetwork {
  name = 'Hoodi';
  family = CoinFamily.ETH;
  explorerUrl = 'https://hoodi.etherscan.io/tx/';
  accountExplorerUrl = 'https://hoodi.etherscan.io/address/';
  blockExplorerUrl = 'https://hoodi.etherscan.io/block/';
  // https://chainlist.org/chain/560048
  chainId = 560048;
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
  forwarderFactoryAddress = '0x0e2874d6824fae4f61e446012317a9b86384bd8e';
  forwarderImplementationAddress = '0x7441f20a59be97011842404b9aefd8d85fd81aa6';
  walletV2ForwarderFactoryAddress = '0x0e2874d6824fae4f61e446012317a9b86384bd8e';
  walletV2ForwarderImplementationAddress = '0x7441f20a59be97011842404b9aefd8d85fd81aa6';
  walletV4ForwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  walletV4ForwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
  walletFactoryAddress = '0xf514cd80a41bde2e20033b251f1f74633caf3e59';
  walletImplementationAddress = '0x6bb86b3b27b092bf8a285080fe7d58acdf841041';
  walletV2FactoryAddress = '0xf514cd80a41bde2e20033b251f1f74633caf3e59';
  walletV2ImplementationAddress = '0x6bb86b3b27b092bf8a285080fe7d58acdf841041';
  walletV4FactoryAddress = '0x809ee567e413543af1caebcdb247f6a67eafc8dd';
  walletV4ImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
  nativeCoinOperationHashPrefix = 'ETHER';
  tokenOperationHashPrefix = 'ERC20';
  // https://github.com/zama-ai/sdk/blob/prerelease/packages/sdk/src/chains/configs.ts#L52
  zamaAclContractAddress = '0x6d3faf6f86e1ff9f3b0831dda920aba1cbd5bd68';
}

class Sepolia extends Testnet implements EthereumNetwork {
  name = 'Sepolia';
  family = CoinFamily.ETH;
  explorerUrl = 'https://sepolia.etherscan.io/tx/';
  accountExplorerUrl = 'https://sepolia.etherscan.io/address/';
  blockExplorerUrl = 'https://sepolia.etherscan.io/block/';
  // https://chainlist.org/chain/11155111
  chainId = 11155111;
  nativeCoinOperationHashPrefix = 'ETHER';
  tokenOperationHashPrefix = 'ERC20';
  // TODO: [CECHO-1729] add batcher/forwarder/wallet contract addresses once deployed on Sepolia
}

class EthereumClassic extends Mainnet implements EthereumNetwork {
  name = 'EthereumClassic';
  family = CoinFamily.ETC;
  explorerUrl = 'https://blockscout.com/etc/mainnet/tx/';
  accountExplorerUrl = 'https://blockscout.com/etc/mainnet/address/';
  // from  https://chainid.network/chains/
  chainId = 61;
  nativeCoinOperationHashPrefix = 'ETC';
  tokenOperationHashPrefix = 'ETC-ERC20';
}

class EthereumClassicTestnet extends Testnet implements EthereumNetwork {
  name = 'EthereumClassicTestnet';
  family = CoinFamily.ETC;
  explorerUrl = 'https://blockscout.com/etc/mordor/tx/';
  accountExplorerUrl = 'https://blockscout.com/etc/mordor/address/';
  // from  https://chainid.network/chains/
  chainId = 63;
  nativeCoinOperationHashPrefix = 'ETC';
  tokenOperationHashPrefix = 'ETC-ERC20';
}

class Eos extends Mainnet implements AccountNetwork {
  name = 'Eos';
  family = CoinFamily.EOS;
  explorerUrl = 'https://explorer.eosnetwork.com/transaction/';
}

class EosTestnet extends Testnet implements AccountNetwork {
  name = 'EosTestnet';
  family = CoinFamily.EOS;
  explorerUrl = 'https://kylin.eosx.io/tx/';
}

class Hedera extends Mainnet implements AccountNetwork {
  name = 'Hedera';
  family = CoinFamily.HBAR;
  explorerUrl = 'https://hashscan.io/mainnet/transaction/';
  constantAddressPrefix = '0.0.';
}

class HederaTestnet extends Testnet implements AccountNetwork {
  name = 'HederaTestnet';
  family = CoinFamily.HBAR;
  explorerUrl = 'https://testnet.dragonglass.me/hedera/search?q=';
  constantAddressPrefix = '0.0.';
}

class Litecoin extends Mainnet implements UtxoNetwork {
  name = 'Litecoin';
  family = CoinFamily.LTC;
  utxolibName = 'litecoin';
  explorerUrl = 'https://litecoinspace.org/tx/';
}

class LitecoinTestnet extends Testnet implements UtxoNetwork {
  name = 'LitecoinTestnet';
  family = CoinFamily.LTC;
  utxolibName = 'litecoinTest';
  explorerUrl = 'https://blockexplorer.one/litecoin/testnet/tx/';
}

class Ofc extends Mainnet implements OfcNetwork {
  name = 'Ofc';
  family = CoinFamily.OFC;
  explorerUrl = undefined;
}

class OfcTestnet extends Testnet implements OfcNetwork {
  name = 'OfcTestnet';
  family = CoinFamily.OFC;
  explorerUrl = undefined;
}

class Rbtc extends Mainnet implements EthereumNetwork {
  name = 'Rbtc';
  family = CoinFamily.RBTC;
  explorerUrl = 'https://explorer.rsk.co/tx/';
  accountExplorerUrl = 'https://explorer.rsk.co/address/';
  chainId = 30;
  nativeCoinOperationHashPrefix = 'RSK';
  tokenOperationHashPrefix = 'RSK-ERC20';
}

class RbtcTestnet extends Testnet implements EthereumNetwork {
  name = 'RbtcTestnet';
  family = CoinFamily.RBTC;
  explorerUrl = 'https://explorer.testnet.rsk.co/tx/';
  accountExplorerUrl = 'https://explorer.testnet.rsk.co/address/';
  chainId = 31;
  nativeCoinOperationHashPrefix = 'RSK';
  tokenOperationHashPrefix = 'RSK-ERC20';
}

class Stellar extends Mainnet implements AccountNetwork {
  name = 'Stellar';
  family = CoinFamily.XLM;
  explorerUrl = 'https://stellar.expert/explorer/public/tx/';
}

class StellarTestnet extends Testnet implements AccountNetwork {
  name = 'StellarTestnet';
  family = CoinFamily.XLM;
  explorerUrl = 'https://stellar.expert/explorer/testnet/tx/';
}

class Sol extends Mainnet implements AccountNetwork {
  name = 'Sol';
  family = CoinFamily.SOL;
  explorerUrl = 'https://explorer.solana.com/tx/';
  accountExplorerUrl = 'https://explorer.solana.com/address/';
}

class SolTestnet extends Testnet implements AccountNetwork {
  name = 'SolTestnet';
  family = CoinFamily.SOL;
  explorerUrl = 'https://explorer.solana.com/tx/?cluster=devnet';
  accountExplorerUrl = 'https://explorer.solana.com/address/?cluster=devnet';
}

class StarknetMainnet extends Mainnet implements AccountNetwork {
  name = 'Starknet';
  family = CoinFamily.STARKNET;
  explorerUrl = 'https://voyager.online/tx/';
  accountExplorerUrl = 'https://voyager.online/contract/';
}

class StarknetTestnet extends Testnet implements AccountNetwork {
  name = 'Testnet Starknet';
  family = CoinFamily.STARKNET;
  explorerUrl = 'https://sepolia.voyager.online/tx/';
  accountExplorerUrl = 'https://sepolia.voyager.online/contract/';
}

class Sui extends Mainnet implements AccountNetwork {
  name = 'Sui';
  family = CoinFamily.SUI;
  explorerUrl = 'https://explorer.sui.io/txblock/?network=mainnet';
  accountExplorerUrl = 'https://explorer.sui.io/address/?network=mainnet';
}

class SuiTestnet extends Testnet implements AccountNetwork {
  name = 'Testnet Sui';
  family = CoinFamily.SUI;
  explorerUrl = 'https://explorer.sui.io/txblock/?network=testnet';
  accountExplorerUrl = 'https://explorer.sui.io/address/?network=testnet';
}

class Atom extends Mainnet implements AccountNetwork {
  name = 'Cosmos Hub ATOM';
  family = CoinFamily.ATOM;
  explorerUrl = 'https://www.mintscan.io/cosmos/tx/';
  addressPrefix = 'cosmos';
}

class AtomTestnet extends Testnet implements AccountNetwork {
  name = 'Testnet Cosmos Hub ATOM';
  family = CoinFamily.ATOM;
  explorerUrl = 'https://explorer.polypore.xyz/provider/tx/';
  addressPrefix = 'cosmos';
}

class Osmo extends Mainnet implements AccountNetwork {
  name = 'Osmosis';
  family = CoinFamily.OSMO;
  explorerUrl = 'https://www.mintscan.io/osmosis/txs/';
  addressPrefix = 'osmo';
}

class OsmoTestnet extends Testnet implements AccountNetwork {
  name = 'Testnet Osmosis';
  family = CoinFamily.OSMO;
  explorerUrl = 'https://testnet.osmosis.explorers.guru/transaction/';
  addressPrefix = 'osmo';
}

class Tia extends Mainnet implements AccountNetwork {
  name = 'Celestia';
  family = CoinFamily.TIA;
  explorerUrl = 'https://www.mintscan.io/celestia/tx/';
  addressPrefix = 'celestia';
}

class TiaTestnet extends Testnet implements AccountNetwork {
  name = 'Testnet Celestia';
  family = CoinFamily.TIA;
  explorerUrl = 'https://testnet.celestia.explorers.guru/transaction/';
  addressPrefix = 'celestia';
}

class Hash extends Mainnet implements AccountNetwork {
  name = 'Provenance';
  family = CoinFamily.HASH;
  explorerUrl = 'https://zonescan.io/provenance/transactions/';
  addressPrefix = 'pb';
}

class HashTestnet extends Testnet implements AccountNetwork {
  name = 'Testnet Provenance';
  family = CoinFamily.HASH;
  explorerUrl = 'https://zonescan.io/provenancetestnet/transactions/';
  addressPrefix = 'tp';
}

class Bld extends Mainnet implements AccountNetwork {
  name = 'Agoric';
  family = CoinFamily.BLD;
  explorerUrl = 'https://bigdipper.live/agoric/transactions/';
  addressPrefix = 'agoric';
}

class BldTestnet extends Testnet implements AccountNetwork {
  name = 'Testnet Agoric';
  family = CoinFamily.BLD;
  explorerUrl = 'https://emerynet.explorer.agoric.net/agoric/tx/';
  addressPrefix = 'agoric';
}

class Sei extends Mainnet implements AccountNetwork {
  name = 'Sei';
  family = CoinFamily.SEI;
  explorerUrl = 'https://mintscan.io/sei/tx/';
  addressPrefix = 'sei';
}

class SeiTestnet extends Testnet implements AccountNetwork {
  name = 'Testnet Sei';
  family = CoinFamily.SEI;
  explorerUrl = 'https://testnet.seitrace.com/tx/';
  addressPrefix = 'sei';
}

class Zeta extends Mainnet implements AccountNetwork {
  name = 'Zeta';
  family = CoinFamily.ZETA;
  explorerUrl = 'https://explorer.zetachain.com/cosmos/tx/';
  addressPrefix = 'zeta';
}

class ZetaTestnet extends Testnet implements AccountNetwork {
  name = 'Testnet Zeta';
  family = CoinFamily.ZETA;
  explorerUrl = 'https://athens.explorer.zetachain.com/cosmos/tx/';
  addressPrefix = 'zeta';
}

class Injective extends Mainnet implements AccountNetwork {
  name = 'Injective';
  family = CoinFamily.INJECTIVE;
  explorerUrl = 'https://www.mintscan.io/injective/tx/';
  addressPrefix = 'inj';
}

class InjectiveTestnet extends Testnet implements AccountNetwork {
  name = 'InjectiveTestnet';
  family = CoinFamily.INJECTIVE;
  explorerUrl = 'https://testnet.explorer.injective.network/transaction/';
  addressPrefix = 'inj';
}

class KavaCosmos extends Mainnet implements CosmosNetwork {
  name = 'KavaCosmos';
  family = CoinFamily.KAVACOSMOS;
  explorerUrl = 'https://www.mintscan.io/kava/tx/';
  addressPrefix = 'kava';
  validatorPrefix = 'kavavaloper';
  denom = 'ukava';
  gasAmount = '5000';
  gasLimit = 200000;
  validDenoms = ['kava', 'ukava'];
}

class KavaCosmosTestnet extends Testnet implements CosmosNetwork {
  name = 'KavaCosmosTestnet';
  family = CoinFamily.KAVACOSMOS;
  explorerUrl = 'https://www.mintscan.io/kava-testnet/tx/';
  addressPrefix = 'kava';
  validatorPrefix = 'kavavaloper';
  denom = 'ukava';
  gasAmount = '5000';
  gasLimit = 200000;
  validDenoms = ['kava', 'ukava'];
}

class Dydx extends Mainnet implements CosmosNetwork {
  name = 'Dydx';
  family = CoinFamily.DYDXCOSMOS;
  explorerUrl = 'https://www.mintscan.io/dydx/tx/';
  addressPrefix = 'dydx';
  validatorPrefix = 'dydxvaloper';
  denom = 'adydx';
  gasAmount = '5000000000000000';
  gasLimit = 200000;
  validDenoms = ['adydx'];
}

class DydxTestnet extends Testnet implements CosmosNetwork {
  name = 'DydxTestnet';
  family = CoinFamily.DYDXCOSMOS;
  explorerUrl = 'https://www.mintscan.io/dydx-testnet/tx/';
  addressPrefix = 'dydx';
  validatorPrefix = 'dydxvaloper';
  denom = 'adv4tnt';
  gasAmount = '5000000000000000';
  gasLimit = 200000;
  validDenoms = ['adv4tnt'];
}

class Ton extends Mainnet implements AccountNetwork {
  name = 'Gram';
  family = CoinFamily.TON;
  explorerUrl = 'https://tonscan.org/tx/';
}

class TonTestnet extends Testnet implements AccountNetwork {
  name = 'Testnet Gram';
  family = CoinFamily.TON;
  explorerUrl = 'https://testnet.tonscan.org/tx/';
}

class Coreum extends Mainnet implements AccountNetwork {
  name = 'TX';
  family = CoinFamily.COREUM;
  explorerUrl = 'https://explorer.tx.org/tx/transactions/';
  addressPrefix = 'core';
}

class CoreumTestnet extends Testnet implements AccountNetwork {
  name = 'Testnet TX';
  family = CoinFamily.COREUM;
  explorerUrl = 'https://explorer.testnet-1.tx.org/tx/transactions/';
  addressPrefix = 'testcore';
}

class Rune extends Mainnet implements AccountNetwork {
  name = 'Rune';
  family = CoinFamily.THOR;
  explorerUrl = 'https://runescan.io/tx/';
  addressPrefix = 'thor';
}

class RuneTestNet extends Testnet implements AccountNetwork {
  name = 'RuneTestNet';
  family = CoinFamily.THOR;
  explorerUrl = 'https://runescan.io/tx/?network=stagenet';
  addressPrefix = 'sthor';
}

class Baby extends Mainnet implements AccountNetwork {
  name = 'Babylon';
  family = CoinFamily.BABY;
  explorerUrl = 'https://www.mintscan.io/babylon/tx/';
  addressPrefix = 'bbn';
}

class BabyTestnet extends Testnet implements AccountNetwork {
  name = 'Testnet Babylon';
  family = CoinFamily.BABY;
  explorerUrl = 'https://www.mintscan.io/babylon-testnet/tx/';
  addressPrefix = 'bbn';
}

class Mantra extends Mainnet implements CosmosNetwork {
  name = 'Mantra';
  family = CoinFamily.MANTRA;
  explorerUrl = 'https://explorer.mantrachain.io/MANTRA-1/tx/';
  addressPrefix = 'mantra';
  validatorPrefix = 'mantravaloper';
  denom = 'uom';
  gasAmount = '8000';
  gasLimit = 200000;
  validDenoms = ['om', 'uom'];
}

class MantraTestnet extends Testnet implements CosmosNetwork {
  name = 'Testnet Mantra';
  family = CoinFamily.MANTRA;
  explorerUrl = 'https://explorer.mantrachain.io/MANTRA-Dukong/tx/';
  addressPrefix = 'mantra';
  validatorPrefix = 'mantravaloper';
  denom = 'uom';
  gasAmount = '8000';
  gasLimit = 200000;
  validDenoms = ['om', 'uom'];
}

class Cronos extends Mainnet implements AccountNetwork {
  name = 'Cronos POS';
  family = CoinFamily.CRONOS;
  explorerUrl = 'https://cronos-pos.org/explorer/tx/';
  addressPrefix = 'cro';
}

class CronosTestnet extends Testnet implements AccountNetwork {
  name = 'Testnet Cronos POS';
  family = CoinFamily.CRONOS;
  explorerUrl = 'https://cronos-pos.org/explorer/croeseid4/tx/';
  addressPrefix = 'tcro';
}

class FetchAi extends Mainnet implements AccountNetwork {
  name = 'Fetch';
  family = CoinFamily.FETCHAI;
  explorerUrl = 'https://www.mintscan.io/fetchai';
}

class FetchAiTestnet extends Testnet implements AccountNetwork {
  name = 'Testnet Fetch';
  family = CoinFamily.FETCHAI;
  explorerUrl = 'https://explore-eridanus-1.fetch.ai/';
}

class Initia extends Mainnet implements AccountNetwork {
  name = 'Initia';
  family = CoinFamily.INITIA;
  explorerUrl = 'https://scan.initia.xyz/interwoven-1/txs/';
  addressPrefix = 'init';
}

class InitiaTestnet extends Testnet implements AccountNetwork {
  name = 'Testnet Initia';
  family = CoinFamily.INITIA;
  explorerUrl = 'https://scan.testnet.initia.xyz/initiation-2/txs/';
  addressPrefix = 'init';
}

class Asi extends Mainnet implements AccountNetwork {
  name = 'Fetch Native';
  family = CoinFamily.ASI;
  explorerUrl = 'https://companion.fetch.ai/fetchhub-4/transactions/';
  addressPrefix = 'fetch';
}

class AsiTestnet extends Testnet implements AccountNetwork {
  name = 'Testnet Fetch Native';
  family = CoinFamily.ASI;
  explorerUrl = 'https://companion.fetch.ai/dorado-1/transactions/';
  addressPrefix = 'fetch';
}

class Islm extends Mainnet implements AccountNetwork {
  name = 'Haqq';
  family = CoinFamily.ISLM;
  explorerUrl = 'https://ping.pub/haqq/tx/';
  addressPrefix = 'haqq';
}

class IslmTestnet extends Testnet implements AccountNetwork {
  name = 'HaqqTestnet';
  family = CoinFamily.ISLM;
  explorerUrl = 'https://testnet.ping.pub/haqq/tx/';
  addressPrefix = 'haqq';
}

class Stx extends Mainnet implements StacksNetwork {
  name = 'Stx';
  family = CoinFamily.STX;
  explorerUrl = 'https://explorer.hiro.so/txid/';
  sendmanymemoContractAddress = 'SP3FBR2AGK5H9QBDH3EEN6DF8EK8JY7RX8QJ5SVTE';
  stakingContractAddress = 'SP000000000000000000002Q6VF78';
  sbtcWithdrawalContractAddress = 'SM3VDXK3WZZSA84XXFKAFAF15NNZX32CTSG82JFQ4';
  // Temporary test-contract allowance: pair-scoped (name + address) and self-expiring, so a
  // configured PoX-5 test deployment can be parsed without relaxing canonical validation for other
  // names (pox-4 / send-many-memo) or past the expiry.
  //
  // The pinned pair admits every PoX-5 function `Pox5Builder` supports at this address (stake,
  // unstake, update-bond-registration, ...), not only `register-for-bond` — the register-only
  // restriction lives in wallet-platform, not here. Intentionally allowed for this test deployment.
  //
  // `expiresAt` is a full timestamp: `'2026-12-01'` parses as 00:00Z, so the allowance ends at the
  // START of Dec 1 2026, not after it — i.e. it stays usable through Nov 30 (month end, inclusive).
  //
  // Extended from `'2026-11-02'` (SI-2644): the mainnet PoX-5 dummy-contract test is still in
  // progress and needs a live allowance for `register-for-bond` builds and vault re-parses. Now
  // time-boxed to the end of Nov 2026 — do not make this permanent.
  //
  // @obligation remove this entry (and its tests) together with the test contract — see the removal
  //   ticket on SI-2089. The deployer `SP3JVSE4ZB5GMDJP5XBPX7ZB1BG3QDFW7RCEQJDMY` is the Stacks
  //   Foundation's test deployment.
  allowedStakingContracts = [
    { name: 'pox-5', address: 'SP3JVSE4ZB5GMDJP5XBPX7ZB1BG3QDFW7RCEQJDMY', expiresAt: '2026-12-01' },
  ];
}

class StxTestnet extends Testnet implements StacksNetwork {
  name = 'StxTestnet';
  family = CoinFamily.STX;
  explorerUrl = 'https://explorer.hiro.so/txid/?chain=testnet';
  sendmanymemoContractAddress = 'ST3F1X4QGV2SM8XD96X45M6RTQXKA1PZJZZCQAB4B';
  stakingContractAddress = 'ST000000000000000000002AMW42H';
  sbtcWithdrawalContractAddress = 'SN69P7RZRKK8ERQCCABHT2JWKB2S4DHH9H74231T';
}

/**
 * Stacks Foundation `staking-testnet`: a PoX-5 testnet running on a private Bitcoin signet.
 *
 * It is a distinct Stacks network (chain ID 1280) that shares the public testnet transaction
 * version and address versions, so a transaction built for the public testnet is rejected by its
 * node with `SignatureValidation: invalid chain ID 2147483648 (expected 1280)`. The chain ID and
 * transaction version therefore travel in statics instead of being implied by the network type.
 */
class StxSignet extends Testnet implements StacksNetwork {
  name = 'StxSignet';
  family = CoinFamily.STX;
  // No block explorer is deployed for this network.
  explorerUrl = undefined;
  // Boot address; the PoX-5 contract is `<boot>.pox-5` (verified via /v2/pox).
  stakingContractAddress = 'ST000000000000000000002AMW42H';
  // sBTC deployer; the sBTC token contract is `<deployer>.sbtc-token`.
  sbtcWithdrawalContractAddress = 'SN3R84XZYA63QS28932XQF3G1J8R9PC3W76P9CSQS';
  // `send-many-memo` is not deployed on this network.
  sendmanymemoContractAddress = '';
  chainId = 1280;
  transactionVersion = 0x80;
}

class SUSD extends Mainnet implements AccountNetwork {
  name = 'SUSD';
  family = CoinFamily.SUSD;
  explorerUrl = undefined;
}

class SUSDTestnet extends Testnet implements AccountNetwork {
  name = 'SUSDTestnet';
  family = CoinFamily.SUSD;
  explorerUrl = undefined;
}

class FiatTestnet extends Testnet implements BaseNetwork {
  name = 'FiatTestnet';
  family = CoinFamily.FIAT;
  explorerUrl = undefined;
}

class Fiat extends Mainnet implements BaseNetwork {
  name = 'Fiat';
  family = CoinFamily.FIAT;
  explorerUrl = undefined;
}

class Bittensor extends Mainnet implements AccountNetwork {
  name = 'Tao';
  family = CoinFamily.TAO;
  explorerUrl = 'https://taostats.io/extrinsic/';
}

class BittensorTestnet extends Testnet implements AccountNetwork {
  name = 'Testnet Tao';
  family = CoinFamily.TAO;
  explorerUrl = 'https://explorer.finney.opentensor.ai/#/';
  specName = 'node-subtensor' as SubstrateSpecNameType;
  genesisHash = '0x8f9cf856bf558a14440e75569c9e58594757048d7b3a84b5d25f6bd978263105';
  specVersion = 224;
  chainName = 'bittensor';
  txVersion = 1;
}

class Trx extends Mainnet implements TronNetwork {
  name = 'Trx';
  family = CoinFamily.TRX;
  accountExplorerUrl = 'https://tronscan.org/#/address/';
  explorerUrl = 'https://tronscan.org/#/transaction/';
  maxFeeLimit = '5000000000';
  contractCallFeeLimit = '100000000';
}

class TrxTestnet extends Testnet implements TronNetwork {
  name = 'TrxTestnet';
  family = CoinFamily.TRX;
  accountExplorerUrl = 'https://shasta.tronscan.org/#/address/';
  explorerUrl = 'https://shasta.tronscan.org/#/transaction/';
  maxFeeLimit = '5000000000';
  contractCallFeeLimit = '100000000';
}

class Xrp extends Mainnet implements AccountNetwork {
  name = 'Xrp';
  family = CoinFamily.XRP;
  explorerUrl = 'https://livenet.xrpl.org/transactions/';
}

class XrpTestnet extends Testnet implements AccountNetwork {
  name = 'XrpTestnet';
  family = CoinFamily.XRP;
  explorerUrl = 'https://test.xrplexplorer.com/explorer/';
}

class Xtz extends Mainnet implements AccountNetwork {
  name = 'Xtz';
  family = CoinFamily.XTZ;
  explorerUrl = 'https://tzstats.com/';
  accountExplorerUrl = 'https://tzstats.com/';
}

class XtzTestnet extends Testnet implements AccountNetwork {
  name = 'XtzTestnet';
  family = CoinFamily.XTZ;
  explorerUrl = 'https://ghostnet.tzkt.io/';
  accountExplorerUrl = 'https://ghostnet.tzkt.io/';
}

class ZCash extends Mainnet implements UtxoNetwork {
  name = 'ZCash';
  family = CoinFamily.ZEC;
  utxolibName = 'zcash';
  explorerUrl = 'https://mainnet.zcashexplorer.app/transactions/';
}

class ZCashTestnet extends Testnet implements UtxoNetwork {
  name = 'ZCashTestnet';
  family = CoinFamily.ZEC;
  utxolibName = 'zcashTest';
  explorerUrl = 'https://testnet.zcashexplorer.app/transactions/';
}

/*
 * Pearl is served through @bitgo/wasm-utxo and is deliberately NOT registered as a
 * network in @bitgo/utxo-lib.
 *
 * `utxolibName` is required by UtxoNetwork, so it carries the wasm-utxo `CoinName`
 * instead. It must not be resolved via `utxolib.networks[...]` - that yields
 * undefined for Pearl and throws `TypeError: invalid network` downstream. Use the
 * wasm-utxo coin name directly.
 */
class Pearl extends Mainnet implements UtxoNetwork {
  name = 'Pearl';
  family = CoinFamily.PEARL;
  /** wasm-utxo CoinName, not a utxo-lib network - see note above */
  utxolibName = 'pearl';
  explorerUrl = 'https://blockbook.pearlresearch.ai/tx/';
}

class PearlTestnet extends Testnet implements UtxoNetwork {
  name = 'PearlTestnet';
  family = CoinFamily.PEARL;
  /** wasm-utxo CoinName, not a utxo-lib network - see note above */
  utxolibName = 'tpearl';
  explorerUrl = 'https://blockbook.testnet.pearlresearch.ai/tx/';
}

class Near extends Mainnet implements AccountNetwork {
  name = 'Near';
  family = CoinFamily.NEAR;
  explorerUrl = 'https://nearblocks.io/txns/';
  accountExplorerUrl = 'https://nearblocks.io/address/';
  feeReserve = '50000000000000000000000';
  storageReserve = '2000000000000000000000'; // feeReserve + storageReserve is minimum account balance for a NEAR wallet https://docs.near.org/integrator/faq#is-there-a-minimum-account-balance
}

class NearTestnet extends Testnet implements AccountNetwork {
  name = 'NearTestnet';
  family = CoinFamily.NEAR;
  explorerUrl = 'https://testnet.nearblocks.io/txns/';
  accountExplorerUrl = 'https://testnet.nearblocks.io/address/';
  feeReserve = '50000000000000000000000';
  storageReserve = '2000000000000000000000'; // feeReserve + storageReserve is minimum account balance for a NEAR wallet https://docs.near.org/integrator/faq#is-there-a-minimum-account-balance
}

class Polygon extends Mainnet implements EthereumNetwork {
  name = 'Polygon';
  family = CoinFamily.POLYGON;
  explorerUrl = 'https://polygonscan.com/tx/';
  accountExplorerUrl = 'https://polygonscan.com/address/';
  chainId = 137;
  forwarderFactoryAddress = '0x29ef46035e9fa3d570c598d3266424ca11413b0c';
  forwarderImplementationAddress = '0x5397d0869aba0d55e96d5716d383f6e1d8695ed7';
  walletFactoryAddress = '0xa7198f48c58e91f01317e70cd24c5cce475c1555';
  walletImplementationAddress = '0xe5dcdc13b628c2df813db1080367e929c1507ca0';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
  nativeCoinOperationHashPrefix = 'POLYGON';
  tokenOperationHashPrefix = 'POLYGON-ERC20';
  walletV4ForwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  walletV4ForwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
}

class PolygonTestnet extends Testnet implements EthereumNetwork {
  name = 'PolygonTestnet';
  family = CoinFamily.POLYGON;
  explorerUrl = 'https://amoy.polygonscan.com/tx/';
  accountExplorerUrl = 'https://amoy.polygonscan.com/address/';
  chainId = 80002;
  forwarderFactoryAddress = '0x23223fd7cfc5f34b20f38ebb9a489e1ff3c084d1';
  forwarderImplementationAddress = '0xd4c24325b5ef514fbb1ecc76a9bb4dcb57a8341e';
  walletFactoryAddress = '0xe9c16033e01bf9f94bf9f99fc0fefcfb8b124992';
  walletImplementationAddress = '0xf8360c213e4f44cce03e48cb9281254de2a7a566';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
  nativeCoinOperationHashPrefix = 'POLYGON';
  tokenOperationHashPrefix = 'POLYGON-ERC20';
  walletV4ForwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  walletV4ForwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
}

class Optimism extends Mainnet implements EthereumNetwork {
  name = 'Optimism';
  family = CoinFamily.OPETH;
  explorerUrl = 'https://optimistic.etherscan.io/tx/';
  accountExplorerUrl = 'https://optimistic.etherscan.io/address/';
  chainId = 10;
  nativeCoinOperationHashPrefix = '10';
  tokenOperationHashPrefix = '10-ERC20';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
  walletFactoryAddress = '0x809ee567e413543af1caebcdb247f6a67eafc8dd';
  walletImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
  walletV4ForwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  walletV4ForwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
  batcherContractAddress = '0xebe27913fcc7510eadf10643a8f86bf5492a9541';
}

class OptimismTestnet extends Testnet implements EthereumNetwork {
  name = 'OptimismTestnet';
  family = CoinFamily.OPETH;
  explorerUrl = 'https://sepolia-optimism.etherscan.io/tx/';
  accountExplorerUrl = 'https://sepolia-optimism.etherscan.io/address/';
  chainId = 11155420;
  nativeCoinOperationHashPrefix = '11155420';
  tokenOperationHashPrefix = '11155420-ERC20';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
  walletFactoryAddress = '0x809ee567e413543af1caebcdb247f6a67eafc8dd';
  walletImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
  walletV4ForwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  walletV4ForwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
  batcherContractAddress = '0xebe27913fcc7510eadf10643a8f86bf5492a9541';
}

class ZkSync extends Mainnet implements EthereumNetwork {
  name = 'ZkSync';
  family = CoinFamily.ZKETH;
  explorerUrl = 'https://explorer.zksync.io/tx/';
  accountExplorerUrl = 'https://explorer.zksync.io/address/';
  chainId = 324;
  nativeCoinOperationHashPrefix = '324';
  tokenOperationHashPrefix = '324-ERC20';
}

class ZkSyncTestnet extends Testnet implements EthereumNetwork {
  name = 'ZkSyncTestnet';
  family = CoinFamily.ZKETH;
  explorerUrl = 'https://sepolia.explorer.zksync.io/tx/';
  accountExplorerUrl = 'https://sepolia.explorer.zksync.io/address/';
  chainId = 300;
  nativeCoinOperationHashPrefix = '300';
  tokenOperationHashPrefix = '300-ERC20';
  forwarderFactoryAddress = '0xdd498702f44c4da08eb9e08d3f015eefe5cb71fc';
  forwarderImplementationAddress = '0xbe69cae311191fb45e648ed20847f06fad2dbab4';
  walletV4ForwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  walletV4ForwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
  walletFactoryAddress = '0x4550e1e7616d3364877fc6c9324938dab678621a';
  walletImplementationAddress = '0x92db2759d1dca129a0d9d46877f361be819184c4';
}

class ZkSyncEra extends Mainnet implements EthereumNetwork {
  name = 'ZkSyncEra';
  family = CoinFamily.ZKSYNCERA;
  explorerUrl = 'https://explorer.zksync.io/tx/';
  accountExplorerUrl = 'https://explorer.zksync.io/address/';
  chainId = 324;
  nativeCoinOperationHashPrefix = '324';
  tokenOperationHashPrefix = '324-ERC20';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
}

class ZkSyncEraTestnet extends Testnet implements EthereumNetwork {
  name = 'ZkSyncEraTestnet';
  family = CoinFamily.ZKSYNCERA;
  explorerUrl = 'https://sepolia.explorer.zksync.io/tx/';
  accountExplorerUrl = 'https://sepolia.explorer.zksync.io/address/';
  chainId = 300;
  nativeCoinOperationHashPrefix = '300';
  tokenOperationHashPrefix = '300-ERC20';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
  forwarderFactoryAddress = '0xdd498702f44c4da08eb9e08d3f015eefe5cb71fc';
  forwarderImplementationAddress = '0xbe69cae311191fb45e648ed20847f06fad2dbab4';
  walletV4ForwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  walletV4ForwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
  walletFactoryAddress = '0x4550e1e7616d3364877fc6c9324938dab678621a';
  walletImplementationAddress = '0x92db2759d1dca129a0d9d46877f361be819184c4';
}

class Berachain extends Mainnet implements EthereumNetwork {
  name = 'Bera';
  family = CoinFamily.BERA;
  explorerUrl = 'https://berascan.com/tx/';
  accountExplorerUrl = 'https://berascan.com/address/';
  chainId = 80094;
  nativeCoinOperationHashPrefix = '80094';
  tokenOperationHashPrefix = '80094-ERC20';
  batcherContractAddress = '0xedf1a0016d9c41d2ad0c275e1ba708361a90c0d1';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
}

class BerachainTestnet extends Testnet implements EthereumNetwork {
  name = 'BeraTestnet';
  family = CoinFamily.BERA;
  explorerUrl = 'https://testnet.berascan.com/tx/';
  accountExplorerUrl = 'https://testnet.berascan.com/address/';
  chainId = 80069;
  nativeCoinOperationHashPrefix = '80069';
  tokenOperationHashPrefix = '80069-ERC20';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
}

class Oas extends Mainnet implements EthereumNetwork {
  name = 'Oas';
  family = CoinFamily.OAS;
  explorerUrl = 'https://explorer.oasys.games/tx/';
  accountExplorerUrl = 'https://explorer.oasys.games/address/';
  chainId = 248;
  nativeCoinOperationHashPrefix = '248';
  batcherContractAddress = '0xedf1a0016d9c41d2ad0c275e1ba708361a90c0d1';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
}

class OasTestnet extends Testnet implements EthereumNetwork {
  name = 'OasTestnet';
  family = CoinFamily.OAS;
  explorerUrl = 'https://explorer.testnet.oasys.games/tx/';
  accountExplorerUrl = 'https://explorer.testnet.oasys.games/address/';
  chainId = 9372;
  nativeCoinOperationHashPrefix = '9372';
  batcherContractAddress = '0xedf1a0016d9c41d2ad0c275e1ba708361a90c0d1';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
}

class Coredao extends Mainnet implements EthereumNetwork {
  name = 'Coredao';
  family = CoinFamily.COREDAO;
  explorerUrl = 'https://scan.coredao.org/tx/';
  accountExplorerUrl = 'https://scan.coredao.org/address/';
  chainId = 1116;
  nativeCoinOperationHashPrefix = '1116';
  batcherContractAddress = '0xc5d7a3b4c490c6242fb28f20e5fe33cd983372a3';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
}

class CoredaoTestnet extends Testnet implements EthereumNetwork {
  name = 'CoredaoTestnet';
  family = CoinFamily.COREDAO;
  explorerUrl = 'https://scan.test2.btcs.network/tx/';
  accountExplorerUrl = 'https://scan.test2.btcs.network/address/';
  chainId = 1114;
  nativeCoinOperationHashPrefix = '1114';
  batcherContractAddress = '0xc5d7a3b4c490c6242fb28f20e5fe33cd983372a3';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
}

class IP extends Mainnet implements EthereumNetwork {
  name = 'Data Network';
  family = CoinFamily.IP;
  explorerUrl = 'https://datanetscan.io/tx/';
  accountExplorerUrl = 'https://datanetscan.io/address/';
  chainId = 1514;
  nativeCoinOperationHashPrefix = '1514';
}

class IPTestnet extends Testnet implements EthereumNetwork {
  name = 'Data Network Testnet';
  family = CoinFamily.IP;
  explorerUrl = 'https://aeneid.datanetscan.io/tx/';
  accountExplorerUrl = 'https://aeneid.datanetscan.io/address/';
  chainId = 1315;
  nativeCoinOperationHashPrefix = '1315';
}

class ApeChain extends Mainnet implements EthereumNetwork {
  name = 'ApeChain';
  family = CoinFamily.APECHAIN;
  explorerUrl = 'https://apescan.io/tx/';
  accountExplorerUrl = 'https://apescan.io/address/';
  chainId = 33139;
  nativeCoinOperationHashPrefix = '33139';
}

class ApeChainTestnet extends Testnet implements EthereumNetwork {
  name = 'ApeChainTestnet';
  family = CoinFamily.APECHAIN;
  explorerUrl = 'https://curtis.apescan.io/tx/';
  accountExplorerUrl = 'https://curtis.apescan.io/address/';
  chainId = 33111;
  nativeCoinOperationHashPrefix = '33111';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
  walletFactoryAddress = '0x809ee567e413543af1caebcdb247f6a67eafc8dd';
  walletImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
}

class AbstractEth extends Mainnet implements EthereumNetwork {
  name = 'Abstract Ethereum';
  family = CoinFamily.ABSTRACTETH;
  explorerUrl = 'https://abscan.org/tx/';
  accountExplorerUrl = 'https://abscan.org/address/';
  chainId = 2741;
  nativeCoinOperationHashPrefix = '2741';
}

class AbstractEthTestnet extends Testnet implements EthereumNetwork {
  name = 'Testnet Abstract Ethereum';
  family = CoinFamily.ABSTRACTETH;
  explorerUrl = 'https://sepolia.abscan.org/tx/';
  accountExplorerUrl = 'https://sepolia.abscan.org/address/';
  chainId = 11124;
  nativeCoinOperationHashPrefix = '11124';
}

class Pharos extends Mainnet implements EthereumNetwork {
  name = 'Pharos';
  family = CoinFamily.PHRS;
  explorerUrl = ''; // TODO: WIN-5787 Add mainnet url when available
  accountExplorerUrl = ''; // TODO: WIN-5787 Add mainnet url when available
  chainId = 688688; // TODO: WIN-5787 Add mainnet id when available
  nativeCoinOperationHashPrefix = '688688';
}

class PharosTestnet extends Testnet implements EthereumNetwork {
  name = 'PharosTestnet';
  family = CoinFamily.PHRS;
  explorerUrl = 'https://atlantic.pharosscan.xyz/tx/';
  accountExplorerUrl = 'https://atlantic.pharosscan.xyz/address/';
  chainId = 688689;
  nativeCoinOperationHashPrefix = '688689';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
  walletFactoryAddress = '0x809ee567e413543af1caebcdb247f6a67eafc8dd';
  walletImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
}

class Creditcoin extends Mainnet implements EthereumNetwork {
  name = 'Creditcoin';
  family = CoinFamily.CTC;
  explorerUrl = 'https://creditcoin.blockscout.com/tx/';
  accountExplorerUrl = 'https://creditcoin.blockscout.com/address/';
  chainId = 102030;
  nativeCoinOperationHashPrefix = '102030';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
  walletFactoryAddress = '0x809ee567e413543af1caebcdb247f6a67eafc8dd';
  walletImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
}

class Plasma extends Mainnet implements EthereumNetwork {
  name = 'Plasma';
  family = CoinFamily.XPL;
  explorerUrl = 'https://plasmascan.to/tx/';
  accountExplorerUrl = 'https://plasmascan.to/address/';
  chainId = 9745;
  nativeCoinOperationHashPrefix = '9745';
}

class PlasmaTestnet extends Testnet implements EthereumNetwork {
  name = 'PlasmaTestnet';
  family = CoinFamily.XPL;
  explorerUrl = 'https://testnet.plasmascan.to/tx/';
  accountExplorerUrl = 'https://testnet.plasmascan.to/address/';
  chainId = 9746;
  nativeCoinOperationHashPrefix = '9746';
}

class HypeEVMTestnet extends Testnet implements EthereumNetwork {
  name = 'HyperliquidEVMTestnet';
  family = CoinFamily.HYPEEVM;
  explorerUrl = 'https://hyperscan.sh/tx/';
  accountExplorerUrl = 'https://hyperscan.sh/address/';
  chainId = 998;
  nativeCoinOperationHashPrefix = '998';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
  walletFactoryAddress = '0x809ee567e413543af1caebcdb247f6a67eafc8dd';
  walletImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
}

class HypeEVM extends Mainnet implements EthereumNetwork {
  name = 'HyperliquidEVM';
  family = CoinFamily.HYPEEVM;
  explorerUrl = 'https://hyperevmscan.io/tx/';
  accountExplorerUrl = 'https://hyperevmscan.io/address/';
  chainId = 999;
  nativeCoinOperationHashPrefix = '999';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
  walletFactoryAddress = '0x809ee567e413543af1caebcdb247f6a67eafc8dd';
  walletImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
}

class Hyperliquid extends Mainnet implements AccountNetwork {
  name = 'Hyperliquid';
  family = CoinFamily.HYPERLIQUID;
  explorerUrl = 'https://app.hyperliquid.xyz/explorer';
  accountExplorerUrl = 'https://app.hyperliquid.xyz/explorer';
}

class HyperliquidTestnet extends Testnet implements AccountNetwork {
  name = 'HyperliquidTestnet';
  family = CoinFamily.HYPERLIQUID;
  explorerUrl = 'https://app.hyperliquid-testnet.xyz/explorer';
  accountExplorerUrl = 'https://app.hyperliquid-testnet.xyz/explorer';
}

class KavaEVMTestnet extends Testnet implements EthereumNetwork {
  name = 'KavaEVMTestnet';
  family = CoinFamily.KAVAEVM;
  explorerUrl = 'https://testnet.kavascan.com/tx/';
  accountExplorerUrl = 'https://testnet.kavascan.com/address/';
  chainId = 2221;
  nativeCoinOperationHashPrefix = '2221';
}

class KavaEVM extends Mainnet implements EthereumNetwork {
  name = 'KavaEVM';
  family = CoinFamily.KAVAEVM;
  explorerUrl = 'https://kavascan.com/tx/';
  accountExplorerUrl = 'https://kavascan.com/address/';
  chainId = 2222;
  nativeCoinOperationHashPrefix = '2222';
}

class LineaETH extends Mainnet implements EthereumNetwork {
  name = 'Linea Ethereum Mainnet';
  family = CoinFamily.LINEAETH;
  explorerUrl = 'https://lineascan.build/tx/';
  accountExplorerUrl = 'https://lineascan.build/address/';
  chainId = 59144;
  nativeCoinOperationHashPrefix = '59144';
}

class LineaETHTestnet extends Testnet implements EthereumNetwork {
  name = 'Linea Ethereum Testnet';
  family = CoinFamily.LINEAETH;
  explorerUrl = 'https://sepolia.lineascan.build/tx/';
  accountExplorerUrl = 'https://sepolia.lineascan.build/address/';
  chainId = 59141;
  nativeCoinOperationHashPrefix = '59141';
}

class FluentETH extends Mainnet implements EthereumNetwork {
  name = 'Fluent Ethereum';
  family = CoinFamily.FLUENTETH;
  explorerUrl = 'https://fluentscan.xyz/tx/';
  accountExplorerUrl = 'https://fluentscan.xyz/address/';
  chainId = 25363;
  nativeCoinOperationHashPrefix = '25363';
}

class FluentETHTestnet extends Testnet implements EthereumNetwork {
  name = 'Testnet Fluent Ethereum';
  family = CoinFamily.FLUENTETH;
  explorerUrl = 'https://testnet.fluentscan.xyz/tx/';
  accountExplorerUrl = 'https://testnet.fluentscan.xyz/address/';
  chainId = 20994;
  nativeCoinOperationHashPrefix = '20994';
}

class Mantle extends Mainnet implements EthereumNetwork {
  name = 'Mantle Native';
  family = CoinFamily.MANTLE;
  explorerUrl = 'https://mantlescan.xyz/tx/';
  accountExplorerUrl = 'https://mantlescan.xyz/address/';
  chainId = 5000;
  nativeCoinOperationHashPrefix = '5000';
}

class MantleTestnet extends Testnet implements EthereumNetwork {
  name = 'Testnet Mantle Native';
  family = CoinFamily.MANTLE;
  explorerUrl = 'https://sepolia.mantlescan.xyz/tx/';
  accountExplorerUrl = 'https://sepolia.mantlescan.xyz/address/';
  chainId = 5003;
  nativeCoinOperationHashPrefix = '5003';
}

class JovayETH extends Mainnet implements EthereumNetwork {
  name = 'Jovay Ethereum';
  family = CoinFamily.JOVAYETH;
  explorerUrl = 'https://explorer.jovay.io/tx/';
  accountExplorerUrl = 'https://explorer.jovay.io/address/';
  chainId = 5734951;
  nativeCoinOperationHashPrefix = '5734951';
}

class JovayETHTestnet extends Testnet implements EthereumNetwork {
  name = 'Testnet Jovay Ethereum';
  family = CoinFamily.JOVAYETH;
  explorerUrl = 'https://sepolia-explorer.jovay.io/tx/';
  accountExplorerUrl = 'https://sepolia-explorer.jovay.io/address/';
  chainId = 2019775;
  nativeCoinOperationHashPrefix = '2019775';
}

class Unieth extends Mainnet implements EthereumNetwork {
  name = 'Unichain';
  family = CoinFamily.UNIETH;
  explorerUrl = 'https://uniscan.xyz/tx/';
  accountExplorerUrl = 'https://uniscan.xyz/address/';
  chainId = 130;
  nativeCoinOperationHashPrefix = '130';
}

class UniethTestnet extends Testnet implements EthereumNetwork {
  name = 'Testnet Unichain';
  family = CoinFamily.UNIETH;
  explorerUrl = 'https://sepolia.uniscan.xyz/tx/';
  accountExplorerUrl = 'https://sepolia.uniscan.xyz/address/';
  chainId = 1301;
  nativeCoinOperationHashPrefix = '1301';
}

class Hppeth extends Mainnet implements EthereumNetwork {
  name = 'House Party Protocol';
  family = CoinFamily.HPPETH;
  explorerUrl = 'https://explorer.hpp.io/tx/';
  accountExplorerUrl = 'https://explorer.hpp.io/address/';
  chainId = 190415;
  nativeCoinOperationHashPrefix = '190415';
}

class HppethTestnet extends Testnet implements EthereumNetwork {
  name = 'Testnet House Party Protocol';
  family = CoinFamily.HPPETH;
  explorerUrl = 'https://sepolia-explorer.hpp.io/tx/';
  accountExplorerUrl = 'https://sepolia-explorer.hpp.io/address/';
  chainId = 181228;
  nativeCoinOperationHashPrefix = '181228';
}

class HoodethTestnet extends Testnet implements EthereumNetwork {
  name = 'Testnet Robinhood Chain';
  family = CoinFamily.HOODETH;
  explorerUrl = 'https://explorer.testnet.chain.robinhood.com/tx/';
  accountExplorerUrl = 'https://explorer.testnet.chain.robinhood.com/address/';
  chainId = 46630;
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
  nativeCoinOperationHashPrefix = '46630';
}

class Hoodeth extends Mainnet implements EthereumNetwork {
  name = 'Robinhood Chain';
  family = CoinFamily.HOODETH;
  explorerUrl = 'https://robinhoodchain.blockscout.com/tx/';
  accountExplorerUrl = 'https://robinhoodchain.blockscout.com/address/';
  chainId = 4663;
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
  nativeCoinOperationHashPrefix = '4663';
}

class HumanityProtocol extends Mainnet implements EthereumNetwork {
  name = 'Humanity Protocol';
  family = CoinFamily.H;
  explorerUrl = 'https://explorer.humanity.org/mainnet/txns/';
  accountExplorerUrl = 'https://explorer.humanity.org/mainnet/accounts/';
  chainId = 6985385;
  nativeCoinOperationHashPrefix = '6985385';
}

class HumanityProtocolTestnet extends Testnet implements EthereumNetwork {
  name = 'Testnet Humanity Protocol';
  family = CoinFamily.H;
  explorerUrl = 'https://explorer.humanity.org/testnet/txns/';
  accountExplorerUrl = 'https://explorer.humanity.org/testnet/accounts/';
  chainId = 7080969;
  nativeCoinOperationHashPrefix = '7080969';
}

class Xlayer extends Mainnet implements EthereumNetwork {
  name = 'X Layer';
  family = CoinFamily.OKBXLAYER;
  explorerUrl = 'https://www.oklink.com/x-layer/tx/';
  accountExplorerUrl = 'https://www.oklink.com/x-layer/address/';
  chainId = 196;
  nativeCoinOperationHashPrefix = '196';
}

class XlayerTestnet extends Testnet implements EthereumNetwork {
  name = 'Testnet X Layer';
  family = CoinFamily.OKBXLAYER;
  explorerUrl = 'https://www.oklink.com/x-layer-testnet/tx/';
  accountExplorerUrl = 'https://www.oklink.com/x-layer-testnet/address/';
  chainId = 1952;
  nativeCoinOperationHashPrefix = '1952';
}

class Morph extends Mainnet implements EthereumNetwork {
  name = 'Morph Mainnet';
  family = CoinFamily.MORPH;
  explorerUrl = 'https://explorer-api-hoodi.morphl2.io/tx/'; // TODO: WIN-8134 add mainnet url when available
  accountExplorerUrl = 'https://explorer-api-hoodi.morphl2.io/address/'; // TODO: WIN-8134 add mainnet account explorer url when available
  chainId = 2818;
  nativeCoinOperationHashPrefix = '2818';
}

class MorphTestnet extends Testnet implements EthereumNetwork {
  name = 'Morph Testnet';
  family = CoinFamily.MORPH;
  explorerUrl = 'https://explorer-hoodi.morph.network/tx/';
  accountExplorerUrl = 'https://explorer-hoodi.morph.network/address/';
  chainId = 2910;
  nativeCoinOperationHashPrefix = '2910';
}

class MorphETH extends Mainnet implements EthereumNetwork {
  name = 'Morph Ethereum Mainnet';
  family = CoinFamily.MORPHETH;
  explorerUrl = 'https://explorer.morph.network/tx/';
  accountExplorerUrl = 'https://explorer.morph.network/address/';
  chainId = 2818;
  nativeCoinOperationHashPrefix = '2818';
}

class MorphETHTestnet extends Testnet implements EthereumNetwork {
  name = 'Morph Ethereum Testnet';
  family = CoinFamily.MORPHETH;
  explorerUrl = 'https://explorer-hoodi.morph.network/tx/';
  accountExplorerUrl = 'https://explorer-hoodi.morph.network/address/';
  chainId = 2910;
  nativeCoinOperationHashPrefix = '2910';
}

class CreditcoinTestnet extends Testnet implements EthereumNetwork {
  name = 'CreditcoinTestnet';
  family = CoinFamily.CTC;
  explorerUrl = 'https://creditcoin-testnet.blockscout.com/tx/';
  accountExplorerUrl = 'https://creditcoin-testnet.blockscout.com/address/';
  chainId = 102031;
  nativeCoinOperationHashPrefix = '102031';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
  walletFactoryAddress = '0x809ee567e413543af1caebcdb247f6a67eafc8dd';
  walletImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
}

class Sonic extends Mainnet implements EthereumNetwork {
  name = 'Sonic';
  family = CoinFamily.SONIC;
  explorerUrl = 'https://sonicscan.org/tx/';
  accountExplorerUrl = 'https://sonicscan.org/address/';
  chainId = 146;
  nativeCoinOperationHashPrefix = '146';
}

class SonicTestnet extends Testnet implements EthereumNetwork {
  name = 'SonicTestnet';
  family = CoinFamily.SONIC;
  explorerUrl = 'https://testnet.sonicscan.org/tx/';
  accountExplorerUrl = 'https://testnet.sonicscan.org/address/';
  chainId = 14601;
  nativeCoinOperationHashPrefix = '14601';
  walletFactoryAddress = '0x809ee567e413543af1caebcdb247f6a67eafc8dd';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
  walletImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
}

class Usdt0 extends Mainnet implements EthereumNetwork {
  name = 'StableEVM';
  family = CoinFamily.USDT0;
  explorerUrl = 'https://stablescan.xyz/tx/';
  accountExplorerUrl = 'https://stablescan.xyz/address/';
  chainId = 988;
  nativeCoinOperationHashPrefix = '988';
}

class Usdt0Testnet extends Testnet implements EthereumNetwork {
  name = 'Testnet StableEVM';
  family = CoinFamily.USDT0;
  explorerUrl = 'https://testnet.stablescan.xyz/tx/';
  accountExplorerUrl = 'https://testnet.stablescan.xyz/address/';
  chainId = 2201;
  nativeCoinOperationHashPrefix = '2201';
}

class Kaia extends Mainnet implements EthereumNetwork {
  name = 'Kaia';
  family = CoinFamily.KAIA;
  explorerUrl = 'https://kaiascan.io/tx/';
  accountExplorerUrl = 'https://kaiascan.io/address/';
  chainId = 8217;
  nativeCoinOperationHashPrefix = '8217';
}

class KaiaTestnet extends Testnet implements EthereumNetwork {
  name = 'KaiaTestnet';
  family = CoinFamily.KAIA;
  explorerUrl = 'https://kairos.kaiascan.io/tx/';
  accountExplorerUrl = 'https://kairos.kaiascan.io/address/';
  chainId = 1001;
  nativeCoinOperationHashPrefix = '1001';
  walletFactoryAddress = '0x809ee567e413543af1caebcdb247f6a67eafc8dd';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
  walletImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
}

class Irys extends Mainnet implements EthereumNetwork {
  name = 'Irys';
  family = CoinFamily.IRYS;
  explorerUrl = 'https://evm-explorer.irys.xyz/tx/';
  accountExplorerUrl = 'https://evm-explorer.irys.xyz/address/';
  chainId = 3282;
  nativeCoinOperationHashPrefix = '3282';
}

class IrysTestnet extends Testnet implements EthereumNetwork {
  name = 'IrysTestnet';
  family = CoinFamily.IRYS;
  explorerUrl = 'https://testnet-explorer.irys.xyz/tx/';
  accountExplorerUrl = 'https://testnet-explorer.irys.xyz/address/';
  chainId = 1270;
  nativeCoinOperationHashPrefix = '1270';
  walletFactoryAddress = '0x809ee567e413543af1caebcdb247f6a67eafc8dd';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
  walletImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
}

class Og extends Mainnet implements EthereumNetwork {
  name = 'Zero Gravity';
  family = CoinFamily.OG;
  explorerUrl = 'https://chainscan.0g.ai/tx/';
  accountExplorerUrl = 'https://chainscan.0g.ai/address/';
  chainId = 16661;
  nativeCoinOperationHashPrefix = '16661';
}

class OgTestnet extends Testnet implements EthereumNetwork {
  name = 'Zero Gravity Testnet';
  family = CoinFamily.OG;
  explorerUrl = 'https://chainscan-galileo.0g.ai/tx/';
  accountExplorerUrl = 'https://chainscan-galileo.0g.ai/address/';
  chainId = 16602;
  nativeCoinOperationHashPrefix = '16602';
}

class Xdc extends Mainnet implements EthereumNetwork {
  name = 'XdcChain';
  family = CoinFamily.XDC;
  explorerUrl = 'https://xdcscan.com/tx/';
  accountExplorerUrl = 'https://xdcscan.com/address/';
  chainId = 50;
  nativeCoinOperationHashPrefix = '50';
  batcherContractAddress = '0xc5d7a3b4c490c6242fb28f20e5fe33cd983372a3';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
}
class XdcTestnet extends Testnet implements EthereumNetwork {
  name = 'XdcChainTestnet';
  family = CoinFamily.XDC;
  explorerUrl = 'https://testnet.xdcscan.com/tx/';
  accountExplorerUrl = 'https://testnet.xdcscan.com/address/';
  chainId = 51;
  nativeCoinOperationHashPrefix = '51';
  batcherContractAddress = '0xebe27913fcc7510eadf10643a8f86bf5492a9541';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
}
class Wemix extends Mainnet implements EthereumNetwork {
  name = 'WemixChain';
  family = CoinFamily.WEMIX;
  explorerUrl = 'https://explorer.wemix.com/tx/';
  accountExplorerUrl = 'https://explorer.wemix.com/address/';
  chainId = 1111;
  nativeCoinOperationHashPrefix = '1111';
  batcherContractAddress = '0xc5d7a3b4c490c6242fb28f20e5fe33cd983372a3';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
}
class WemixTestnet extends Testnet implements EthereumNetwork {
  name = 'WemixChainTestnet';
  family = CoinFamily.WEMIX;
  explorerUrl = 'https://explorer.test.wemix.com/tx/';
  accountExplorerUrl = 'https://explorer.test.wemix.com/address/';
  chainId = 1112;
  nativeCoinOperationHashPrefix = '1112';
  batcherContractAddress = '0xc5d7a3b4c490c6242fb28f20e5fe33cd983372a3';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
}
class MonadTestnet extends Testnet implements EthereumNetwork {
  name = 'MonadTestnet';
  family = CoinFamily.MON;
  explorerUrl = 'https://testnet.monadexplorer.com/tx/';
  accountExplorerUrl = 'https://testnet.monadexplorer.com/address/';
  chainId = 10143;
  nativeCoinOperationHashPrefix = '10143';
  walletFactoryAddress = '0x809ee567e413543af1caebcdb247f6a67eafc8dd';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
  walletImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
}
class Monad extends Mainnet implements EthereumNetwork {
  name = 'Monad';
  family = CoinFamily.MON;
  explorerUrl = 'https://mainnet-beta.monvision.io/tx/';
  chainId = 143;
  nativeCoinOperationHashPrefix = '143';
  walletImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
}

class World extends Mainnet implements EthereumNetwork {
  name = 'Worldchain';
  family = CoinFamily.WORLD;
  explorerUrl = 'https://worldscan.org/tx/';
  accountExplorerUrl = 'https://worldscan.org/address/';
  chainId = 480;
  nativeCoinOperationHashPrefix = '480';
  walletImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
}

class WorldTestnet extends Testnet implements EthereumNetwork {
  name = 'WorldchainTestnet';
  family = CoinFamily.WORLD;
  explorerUrl = 'https://sepolia.worldscan.org/tx/';
  accountExplorerUrl = 'https://sepolia.worldscan.org/address/';
  chainId = 4801;
  nativeCoinOperationHashPrefix = '4801';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
  walletImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
}

class Soneium extends Mainnet implements EthereumNetwork {
  name = 'Soneium';
  family = CoinFamily.SONEIUM;
  explorerUrl = 'https://soneium.blockscout.com/tx/';
  accountExplorerUrl = 'https://soneium.blockscout.com/address/';
  chainId = 1868;
  nativeCoinOperationHashPrefix = '1868';
  walletImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
  walletFactoryAddress = '0x809ee567e413543af1caebcdb247f6a67eafc8dd';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
}

class SoneiumTestnet extends Testnet implements EthereumNetwork {
  name = 'SoneiumTestnet';
  family = CoinFamily.SONEIUM;
  explorerUrl = 'https://soneium-minato.blockscout.com/tx/';
  accountExplorerUrl = 'https://soneium-minato.blockscout.com/address/';
  chainId = 1946;
  nativeCoinOperationHashPrefix = '1946';
  walletFactoryAddress = '0x809ee567e413543af1caebcdb247f6a67eafc8dd';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
  walletImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
}

class ScrollEth extends Mainnet implements EthereumNetwork {
  name = 'Scroll';
  family = CoinFamily.SCROLLETH;
  explorerUrl = 'https://scrollscan.com/tx/';
  accountExplorerUrl = 'https://scrollscan.com/address/';
  chainId = 534352;
  nativeCoinOperationHashPrefix = '534352';
}

class ScrollEthTestnet extends Testnet implements EthereumNetwork {
  name = 'Scroll Sepolia';
  family = CoinFamily.SCROLLETH;
  explorerUrl = 'https://sepolia.scrollscan.com/tx/';
  accountExplorerUrl = 'https://sepolia.scrollscan.com/address/';
  chainId = 534351;
  nativeCoinOperationHashPrefix = '534351';
}

class SeiEvm extends Mainnet implements EthereumNetwork {
  name = 'Seievm';
  family = CoinFamily.SEIEVM;
  explorerUrl = 'https://seiscan.io/tx/';
  accountExplorerUrl = 'https://seiscan.io/address/';
  chainId = 1329;
  nativeCoinOperationHashPrefix = '1329';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
}

class SeiEvmTestnet extends Testnet implements EthereumNetwork {
  name = 'SeiEvmTestnet';
  family = CoinFamily.SEIEVM;
  explorerUrl = 'https://testnet.seiscan.io/tx/';
  accountExplorerUrl = 'https://testnet.seiscan.io/address/';
  chainId = 1328;
  nativeCoinOperationHashPrefix = '1328';
  walletFactoryAddress = '0x809ee567e413543af1caebcdb247f6a67eafc8dd';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
  walletImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
}

class SomniaTestnet extends Testnet implements EthereumNetwork {
  name = 'SomniaTestnet';
  family = CoinFamily.STT;
  explorerUrl = 'https://shannon-explorer.somnia.network/tx/';
  accountExplorerUrl = 'https://shannon-explorer.somnia.network/address/';
  chainId = 50312;
  nativeCoinOperationHashPrefix = '50312';
  walletFactoryAddress = '0x809ee567e413543af1caebcdb247f6a67eafc8dd';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
  walletImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
}

class Somi extends Mainnet implements EthereumNetwork {
  name = 'Somnia';
  family = CoinFamily.SOMI;
  explorerUrl = 'https://mainnet.somnia.w3us.site/tx/';
  chainId = 5031;
  nativeCoinOperationHashPrefix = '5031';
  walletImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
  walletFactoryAddress = '0x809ee567e413543af1caebcdb247f6a67eafc8dd';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
}

export class FlareP extends Mainnet implements FlareNetwork {
  assetId = '2MxKSeEWXViLdYyDhW1SQ46AECZEbE2bnVRZptv42JrxqyUX5k';
  name = 'FlareP';
  family = CoinFamily.FLRP;
  explorerUrl = 'https://flare.space/dapp/p-chain-explorer/tx/';
  accountExplorerUrl = 'https://flarescan.com/blockchain/pvm/address/';
  blockchainID = '11111111111111111111111111111111LpoYY';
  cChainBlockchainID = 'umkbhSrjVw5nUvy1eo25AdrjRkPBdtzAMewuxA2rqEx4YMo4c';
  xChainBlockchainID = 'fK5e6T3EniMqagBkxXjAug9EbhFDZbEzPPr4f22uwMoP5i2cJ';
  networkID = 14;
  hrp = 'flare';
  alias = 'P';
  vm = 'platformvm';
  minImportToPFee = '1261000'; // 0.1261 FLR
  txFee = '200000'; // FLR P-chain import requires higher fee than base txFee
  baseTxFee = '1000000';
  maxImportFee = '10000000'; // defaults
  createAssetTxFee = '1000000';
  createSubnetTx = '100000000'; // defaults
  transformSubnetTxFee = '100000000';
  createChainTx = '100000000'; // defaults
  creationTxFee = '10000000'; // defaults
  minConsumption = '0.1';
  maxConsumption = '0.12';
  maxSupply = '103688266974000000000'; // 103B tokens
  minStake = '1000000000000000'; // 1M FLR
  minStakeDuration = '5256000'; // 2 months
  maxStakeDuration = '31536000'; // 1 year
  minDelegationStake = '50000000000000'; // 50000 FLR
  minDelegationFee = '0';
  addPrimaryNetworkValidatorFee = '0';
  addSubnetValidatorFee = '1000000';
  addSubnetDelegatorFee = '1000000';
}

export class FlarePTestnet extends Testnet implements FlareNetwork {
  name = 'FlarePTestnet';
  family = CoinFamily.FLRP;
  explorerUrl = 'https://coston2.testnet.flarescan.com/blockchain/pvm/tx/';
  accountExplorerUrl = 'https://coston2.testnet.flarescan.com/blockchain/pvm/address/';
  flarePublicUrl = 'https://coston2.testnet.flare.network';
  blockchainID = '11111111111111111111111111111111LpoYY';
  cChainBlockchainID = 'vE8M98mEQH6wk56sStD1ML8HApTgSqfJZLk9gQ3Fsd4i6m3Bi';
  xChainBlockchainID = 'FJuSwZuP85eyBpuBrKECnpPedGyXoDy2hP9q4JD8qBTZGxYJ';
  networkID = 114;
  hrp = 'costwo';
  alias = 'P';
  assetId = 'fxMAKpBQQpFedrUhWMsDYfCUJxdUw4mneTczKBzNg3rc2JUub';
  vm = 'platformvm';
  minImportToPFee = '1261000'; // 0.1261 FLR
  txFee = '200000'; // FLR P-chain import requires higher fee than base txFee
  baseTxFee = '1000000';
  maxImportFee = '10000000'; // defaults
  createAssetTxFee = '1000000';
  createSubnetTx = '100000000'; // defaults
  transformSubnetTxFee = '100000000';
  createChainTx = '100000000'; // defaults
  creationTxFee = '10000000'; // defaults
  minConsumption = '0.1';
  maxConsumption = '0.12';
  maxSupply = '79000000000000000000000'; // 79 trillion tokens
  minStake = '1000000000000000'; // 1M FLR
  minStakeDuration = '5256000'; // 2 months
  maxStakeDuration = '31536000'; // 1 year
  minDelegationStake = '50000000000000'; // 50000 FLR
  minDelegationFee = '0';
  addPrimaryNetworkValidatorFee = '0';
  addSubnetValidatorFee = '1000000';
  addSubnetDelegatorFee = '1000000';
}

export class Flare extends Mainnet implements EthereumNetwork {
  name = 'Flarechain';
  family = CoinFamily.FLR;
  explorerUrl = 'https://flarescan.com/tx/';
  accountExplorerUrl = 'https://flarescan.com/blockchain/address/';
  flarePublicUrl = 'https://flarescan.com';
  chainId = 14;
  nativeCoinOperationHashPrefix = '14';
  walletFactoryAddress = '0x809ee567e413543af1caebcdb247f6a67eafc8dd';
  walletImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
  batcherContractAddress = '0xc5d7a3b4c490c6242fb28f20e5fe33cd983372a3';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
}

export class FlareTestnet extends Testnet implements EthereumNetwork {
  name = 'FlarechainTestnet';
  family = CoinFamily.FLR;
  explorerUrl = 'https://coston2.testnet.flarescan.com/tx/';
  accountExplorerUrl = 'https://coston2.testnet.flarescan.com/blockchain/address/';
  chainId = 114;
  nativeCoinOperationHashPrefix = '114';
  walletFactoryAddress = '0x809ee567e413543af1caebcdb247f6a67eafc8dd';
  walletImplementationAddress = '0x944fef03af368414f29dc31a72061b8d64f568d2';
  batcherContractAddress = '0xc5d7a3b4c490c6242fb28f20e5fe33cd983372a3';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
}
class Songbird extends Mainnet implements EthereumNetwork {
  name = 'Songbirdchain';
  family = CoinFamily.SGB;
  explorerUrl = 'https://songbird-explorer.flare.network/tx/';
  accountExplorerUrl = 'https://songbird-explorer.flare.network/address/';
  chainId = 19;
  nativeCoinOperationHashPrefix = '19';
  batcherContractAddress = '0xc5d7a3b4c490c6242fb28f20e5fe33cd983372a3';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
}
class SongbirdTestnet extends Testnet implements EthereumNetwork {
  name = 'SongbirdchainTestnet';
  family = CoinFamily.SGB;
  explorerUrl = 'https://coston-explorer.flare.network/tx/';
  accountExplorerUrl = 'https://coston-explorer.flare.network/address/';
  chainId = 16;
  nativeCoinOperationHashPrefix = '16';
  batcherContractAddress = '0xc5d7a3b4c490c6242fb28f20e5fe33cd983372a3';
  forwarderFactoryAddress = '0x37996e762fa8b671869740c79eb33f625b3bf92a';
  forwarderImplementationAddress = '0xd5fe1c1f216b775dfd30638fa7164d41321ef79b';
}
class BaseChainTestnet extends Testnet implements EthereumNetwork {
  //BaseETH testnet
  name = 'BaseChainTestnet';
  family = CoinFamily.BASEETH;
  explorerUrl = 'https://sepolia.basescan.org/tx/';
  accountExplorerUrl = 'https://sepolia.basescan.org/address/';
  chainId = 84532;
  nativeCoinOperationHashPrefix = '84532';
  tokenOperationHashPrefix = '84532-ERC20';
  forwarderFactoryAddress = '0xdd498702f44c4da08eb9e08d3f015eefe5cb71fc';
  forwarderImplementationAddress = '0xbe69cae311191fb45e648ed20847f06fad2dbab4';
  walletFactoryAddress = '0x4550e1e7616d3364877fc6c9324938dab678621a';
  walletImplementationAddress = '0x92db2759d1dca129a0d9d46877f361be819184c4';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
}

class BaseChain extends Mainnet implements EthereumNetwork {
  //BaseETH
  name = 'BaseChain';
  family = CoinFamily.BASEETH;
  explorerUrl = 'https://basescan.org/tx/';
  accountExplorerUrl = 'https://basescan.org/address/';
  chainId = 8453;
  nativeCoinOperationHashPrefix = '8453';
  tokenOperationHashPrefix = '8453-ERC20';
  forwarderFactoryAddress = '0xdd498702f44c4da08eb9e08d3f015eefe5cb71fc';
  forwarderImplementationAddress = '0xbe69cae311191fb45e648ed20847f06fad2dbab4';
  walletFactoryAddress = '0x4550e1e7616d3364877fc6c9324938dab678621a';
  walletImplementationAddress = '0x92db2759d1dca129a0d9d46877f361be819184c4';
  batcherContractAddress = '0x3e1e5d78e44f15593b3b61ed278f12c27f0ff33e';
}

class Polymesh extends Mainnet implements PolyxNetwork {
  name = 'Polymesh';
  family = CoinFamily.POLYX;
  explorerUrl = 'https://polymesh.subscan.io/extrinsic/';
  specName = 'polymesh_mainnet' as SubstrateSpecNameType;
  genesisHash = '0x6fbd74e5e1d0a61d52ccfe9d4adaed16dd3a7caa37c6bc4d0c2fa12e8b2f4063';
  specVersion = 7002000;
  chainName = 'Polymesh Mainnet';
  txVersion = 7;
  v8SpecVersion = 8000000;
  v8TxVersion = 8;
}

class PolymeshTestnet extends Testnet implements PolyxNetwork {
  name = 'PolymeshTestnet';
  family = CoinFamily.POLYX;
  explorerUrl = 'https://polymesh-testnet.subscan.io/extrinsic/';
  specName = 'polymesh_testnet' as SubstrateSpecNameType;
  genesisHash = '0x2ace05e703aa50b48c0ccccfc8b424f7aab9a1e2c424ed12e45d20b1e8ffd0d6';
  specVersion = 7002000;
  chainName = 'Polymesh Testnet';
  txVersion = 7;
  v8SpecVersion = 8000000;
  v8TxVersion = 8;
}

class Vet extends Mainnet implements EthereumNetwork {
  name = 'VeChain';
  family = CoinFamily.VET;
  explorerUrl = 'https://explore.vechain.org/transactions/';
  accountExplorerUrl = 'https://explore.vechain.org/accounts/';
  chainId = 100009;
  forwarderFactoryAddress = '0x65343e18c376d2fc8c3cf10cd146d63e2e0dc9ef';
  forwarderImplementationAddress = '0x62de34c87f847d385af07f6c25dbd97b1fffefc0';
}

class VetTestnet extends Testnet implements EthereumNetwork {
  name = 'VeChainTestnet';
  family = CoinFamily.VET;
  explorerUrl = 'https://explore-testnet.vechain.org/transactions/';
  accountExplorerUrl = 'https://explore-testnet.vechain.org/accounts/';
  chainId = 100010;
  forwarderFactoryAddress = '0x65343e18c376d2fc8c3cf10cd146d63e2e0dc9ef';
  forwarderImplementationAddress = '0x62de34c87f847d385af07f6c25dbd97b1fffefc0';
}

// Spyglass has no address page; addresses are reachable only through its search, so no accountExplorerUrl.
class Vfx extends Mainnet implements AccountNetwork {
  name = 'VerifiedX';
  family = CoinFamily.VFX;
  explorerUrl = 'https://spyglass.verifiedx.io/transaction/';
}

class VfxTestnet extends Testnet implements AccountNetwork {
  name = 'Testnet VerifiedX';
  family = CoinFamily.VFX;
  explorerUrl = 'https://spyglass-testnet.verifiedx.io/transaction/';
}

class Iota extends Mainnet implements AccountNetwork {
  name = 'Iota';
  family = CoinFamily.IOTA;
  explorerUrl = 'https://explorer.iota.org/txblock/?network=mainnet';
  accountExplorerUrl = 'https://explorer.iota.org/address/?network=mainnet';
}

class IotaTestnet extends Testnet implements AccountNetwork {
  name = 'Testnet Iota';
  family = CoinFamily.IOTA;
  explorerUrl = 'https://explorer.iota.org/txblock/?network=testnet';
  accountExplorerUrl = 'https://explorer.iota.org/address/?network=testnet';
}

class Flow extends Mainnet implements EthereumNetwork {
  name = 'Flow';
  family = CoinFamily.FLOW;
  explorerUrl = 'https://evm.flowscan.io/tx/';
  accountExplorerUrl = 'https://evm.flowscan.io/address/';
  chainId = 747;
  nativeCoinOperationHashPrefix = '747';
}

class FlowTestnet extends Testnet implements EthereumNetwork {
  name = 'FlowTestnet';
  family = CoinFamily.FLOW;
  explorerUrl = 'https://evm-testnet.flowscan.io/tx/';
  accountExplorerUrl = 'https://evm-testnet.flowscan.io/address/';
  chainId = 545;
  nativeCoinOperationHashPrefix = '545';
}

class GasEvm extends Mainnet implements EthereumNetwork {
  name = 'Neo X';
  family = CoinFamily.GASEVM;
  explorerUrl = 'https://neoxscan.ngd.network/tx/';
  accountExplorerUrl = 'https://neoxscan.ngd.network/address/';
  chainId = 47763;
  nativeCoinOperationHashPrefix = '47763';
}

class GasEvmTestnet extends Testnet implements EthereumNetwork {
  name = 'Testnet Neo X';
  family = CoinFamily.GASEVM;
  explorerUrl = 'https://neoxt4scan.ngd.network/tx/';
  accountExplorerUrl = 'https://neoxt4scan.ngd.network/address/';
  chainId = 12227332;
  nativeCoinOperationHashPrefix = '12227332';
}

class MegaETH extends Mainnet implements EthereumNetwork {
  name = 'MegaETH';
  family = CoinFamily.MEGAETH;
  explorerUrl = 'https://megaeth.blockscout.com/tx/';
  accountExplorerUrl = 'https://megaeth.blockscout.com/address/';
  chainId = 4326;
  nativeCoinOperationHashPrefix = '4326';
}

class MegaETHTestnet extends Testnet implements EthereumNetwork {
  name = 'MegaETHTestnet';
  family = CoinFamily.MEGAETH;
  explorerUrl = 'https://www.megaexplorer.xyz/tx/';
  accountExplorerUrl = 'https://www.megaexplorer.xyz/address/';
  chainId = 6343;
  nativeCoinOperationHashPrefix = '6343';
}

class Plume extends Mainnet implements EthereumNetwork {
  name = 'Plume';
  family = CoinFamily.PLUME;
  explorerUrl = 'https://explorer.plume.org/tx/';
  accountExplorerUrl = 'https://explorer.plume.org/address/';
  chainId = 98866;
  nativeCoinOperationHashPrefix = '98866';
}

class HederaEVMTestnet extends Testnet implements EthereumNetwork {
  name = 'Testnet Hedera EVM';
  family = CoinFamily.HBAREVM;
  explorerUrl = 'https://hashscan.io/testnet/transaction/';
  accountExplorerUrl = 'https://hashscan.io/testnet/account/';
  chainId = 296;
  nativeCoinOperationHashPrefix = '296';
}

class HederaEVM extends Mainnet implements EthereumNetwork {
  name = 'Hedera EVM';
  family = CoinFamily.HBAREVM;
  explorerUrl = 'https://hashscan.io/mainnet/transaction/';
  accountExplorerUrl = 'https://hashscan.io/mainnet/account/';
  chainId = 295;
  nativeCoinOperationHashPrefix = '295';
}

class HemiEth extends Mainnet implements EthereumNetwork {
  name = 'Hemi Ethereum';
  family = CoinFamily.HEMIETH;
  explorerUrl = 'https://explorer.hemi.xyz/tx/';
  accountExplorerUrl = 'https://explorer.hemi.xyz/address/';
  chainId = 43111;
  nativeCoinOperationHashPrefix = '43111';
}

class HemiEthTestnet extends Testnet implements EthereumNetwork {
  name = 'Testnet Hemi Ethereum';
  family = CoinFamily.HEMIETH;
  explorerUrl = 'https://testnet.explorer.hemi.xyz/tx/';
  accountExplorerUrl = 'https://testnet.explorer.hemi.xyz/address/';
  chainId = 743111;
  nativeCoinOperationHashPrefix = '743111';
}
class KatanaEth extends Mainnet implements EthereumNetwork {
  name = 'Katana';
  family = CoinFamily.KATANAETH;
  explorerUrl = 'https://katanascan.com/tx/';
  accountExplorerUrl = 'https://katanascan.com/address/';
  chainId = 747474;
  nativeCoinOperationHashPrefix = '747474';
}

class KatanaEthTestnet extends Testnet implements EthereumNetwork {
  name = 'Testnet Katana';
  family = CoinFamily.KATANAETH;
  explorerUrl = 'https://explorer-bokuto.katanarpc.com/tx/';
  accountExplorerUrl = 'https://explorer-bokuto.katanarpc.com/address/';
  chainId = 737373;
  nativeCoinOperationHashPrefix = '737373';
}

class PrividiumETH extends Mainnet implements EthereumNetwork {
  name = 'Prividium Ethereum Mainnet';
  family = CoinFamily.PRIVIDIUMETH;
  explorerUrl = 'https://explorer.prividium.zksync.dev/tx/'; // TODO: update with mainnet URL when available
  accountExplorerUrl = 'https://explorer.prividium.zksync.dev/address/'; // TODO: update with mainnet URL when available
  chainId = 9999999; // TODO: update with mainnet chain ID when available
  nativeCoinOperationHashPrefix = '9999999';
}

class PrividiumETHTestnet extends Testnet implements EthereumNetwork {
  name = 'Prividium Ethereum Testnet';
  family = CoinFamily.PRIVIDIUMETH;
  explorerUrl = 'https://explorer.testnet-prividium.zksync.dev/tx/';
  accountExplorerUrl = 'https://explorer.testnet-prividium.zksync.dev/address/';
  chainId = 8022834;
  nativeCoinOperationHashPrefix = '8022834';
}

class InkEth extends Mainnet implements EthereumNetwork {
  name = 'INK Mainnet';
  family = CoinFamily.INKETH;
  explorerUrl = 'https://explorer.inkonchain.com/tx/';
  accountExplorerUrl = 'https://explorer.inkonchain.com/address/';
  chainId = 57073;
  nativeCoinOperationHashPrefix = '57073';
}

class InkEthTestnet extends Testnet implements EthereumNetwork {
  name = 'INK Testnet';
  family = CoinFamily.INKETH;
  explorerUrl = 'https://explorer-sepolia.inkonchain.com/tx/';
  accountExplorerUrl = 'https://explorer-sepolia.inkonchain.com/address/';
  chainId = 763373;
  nativeCoinOperationHashPrefix = '763373';
}

class PlumeTestnet extends Testnet implements EthereumNetwork {
  name = 'PlumeTestnet';
  family = CoinFamily.PLUME;
  explorerUrl = 'https://testnet-explorer.plume.org/tx/';
  accountExplorerUrl = 'https://testnet-explorer.plume.org/address/';
  chainId = 98867;
  nativeCoinOperationHashPrefix = '98867';
}

class Canton extends Mainnet implements BaseNetwork {
  name = 'Canton';
  family = CoinFamily.CANTON;
  explorerUrl = 'https://lighthouse.cantonloop.com/transactions/';
}

class CantonTestnet extends Testnet implements BaseNetwork {
  name = 'CantonTestnet';
  family = CoinFamily.CANTON;
  explorerUrl = 'https://lighthouse.testnet.cantonloop.com/transactions/';
}

class Dogeos extends Mainnet implements EthereumNetwork {
  name = 'Doge OS';
  family = CoinFamily.DOGEOS;
  explorerUrl = 'https://blockscout.testnet.dogeos.com/tx/'; //TODO: WIN-8082 => add mainnet url when available
  accountExplorerUrl = "'https://blockscout.testnet.dogeos.com/address/"; //TODO: WIN-8082 => add mainnet url when available
  chainId = 1234567; ////TODO: WIN-8082 => add mainnet chainId when available
  nativeCoinOperationHashPrefix = '1234567'; //TODO: WIN-8082 => add when mainnet details available
}

class DogeosTestnet extends Testnet implements EthereumNetwork {
  name = 'Doge OS Testnet';
  family = CoinFamily.DOGEOS;
  explorerUrl = 'https://blockscout.testnet.dogeos.com/tx/';
  accountExplorerUrl = 'https://blockscout.testnet.dogeos.com/address/';
  chainId = 6281971;
  nativeCoinOperationHashPrefix = '6281971';
}

class ArcUSDCTestnet extends Testnet implements EthereumNetwork {
  name = 'USDC (ARC) Testnet';
  family = CoinFamily.ARCUSDC;
  explorerUrl = 'https://testnet.arcscan.app/tx/';
  accountExplorerUrl = 'https://testnet.arcscan.app/address/';
  chainId = 5042002;
  nativeCoinOperationHashPrefix = '5042002';
}

class ArcUSDC extends Mainnet implements EthereumNetwork {
  name = 'USDC (ARC)';
  family = CoinFamily.ARCUSDC;
  explorerUrl = 'https://explorer.arc.io/tx/'; // WIN-8844 change to prod explorer url
  accountExplorerUrl = 'https://explorer.arc.io/address/'; // change to prod explorer url when available
  chainId = 5042;
  nativeCoinOperationHashPrefix = '5042';
}

class Tempo extends Mainnet implements EthereumNetwork {
  name = 'Tempo';
  family = CoinFamily.TEMPO;
  explorerUrl = 'https://explore.mainnet.tempo.xyz/tx/';
  accountExplorerUrl = 'https://explore.mainnet.tempo.xyz/address/';
  chainId = 4217;
  nativeCoinOperationHashPrefix = 'TEMPO';
  tokenOperationHashPrefix = 'TEMPO-TIP20';
}

class TempoTestnet extends Testnet implements EthereumNetwork {
  name = 'Tempo Testnet';
  family = CoinFamily.TEMPO;
  explorerUrl = 'https://explore.testnet.tempo.xyz/tx/';
  accountExplorerUrl = 'https://explore.testnet.tempo.xyz/address/';
  chainId = 42431;
  nativeCoinOperationHashPrefix = '42431';
  tokenOperationHashPrefix = '42431';
}

class Boba extends Mainnet implements EthereumNetwork {
  name = 'Boba';
  family = CoinFamily.BOBAETH;
  explorerUrl = 'https://bobascan.com/tx/';
  accountExplorerUrl = 'https://bobascan.com/address/';
  chainId = 288;
  nativeCoinOperationHashPrefix = '288';
  tokenOperationHashPrefix = '288-ERC20';
}

class BobaTestnet extends Testnet implements EthereumNetwork {
  name = 'Boba Testnet';
  family = CoinFamily.BOBAETH;
  explorerUrl = 'https://testnet.bobascan.com/tx/';
  accountExplorerUrl = 'https://testnet.bobascan.com/address/';
  chainId = 28882;
  nativeCoinOperationHashPrefix = '28882';
  tokenOperationHashPrefix = '28882-ERC20';
}

/**
 * Constructor options for {@link DynamicNetwork}.
 * Accepts string-typed `type` and `family` so AMS JSON can be passed directly.
 * Fields mirror BaseNetwork + AccountNetwork + EthereumNetwork.
 */
export interface DynamicNetworkOptions {
  // BaseNetwork
  name: string;
  type: string;
  family: string;
  explorerUrl?: string;
  // AccountNetwork
  accountExplorerUrl?: string;
  blockExplorerUrl?: string;
  // EthereumNetwork
  chainId?: number;
  batcherContractAddress?: string;
  forwarderFactoryAddress?: string;
  forwarderImplementationAddress?: string;
  walletFactoryAddress?: string;
  walletImplementationAddress?: string;
  walletV2FactoryAddress?: string;
  walletV2ImplementationAddress?: string;
  walletV4FactoryAddress?: string;
  walletV4ImplementationAddress?: string;
  walletV2ForwarderFactoryAddress?: string;
  walletV2ForwarderImplementationAddress?: string;
  walletV4ForwarderFactoryAddress?: string;
  walletV4ForwarderImplementationAddress?: string;
  nativeCoinOperationHashPrefix?: string;
  tokenOperationHashPrefix?: string;
}

/**
 * Concrete network class for AMS-discovered chains not yet registered in local statics.
 * Accepts string-typed type/family and casts to enums internally (safe since both are string enums).
 * Currently covers BaseNetwork + AccountNetwork + EthereumNetwork fields.
 */
export class DynamicNetwork extends BaseNetwork {
  public readonly name: string;
  public readonly type: NetworkType;
  public readonly family: CoinFamily;
  public readonly explorerUrl: string | undefined;
  public readonly accountExplorerUrl?: string;
  public readonly blockExplorerUrl?: string;
  public readonly chainId?: number;
  public readonly batcherContractAddress?: string;
  public readonly forwarderFactoryAddress?: string;
  public readonly forwarderImplementationAddress?: string;
  public readonly walletFactoryAddress?: string;
  public readonly walletImplementationAddress?: string;
  public readonly walletV2FactoryAddress?: string;
  public readonly walletV2ImplementationAddress?: string;
  public readonly walletV4FactoryAddress?: string;
  public readonly walletV4ImplementationAddress?: string;
  public readonly walletV2ForwarderFactoryAddress?: string;
  public readonly walletV2ForwarderImplementationAddress?: string;
  public readonly walletV4ForwarderFactoryAddress?: string;
  public readonly walletV4ForwarderImplementationAddress?: string;
  public readonly nativeCoinOperationHashPrefix?: string;
  public readonly tokenOperationHashPrefix?: string;

  constructor(options: DynamicNetworkOptions) {
    super();
    this.name = options.name;
    this.type = options.type as NetworkType;
    this.family = options.family as CoinFamily;
    this.explorerUrl = options.explorerUrl;
    this.accountExplorerUrl = options.accountExplorerUrl;
    this.blockExplorerUrl = options.blockExplorerUrl;
    this.chainId = options.chainId;
    this.batcherContractAddress = options.batcherContractAddress;
    this.forwarderFactoryAddress = options.forwarderFactoryAddress;
    this.forwarderImplementationAddress = options.forwarderImplementationAddress;
    this.walletFactoryAddress = options.walletFactoryAddress;
    this.walletImplementationAddress = options.walletImplementationAddress;
    this.walletV2FactoryAddress = options.walletV2FactoryAddress;
    this.walletV2ImplementationAddress = options.walletV2ImplementationAddress;
    this.walletV4FactoryAddress = options.walletV4FactoryAddress;
    this.walletV4ImplementationAddress = options.walletV4ImplementationAddress;
    this.walletV2ForwarderFactoryAddress = options.walletV2ForwarderFactoryAddress;
    this.walletV2ForwarderImplementationAddress = options.walletV2ForwarderImplementationAddress;
    this.walletV4ForwarderFactoryAddress = options.walletV4ForwarderFactoryAddress;
    this.walletV4ForwarderImplementationAddress = options.walletV4ForwarderImplementationAddress;
    this.nativeCoinOperationHashPrefix = options.nativeCoinOperationHashPrefix;
    this.tokenOperationHashPrefix = options.tokenOperationHashPrefix;
  }
}

export const Networks = {
  main: {
    abstracteth: Object.freeze(new AbstractEth()),
    ada: Object.freeze(new Ada()),
    algorand: Object.freeze(new Algorand()),
    apechain: Object.freeze(new ApeChain()),
    apt: Object.freeze(new Apt()),
    arbitrum: Object.freeze(new Arbitrum()),
    arcusdc: Object.freeze(new ArcUSDC()),
    asi: Object.freeze(new Asi()),
    atom: Object.freeze(new Atom()),
    avalancheC: Object.freeze(new AvalancheC()),
    avalancheP: Object.freeze(new AvalancheP()),
    baby: Object.freeze(new Baby()),
    basechain: Object.freeze(new BaseChain()),
    bitcoin: Object.freeze(new Bitcoin()),
    bitcoinCash: Object.freeze(new BitcoinCash()),
    bitcoinGold: Object.freeze(new BitcoinGold()),
    bitcoinSV: Object.freeze(new BitcoinSV()),
    bera: Object.freeze(new Berachain()),
    bld: Object.freeze(new Bld()),
    bsc: Object.freeze(new BinanceSmartChain()),
    canton: Object.freeze(new Canton()),
    casper: Object.freeze(new Casper()),
    celo: Object.freeze(new Celo()),
    chiliz: Object.freeze(new Chiliz()),
    codexeth: Object.freeze(new CodexEth()),
    coredao: Object.freeze(new Coredao()),
    coreum: Object.freeze(new Coreum()),
    cronos: Object.freeze(new Cronos()),
    dash: Object.freeze(new Dash()),
    dogecoin: Object.freeze(new Dogecoin()),
    dogeos: Object.freeze(new Dogeos()),
    dot: Object.freeze(new PolkadotAssetHub()),
    dydx: Object.freeze(new Dydx()),
    eCash: Object.freeze(new ECash()),
    eos: Object.freeze(new Eos()),
    ethereum: Object.freeze(new Ethereum()),
    ethereum2: Object.freeze(new Ethereum2()),
    ethereumClassic: Object.freeze(new EthereumClassic()),
    ethereumW: Object.freeze(new EthereumW()),
    fiat: Object.freeze(new Fiat()),
    fetchai: Object.freeze(new FetchAi()),
    flow: Object.freeze(new Flow()),
    gasevm: Object.freeze(new GasEvm()),
    flr: Object.freeze(new Flare()),
    flrP: Object.freeze(new FlareP()),
    fluenteth: Object.freeze(new FluentETH()),
    h: Object.freeze(new HumanityProtocol()),
    hash: Object.freeze(new Hash()),
    hoodeth: Object.freeze(new Hoodeth()),
    hedera: Object.freeze(new Hedera()),
    hederaEVM: Object.freeze(new HederaEVM()),
    hemieth: Object.freeze(new HemiEth()),
    inketh: Object.freeze(new InkEth()),
    hppeth: Object.freeze(new Hppeth()),
    prividiumeth: Object.freeze(new PrividiumETH()),
    icp: Object.freeze(new Icp()),
    ip: Object.freeze(new IP()),
    initia: Object.freeze(new Initia()),
    iota: Object.freeze(new Iota()),
    injective: Object.freeze(new Injective()),
    irys: Object.freeze(new Irys()),
    islm: Object.freeze(new Islm()),
    jovayeth: Object.freeze(new JovayETH()),
    kaia: Object.freeze(new Kaia()),
    kaspa: Object.freeze(new KaspaMainnet()),
    katanaeth: Object.freeze(new KatanaEth()),
    kavacosmos: Object.freeze(new KavaCosmos()),
    kavaevm: Object.freeze(new KavaEVM()),
    lnbtc: Object.freeze(new LightningBitcoin()),
    litecoin: Object.freeze(new Litecoin()),
    megaeth: Object.freeze(new MegaETH()),
    mon: Object.freeze(new Monad()),
    mantle: Object.freeze(new Mantle()),
    mantra: Object.freeze(new Mantra()),
    plume: Object.freeze(new Plume()),
    polygon: Object.freeze(new Polygon()),
    polyx: Object.freeze(new Polymesh()),
    pearl: Object.freeze(new Pearl()),
    phrs: Object.freeze(new Pharos()),
    ctc: Object.freeze(new Creditcoin()),
    hypeevm: Object.freeze(new HypeEVM()),
    hyperliquid: Object.freeze(new Hyperliquid()),
    lineaeth: Object.freeze(new LineaETH()),
    oas: Object.freeze(new Oas()),
    og: Object.freeze(new Og()),
    ofc: Object.freeze(new Ofc()),
    okbxlayer: Object.freeze(new Xlayer()),
    opbnb: Object.freeze(new OpBNB()),
    fantom: Object.freeze(new Fantom()),
    cotieth: Object.freeze(new Cotieth()),
    morph: Object.freeze(new Morph()),
    morpheth: Object.freeze(new MorphETH()),
    optimism: Object.freeze(new Optimism()),
    osmo: Object.freeze(new Osmo()),
    rbtc: Object.freeze(new Rbtc()),
    rune: Object.freeze(new Rune()),
    stellar: Object.freeze(new Stellar()),
    scrolleth: Object.freeze(new ScrollEth()),
    sei: Object.freeze(new Sei()),
    seievm: Object.freeze(new SeiEvm()),
    sgb: Object.freeze(new Songbird()),
    sol: Object.freeze(new Sol()),
    sonic: Object.freeze(new Sonic()),
    starknet: Object.freeze(new StarknetMainnet()),
    sui: Object.freeze(new Sui()),
    near: Object.freeze(new Near()),
    stx: Object.freeze(new Stx()),
    somi: Object.freeze(new Somi()),
    soneium: Object.freeze(new Soneium()),
    susd: Object.freeze(new SUSD()),
    tao: Object.freeze(new Bittensor()),
    tempo: Object.freeze(new Tempo()),
    tia: Object.freeze(new Tia()),
    ton: Object.freeze(new Ton()),
    trx: Object.freeze(new Trx()),
    usdt0: Object.freeze(new Usdt0()),
    vet: Object.freeze(new Vet()),
    vfx: Object.freeze(new Vfx()),
    wemix: Object.freeze(new Wemix()),
    world: Object.freeze(new World()),
    xdc: Object.freeze(new Xdc()),
    xpl: Object.freeze(new Plasma()),
    xrp: Object.freeze(new Xrp()),
    xtz: Object.freeze(new Xtz()),
    xtzevm: Object.freeze(new XtzEvm()),
    zCash: Object.freeze(new ZCash()),
    zeta: Object.freeze(new Zeta()),
    zkSync: Object.freeze(new ZkSync()),
    zkSyncEra: Object.freeze(new ZkSyncEra()),
    unieth: Object.freeze(new Unieth()),
    boba: Object.freeze(new Boba()),
  },
  test: {
    abstracteth: Object.freeze(new AbstractEthTestnet()),
    ada: Object.freeze(new AdaTestnet()),
    algorand: Object.freeze(new AlgorandTestnet()),
    apechain: Object.freeze(new ApeChainTestnet()),
    apt: Object.freeze(new AptTestnet()),
    arbitrum: Object.freeze(new ArbitrumTestnet()),
    arcusdc: Object.freeze(new ArcUSDCTestnet()),
    asi: Object.freeze(new AsiTestnet()),
    atom: Object.freeze(new AtomTestnet()),
    avalancheC: Object.freeze(new AvalancheCTestnet()),
    avalancheP: Object.freeze(new AvalanchePTestnet()),
    baby: Object.freeze(new BabyTestnet()),
    basechain: Object.freeze(new BaseChainTestnet()),
    bitcoin: Object.freeze(new BitcoinTestnet()),
    bitcoinPublicSignet: Object.freeze(new BitcoinPublicSignet()),
    bitcoinTestnet4: Object.freeze(new BitcoinTestnet4()),
    bitcoinBitGoSignet: Object.freeze(new BitcoinBitGoSignet()),
    bitcoinStx: Object.freeze(new BitcoinStx()),
    bitcoinStxPrivate1: Object.freeze(new BitcoinStxPrivate1()),
    bitcoinStxSignet: Object.freeze(new BitcoinStxSignet()),
    bitcoinCash: Object.freeze(new BitcoinCashTestnet()),
    bitcoinGold: Object.freeze(new BitcoinGoldTestnet()),
    bitcoinSV: Object.freeze(new BitcoinSVTestnet()),
    bera: Object.freeze(new BerachainTestnet()),
    bld: Object.freeze(new BldTestnet()),
    bsc: Object.freeze(new BinanceSmartChainTestnet()),
    canton: Object.freeze(new CantonTestnet()),
    casper: Object.freeze(new CasperTestnet()),
    celo: Object.freeze(new CeloTestnet()),
    chiliz: Object.freeze(new ChilizTestnet()),
    codexeth: Object.freeze(new CodexEthTestnet()),
    coredao: Object.freeze(new CoredaoTestnet()),
    cronos: Object.freeze(new CronosTestnet()),
    dash: Object.freeze(new DashTestnet()),
    dogecoin: Object.freeze(new DogecoinTestnet()),
    dogeos: Object.freeze(new DogeosTestnet()),
    dot: Object.freeze(new WestendAssetHub()),
    dydx: Object.freeze(new DydxTestnet()),
    eCash: Object.freeze(new ECashTestnet()),
    eos: Object.freeze(new EosTestnet()),
    fiat: Object.freeze(new FiatTestnet()),
    fetchai: Object.freeze(new FetchAiTestnet()),
    flow: Object.freeze(new FlowTestnet()),
    tgasevm: Object.freeze(new GasEvmTestnet()),
    flr: Object.freeze(new FlareTestnet()),
    flrP: Object.freeze(new FlarePTestnet()),
    fluenteth: Object.freeze(new FluentETHTestnet()),
    h: Object.freeze(new HumanityProtocolTestnet()),
    mon: Object.freeze(new MonadTestnet()),
    megaeth: Object.freeze(new MegaETHTestnet()),
    pyrmont: Object.freeze(new Pyrmont()),
    plume: Object.freeze(new PlumeTestnet()),
    ethereumClassicTestnet: Object.freeze(new EthereumClassicTestnet()),
    hash: Object.freeze(new HashTestnet()),
    hedera: Object.freeze(new HederaTestnet()),
    hoodeth: Object.freeze(new HoodethTestnet()),
    hppeth: Object.freeze(new HppethTestnet()),
    prividiumeth: Object.freeze(new PrividiumETHTestnet()),
    hederaEVM: Object.freeze(new HederaEVMTestnet()),
    hemieth: Object.freeze(new HemiEthTestnet()),
    inketh: Object.freeze(new InkEthTestnet()),
    icp: Object.freeze(new IcpTestnet()),
    ip: Object.freeze(new IPTestnet()),
    initia: Object.freeze(new InitiaTestnet()),
    injective: Object.freeze(new InjectiveTestnet()),
    iota: Object.freeze(new IotaTestnet()),
    irys: Object.freeze(new IrysTestnet()),
    islm: Object.freeze(new IslmTestnet()),
    jovayeth: Object.freeze(new JovayETHTestnet()),
    kaspa: Object.freeze(new KaspaTestnet()),
    katanaeth: Object.freeze(new KatanaEthTestnet()),
    kavacosmos: Object.freeze(new KavaCosmosTestnet()),
    kavaevm: Object.freeze(new KavaEVMTestnet()),
    kovan: Object.freeze(new Kovan()),
    goerli: Object.freeze(new Goerli()),
    holesky: Object.freeze(new Holesky()),
    hoodi: Object.freeze(new Hoodi()),
    sepolia: Object.freeze(new Sepolia()),
    lnbtc: Object.freeze(new LightningBitcoinTestnet()),
    litecoin: Object.freeze(new LitecoinTestnet()),
    mantle: Object.freeze(new MantleTestnet()),
    mantra: Object.freeze(new MantraTestnet()),
    polygon: Object.freeze(new PolygonTestnet()),
    polyx: Object.freeze(new PolymeshTestnet()),
    pearl: Object.freeze(new PearlTestnet()),
    phrs: Object.freeze(new PharosTestnet()),
    ctc: Object.freeze(new CreditcoinTestnet()),
    hypeevm: Object.freeze(new HypeEVMTestnet()),
    hyperliquid: Object.freeze(new HyperliquidTestnet()),
    lineaeth: Object.freeze(new LineaETHTestnet()),
    oas: Object.freeze(new OasTestnet()),
    og: Object.freeze(new OgTestnet()),
    ofc: Object.freeze(new OfcTestnet()),
    okbxlayer: Object.freeze(new XlayerTestnet()),
    opbnb: Object.freeze(new OpBNBTestnet()),
    fantom: Object.freeze(new FantomTestnet()),
    cotieth: Object.freeze(new CotiethTestnet()),
    morph: Object.freeze(new MorphTestnet()),
    morpheth: Object.freeze(new MorphETHTestnet()),
    optimism: Object.freeze(new OptimismTestnet()),
    osmo: Object.freeze(new OsmoTestnet()),
    rbtc: Object.freeze(new RbtcTestnet()),
    rune: Object.freeze(new RuneTestNet()),
    sgb: Object.freeze(new SongbirdTestnet()),
    stellar: Object.freeze(new StellarTestnet()),
    sei: Object.freeze(new SeiTestnet()),
    seievm: Object.freeze(new SeiEvmTestnet()),
    sol: Object.freeze(new SolTestnet()),
    starknet: Object.freeze(new StarknetTestnet()),
    sui: Object.freeze(new SuiTestnet()),
    near: Object.freeze(new NearTestnet()),
    stx: Object.freeze(new StxTestnet()),
    stxSignet: Object.freeze(new StxSignet()),
    stt: Object.freeze(new SomniaTestnet()),
    scrolleth: Object.freeze(new ScrollEthTestnet()),
    soneium: Object.freeze(new SoneiumTestnet()),
    sonic: Object.freeze(new SonicTestnet()),
    kaia: Object.freeze(new KaiaTestnet()),
    susd: Object.freeze(new SUSDTestnet()),
    coreum: Object.freeze(new CoreumTestnet()),
    tao: Object.freeze(new BittensorTestnet()),
    tempo: Object.freeze(new TempoTestnet()),
    tia: Object.freeze(new TiaTestnet()),
    ton: Object.freeze(new TonTestnet()),
    trx: Object.freeze(new TrxTestnet()),
    usdt0: Object.freeze(new Usdt0Testnet()),
    vet: Object.freeze(new VetTestnet()),
    vfx: Object.freeze(new VfxTestnet()),
    wemix: Object.freeze(new WemixTestnet()),
    world: Object.freeze(new WorldTestnet()),
    xdc: Object.freeze(new XdcTestnet()),
    xpl: Object.freeze(new PlasmaTestnet()),
    xrp: Object.freeze(new XrpTestnet()),
    xtz: Object.freeze(new XtzTestnet()),
    xtzevm: Object.freeze(new XtzEvmTestnet()),
    zCash: Object.freeze(new ZCashTestnet()),
    zeta: Object.freeze(new ZetaTestnet()),
    zkSync: Object.freeze(new ZkSyncTestnet()),
    zkSyncEra: Object.freeze(new ZkSyncEraTestnet()),
    unieth: Object.freeze(new UniethTestnet()),
    boba: Object.freeze(new BobaTestnet()),
  },
};

const networkByName: Map<string, BaseNetwork> = new Map(
  Object.values(Networks).flatMap((category) => Object.values(category).map((network) => [network.name, network]))
);

/**
 * Look up a registered network by its display name (e.g. "Ethereum", "Bitcoin").
 * Returns undefined for names not registered in local statics.
 */
export function getNetworkByName(name: string): BaseNetwork | undefined {
  return networkByName.get(name);
}

export function getNetworksMap(): Map<string, BaseNetwork> {
  return new Map(networkByName);
}

/**
 * Dynamically register a new network in the lookup map.
 * Throws if a network with the same name is already registered.
 */
export function registerNetwork(network: BaseNetwork): void {
  if (networkByName.has(network.name)) {
    throw new Error(`Network '${network.name}' is already registered`);
  }
  networkByName.set(network.name, network);
}

/**
 * Look up a network by its display name or JSON representation.
 *
 * Resolution order:
 *   1. If `network` is a JSON string representing a DynamicNetworkOptions object
 *      (must have `name`, `type`, and `family` fields), construct and
 *      return a new DynamicNetwork instance.
 *   2. Local statics cache via getNetworkByName().
 *
 * @param network - A network display name (e.g. "bitcoin") or a JSON-encoded
 *   DynamicNetworkOptions object.
 * @returns The matching BaseNetwork (or DynamicNetwork) instance.
 * @throws {Error} If the network is not found in local statics and the input
 *   is not a valid DynamicNetworkOptions JSON string.
 */
export function getNetwork(network: string): BaseNetwork {
  // Check if the input is a JSON-encoded DynamicNetworkOptions object.
  try {
    const parsed = JSON.parse(network);
    if (
      parsed !== null &&
      typeof parsed === 'object' &&
      typeof parsed.name === 'string' &&
      typeof parsed.type === 'string' &&
      typeof parsed.family === 'string'
    ) {
      return new DynamicNetwork(parsed as DynamicNetworkOptions);
    }
  } catch {
    // Not valid JSON — fall through to local lookup by name.
  }

  const networkObj = getNetworkByName(network);
  if (!networkObj) {
    throw new Error(`Network ${network} not found`);
  }
  return networkObj;
}
