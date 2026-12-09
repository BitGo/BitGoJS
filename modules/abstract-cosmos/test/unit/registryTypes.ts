import should from 'should';
import { Registry } from '@cosmjs/proto-signing';
import { defaultRegistryTypes } from '../../src/lib/registryTypes';

// Expected values were produced by defaultRegistryTypes from @cosmjs/stargate 0.29.5,
// which this list replaces.
const STARGATE_TYPE_URLS = [
  '/cosmos.base.v1beta1.Coin',
  '/cosmos.authz.v1beta1.MsgExec',
  '/cosmos.authz.v1beta1.MsgGrant',
  '/cosmos.authz.v1beta1.MsgRevoke',
  '/cosmos.bank.v1beta1.MsgMultiSend',
  '/cosmos.bank.v1beta1.MsgSend',
  '/cosmos.distribution.v1beta1.MsgFundCommunityPool',
  '/cosmos.distribution.v1beta1.MsgSetWithdrawAddress',
  '/cosmos.distribution.v1beta1.MsgWithdrawDelegatorReward',
  '/cosmos.distribution.v1beta1.MsgWithdrawValidatorCommission',
  '/cosmos.feegrant.v1beta1.MsgGrantAllowance',
  '/cosmos.feegrant.v1beta1.MsgRevokeAllowance',
  '/cosmos.gov.v1beta1.MsgDeposit',
  '/cosmos.gov.v1beta1.MsgSubmitProposal',
  '/cosmos.gov.v1beta1.MsgVote',
  '/cosmos.gov.v1beta1.MsgVoteWeighted',
  '/cosmos.staking.v1beta1.MsgBeginRedelegate',
  '/cosmos.staking.v1beta1.MsgCreateValidator',
  '/cosmos.staking.v1beta1.MsgDelegate',
  '/cosmos.staking.v1beta1.MsgEditValidator',
  '/cosmos.staking.v1beta1.MsgUndelegate',
  '/ibc.applications.transfer.v1.MsgTransfer',
  '/ibc.core.channel.v1.MsgAcknowledgement',
  '/ibc.core.channel.v1.MsgChannelCloseConfirm',
  '/ibc.core.channel.v1.MsgChannelCloseInit',
  '/ibc.core.channel.v1.MsgChannelOpenAck',
  '/ibc.core.channel.v1.MsgChannelOpenConfirm',
  '/ibc.core.channel.v1.MsgChannelOpenInit',
  '/ibc.core.channel.v1.MsgChannelOpenTry',
  '/ibc.core.channel.v1.MsgRecvPacket',
  '/ibc.core.channel.v1.MsgTimeout',
  '/ibc.core.channel.v1.MsgTimeoutOnClose',
  '/ibc.core.client.v1.MsgCreateClient',
  '/ibc.core.client.v1.MsgSubmitMisbehaviour',
  '/ibc.core.client.v1.MsgUpdateClient',
  '/ibc.core.client.v1.MsgUpgradeClient',
  '/ibc.core.connection.v1.MsgConnectionOpenAck',
  '/ibc.core.connection.v1.MsgConnectionOpenConfirm',
  '/ibc.core.connection.v1.MsgConnectionOpenInit',
  '/ibc.core.connection.v1.MsgConnectionOpenTry',
  '/cosmos.vesting.v1beta1.MsgCreateVestingAccount',
];

describe('defaultRegistryTypes', function () {
  const registry = new Registry(defaultRegistryTypes);

  it('should register the same type URLs in the same order as @cosmjs/stargate 0.29.5', function () {
    should.deepEqual(
      defaultRegistryTypes.map(([typeUrl]) => typeUrl),
      STARGATE_TYPE_URLS
    );
  });

  it('should encode MsgTransfer like @cosmjs/stargate 0.29.5', function () {
    const encoded = registry.encode({
      typeUrl: '/ibc.applications.transfer.v1.MsgTransfer',
      value: {
        sourcePort: 'transfer',
        sourceChannel: 'channel-141',
        token: { denom: 'uatom', amount: '1000' },
        sender: 'cosmos1sender',
        receiver: 'osmo1receiver',
        timeoutHeight: { revisionNumber: '1', revisionHeight: '12345' },
        timeoutTimestamp: '1700000000000000000',
      },
    });
    Buffer.from(encoded)
      .toString('hex')
      .should.equal(
        '0a087472616e73666572120b6368616e6e656c2d3134311a0d0a057561746f6d120431303030220d636f736d6f733173656e6465722a0d6f736d6f3172656365697665723205080110b960388080a8b1e39fe7cb17'
      );
  });

  it('should encode MsgVote like @cosmjs/stargate 0.29.5', function () {
    const encoded = registry.encode({
      typeUrl: '/cosmos.gov.v1beta1.MsgVote',
      value: { proposalId: '42', voter: 'cosmos1voter', option: 1 },
    });
    Buffer.from(encoded).toString('hex').should.equal('082a120c636f736d6f7331766f7465721801');
  });

  it('should encode MsgGrant like @cosmjs/stargate 0.29.5', function () {
    const encoded = registry.encode({
      typeUrl: '/cosmos.authz.v1beta1.MsgGrant',
      value: {
        granter: 'cosmos1granter',
        grantee: 'cosmos1grantee',
        grant: {
          authorization: {
            typeUrl: '/cosmos.bank.v1beta1.SendAuthorization',
            value: Uint8Array.from([10, 11, 10, 5, 117, 97, 116, 111, 109, 18, 2, 49, 48]),
          },
        },
      },
    });
    Buffer.from(encoded)
      .toString('hex')
      .should.equal(
        '0a0e636f736d6f73316772616e746572120e636f736d6f73316772616e7465651a390a370a262f636f736d6f732e62616e6b2e763162657461312e53656e64417574686f72697a6174696f6e120d0a0b0a057561746f6d12023130'
      );
  });
});
