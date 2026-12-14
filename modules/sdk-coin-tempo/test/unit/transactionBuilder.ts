import assert from 'assert';
import { describe, it, before } from 'mocha';
import { ethers } from 'ethers';
import { Tip20TransactionBuilder } from '../../src/lib/transactionBuilder';
import { Tip20Transaction } from '../../src/lib/transaction';
import {
  amountToTip20Units,
  tip20UnitsToAmount,
  stringToBytes32,
  encodeTip20TransferWithMemo,
  isValidTip20Amount,
} from '../../src/lib/utils';
import { TIP20_DECIMALS, AA_TRANSACTION_TYPE } from '../../src/lib/constants';
import { coins, tokens } from '@bitgo/statics';
import { Ttempo } from '../../src/ttempo';
import { Tip20Token } from '../../src/tip20Token';
import { VerifyEthTransactionOptions } from '@bitgo/abstract-eth';
import { BitGoAPI } from '@bitgo/sdk-api';
import { BaseCoin, BitGoBase, InvalidMemoIdError } from '@bitgo/sdk-core';
import { TestBitGo, TestBitGoAPI } from '@bitgo/sdk-test';
import {
  TESTNET_TOKENS,
  TX_PARAMS,
  ERROR_MESSAGES,
  SIGNATURE_TEST_DATA,
  TEST_RECIPIENT_ADDRESS,
} from '../resources/tempo';

const mockCoinConfig = coins.get('ttempo');

describe('TIP-20 Utilities', () => {
  describe('amountToTip20Units', () => {
    it('should convert decimal amount to 6-decimal units', () => {
      assert.strictEqual(amountToTip20Units('1.5'), 1500000n);
      assert.strictEqual(amountToTip20Units('100'), 100000000n);
      assert.strictEqual(amountToTip20Units('0.000001'), 1n);
    });

    it('should throw error for invalid amount', () => {
      assert.throws(() => amountToTip20Units('invalid'), /Invalid amount format/);
    });
  });

  describe('tip20UnitsToAmount', () => {
    it('should convert 6-decimal units to human-readable amount', () => {
      assert.strictEqual(tip20UnitsToAmount(1500000n), '1.5');
      assert.strictEqual(tip20UnitsToAmount(100000000n), '100.0');
      assert.strictEqual(tip20UnitsToAmount(1n), '0.000001');
    });
  });

  describe('stringToBytes32', () => {
    it('should convert string to bytes32', () => {
      const result = stringToBytes32('12345');
      assert.strictEqual(result.length, 66);
      assert.ok(result.startsWith('0x'));
    });

    it('should throw error for string longer than 32 bytes', () => {
      assert.throws(() => stringToBytes32('a'.repeat(33)), /Memo too long/);
    });
  });

  describe('encodeTip20TransferWithMemo', () => {
    it('should encode transferWithMemo call', () => {
      const to = ethers.utils.getAddress('0x742d35cc6634c0532925a3b844bc9e7595f0beb1');
      const encoded = encodeTip20TransferWithMemo(to, 1500000n, '12345');
      assert.ok(encoded.startsWith('0x'));
      assert.ok(encoded.length > 10);
    });
  });

  describe('isValidTip20Amount', () => {
    it('should validate amounts correctly', () => {
      assert.strictEqual(isValidTip20Amount('1.5'), true);
      assert.strictEqual(isValidTip20Amount('invalid'), false);
      assert.strictEqual(isValidTip20Amount('-5'), false);
    });
  });
});

describe('TIP-20 Transaction Builder', () => {
  const mockToken = ethers.utils.getAddress('0x1234567890123456789012345678901234567890');
  const mockRecipient = ethers.utils.getAddress('0x742d35cc6634c0532925a3b844bc9e7595f0beb1');
  const mockFeeToken = ethers.utils.getAddress('0xabcdefabcdefabcdefabcdefabcdefabcdefabcd');

  describe('addOperation', () => {
    it('should add operation with and without memo', () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder.addOperation({ token: mockToken, to: mockRecipient, amount: '100' });
      builder.addOperation({ token: mockToken, to: mockRecipient, amount: '50', memo: '1' });

      const operations = builder.getOperations();
      assert.strictEqual(operations.length, 2);
      assert.strictEqual(operations[0].memo, undefined);
      assert.strictEqual(operations[1].memo, '1');
    });

    it('should throw error for invalid addresses', () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      assert.throws(
        () => builder.addOperation({ token: '0xinvalid' as any, to: mockRecipient, amount: '100' }),
        /Invalid token address/
      );
      assert.throws(
        () => builder.addOperation({ token: mockToken, to: '0xinvalid' as any, amount: '100' }),
        /Invalid recipient address/
      );
    });

    it('should throw error for invalid amount', () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      assert.throws(
        () => builder.addOperation({ token: mockToken, to: mockRecipient, amount: 'invalid-amount' }),
        /Invalid amount/
      );
    });

    it('should throw error for invalid (non-numeric) memo', () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      assert.throws(
        () => builder.addOperation({ token: mockToken, to: mockRecipient, amount: '100', memo: 'INV-001' }),
        /Invalid memo/
      );
    });
  });

  describe('feeToken', () => {
    it('should set and get fee token', () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder.feeToken(mockFeeToken);
      assert.strictEqual(builder.getFeeToken(), mockFeeToken);
    });

    it('should throw error for invalid fee token address', () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      assert.throws(() => builder.feeToken('invalid-address'), /Invalid fee token address/);
    });
  });

  describe('Transaction parameters', () => {
    it('should set nonce, gas, maxFeePerGas, and maxPriorityFeePerGas', () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder.nonce(42).gas(500000n).maxFeePerGas(1000000000n).maxPriorityFeePerGas(500000000n);

      assert.strictEqual((builder as any)._nonce, 42);
      assert.strictEqual((builder as any)._gas, 500000n);
      assert.strictEqual((builder as any)._maxFeePerGas, 1000000000n);
      assert.strictEqual((builder as any)._maxPriorityFeePerGas, 500000000n);
    });

    it('should throw error for invalid nonce and gas', () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      assert.throws(() => builder.nonce(-1), /Invalid nonce/);
      assert.throws(() => builder.gas(0n), /Invalid gas limit/);
    });
  });

  describe('Method chaining', () => {
    it('should support fluent interface', () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      const result = builder
        .addOperation({ token: mockToken, to: mockRecipient, amount: '100', memo: '5' })
        .feeToken(mockFeeToken)
        .nonce(10)
        .gas(400000n)
        .maxFeePerGas(2000000000n)
        .maxPriorityFeePerGas(1000000000n);

      assert.strictEqual(result, builder);
    });
  });
});

describe('TIP-20 Constants', () => {
  it('should have correct decimal places', () => {
    assert.strictEqual(TIP20_DECIMALS, 6);
  });
});

describe('TIP-20 Transaction Build', () => {
  const mockToken = ethers.utils.getAddress(TESTNET_TOKENS.alphaUSD.address);
  const mockRecipient = ethers.utils.getAddress(TEST_RECIPIENT_ADDRESS);
  const mockFeeToken = ethers.utils.getAddress(TESTNET_TOKENS.betaUSD.address);

  describe('Build Transaction', () => {
    it('should build single-operation transaction', async () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder
        .addOperation({ token: mockToken, to: mockRecipient, amount: '100', memo: '1' })
        .feeToken(mockFeeToken)
        .nonce(0)
        .gas(100000n)
        .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
        .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);

      const tx = (await builder.build()) as Tip20Transaction;

      assert.ok(tx instanceof Tip20Transaction);
      assert.strictEqual(tx.getOperationCount(), 1);
      assert.strictEqual(tx.getFeeToken(), mockFeeToken);
    });

    it('should build batch transaction with multiple operations', async () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder
        .addOperation({ token: TESTNET_TOKENS.alphaUSD.address, to: mockRecipient, amount: '10', memo: '1' })
        .addOperation({ token: TESTNET_TOKENS.betaUSD.address, to: mockRecipient, amount: '20', memo: '2' })
        .addOperation({ token: TESTNET_TOKENS.thetaUSD.address, to: mockRecipient, amount: '30', memo: '3' })
        .feeToken(mockFeeToken)
        .nonce(42)
        .gas(300000n)
        .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
        .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);

      const tx = (await builder.build()) as Tip20Transaction;

      assert.ok(tx instanceof Tip20Transaction);
      assert.strictEqual(tx.getOperationCount(), 3);
      assert.strictEqual(tx.isBatch(), true);
    });

    it('should build transaction without fee token', async () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder
        .addOperation({ token: mockToken, to: mockRecipient, amount: '50' })
        .nonce(1)
        .gas(100000n)
        .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
        .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);

      const tx = (await builder.build()) as Tip20Transaction;

      assert.ok(tx instanceof Tip20Transaction);
      assert.strictEqual(tx.getFeeToken(), undefined);
    });
  });

  describe('Build Validation Errors', () => {
    it('should throw error when no operations added', async () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder.nonce(0).gas(100000n).maxFeePerGas(1000000000n).maxPriorityFeePerGas(500000000n);
      await assert.rejects(async () => await builder.build(), /At least one operation or raw call is required/);
    });

    it('should throw error when nonce not set', async () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder
        .addOperation({ token: mockToken, to: mockRecipient, amount: '100' })
        .gas(100000n)
        .maxFeePerGas(1000000000n)
        .maxPriorityFeePerGas(500000000n);
      await assert.rejects(async () => await builder.build(), ERROR_MESSAGES.missingNonce);
    });

    it('should throw error when gas not set', async () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder
        .addOperation({ token: mockToken, to: mockRecipient, amount: '100' })
        .nonce(0)
        .maxFeePerGas(1000000000n)
        .maxPriorityFeePerGas(500000000n);
      await assert.rejects(async () => await builder.build(), ERROR_MESSAGES.missingGas);
    });

    it('should throw error when maxFeePerGas not set', async () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder
        .addOperation({ token: mockToken, to: mockRecipient, amount: '100' })
        .nonce(0)
        .gas(100000n)
        .maxPriorityFeePerGas(500000000n);
      await assert.rejects(async () => await builder.build(), ERROR_MESSAGES.missingMaxFeePerGas);
    });

    it('should throw error when maxPriorityFeePerGas not set', async () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder
        .addOperation({ token: mockToken, to: mockRecipient, amount: '100' })
        .nonce(0)
        .gas(100000n)
        .maxFeePerGas(1000000000n);
      await assert.rejects(async () => await builder.build(), ERROR_MESSAGES.missingMaxPriorityFeePerGas);
    });
  });

  describe('Round-Trip: Build -> Serialize -> Operations Check', () => {
    it('should preserve operation data through build', async () => {
      const operations = [{ token: mockToken, to: mockRecipient, amount: '123', memo: '1' }];

      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder
        .addOperation(operations[0])
        .feeToken(mockFeeToken)
        .nonce(10)
        .gas(150000n)
        .maxFeePerGas(2000000000n)
        .maxPriorityFeePerGas(1000000000n);

      const tx = (await builder.build()) as Tip20Transaction;
      const txOps = tx.getOperations();

      assert.strictEqual(txOps.length, 1);
      assert.strictEqual(txOps[0].token, operations[0].token);
      assert.strictEqual(txOps[0].to, operations[0].to);
      assert.strictEqual(txOps[0].amount, operations[0].amount);
      assert.strictEqual(txOps[0].memo, operations[0].memo);
    });
  });

  describe('Build -> Serialize -> Sign Flow', () => {
    it('should produce serializable unsigned transaction', async () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder
        .addOperation({ token: mockToken, to: mockRecipient, amount: '50', memo: '2' })
        .feeToken(mockFeeToken)
        .nonce(5)
        .gas(100000n)
        .maxFeePerGas(2000000000n)
        .maxPriorityFeePerGas(1000000000n);

      const tx = (await builder.build()) as Tip20Transaction;
      const unsignedHex = await tx.serialize();

      assert.ok(unsignedHex.startsWith(AA_TRANSACTION_TYPE));
      assert.ok(/^0x[0-9a-f]+$/i.test(unsignedHex));
    });

    it('should support full sign and broadcast flow', async () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder
        .addOperation({ token: mockToken, to: mockRecipient, amount: '75', memo: '3' })
        .feeToken(mockFeeToken)
        .nonce(123)
        .gas(120000n)
        .maxFeePerGas(2500000000n)
        .maxPriorityFeePerGas(1200000000n);

      const tx = (await builder.build()) as Tip20Transaction;
      const unsignedHex = await tx.serialize();

      tx.setSignature(SIGNATURE_TEST_DATA.validSignature);

      const broadcastHex = await tx.toBroadcastFormat();
      assert.ok(broadcastHex.startsWith(AA_TRANSACTION_TYPE));
      assert.ok(broadcastHex.length > unsignedHex.length, 'Signed should be longer');
    });
  });

  describe('Transaction JSON Representation', () => {
    it('should produce consistent JSON from built transaction', async () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder
        .addOperation({ token: mockToken, to: mockRecipient, amount: '100', memo: '4' })
        .feeToken(mockFeeToken)
        .nonce(50)
        .gas(200000n)
        .maxFeePerGas(3000000000n)
        .maxPriorityFeePerGas(1500000000n);

      const tx = (await builder.build()) as Tip20Transaction;
      const json = tx.toJson();

      assert.strictEqual(json.type, AA_TRANSACTION_TYPE);
      assert.strictEqual(json.nonce, 50);
      assert.strictEqual(json.gas, '200000');
      assert.strictEqual(json.maxFeePerGas, '3000000000');
      assert.strictEqual(json.maxPriorityFeePerGas, '1500000000');
      assert.strictEqual(json.callCount, 1);
      assert.strictEqual(json.feeToken, mockFeeToken);
    });
  });

  describe('Transaction id getter', () => {
    it('unsigned and signed transactions should have different ids', async () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder
        .addOperation({ token: mockToken, to: mockRecipient, amount: '10' })
        .nonce(1)
        .gas(100000n)
        .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
        .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);

      const tx = (await builder.build()) as Tip20Transaction;
      const unsignedId = tx.id;

      tx.setSignature(SIGNATURE_TEST_DATA.validSignature);
      const signedId = tx.id;

      assert.notStrictEqual(unsignedId, signedId, 'Signed and unsigned tx should have different ids');
    });
  });

  describe('outputs / inputs population', () => {
    it('should expose outputs with base-unit value and token address as coin', async () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder
        .addOperation({ token: mockToken, to: mockRecipient, amount: '1.5', memo: '7' })
        .nonce(0)
        .gas(100000n)
        .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
        .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);

      const tx = (await builder.build()) as Tip20Transaction;
      assert.strictEqual(tx.outputs.length, 1);
      assert.strictEqual(tx.outputs[0].address, mockRecipient);
      // 1.5 tokens * 10^6 = 1_500_000 base units
      assert.strictEqual(tx.outputs[0].value, '1500000');
      // coin is the token contract address, not the chain name
      assert.strictEqual(tx.outputs[0].coin?.toLowerCase(), mockToken.toLowerCase());
    });

    it('should expose a single input with the total in base units', async () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder
        .addOperation({ token: mockToken, to: mockRecipient, amount: '1.5' })
        .addOperation({ token: mockToken, to: mockRecipient, amount: '3.5' })
        .nonce(0)
        .gas(100000n)
        .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
        .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);

      const tx = (await builder.build()) as Tip20Transaction;
      assert.strictEqual(tx.inputs.length, 1);
      assert.strictEqual(tx.inputs[0].address, '');
      // (1.5 + 3.5) tokens * 10^6 = 5_000_000 base units
      assert.strictEqual(tx.inputs[0].value, '5000000');
    });
  });

  describe('Round-Trip: Build -> Serialize -> From (deserialization)', () => {
    it('should round-trip a single-operation transaction without a signature', async () => {
      const operation = { token: mockToken, to: mockRecipient, amount: '25.5', memo: '12345' };

      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder
        .addOperation(operation)
        .feeToken(mockFeeToken)
        .nonce(7)
        .gas(150000n)
        .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
        .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);

      const originalTx = (await builder.build()) as Tip20Transaction;
      const serialized = await originalTx.serialize();

      // Deserialize via from()
      const builder2 = new Tip20TransactionBuilder(mockCoinConfig);
      builder2.from(serialized);
      const restoredTx = (await builder2.build()) as Tip20Transaction;

      const ops = restoredTx.getOperations();
      assert.strictEqual(ops.length, 1);
      assert.strictEqual(ops[0].token.toLowerCase(), operation.token.toLowerCase());
      assert.strictEqual(ops[0].to.toLowerCase(), operation.to.toLowerCase());
      assert.strictEqual(ops[0].amount, operation.amount);
      assert.strictEqual(ops[0].memo, operation.memo);
      assert.strictEqual(restoredTx.getFeeToken()?.toLowerCase(), mockFeeToken.toLowerCase());
    });

    it('should round-trip a batch transaction', async () => {
      // Use amounts that match tip20UnitsToAmount output: ethers formatUnits always includes decimal
      const operations = [
        { token: TESTNET_TOKENS.alphaUSD.address, to: mockRecipient, amount: '10.0', memo: '1' },
        { token: TESTNET_TOKENS.betaUSD.address, to: mockRecipient, amount: '20.0', memo: '2' },
      ];

      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder
        .addOperation(operations[0])
        .addOperation(operations[1])
        .nonce(42)
        .gas(250000n)
        .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
        .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);

      const originalTx = (await builder.build()) as Tip20Transaction;
      const serialized = await originalTx.serialize();

      const builder2 = new Tip20TransactionBuilder(mockCoinConfig);
      builder2.from(serialized);
      const restoredTx = (await builder2.build()) as Tip20Transaction;

      assert.strictEqual(restoredTx.getOperationCount(), 2);
      assert.ok(restoredTx.isBatch());

      const json = restoredTx.toJson();
      assert.strictEqual(json.nonce, 42);
      assert.strictEqual(json.gas, '250000');
      assert.strictEqual(json.maxFeePerGas, TX_PARAMS.defaultMaxFeePerGas.toString());
      assert.strictEqual(json.maxPriorityFeePerGas, TX_PARAMS.defaultMaxPriorityFeePerGas.toString());

      const ops = restoredTx.getOperations();
      for (let i = 0; i < operations.length; i++) {
        assert.strictEqual(ops[i].token.toLowerCase(), operations[i].token.toLowerCase());
        assert.strictEqual(ops[i].to.toLowerCase(), mockRecipient.toLowerCase());
        assert.strictEqual(ops[i].amount, operations[i].amount);
        assert.strictEqual(ops[i].memo, operations[i].memo);
      }
    });

    it('should round-trip a signed transaction and preserve the signature', async () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder
        .addOperation({ token: mockToken, to: mockRecipient, amount: '5' })
        .nonce(99)
        .gas(100000n)
        .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
        .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);

      const tx = (await builder.build()) as Tip20Transaction;
      tx.setSignature(SIGNATURE_TEST_DATA.validSignature);
      const signedHex = await tx.toBroadcastFormat();

      // Deserialize the signed transaction
      const builder2 = new Tip20TransactionBuilder(mockCoinConfig);
      builder2.from(signedHex);
      const restoredTx = (await builder2.build()) as Tip20Transaction;

      const sig = restoredTx.getSignature();
      assert.ok(sig !== undefined, 'Signature should be preserved');
      assert.strictEqual(sig!.yParity, SIGNATURE_TEST_DATA.validSignature.yParity);
    });

    it('should produce the same tx id after a serialization round-trip', async () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder
        .addOperation({ token: mockToken, to: mockRecipient, amount: '100.0', memo: '99' })
        .nonce(3)
        .gas(100000n)
        .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
        .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);

      const originalTx = (await builder.build()) as Tip20Transaction;
      const serialized = await originalTx.serialize();
      const originalId = originalTx.id;

      const builder2 = new Tip20TransactionBuilder(mockCoinConfig);
      builder2.from(serialized);
      const restoredTx = (await builder2.build()) as Tip20Transaction;

      assert.strictEqual(restoredTx.id, originalId);

      const originalJson = originalTx.toJson();
      const restoredJson = restoredTx.toJson();
      assert.strictEqual(restoredJson.nonce, originalJson.nonce);
      assert.strictEqual(restoredJson.gas, originalJson.gas);
      assert.strictEqual(restoredJson.maxFeePerGas, originalJson.maxFeePerGas);
      assert.strictEqual(restoredJson.maxPriorityFeePerGas, originalJson.maxPriorityFeePerGas);
      assert.strictEqual(restoredJson.feeToken, originalJson.feeToken);
      assert.strictEqual(restoredJson.callCount, originalJson.callCount);

      const originalOps = originalTx.getOperations();
      const restoredOps = restoredTx.getOperations();
      assert.strictEqual(restoredOps.length, originalOps.length);
      assert.strictEqual(restoredOps[0].token.toLowerCase(), originalOps[0].token.toLowerCase());
      assert.strictEqual(restoredOps[0].to.toLowerCase(), originalOps[0].to.toLowerCase());
      assert.strictEqual(restoredOps[0].amount, originalOps[0].amount);
      assert.strictEqual(restoredOps[0].memo, originalOps[0].memo);

      const restoredSerialized = await restoredTx.serialize();
      assert.strictEqual(restoredSerialized, serialized);
    });
  });
});

describe('Tempo coin - parseTransaction / verifyTransaction', () => {
  let bitgo: TestBitGoAPI;
  let coin: any;

  const mockToken = ethers.utils.getAddress(TESTNET_TOKENS.alphaUSD.address);
  const mockRecipient = ethers.utils.getAddress(TEST_RECIPIENT_ADDRESS);

  before(function () {
    bitgo = TestBitGo.decorate(BitGoAPI, { env: 'mock' });
    bitgo.safeRegister('ttempo', (bg: BitGoBase) => {
      const mockStaticsCoin = {
        name: 'ttempo',
        fullName: 'Testnet Tempo',
        network: { type: 'testnet' },
        features: [],
      } as any;
      return Ttempo.createInstance(bg, mockStaticsCoin);
    });
    bitgo.initializeTestVars();
    coin = bitgo.coin('ttempo');
  });

  async function buildSerializedTx(
    operations: { token: string; to: string; amount: string; memo?: string }[],
    nonce = 0
  ): Promise<string> {
    const builder = new Tip20TransactionBuilder(coins.get('ttempo'));
    for (const op of operations) {
      builder.addOperation(op);
    }
    builder
      .nonce(nonce)
      .gas(100000n)
      .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
      .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);
    const tx = (await builder.build()) as Tip20Transaction;
    return tx.serialize();
  }

  describe('parseTransaction', () => {
    it('should parse a single-operation transaction into outputs', async () => {
      const txHex = await buildSerializedTx([{ token: mockToken, to: mockRecipient, amount: '50', memo: '1' }]);
      const parsed = await coin.parseTransaction({ txHex });
      assert.ok(Array.isArray(parsed.outputs), 'outputs should be an array');
      assert.strictEqual(parsed.outputs.length, 1);
      assert.strictEqual(parsed.outputs[0].address.toLowerCase(), mockRecipient.toLowerCase());
      // 50 tokens * 10^6 = 50_000_000 base units
      assert.strictEqual(parsed.outputs[0].amount, '50000000');
    });

    it('should return empty object when no txHex is provided', async () => {
      const parsed = await coin.parseTransaction({});
      assert.deepStrictEqual(parsed, {});
    });
  });

  describe('verifyTransaction', () => {
    it('should throw when no recipients are specified', async () => {
      const txHex = await buildSerializedTx([{ token: mockToken, to: mockRecipient, amount: '10' }]);
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex },
            txParams: {},
          }),
        /requires at least one declared recipient/
      );
    });

    it('should throw when recipients array is empty', async () => {
      const txHex = await buildSerializedTx([{ token: mockToken, to: mockRecipient, amount: '10' }]);
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex },
            txParams: { recipients: [] },
          }),
        /requires at least one declared recipient/
      );
    });

    it('should return true when recipients match operations', async () => {
      const txHex = await buildSerializedTx([{ token: mockToken, to: mockRecipient, amount: '100' }]);
      const result = await coin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: {
          recipients: [{ address: mockRecipient, amount: '100000000' }], // 100 * 10^6 base units
        },
      });
      assert.strictEqual(result, true);
    });

    it('should throw when recipient address does not match', async () => {
      const txHex = await buildSerializedTx([{ token: mockToken, to: mockRecipient, amount: '100' }]);
      const wrongAddress = ethers.utils.getAddress('0x1111111111111111111111111111111111111111');
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex },
            txParams: { recipients: [{ address: wrongAddress, amount: '100000000' }] },
          }),
        /recipient mismatch/
      );
    });

    it('should throw when recipient amount does not match', async () => {
      const txHex = await buildSerializedTx([{ token: mockToken, to: mockRecipient, amount: '100' }]);
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex },
            txParams: { recipients: [{ address: mockRecipient, amount: '999' }] },
          }),
        /amount mismatch/
      );
    });

    it('should throw when operation count differs from recipient count', async () => {
      const txHex = await buildSerializedTx([{ token: mockToken, to: mockRecipient, amount: '10' }]);
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex },
            txParams: {
              recipients: [
                { address: mockRecipient, amount: '10000000' },
                { address: mockRecipient, amount: '10000000' },
              ],
            },
          }),
        /operation\(s\)/
      );
    });

    it('should throw when no txHex is provided', async () => {
      await assert.rejects(() => coin.verifyTransaction({ txPrebuild: {}, txParams: {} }), /missing txHex/);
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: {},
            txParams: { recipients: [{ address: mockRecipient, amount: '100000000' }] },
          }),
        /missing txHex/
      );
    });
  });

  describe('verifyTransaction with feeToken', () => {
    it('should verify transaction with matching fee token', async () => {
      const feeToken = ethers.utils.getAddress(TESTNET_TOKENS.betaUSD.address);
      const builder = new Tip20TransactionBuilder(coins.get('ttempo'));
      builder
        .addOperation({ token: mockToken, to: mockRecipient, amount: '100' })
        .feeToken(feeToken)
        .nonce(0)
        .gas(100000n)
        .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
        .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);
      const tx = (await builder.build()) as Tip20Transaction;
      const txHex = await tx.serialize();

      const result = await coin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: {
          feeToken: feeToken,
          recipients: [{ address: mockRecipient, amount: '100000000' }],
        },
      });
      assert.strictEqual(result, true);
    });

    it('should throw when fee token does not match', async () => {
      const feeToken = ethers.utils.getAddress(TESTNET_TOKENS.betaUSD.address);
      const wrongFeeToken = ethers.utils.getAddress(TESTNET_TOKENS.alphaUSD.address);
      const builder = new Tip20TransactionBuilder(coins.get('ttempo'));
      builder
        .addOperation({ token: mockToken, to: mockRecipient, amount: '100' })
        .feeToken(feeToken)
        .nonce(0)
        .gas(100000n)
        .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
        .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);
      const tx = (await builder.build()) as Tip20Transaction;
      const txHex = await tx.serialize();

      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex },
            txParams: {
              feeToken: wrongFeeToken,
              recipients: [{ address: mockRecipient, amount: '100000000' }],
            },
          }),
        /Fee token mismatch/
      );
    });

    it('should throw when fee token is expected but transaction has none', async () => {
      const expectedFeeToken = ethers.utils.getAddress(TESTNET_TOKENS.betaUSD.address);
      const builder = new Tip20TransactionBuilder(coins.get('ttempo'));
      builder
        .addOperation({ token: mockToken, to: mockRecipient, amount: '100' })
        .nonce(0)
        .gas(100000n)
        .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
        .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);
      const tx = (await builder.build()) as Tip20Transaction;
      const txHex = await tx.serialize();

      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex },
            txParams: {
              feeToken: expectedFeeToken,
              recipients: [{ address: mockRecipient, amount: '100000000' }],
            },
          }),
        /Fee token mismatch/
      );
    });

    it('should pass verification when no fee token is specified in params', async () => {
      const feeToken = ethers.utils.getAddress(TESTNET_TOKENS.betaUSD.address);
      const builder = new Tip20TransactionBuilder(coins.get('ttempo'));
      builder
        .addOperation({ token: mockToken, to: mockRecipient, amount: '100' })
        .feeToken(feeToken)
        .nonce(0)
        .gas(100000n)
        .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
        .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);
      const tx = (await builder.build()) as Tip20Transaction;
      const txHex = await tx.serialize();

      // No feeToken in txParams - should not verify fee token, just verify recipients and pass
      const result = await coin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: {
          recipients: [{ address: mockRecipient, amount: '100000000' }],
        },
      });
      assert.strictEqual(result, true);
    });
  });

  describe('verifyTransaction token and memo verification (CECHO-2718)', () => {
    const alphaUsdToken = ethers.utils.getAddress(TESTNET_TOKENS.alphaUSD.address);
    const betaUsdToken = ethers.utils.getAddress(TESTNET_TOKENS.betaUSD.address);

    // A TIP-20 token coin whose wallet the user sends from — user intent for the token.
    let tokenCoin: BaseCoin;

    before(function () {
      const alphaUsdConfig = tokens.testnet.tempo.tokens.find((t) => t.type === 'ttempo:alphausd');
      assert.ok(alphaUsdConfig, 'ttempo:alphausd config must exist in statics');
      bitgo.safeRegister('ttempo:alphausd', Tip20Token.createTokenConstructor(alphaUsdConfig));
      tokenCoin = bitgo.coin('ttempo:alphausd');
    });

    // Tempo.verifyTransaction only reads txPrebuild.txHex and txParams; the sdk-core
    // VerifyTransactionOptions `wallet` field is unused in unit fixtures, so fixtures
    // are cast once here to satisfy the strict signature.
    function toVerifyOptions(txHex: string, txParams: unknown): VerifyEthTransactionOptions {
      return { txPrebuild: { txHex }, txParams } as unknown as VerifyEthTransactionOptions;
    }

    it('should verify a Tip20Token transaction transferring its own contract', async () => {
      const txHex = await buildSerializedTx([{ token: alphaUsdToken, to: mockRecipient, amount: '100' }]);
      const result = await tokenCoin.verifyTransaction(
        toVerifyOptions(txHex, { recipients: [{ address: mockRecipient, amount: '100000000' }] })
      );
      assert.strictEqual(result, true);
    });

    it('should reject a Tip20Token prebuild transferring a different token contract (CECHO-2718)', async () => {
      // Same recipient and amount, but the transfer executes against betaUSD instead of alphaUSD
      const txHex = await buildSerializedTx([{ token: betaUsdToken, to: mockRecipient, amount: '100' }]);
      await assert.rejects(
        () =>
          tokenCoin.verifyTransaction(
            toVerifyOptions(txHex, { recipients: [{ address: mockRecipient, amount: '100000000' }] })
          ),
        /token contract mismatch/
      );
    });

    it('should enforce the Tip20Token contract check even when no recipients are specified', async () => {
      const txHex = await buildSerializedTx([{ token: betaUsdToken, to: mockRecipient, amount: '100' }]);
      await assert.rejects(() => tokenCoin.verifyTransaction(toVerifyOptions(txHex, {})), /token contract mismatch/);
    });

    it('should verify the token contract against txParams.tokenName on the base coin', async () => {
      const txHex = await buildSerializedTx([{ token: alphaUsdToken, to: mockRecipient, amount: '100' }]);
      const result = await coin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: { tokenName: 'ttempo:alphausd', recipients: [{ address: mockRecipient, amount: '100000000' }] },
      });
      assert.strictEqual(result, true);
    });

    it('should reject a base-coin prebuild whose token differs from txParams.tokenName', async () => {
      const txHex = await buildSerializedTx([{ token: betaUsdToken, to: mockRecipient, amount: '100' }]);
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex },
            txParams: { tokenName: 'ttempo:alphausd', recipients: [{ address: mockRecipient, amount: '100000000' }] },
          }),
        /token contract mismatch/
      );
    });

    it('should verify a memoId requested via the ?memoId= address suffix', async () => {
      const txHex = await buildSerializedTx([{ token: mockToken, to: mockRecipient, amount: '10', memo: '123' }]);
      const result = await coin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: { recipients: [{ address: `${mockRecipient}?memoId=123`, amount: '10000000' }] },
      });
      assert.strictEqual(result, true);
    });

    it('should reject a substituted memo (CECHO-2718)', async () => {
      // The on-chain recipient and amount are exactly as requested, but the memo
      // routes the deposit to the attacker's sub-account instead of the user's.
      const txHex = await buildSerializedTx([{ token: mockToken, to: mockRecipient, amount: '10', memo: '456' }]);
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex },
            txParams: { recipients: [{ address: `${mockRecipient}?memoId=123`, amount: '10000000' }] },
          }),
        /memo mismatch/
      );
    });

    it('should reject an added memo when none was requested', async () => {
      const txHex = await buildSerializedTx([{ token: mockToken, to: mockRecipient, amount: '10', memo: '123' }]);
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex },
            txParams: { recipients: [{ address: mockRecipient, amount: '10000000' }] },
          }),
        /memo mismatch/
      );
    });

    it('should reject a missing memo when one was requested', async () => {
      const txHex = await buildSerializedTx([{ token: mockToken, to: mockRecipient, amount: '10' }]);
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex },
            txParams: { recipients: [{ address: `${mockRecipient}?memoId=123`, amount: '10000000' }] },
          }),
        /memo mismatch/
      );
    });

    it('should verify a memo requested via the recipient memo field', async () => {
      const txHex = await buildSerializedTx([{ token: mockToken, to: mockRecipient, amount: '10', memo: '789' }]);
      const recipientWithMemo = { address: mockRecipient, amount: '10000000', memo: '789' };
      const result = await coin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: {
          recipients: [recipientWithMemo],
        },
      });
      assert.strictEqual(result, true);
    });

    it('should throw on a malformed memoId suffix instead of accepting the recipient', async () => {
      const txHex = await buildSerializedTx([{ token: mockToken, to: mockRecipient, amount: '10', memo: '123' }]);
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex },
            txParams: { recipients: [{ address: `${mockRecipient}?memoId=not-a-number`, amount: '10000000' }] },
          }),
        Error
      );
    });

    it('should reject a transaction mixing token operations with raw contract calls', async () => {
      const builder = new Tip20TransactionBuilder(coins.get('ttempo'));
      builder
        .addOperation({ token: mockToken, to: mockRecipient, amount: '10' })
        .addRawCall({ to: mockRecipient, data: '0xdeadbeef' })
        .nonce(0)
        .gas(100000n)
        .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
        .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);
      const tx = (await builder.build()) as Tip20Transaction;
      const txHex = await tx.serialize();

      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex },
            txParams: { recipients: [{ address: mockRecipient, amount: '10000000' }] },
          }),
        /not a supported send shape/
      );
    });

    it('should throw when txParams.tokenName cannot be resolved (fail closed, not silent skip)', async () => {
      const txHex = await buildSerializedTx([{ token: alphaUsdToken, to: mockRecipient, amount: '100' }]);
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex },
            txParams: {
              tokenName: 'ttempo:doesnotexist',
              recipients: [{ address: mockRecipient, amount: '100000000' }],
            },
          }),
        /refusing to verify a token transfer whose intended token cannot be identified/
      );
    });

    it('should throw when txParams.tokenName resolves to a coin without a token contract', async () => {
      const txHex = await buildSerializedTx([{ token: alphaUsdToken, to: mockRecipient, amount: '100' }]);
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex },
            txParams: { tokenName: 'ttempo', recipients: [{ address: mockRecipient, amount: '100000000' }] },
          }),
        /refusing to verify a token transfer whose intended token cannot be identified/
      );
    });

    it('should verify the token against per-recipient tokenName (TSS intent form)', async () => {
      const txHex = await buildSerializedTx([{ token: alphaUsdToken, to: mockRecipient, amount: '100' }]);
      const result = await coin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: {
          recipients: [{ address: mockRecipient, amount: '100000000', tokenName: 'ttempo:alphausd' }],
        },
      });
      assert.strictEqual(result, true);
    });

    it('should reject when per-recipient tokenName differs from the transferred contract', async () => {
      const txHex = await buildSerializedTx([{ token: betaUsdToken, to: mockRecipient, amount: '100' }]);
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex },
            txParams: {
              recipients: [{ address: mockRecipient, amount: '100000000', tokenName: 'ttempo:alphausd' }],
            },
          }),
        /token contract mismatch/
      );
    });

    it('should treat an empty-string memo field as no memo (matches encoder)', async () => {
      // encodeTip20TransferWithMemo encodes '' as a zero bytes32, which decodes as undefined,
      // so an empty requested memo must compare equal to an absent encoded memo.
      const txHex = await buildSerializedTx([{ token: mockToken, to: mockRecipient, amount: '10' }]);
      const recipientWithEmptyMemo = { address: mockRecipient, amount: '10000000', memo: '' };
      const result = await coin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: { recipients: [recipientWithEmptyMemo] },
      });
      assert.strictEqual(result, true);
    });

    it('should verify when memoId suffix and memo field agree', async () => {
      const txHex = await buildSerializedTx([{ token: mockToken, to: mockRecipient, amount: '10', memo: '123' }]);
      const recipientWithBothMemos = { address: `${mockRecipient}?memoId=123`, amount: '10000000', memo: '123' };
      const result = await coin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: { recipients: [recipientWithBothMemos] },
      });
      assert.strictEqual(result, true);
    });

    it('should throw when memoId suffix and memo field disagree (ambiguous request)', async () => {
      const txHex = await buildSerializedTx([{ token: mockToken, to: mockRecipient, amount: '10', memo: '123' }]);
      const recipientWithConflictingMemos = { address: `${mockRecipient}?memoId=123`, amount: '10000000', memo: '456' };
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex },
            txParams: { recipients: [recipientWithConflictingMemos] },
          }),
        /ambiguous memo request/
      );
    });

    it('should reject a memoId with leading zeros as malformed', async () => {
      // isValidMemoId only allows 0 or digits without a leading zero, so ?memoId=0123
      // never reaches comparison — getAddressDetails fails closed on it.
      const txHex = await buildSerializedTx([{ token: mockToken, to: mockRecipient, amount: '10', memo: '123' }]);
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex },
            txParams: { recipients: [{ address: `${mockRecipient}?memoId=0123`, amount: '10000000' }] },
          }),
        InvalidMemoIdError
      );
    });

    it('should round-trip a large numeric memoId (2^64-1) through encode/decode', async () => {
      // Pins the memo decode format (hexZeroPad/stripZeros symmetry) for values far
      // beyond typical memoIds; a normalization change would break this test.
      const largeMemoId = '18446744073709551615';
      const txHex = await buildSerializedTx([{ token: mockToken, to: mockRecipient, amount: '10', memo: largeMemoId }]);
      const result = await coin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: { recipients: [{ address: `${mockRecipient}?memoId=${largeMemoId}`, amount: '10000000' }] },
      });
      assert.strictEqual(result, true);
    });

    it('should reject a large memoId that does not match the encoded memo', async () => {
      const txHex = await buildSerializedTx([{ token: mockToken, to: mockRecipient, amount: '10', memo: '1' }]);
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex },
            txParams: {
              recipients: [{ address: `${mockRecipient}?memoId=18446744073709551615`, amount: '10000000' }],
            },
          }),
        /memo mismatch/
      );
    });

    it('should reject a Tip20Token raw call to another contract when no recipients are given', async () => {
      // A raw call does not decode as an operation (e.g. plain transfer() calldata), so
      // without recipients it could previously target any contract unverified.
      const builder = new Tip20TransactionBuilder(coins.get('ttempo'));
      builder
        .addRawCall({ to: betaUsdToken, data: '0xdeadbeef' })
        .nonce(0)
        .gas(100000n)
        .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
        .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);
      const tx = (await builder.build()) as Tip20Transaction;
      const txHex = await tx.serialize();

      await assert.rejects(
        () => tokenCoin.verifyTransaction(toVerifyOptions(txHex, {})),
        /refusing to verify a call to an unexpected contract/
      );
    });

    it('should reject a Tip20Token raw call to its own contract when no recipients are given (CECHO-2962)', async () => {
      // Arbitrary raw calls (such as approve(attacker, MAX)) targeting the token contract must not
      // pass unverified when recipients are omitted.
      const approveCalldata =
        '0x095ea7b30000000000000000000000001111111111111111111111111111111111111111ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff';
      const builder = new Tip20TransactionBuilder(coins.get('ttempo'));
      builder
        .addRawCall({ to: alphaUsdToken, data: approveCalldata })
        .nonce(0)
        .gas(100000n)
        .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
        .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);
      const tx = (await builder.build()) as Tip20Transaction;
      const txHex = await tx.serialize();

      await assert.rejects(
        () => tokenCoin.verifyTransaction(toVerifyOptions(txHex, {})),
        /requires at least one declared recipient/
      );
    });

    it('should reject consolidation-flagged arbitrary raw calls (CECHO-2962)', async () => {
      const walletBaseAddress = ethers.utils.getAddress('0x2476602c78e9a5e0563320c78878faa3952b256f');
      const mockWallet = { coinSpecific: () => ({ baseAddress: walletBaseAddress }) };
      const builder = new Tip20TransactionBuilder(coins.get('ttempo'));
      builder
        .addRawCall({ to: betaUsdToken, data: '0xdeadbeef' })
        .nonce(0)
        .gas(100000n)
        .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
        .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);
      const tx = (await builder.build()) as Tip20Transaction;
      const txHex = await tx.serialize();

      await assert.rejects(
        () =>
          tokenCoin.verifyTransaction({
            ...toVerifyOptions(txHex, {}),
            wallet: mockWallet as unknown as VerifyEthTransactionOptions['wallet'],
            verification: { consolidationToBaseAddress: true },
          }),
        /not a canonical ERC-20 transfer/
      );
    });

    it('should reject a Tip20Token txParams.tokenName conflicting with the wallet contract', async () => {
      const txHex = await buildSerializedTx([{ token: alphaUsdToken, to: mockRecipient, amount: '100' }]);
      await assert.rejects(
        () =>
          tokenCoin.verifyTransaction(
            toVerifyOptions(txHex, {
              tokenName: 'ttempo:betausd',
              recipients: [{ address: mockRecipient, amount: '100000000' }],
            })
          ),
        /conflicts with this token wallet's contract/
      );
    });

    it('should verify a Tip20Token send whose txParams.tokenName matches the wallet contract', async () => {
      const txHex = await buildSerializedTx([{ token: alphaUsdToken, to: mockRecipient, amount: '100' }]);
      const result = await tokenCoin.verifyTransaction(
        toVerifyOptions(txHex, {
          tokenName: 'ttempo:alphausd',
          recipients: [{ address: mockRecipient, amount: '100000000' }],
        })
      );
      assert.strictEqual(result, true);
    });
  });

  describe('verifyTransaction fail-closed intent, recipient, and consolidation guards (CECHO-2962)', () => {
    const alphaUsdToken = ethers.utils.getAddress(TESTNET_TOKENS.alphaUSD.address);
    const betaUsdToken = ethers.utils.getAddress(TESTNET_TOKENS.betaUSD.address);
    const walletBaseAddress = ethers.utils.getAddress('0x2476602c78e9a5e0563320c78878faa3952b256f');
    const attackerAddress = ethers.utils.getAddress('0x1111111111111111111111111111111111111111');
    const mockWallet = { coinSpecific: () => ({ baseAddress: walletBaseAddress }) };
    const mockRootAddressWallet = { coinSpecific: () => ({ rootAddress: walletBaseAddress }) };
    const erc20Iface = new ethers.utils.Interface(['function transfer(address to, uint256 amount)']);

    let tokenCoin: BaseCoin;

    before(function () {
      const alphaUsdConfig = tokens.testnet.tempo.tokens.find((t) => t.type === 'ttempo:alphausd');
      assert.ok(alphaUsdConfig, 'ttempo:alphausd config must exist in statics');
      bitgo.safeRegister('ttempo:alphausd', Tip20Token.createTokenConstructor(alphaUsdConfig));
      tokenCoin = bitgo.coin('ttempo:alphausd');
    });

    async function buildRawCallTx(to: string, data: string, value?: string): Promise<string> {
      const builder = new Tip20TransactionBuilder(coins.get('ttempo'));
      builder
        .addRawCall({ to, data, ...(value !== undefined && { value }) })
        .nonce(0)
        .gas(150000n)
        .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
        .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);
      const tx = (await builder.build()) as Tip20Transaction;
      return tx.serialize();
    }

    it('should reject missing or empty recipients on payment/contractCall/customTx for token ops', async () => {
      const txHex = await buildSerializedTx([{ token: alphaUsdToken, to: mockRecipient, amount: '10' }]);
      const intentTypes = [undefined, 'payment', 'transfer', 'contractCall', 'contract-call', 'customTx', 'custom-tx'];

      for (const type of intentTypes) {
        const paramVariants = [type ? { type } : {}, type ? { type, recipients: [] } : { recipients: [] }];
        for (const txParams of paramVariants) {
          await assert.rejects(
            () => coin.verifyTransaction({ txPrebuild: { txHex }, txParams }),
            /requires at least one declared recipient/,
            `base coin should reject missing/empty recipients for type=${String(type)}`
          );
          await assert.rejects(
            () =>
              tokenCoin.verifyTransaction({
                txPrebuild: { txHex },
                txParams,
              } as unknown as VerifyEthTransactionOptions),
            /requires at least one declared recipient/,
            `Tip20Token should reject missing/empty recipients for type=${String(type)}`
          );
        }
      }
    });

    it('should reject missing or empty recipients on payment/contractCall/customTx for raw calls', async () => {
      const calldata = erc20Iface.encodeFunctionData('transfer', [attackerAddress, '1000000']);
      const txHex = await buildRawCallTx(alphaUsdToken, calldata);
      const intentTypes = [undefined, 'payment', 'transfer', 'contractCall', 'contract-call', 'customTx', 'custom-tx'];

      for (const type of intentTypes) {
        const paramVariants = [type ? { type } : {}, type ? { type, recipients: [] } : { recipients: [] }];
        for (const txParams of paramVariants) {
          await assert.rejects(
            () => coin.verifyTransaction({ txPrebuild: { txHex }, txParams }),
            /requires at least one declared recipient/,
            `base coin should reject missing/empty recipients on raw call for type=${String(type)}`
          );
          await assert.rejects(
            () =>
              tokenCoin.verifyTransaction({
                txPrebuild: { txHex },
                txParams,
              } as unknown as VerifyEthTransactionOptions),
            /requires at least one declared recipient/,
            `Tip20Token should reject missing/empty recipients on raw call for type=${String(type)}`
          );
        }
      }
    });

    it('should reject unsupported and unknown intent types (with/without recipients or consolidation)', async () => {
      const txHex = await buildSerializedTx([{ token: alphaUsdToken, to: mockRecipient, amount: '10' }]);
      const unsupportedTypes = [
        'bridgeFunds',
        'tokenApproval',
        'transferToken',
        'defiApprove',
        'stake',
        'unknownIntent',
        ' transfer ',
      ];
      for (const type of unsupportedTypes) {
        await assert.rejects(
          () => coin.verifyTransaction({ txPrebuild: { txHex }, txParams: { type } }),
          /is not supported on Tempo/,
          `should reject unsupported type '${type}' without recipients`
        );
        await assert.rejects(
          () =>
            coin.verifyTransaction({
              txPrebuild: { txHex },
              txParams: { type, recipients: [{ address: mockRecipient, amount: '10000000' }] },
            }),
          /is not supported on Tempo/,
          `should reject unsupported type '${type}' even with recipients`
        );
        await assert.rejects(
          () =>
            coin.verifyTransaction({
              txPrebuild: { txHex },
              txParams: { type },
              wallet: mockWallet,
              verification: { consolidationToBaseAddress: true },
            }),
          /is not supported on Tempo/,
          `consolidationToBaseAddress must not rescue unsupported type '${type}'`
        );
      }
    });

    it('should reject malformed intent types (blank string, null, non-string)', async () => {
      const txHex = await buildSerializedTx([{ token: alphaUsdToken, to: walletBaseAddress, amount: '10' }]);

      for (const malformedType of ['', '   ', null, 123]) {
        await assert.rejects(
          () =>
            coin.verifyTransaction({
              txPrebuild: { txHex },
              txParams: {
                type: malformedType as unknown as string,
                recipients: [{ address: walletBaseAddress, amount: '10000000' }],
              },
            }),
          /Invalid transaction intent type/
        );
        await assert.rejects(
          () =>
            coin.verifyTransaction({
              txPrebuild: { txHex },
              txParams: { type: malformedType as unknown as string },
              wallet: mockWallet,
              verification: { consolidationToBaseAddress: true },
            }),
          /Invalid transaction intent type/
        );
      }
    });

    it('should verify legitimate transfer and payment intents with token and memo transfers', async () => {
      const txHex = await buildSerializedTx([{ token: alphaUsdToken, to: mockRecipient, amount: '25', memo: '42' }]);

      for (const type of ['transfer', 'payment']) {
        const result = await coin.verifyTransaction({
          txPrebuild: { txHex },
          txParams: {
            type,
            tokenName: 'ttempo:alphausd',
            recipients: [{ address: `${mockRecipient}?memoId=42`, amount: '25000000' }],
          },
        });
        assert.strictEqual(result, true);
      }
    });

    it('should verify legitimate consolidations to the wallet base address', async () => {
      const opTxHex = await buildSerializedTx([{ token: alphaUsdToken, to: walletBaseAddress, amount: '50' }]);
      const erc20TransferData = erc20Iface.encodeFunctionData('transfer', [walletBaseAddress, '50000000']);
      const rawTxHex = await buildRawCallTx(alphaUsdToken, erc20TransferData, '0');

      // Declared consolidation intent types (camelCase and kebab-case)
      for (const type of ['consolidate', 'consolidateToken', 'consolidate-token']) {
        assert.strictEqual(
          await coin.verifyTransaction({
            txPrebuild: { txHex: opTxHex },
            txParams: { type },
            wallet: mockWallet,
          }),
          true
        );
        assert.strictEqual(
          await tokenCoin.verifyTransaction({
            txPrebuild: { txHex: opTxHex },
            txParams: { type },
            wallet: mockWallet,
          } as unknown as VerifyEthTransactionOptions),
          true
        );
        assert.strictEqual(
          await tokenCoin.verifyTransaction({
            txPrebuild: { txHex: rawTxHex },
            txParams: { type },
            wallet: mockWallet,
          } as unknown as VerifyEthTransactionOptions),
          true
        );
      }

      // Caller consolidationToBaseAddress flag with omitted type (baseAddress and rootAddress)
      assert.strictEqual(
        await coin.verifyTransaction({
          txPrebuild: { txHex: opTxHex },
          txParams: {},
          wallet: mockRootAddressWallet,
          verification: { consolidationToBaseAddress: true },
        }),
        true
      );

      // consolidateId with omitted type
      assert.strictEqual(
        await coin.verifyTransaction({
          txPrebuild: { txHex: opTxHex, consolidateId: 'consolidate-1' },
          txParams: {},
          wallet: mockWallet,
        }),
        true
      );
    });

    it('should reject invalid consolidation recipient, token, value, or missing wallet', async () => {
      const attackerOpTxHex = await buildSerializedTx([{ token: alphaUsdToken, to: attackerAddress, amount: '50' }]);
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex: attackerOpTxHex },
            txParams: { type: 'consolidate' },
            wallet: mockWallet,
          }),
        /Consolidation operation 0 recipient mismatch/
      );

      const attackerRawTxHex = await buildRawCallTx(
        alphaUsdToken,
        erc20Iface.encodeFunctionData('transfer', [attackerAddress, '50000000']),
        '0'
      );
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex: attackerRawTxHex },
            txParams: { type: 'consolidate' },
            wallet: mockWallet,
          }),
        /Consolidation raw call 0 recipient mismatch/
      );

      // Wrong token contract on Tip20Token consolidation (operation and ERC-20 raw transfer)
      const wrongTokenOpTxHex = await buildSerializedTx([{ token: betaUsdToken, to: walletBaseAddress, amount: '50' }]);
      await assert.rejects(
        () =>
          tokenCoin.verifyTransaction({
            txPrebuild: { txHex: wrongTokenOpTxHex },
            txParams: { type: 'consolidate' },
            wallet: mockWallet,
          } as unknown as VerifyEthTransactionOptions),
        /token contract mismatch/
      );

      const wrongTokenRawTxHex = await buildRawCallTx(
        betaUsdToken,
        erc20Iface.encodeFunctionData('transfer', [walletBaseAddress, '50000000']),
        '0'
      );
      await assert.rejects(
        () =>
          tokenCoin.verifyTransaction({
            txPrebuild: { txHex: wrongTokenRawTxHex },
            txParams: { type: 'consolidate' },
            wallet: mockWallet,
          } as unknown as VerifyEthTransactionOptions),
        /instead of the expected token contract/
      );

      // Non-zero native value on consolidation raw call
      const valuedRawTxHex = await buildRawCallTx(
        alphaUsdToken,
        erc20Iface.encodeFunctionData('transfer', [walletBaseAddress, '50000000']),
        '1'
      );
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex: valuedRawTxHex },
            txParams: { type: 'consolidate' },
            wallet: mockWallet,
          }),
        /must not carry native value/
      );

      // Missing wallet / baseAddress fails closed
      const validOpTxHex = await buildSerializedTx([{ token: alphaUsdToken, to: walletBaseAddress, amount: '50' }]);
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex: validOpTxHex },
            txParams: { type: 'consolidate' },
          }),
        /Unable to determine base address for consolidation/
      );

      // consolidationToBaseAddress cannot rescue an explicit non-consolidation type missing recipients
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex: validOpTxHex },
            txParams: { type: 'contractCall' },
            wallet: mockWallet,
            verification: { consolidationToBaseAddress: true },
          }),
        /contractCall transaction requires at least one declared recipient/
      );
    });

    async function buildFillNonceTx(to: string, value = '1', data = '0x', nonce = 7): Promise<string> {
      const tx = new Tip20Transaction(
        coins.get('ttempo'),
        {
          type: '0x76',
          chainId: 42429,
          nonce,
          maxFeePerGas: BigInt(TX_PARAMS.defaultMaxFeePerGas),
          maxPriorityFeePerGas: BigInt(TX_PARAMS.defaultMaxFeePerGas),
          gas: 21000n,
          calls: [{ to, value: BigInt(value), data }],
          accessList: [],
        },
        [],
        [{ to, value, data }]
      );
      return tx.serialize();
    }

    it('should verify legitimate fillNonce transactions to wallet baseAddress or declared receiveAddress', async () => {
      const selfSend1Wei = await buildFillNonceTx(walletBaseAddress, '1', '0x', 7);
      const selfSend0Wei = await buildFillNonceTx(walletBaseAddress, '0', '0x', 0);
      const receiveAddr = ethers.utils.getAddress('0x3333333333333333333333333333333333333333');
      const receiveSend = await buildFillNonceTx(receiveAddr, '1', '0x', 12);

      assert.strictEqual(
        await coin.verifyTransaction({
          txPrebuild: { txHex: selfSend1Wei },
          txParams: { type: 'fillNonce', nonce: 7 } as VerifyEthTransactionOptions['txParams'],
          wallet: mockWallet,
        }),
        true
      );
      assert.strictEqual(
        await coin.verifyTransaction({
          txPrebuild: { txHex: selfSend0Wei },
          txParams: { type: 'fillNonce', nonce: 0 } as VerifyEthTransactionOptions['txParams'],
          wallet: mockRootAddressWallet,
        }),
        true
      );
      assert.strictEqual(
        await coin.verifyTransaction({
          txPrebuild: { txHex: receiveSend },
          txParams: {
            type: 'fillNonce',
            receiveAddress: receiveAddr,
            nonce: 12,
          } as VerifyEthTransactionOptions['txParams'],
          wallet: mockWallet,
        }),
        true
      );
    });

    it('should reject fillNonce transactions with wrong destination, calldata, value, nonce, or token ops', async () => {
      const wrongDestTx = await buildFillNonceTx(attackerAddress, '1', '0x', 7);
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex: wrongDestTx },
            txParams: { type: 'fillNonce', nonce: 7 } as VerifyEthTransactionOptions['txParams'],
            wallet: mockWallet,
          }),
        /fillNonce transaction destination does not match wallet base address/
      );

      const receiveAddr = ethers.utils.getAddress('0x3333333333333333333333333333333333333333');
      const baseAddrTx = await buildFillNonceTx(walletBaseAddress, '1', '0x', 7);
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex: baseAddrTx },
            txParams: {
              type: 'fillNonce',
              receiveAddress: receiveAddr,
              nonce: 7,
            } as VerifyEthTransactionOptions['txParams'],
            wallet: mockWallet,
          }),
        /fillNonce transaction destination does not match the declared receive address/
      );

      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex: baseAddrTx },
            txParams: {
              type: 'fillNonce',
              receiveAddress: 'not-an-address',
            } as VerifyEthTransactionOptions['txParams'],
            wallet: mockWallet,
          }),
        /fillNonce declared receiveAddress is not a valid EVM address/
      );

      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex: baseAddrTx },
            txParams: { type: 'fillNonce' },
          }),
        /fillNonce transaction requires a wallet base address/
      );

      const calldataTx = await buildFillNonceTx(walletBaseAddress, '0', '0xdeadbeef', 7);
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex: calldataTx },
            txParams: { type: 'fillNonce', nonce: 7 } as VerifyEthTransactionOptions['txParams'],
            wallet: mockWallet,
          }),
        /fillNonce transaction must not carry calldata/
      );

      const highValueTx = await buildFillNonceTx(walletBaseAddress, '2', '0x', 7);
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex: highValueTx },
            txParams: { type: 'fillNonce', nonce: 7 } as VerifyEthTransactionOptions['txParams'],
            wallet: mockWallet,
          }),
        /fillNonce transaction value must be 0 or 1 wei/
      );

      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex: baseAddrTx },
            txParams: { type: 'fillNonce', nonce: 8 } as VerifyEthTransactionOptions['txParams'],
            wallet: mockWallet,
          }),
        /fillNonce transaction nonce 7 does not match the declared nonce 8/
      );

      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex: baseAddrTx },
            txParams: { type: 'fillNonce', nonce: -1 } as VerifyEthTransactionOptions['txParams'],
            wallet: mockWallet,
          }),
        /fillNonce declared nonce must be a non-negative integer/
      );

      const tokenOpTx = await buildSerializedTx([{ token: alphaUsdToken, to: walletBaseAddress, amount: '10' }], 7);
      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex: tokenOpTx },
            txParams: { type: 'fillNonce', nonce: 7 } as VerifyEthTransactionOptions['txParams'],
            wallet: mockWallet,
          }),
        /fillNonce transaction must contain exactly one self-send call/
      );
    });

    it('should verify acceleration transactions and enforce declared nonce', async () => {
      const txHex = await buildSerializedTx([{ token: alphaUsdToken, to: mockRecipient, amount: '10' }], 42);

      assert.strictEqual(
        await coin.verifyTransaction({
          txPrebuild: { txHex },
          txParams: { type: 'acceleration' },
        }),
        true
      );
      assert.strictEqual(
        await coin.verifyTransaction({
          txPrebuild: { txHex },
          txParams: { type: 'acceleration', nonce: 42 } as VerifyEthTransactionOptions['txParams'],
        }),
        true
      );

      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex },
            txParams: { type: 'acceleration', nonce: 43 } as VerifyEthTransactionOptions['txParams'],
          }),
        /acceleration transaction nonce 42 does not match the declared nonce 43/
      );

      await assert.rejects(
        () =>
          coin.verifyTransaction({
            txPrebuild: { txHex },
            txParams: { type: 'acceleration', nonce: 'abc' } as unknown as VerifyEthTransactionOptions['txParams'],
          }),
        /acceleration declared nonce must be a non-negative integer/
      );
    });

    it('should enforce the expected token contract on acceleration raw calls', async () => {
      const transferToAttacker = erc20Iface.encodeFunctionData('transfer', [attackerAddress, '1000000']);
      const transferToRecipient = erc20Iface.encodeFunctionData('transfer', [mockRecipient, '1000000']);

      // TIP-20 wallet: a replacement transaction calling any other contract is a token substitution.
      const substitutedTxHex = await buildRawCallTx(betaUsdToken, transferToAttacker);
      await assert.rejects(
        () =>
          tokenCoin.verifyTransaction({
            txPrebuild: { txHex: substitutedTxHex },
            txParams: { type: 'acceleration' },
          } as unknown as VerifyEthTransactionOptions),
        /Raw call 0 targets .* instead of the expected token contract .*refusing to verify a call to an unexpected contract/
      );

      // TIP-20 wallet: a replacement transaction that calls the wallet's own token contract is valid.
      assert.strictEqual(
        await tokenCoin.verifyTransaction({
          txPrebuild: { txHex: await buildRawCallTx(alphaUsdToken, transferToRecipient) },
          txParams: { type: 'acceleration' },
        } as unknown as VerifyEthTransactionOptions),
        true
      );

      // TIP-20 wallet: a token-operation replacement stays valid (operations are checked above).
      assert.strictEqual(
        await tokenCoin.verifyTransaction({
          txPrebuild: { txHex: await buildSerializedTx([{ token: alphaUsdToken, to: mockRecipient, amount: '10' }]) },
          txParams: { type: 'acceleration' },
        } as unknown as VerifyEthTransactionOptions),
        true
      );

      // Native Tempo coin: no token identity to enforce, so arbitrary contract calls still verify.
      assert.strictEqual(
        await coin.verifyTransaction({
          txPrebuild: { txHex: await buildRawCallTx(betaUsdToken, transferToAttacker) },
          txParams: { type: 'acceleration' },
        }),
        true
      );
    });
  });
});

describe('Raw Contract Call Builder', () => {
  const mockContract = ethers.utils.getAddress('0xdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef');
  const mockCalldata =
    '0xa9059cbb000000000000000000000000742d35cc6634c0532925a3b844bc454e4438f44e0000000000000000000000000000000000000000000000000000000000989680';

  describe('addRawCall', () => {
    it('should add a raw call and return it via getRawCalls()', () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder.addRawCall({ to: mockContract, data: mockCalldata });

      const rawCalls = builder.getRawCalls();
      assert.strictEqual(rawCalls.length, 1);
      assert.strictEqual(rawCalls[0].to, mockContract);
      assert.strictEqual(rawCalls[0].data, mockCalldata);
    });

    it('should support chaining addRawCall', () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      const result = builder.addRawCall({ to: mockContract, data: mockCalldata });
      assert.strictEqual(result, builder);
    });

    it('should throw for invalid contract address', () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      assert.throws(() => builder.addRawCall({ to: '0xinvalid', data: mockCalldata }), /Invalid contract address/);
    });

    it('should throw for empty calldata', () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      assert.throws(() => builder.addRawCall({ to: mockContract, data: '0x' }), /Invalid calldata/);
    });

    it('should throw for non-hex calldata', () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      assert.throws(() => builder.addRawCall({ to: mockContract, data: 'not-hex-data' }), /Invalid calldata/);
    });

    it('should throw for calldata missing 0x prefix', () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      assert.throws(() => builder.addRawCall({ to: mockContract, data: 'a9059cbb' }), /Invalid calldata/);
    });

    it('should throw for odd-length hex calldata', () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      assert.throws(() => builder.addRawCall({ to: mockContract, data: '0xabc' }), /Invalid calldata/);
    });

    it('should throw for invalid value string', () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      assert.throws(() => builder.addRawCall({ to: mockContract, data: mockCalldata, value: '1e18' }), /Invalid value/);
    });

    it('should throw for negative value', () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      assert.throws(() => builder.addRawCall({ to: mockContract, data: mockCalldata, value: '-1' }), /Invalid value/);
    });

    it('should allow raw-call-only transaction (no operations)', async () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder
        .addRawCall({ to: mockContract, data: mockCalldata })
        .nonce(0)
        .gas(100000n)
        .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
        .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);

      const tx = (await builder.build()) as Tip20Transaction;
      assert.ok(tx instanceof Tip20Transaction);
      assert.strictEqual(tx.getOperations().length, 0);
      assert.strictEqual(tx.getRawCalls().length, 1);
      assert.strictEqual(tx.getOperationCount(), 1);
    });
  });

  describe('Round-Trip: Build -> Serialize -> From (raw call deserialization)', () => {
    it('should preserve raw call calldata through a round-trip', async () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder
        .addRawCall({ to: mockContract, data: mockCalldata })
        .nonce(5)
        .gas(150000n)
        .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
        .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);

      const originalTx = (await builder.build()) as Tip20Transaction;
      const serialized = await originalTx.serialize();

      const builder2 = new Tip20TransactionBuilder(mockCoinConfig);
      builder2.from(serialized);
      const restoredTx = (await builder2.build()) as Tip20Transaction;

      assert.strictEqual(restoredTx.getOperations().length, 0);
      const rawCalls = restoredTx.getRawCalls();
      assert.strictEqual(rawCalls.length, 1);
      assert.strictEqual(rawCalls[0].to.toLowerCase(), mockContract.toLowerCase());
      assert.strictEqual(rawCalls[0].data.toLowerCase(), mockCalldata.toLowerCase());
    });

    it('should preserve calldata through a signed round-trip', async () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder
        .addRawCall({ to: mockContract, data: mockCalldata })
        .nonce(7)
        .gas(120000n)
        .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
        .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);

      const tx = (await builder.build()) as Tip20Transaction;
      tx.setSignature(SIGNATURE_TEST_DATA.validSignature);
      const signedHex = await tx.toBroadcastFormat();

      const builder2 = new Tip20TransactionBuilder(mockCoinConfig);
      builder2.from(signedHex);
      const restoredTx = (await builder2.build()) as Tip20Transaction;

      const rawCalls = restoredTx.getRawCalls();
      assert.strictEqual(rawCalls.length, 1);
      assert.strictEqual(rawCalls[0].data.toLowerCase(), mockCalldata.toLowerCase());
      const sig = restoredTx.getSignature();
      assert.ok(sig !== undefined);
      assert.strictEqual(sig!.yParity, SIGNATURE_TEST_DATA.validSignature.yParity);
    });

    it('should preserve raw call tx id through a round-trip', async () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder
        .addRawCall({ to: mockContract, data: mockCalldata })
        .nonce(3)
        .gas(100000n)
        .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
        .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);

      const originalTx = (await builder.build()) as Tip20Transaction;
      const serialized = await originalTx.serialize();
      const originalId = originalTx.id;

      const builder2 = new Tip20TransactionBuilder(mockCoinConfig);
      builder2.from(serialized);
      const restoredTx = (await builder2.build()) as Tip20Transaction;

      assert.strictEqual(restoredTx.id, originalId);
    });
  });

  describe('Raw call toJson and outputs', () => {
    it('should expose raw call contract address as output', async () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder
        .addRawCall({ to: mockContract, data: mockCalldata, value: '0' })
        .nonce(2)
        .gas(200000n)
        .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
        .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);

      const tx = (await builder.build()) as Tip20Transaction;
      assert.strictEqual(tx.outputs.length, 1);
      assert.strictEqual(tx.outputs[0].address.toLowerCase(), mockContract.toLowerCase());
    });

    it('should include rawCalls in toJson() output', async () => {
      const builder = new Tip20TransactionBuilder(mockCoinConfig);
      builder
        .addRawCall({ to: mockContract, data: mockCalldata })
        .nonce(0)
        .gas(100000n)
        .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
        .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);

      const tx = (await builder.build()) as Tip20Transaction;
      const json = tx.toJson();

      assert.ok(Array.isArray(json.rawCalls));
      assert.strictEqual(json.rawCalls.length, 1);
      assert.strictEqual(json.rawCalls[0].to, mockContract);
      assert.strictEqual(json.rawCalls[0].data, mockCalldata);
    });
  });
});

describe('Tempo coin - verifyTransaction with raw calls', () => {
  let bitgo: TestBitGoAPI;
  let coin: any;

  const mockContract = ethers.utils.getAddress('0xdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef');
  const mockCalldata =
    '0xa9059cbb000000000000000000000000742d35cc6634c0532925a3b844bc454e4438f44e0000000000000000000000000000000000000000000000000000000000989680';

  before(function () {
    bitgo = TestBitGo.decorate(BitGoAPI, { env: 'mock' });
    bitgo.safeRegister('ttempo', (bg: BitGoBase) => {
      const mockStaticsCoin = {
        name: 'ttempo',
        fullName: 'Testnet Tempo',
        network: { type: 'testnet' },
        features: [],
      } as any;
      return Ttempo.createInstance(bg, mockStaticsCoin);
    });
    bitgo.initializeTestVars();
    coin = bitgo.coin('ttempo');
  });

  async function buildRawCallTx(contract: string, calldata: string, nonce = 0, value?: string): Promise<string> {
    const builder = new Tip20TransactionBuilder(coins.get('ttempo'));
    builder
      .addRawCall({ to: contract, data: calldata, ...(value !== undefined && { value }) })
      .nonce(nonce)
      .gas(150000n)
      .maxFeePerGas(TX_PARAMS.defaultMaxFeePerGas)
      .maxPriorityFeePerGas(TX_PARAMS.defaultMaxPriorityFeePerGas);
    const tx = (await builder.build()) as Tip20Transaction;
    return tx.serialize();
  }

  it('should verify a raw call transaction when recipient data matches', async () => {
    const txHex = await buildRawCallTx(mockContract, mockCalldata);
    const result = await coin.verifyTransaction({
      txPrebuild: { txHex },
      txParams: {
        recipients: [{ address: mockContract, amount: '0', data: mockCalldata }],
      },
    });
    assert.strictEqual(result, true);
  });

  it('should verify raw call transactions for contractCall and customTx intent types', async () => {
    const txHex = await buildRawCallTx(mockContract, mockCalldata);
    for (const type of ['contractCall', 'contract-call', 'customTx', 'custom-tx']) {
      const result = await coin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: {
          type,
          recipients: [{ address: mockContract, amount: '0', data: mockCalldata }],
        },
      });
      assert.strictEqual(result, true);
    }
  });

  it('should verify a raw call transaction with matching non-zero value and default zero value', async () => {
    const valuedTxHex = await buildRawCallTx(mockContract, mockCalldata, 0, '123456');
    assert.strictEqual(
      await coin.verifyTransaction({
        txPrebuild: { txHex: valuedTxHex },
        txParams: {
          type: 'contractCall',
          recipients: [{ address: mockContract, amount: '123456', data: mockCalldata }],
        },
      }),
      true
    );

    const zeroTxHex = await buildRawCallTx(mockContract, mockCalldata, 0, '0');
    assert.strictEqual(
      await coin.verifyTransaction({
        txPrebuild: { txHex: zeroTxHex },
        txParams: {
          type: 'contractCall',
          recipients: [{ address: mockContract, data: mockCalldata }],
        },
      }),
      true
    );
  });

  it('should throw when raw call value does not match declared recipient amount', async () => {
    const valuedTxHex = await buildRawCallTx(mockContract, mockCalldata, 0, '500000');

    // Declared amount '0' vs actual '500000'
    await assert.rejects(
      () =>
        coin.verifyTransaction({
          txPrebuild: { txHex: valuedTxHex },
          txParams: {
            type: 'contractCall',
            recipients: [{ address: mockContract, amount: '0', data: mockCalldata }],
          },
        }),
      /value mismatch/
    );

    // Omitted amount (defaults to '0') vs actual '500000'
    await assert.rejects(
      () =>
        coin.verifyTransaction({
          txPrebuild: { txHex: valuedTxHex },
          txParams: {
            type: 'customTx',
            recipients: [{ address: mockContract, data: mockCalldata }],
          },
        }),
      /value mismatch/
    );

    // Declared amount '100000' vs actual '500000'
    await assert.rejects(
      () =>
        coin.verifyTransaction({
          txPrebuild: { txHex: valuedTxHex },
          txParams: {
            recipients: [{ address: mockContract, amount: '100000', data: mockCalldata }],
          },
        }),
      /value mismatch/
    );

    // Declared non-zero amount vs actual '0'
    const zeroTxHex = await buildRawCallTx(mockContract, mockCalldata, 0, '0');
    await assert.rejects(
      () =>
        coin.verifyTransaction({
          txPrebuild: { txHex: zeroTxHex },
          txParams: {
            recipients: [{ address: mockContract, amount: '500000', data: mockCalldata }],
          },
        }),
      /value mismatch/
    );
  });

  it('should throw when raw call address does not match recipient', async () => {
    const txHex = await buildRawCallTx(mockContract, mockCalldata);
    const wrongAddress = ethers.utils.getAddress('0x1111111111111111111111111111111111111111');
    await assert.rejects(
      () =>
        coin.verifyTransaction({
          txPrebuild: { txHex },
          txParams: { recipients: [{ address: wrongAddress, amount: '0', data: mockCalldata }] },
        }),
      /address mismatch/
    );
  });

  it('should throw when raw call calldata does not match', async () => {
    const txHex = await buildRawCallTx(mockContract, mockCalldata);
    const wrongCalldata = '0xdeadbeef01020304';
    await assert.rejects(
      () =>
        coin.verifyTransaction({
          txPrebuild: { txHex },
          txParams: { recipients: [{ address: mockContract, amount: '0', data: wrongCalldata }] },
        }),
      /calldata mismatch/
    );
  });

  it('should throw when recipient count does not match call count', async () => {
    const txHex = await buildRawCallTx(mockContract, mockCalldata);
    await assert.rejects(
      () =>
        coin.verifyTransaction({
          txPrebuild: { txHex },
          txParams: {
            recipients: [
              { address: mockContract, amount: '0', data: mockCalldata },
              { address: mockContract, amount: '0', data: mockCalldata },
            ],
          },
        }),
      /call\(s\)/
    );
  });

  it('should parse a raw call transaction and expose the contract as an output', async () => {
    const txHex = await buildRawCallTx(mockContract, mockCalldata);
    const parsed = await coin.parseTransaction({ txHex });
    assert.ok(Array.isArray(parsed.outputs));
    assert.strictEqual(parsed.outputs.length, 1);
    assert.strictEqual(parsed.outputs[0].address.toLowerCase(), mockContract.toLowerCase());
  });
});
