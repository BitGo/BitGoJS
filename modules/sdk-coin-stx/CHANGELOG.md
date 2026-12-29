# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [6.0.16](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%406.0.15...%40bitgo%2Fsdk-coin-stx%406.0.16) (2026-12-25)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [6.0.15](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%406.0.14...%40bitgo%2Fsdk-coin-stx%406.0.15) (2026-12-23)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [6.0.14](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%406.0.13...%40bitgo%2Fsdk-coin-stx%406.0.14) (2026-12-22)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [6.0.13](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%406.0.12...%40bitgo%2Fsdk-coin-stx%406.0.13) (2026-12-18)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [6.0.12](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%406.0.11...%40bitgo%2Fsdk-coin-stx%406.0.12) (2026-12-17)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [6.0.11](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%406.0.10...%40bitgo%2Fsdk-coin-stx%406.0.11) (2026-12-15)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [6.0.10](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%406.0.9...%40bitgo%2Fsdk-coin-stx%406.0.10) (2026-12-15)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [6.0.9](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%406.0.8...%40bitgo%2Fsdk-coin-stx%406.0.9) (2026-12-10)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [6.0.8](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%406.0.7...%40bitgo%2Fsdk-coin-stx%406.0.8) (2026-12-08)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [6.0.7](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%406.0.6...%40bitgo%2Fsdk-coin-stx%406.0.7) (2026-12-04)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [6.0.6](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%406.0.5...%40bitgo%2Fsdk-coin-stx%406.0.6) (2026-12-02)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [6.0.5](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%406.0.4...%40bitgo%2Fsdk-coin-stx%406.0.5) (2026-11-26)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [6.0.4](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%406.0.3...%40bitgo%2Fsdk-coin-stx%406.0.4) (2026-11-24)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [6.0.3](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%406.0.2...%40bitgo%2Fsdk-coin-stx%406.0.3) (2026-11-19)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [6.0.2](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%406.0.1...%40bitgo%2Fsdk-coin-stx%406.0.2) (2026-11-18)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [6.0.1](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%406.0.0...%40bitgo%2Fsdk-coin-stx%406.0.1) (2026-11-17)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





# [6.0.0](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%405.2.2...%40bitgo%2Fsdk-coin-stx%406.0.0) (2026-11-12)

### Bug Fixes

* **sdk-coin-stx:** only handle transfers of the coin's own asset ([b758951](https://github.com/BitGo/BitGoJS/commit/b758951f703ad142771f8f26bae4899e0ab5e45e))

### BREAKING CHANGES

* **sdk-coin-stx:** native stx/tstx no longer explains, signs or verifies
  SIP-10 token transfers, and a Sip10Token coin no longer handles
  transactions other than a transfer of its own token. Token transfers
  must be explained and signed through the token's coin (for example
  stx:sbtc). Offline vault files for token transfers that are labelled
  only stx must be regenerated.


## [5.2.2](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%405.2.1...%40bitgo%2Fsdk-coin-stx%405.2.2) (2026-11-10)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [5.2.1](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%405.2.0...%40bitgo%2Fsdk-coin-stx%405.2.1) (2026-11-05)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





# [5.2.0](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%405.1.1...%40bitgo%2Fsdk-coin-stx%405.2.0) (2026-11-03)

### Features

* accept Safe keycard params-EVM TSS recovery ([b2832ac](https://github.com/BitGo/BitGoJS/commit/b2832ac1515d3872f993c494775d9e7fbf2d7723))


## [5.1.1](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%405.1.0...%40bitgo%2Fsdk-coin-stx%405.1.1) (2026-10-29)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





# [5.1.0](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%405.0.2...%40bitgo%2Fsdk-coin-stx%405.1.0) (2026-10-27)

### Features

* **sdk-coin-stx:** accept a configured PoX-5 staking contract pair ([95df8aa](https://github.com/BitGo/BitGoJS/commit/95df8aa13a7354322edbc02ac2a7ed57f4589113))
* **sdk-coin-stx:** allow a caller-supplied staking contract ([0c7950c](https://github.com/BitGo/BitGoJS/commit/0c7950cb442c016a95dff877f95dd5fc37d808fa))


## [5.0.2](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%405.0.1...%40bitgo%2Fsdk-coin-stx%405.0.2) (2026-10-22)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [5.0.1](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%405.0.0...%40bitgo%2Fsdk-coin-stx%405.0.1) (2026-10-21)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





# [5.0.0](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%404.4.0...%40bitgo%2Fsdk-coin-stx%405.0.0) (2026-10-20)

### Features

* **sdk-coin-stx:** migrate @stacks/transactions to v7.6.0 ([754db4e](https://github.com/BitGo/BitGoJS/commit/754db4e2f1532566d176a01c0ffc66d5cd9d7f38))

### BREAKING CHANGES

* **sdk-coin-stx:** @stacks/transactions v7 changes the Clarity representation, so
  the JSON returned by sdk-coin-stx `toJson()` / `explainTransaction`
  (`payload.functionArgs`) changes shape: Clarity type tags are now strings
  (`'uint'` vs `1`) and principal/buffer values use the v7 form
  (`{ type: 'address', value: <c32 address> }` — prefix varies by network/version,
  e.g. SP/ST/SN/SM; `{ type: 'buffer', value: <hex> }`) instead of v2
  (`{ type: 5, address: { version, hash160 } }`, `{ type: 2, buffer }`). Consumers
  that read `functionArgs` (Wallet Platform, policy service, OVC) must expect the
  v7 shape. Serialized transaction bytes are unchanged (byte-parity preserved) —
  signing and the HSM are unaffected.


# [4.4.0](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-coin-stx%404.3.0...%40bitgo%2Fsdk-coin-stx%404.4.0) (2026-10-16)

### Bug Fixes

* **sdk-coin-stx:** stringify Response Clarity args to JSON-safe values ([69cbffa](https://github.com/BitGo/BitGoJS/commit/69cbffae70468c443631ef26015caced2d631a37))

### Features

* **sdk-coin-stx:** support post-conditions on contract calls ([654ef00](https://github.com/BitGo/BitGoJS/commit/654ef00e24aaef951dce59e4ab16fdc89f6800d6))


# [4.3.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.2.2...@bitgo/sdk-coin-stx@4.3.0) (2026-10-13)


### Features

* complete empty vs provider-fail in recover() ([9e16782](https://github.com/BitGo/BitGoJS/commit/9e16782a81e7b17b17be8106ee92a4ba50817635)), closes [#9932](https://github.com/BitGo/BitGoJS/issues/9932)





## [4.2.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.2.1...@bitgo/sdk-coin-stx@4.2.2) (2026-10-09)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [4.2.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.2.0...@bitgo/sdk-coin-stx@4.2.1) (2026-10-07)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





# [4.2.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.1.4...@bitgo/sdk-coin-stx@4.2.0) (2026-10-01)


### Features

* **sdk-coin-stx:** register tstxsignet staking-testnet coin ([029b398](https://github.com/BitGo/BitGoJS/commit/029b39834380cc510b7ae16b15011a0a638054bc))





## [4.1.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.1.3...@bitgo/sdk-coin-stx@4.1.4) (2026-09-29)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [4.1.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.1.2...@bitgo/sdk-coin-stx@4.1.3) (2026-09-24)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [4.1.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.1.1...@bitgo/sdk-coin-stx@4.1.2) (2026-09-22)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [4.1.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.1.0...@bitgo/sdk-coin-stx@4.1.1) (2026-09-17)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





# [4.1.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.0.19...@bitgo/sdk-coin-stx@4.1.0) (2026-09-15)


### Features

* **sdk-coin-stx:** add PoX-5 bond builders ([8a7d52c](https://github.com/BitGo/BitGoJS/commit/8a7d52caac27e49881d6dc166e8c292bc8a58ccc))





## [4.0.19](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.0.18...@bitgo/sdk-coin-stx@4.0.19) (2026-09-10)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [4.0.18](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.0.17...@bitgo/sdk-coin-stx@4.0.18) (2026-09-09)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [4.0.17](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.0.16...@bitgo/sdk-coin-stx@4.0.17) (2026-09-04)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [4.0.16](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.0.15...@bitgo/sdk-coin-stx@4.0.16) (2026-09-01)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [4.0.15](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.0.14...@bitgo/sdk-coin-stx@4.0.15) (2026-09-01)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [4.0.14](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.0.13...@bitgo/sdk-coin-stx@4.0.14) (2026-08-27)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [4.0.13](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.0.12...@bitgo/sdk-coin-stx@4.0.13) (2026-08-25)


### Bug Fixes

* **sdk-coin-stx:** pass numeric values as strings ([a441627](https://github.com/BitGo/BitGoJS/commit/a4416279f5404a04058a8b94dffc2148dbc252a2))





## [4.0.12](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.0.11...@bitgo/sdk-coin-stx@4.0.12) (2026-08-20)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [4.0.11](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.0.10...@bitgo/sdk-coin-stx@4.0.11) (2026-08-18)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [4.0.10](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.0.9...@bitgo/sdk-coin-stx@4.0.10) (2026-08-14)


### Bug Fixes

* **sdk-coin-stx:** validate sbtcWithdrawParams in verifyTransaction ([2ca0baf](https://github.com/BitGo/BitGoJS/commit/2ca0baf8753d4e8a5a91afe009fafc246110766c))





## [4.0.9](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.0.8...@bitgo/sdk-coin-stx@4.0.9) (2026-08-11)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [4.0.8](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.0.7...@bitgo/sdk-coin-stx@4.0.8) (2026-08-07)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [4.0.7](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.0.6...@bitgo/sdk-coin-stx@4.0.7) (2026-08-04)


### Bug Fixes

* sdk-coin-stx hex-encoding fixes ([4ad1b25](https://github.com/BitGo/BitGoJS/commit/4ad1b25e7ac376f073eae253c9bb03d8f7eb17d7))





## [4.0.6](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.0.5...@bitgo/sdk-coin-stx@4.0.6) (2026-07-30)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [4.0.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.0.4...@bitgo/sdk-coin-stx@4.0.5) (2026-07-28)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [4.0.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.0.3...@bitgo/sdk-coin-stx@4.0.4) (2026-07-22)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [4.0.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.0.2...@bitgo/sdk-coin-stx@4.0.3) (2026-07-16)


### Bug Fixes

* **sdk-coin-stx:** verify recipient and amount in native STX verifyTransaction ([aea2d73](https://github.com/BitGo/BitGoJS/commit/aea2d738e0eb88148d1c8e859d3cf38ed5593fdd))





## [4.0.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.0.1...@bitgo/sdk-coin-stx@4.0.2) (2026-07-14)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [4.0.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@4.0.0...@bitgo/sdk-coin-stx@4.0.1) (2026-07-09)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





# [4.0.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.14.9...@bitgo/sdk-coin-stx@4.0.0) (2026-07-07)


### Features

* make encrypt/decrypt async ([7e845c3](https://github.com/BitGo/BitGoJS/commit/7e845c3041a08f8e7ade472eb43a5b997507d9ec))


### BREAKING CHANGES

* synchronous encrypt/decrypt callsites have been removed

Ticket: WCN-174





## [3.14.9](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.14.8...@bitgo/sdk-coin-stx@3.14.9) (2026-07-02)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.14.8](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.14.7...@bitgo/sdk-coin-stx@3.14.8) (2026-06-30)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.14.7](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.14.6...@bitgo/sdk-coin-stx@3.14.7) (2026-06-25)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.14.6](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.14.5...@bitgo/sdk-coin-stx@3.14.6) (2026-06-23)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.14.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.14.4...@bitgo/sdk-coin-stx@3.14.5) (2026-06-18)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.14.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.14.3...@bitgo/sdk-coin-stx@3.14.4) (2026-06-16)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.14.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.14.2...@bitgo/sdk-coin-stx@3.14.3) (2026-06-09)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.14.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.14.1...@bitgo/sdk-coin-stx@3.14.2) (2026-06-04)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.14.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.14.0...@bitgo/sdk-coin-stx@3.14.1) (2026-06-03)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





# [3.14.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.13.3...@bitgo/sdk-coin-stx@3.14.0) (2026-06-02)


### Features

* use decryptAsync/encryptAsync for remaining WRW flows ([195ecdf](https://github.com/BitGo/BitGoJS/commit/195ecdf2ac6fde20bfb18e49ba49f41c391dfba9))





## [3.13.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.13.2...@bitgo/sdk-coin-stx@3.13.3) (2026-05-28)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.13.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.13.1...@bitgo/sdk-coin-stx@3.13.2) (2026-05-26)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.13.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.13.0...@bitgo/sdk-coin-stx@3.13.1) (2026-05-22)


### Bug Fixes

* **sdk-coin-stx:** remove incorrect hashbytes padding in sbtc withdraw ([e8e09b3](https://github.com/BitGo/BitGoJS/commit/e8e09b33967cf7308e117363aa301a6ba9c72449))





# [3.13.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.12.7...@bitgo/sdk-coin-stx@3.13.0) (2026-05-14)


### Features

* **sdk-coin-stx:** add getEncodedPrincipal util for Clarity standard principals ([c531a39](https://github.com/BitGo/BitGoJS/commit/c531a39cda9865351bffc4289bd8e90d5b6033d0))
* **sdk-coin-stx:** add sBTC withdrawal transaction builder ([02193be](https://github.com/BitGo/BitGoJS/commit/02193be6e686dfcccb92df2200e5d85e180e4816))





## [3.12.7](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.12.6...@bitgo/sdk-coin-stx@3.12.7) (2026-05-05)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.12.6](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.12.5...@bitgo/sdk-coin-stx@3.12.6) (2026-04-29)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.12.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.12.4...@bitgo/sdk-coin-stx@3.12.5) (2026-04-28)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.12.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.12.3...@bitgo/sdk-coin-stx@3.12.4) (2026-04-22)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.12.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.12.2...@bitgo/sdk-coin-stx@3.12.3) (2026-04-14)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.12.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.12.1...@bitgo/sdk-coin-stx@3.12.2) (2026-04-10)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.12.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.12.0...@bitgo/sdk-coin-stx@3.12.1) (2026-04-08)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





# [3.12.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.11.9...@bitgo/sdk-coin-stx@3.12.0) (2026-03-29)


### Features

* **root:** remove node engine upper bound ([9ef2ade](https://github.com/BitGo/BitGoJS/commit/9ef2adee1e8de4db6b194521a8000eb676a09db0))





## [3.11.9](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.11.8...@bitgo/sdk-coin-stx@3.11.9) (2026-03-27)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.11.8](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.11.7...@bitgo/sdk-coin-stx@3.11.8) (2026-03-18)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.11.7](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.11.6...@bitgo/sdk-coin-stx@3.11.7) (2026-03-10)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.11.6](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.11.5...@bitgo/sdk-coin-stx@3.11.6) (2026-03-05)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.11.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.11.4...@bitgo/sdk-coin-stx@3.11.5) (2026-03-03)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.11.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.11.3...@bitgo/sdk-coin-stx@3.11.4) (2026-02-27)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.11.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.11.2...@bitgo/sdk-coin-stx@3.11.3) (2026-02-24)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.11.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.11.1...@bitgo/sdk-coin-stx@3.11.2) (2026-02-13)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.11.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.11.0...@bitgo/sdk-coin-stx@3.11.1) (2026-02-12)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





# [3.11.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.10.24...@bitgo/sdk-coin-stx@3.11.0) (2026-01-30)


### Features

* support node 24 ([b998bd1](https://github.com/BitGo/BitGoJS/commit/b998bd1bdb7e267e8e2f33b3599643a5c85c21d2))





## [3.10.24](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.10.23...@bitgo/sdk-coin-stx@3.10.24) (2026-01-22)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.10.23](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.10.22...@bitgo/sdk-coin-stx@3.10.23) (2026-01-19)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.10.22](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.10.21...@bitgo/sdk-coin-stx@3.10.22) (2026-01-14)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.10.21](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.10.20...@bitgo/sdk-coin-stx@3.10.21) (2026-01-07)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.10.20](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.10.19...@bitgo/sdk-coin-stx@3.10.20) (2025-12-23)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.10.19](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.10.18...@bitgo/sdk-coin-stx@3.10.19) (2025-12-17)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.10.18](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.10.17...@bitgo/sdk-coin-stx@3.10.18) (2025-12-11)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.10.17](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.10.16...@bitgo/sdk-coin-stx@3.10.17) (2025-12-05)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.10.16](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.10.15...@bitgo/sdk-coin-stx@3.10.16) (2025-12-04)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.10.15](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.10.14...@bitgo/sdk-coin-stx@3.10.15) (2025-11-26)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.10.14](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.10.13...@bitgo/sdk-coin-stx@3.10.14) (2025-11-19)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.10.13](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.10.12...@bitgo/sdk-coin-stx@3.10.13) (2025-11-13)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.10.12](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.10.11...@bitgo/sdk-coin-stx@3.10.12) (2025-11-12)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.10.11](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.10.10...@bitgo/sdk-coin-stx@3.10.11) (2025-11-06)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.10.10](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.10.9...@bitgo/sdk-coin-stx@3.10.10) (2025-10-31)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.10.9](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.10.8...@bitgo/sdk-coin-stx@3.10.9) (2025-10-29)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.10.8](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.10.7...@bitgo/sdk-coin-stx@3.10.8) (2025-10-24)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.10.7](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.10.6...@bitgo/sdk-coin-stx@3.10.7) (2025-10-21)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.10.6](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.10.5...@bitgo/sdk-coin-stx@3.10.6) (2025-10-16)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.10.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.10.4...@bitgo/sdk-coin-stx@3.10.5) (2025-10-13)

**Note:** Version bump only for package @bitgo/sdk-coin-stx





## [3.10.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.10.3...@bitgo/sdk-coin-stx@3.10.4) (2025-10-09)


### Bug Fixes

* run check-fmt on code files only ([9745196](https://github.com/BitGo/BitGoJS/commit/9745196b02b9678c740d290a4638ceb153a8fd75))





## [3.10.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.10.2...@bitgo/sdk-coin-stx@3.10.3) (2025-10-08)


### Bug Fixes

* add explicit 'files' in package json ([3b00373](https://github.com/BitGo/BitGoJS/commit/3b0037396f6ac16bb9380bd85bf37f2b133068f4))





## [3.10.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.10.1...@bitgo/sdk-coin-stx@3.10.2) (2025-10-02)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.10.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.10.0...@bitgo/sdk-coin-stx@3.10.1) (2025-09-29)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

# [3.10.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.9.4...@bitgo/sdk-coin-stx@3.10.0) (2025-09-25)

### Features

- configure learn to skip git operations ([ee3a622](https://github.com/BitGo/BitGoJS/commit/ee3a6220496476aa7f4545b5f4a9a3bf97d9bdb9))

## [3.9.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.9.3...@bitgo/sdk-coin-stx@3.9.4) (2025-09-03)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.9.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.9.2...@bitgo/sdk-coin-stx@3.9.3) (2025-08-30)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.9.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.9.1...@bitgo/sdk-coin-stx@3.9.2) (2025-08-29)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.9.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.9.0...@bitgo/sdk-coin-stx@3.9.1) (2025-08-27)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

# [3.9.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.8.15...@bitgo/sdk-coin-stx@3.9.0) (2025-08-22)

### Features

- **root:** migrate ts-node -> tsx ([ea180b4](https://github.com/BitGo/BitGoJS/commit/ea180b43001d8e956196bc07b32798e3a7031eeb))

## [3.8.15](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.8.14...@bitgo/sdk-coin-stx@3.8.15) (2025-08-22)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.8.14](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.8.13...@bitgo/sdk-coin-stx@3.8.14) (2025-08-19)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.8.13](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.8.12...@bitgo/sdk-coin-stx@3.8.13) (2025-08-14)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.8.12](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.8.11...@bitgo/sdk-coin-stx@3.8.12) (2025-08-07)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.8.11](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.8.10...@bitgo/sdk-coin-stx@3.8.11) (2025-07-31)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.8.10](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.8.9...@bitgo/sdk-coin-stx@3.8.10) (2025-07-30)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.8.9](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.8.7...@bitgo/sdk-coin-stx@3.8.9) (2025-07-25)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.8.8](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.8.7...@bitgo/sdk-coin-stx@3.8.8) (2025-07-23)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.8.7](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.8.6...@bitgo/sdk-coin-stx@3.8.7) (2025-07-15)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.8.6](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.8.5...@bitgo/sdk-coin-stx@3.8.6) (2025-07-10)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.8.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.8.4...@bitgo/sdk-coin-stx@3.8.5) (2025-07-03)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.8.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.8.3...@bitgo/sdk-coin-stx@3.8.4) (2025-06-25)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.8.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.8.2...@bitgo/sdk-coin-stx@3.8.3) (2025-06-24)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.8.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.8.1...@bitgo/sdk-coin-stx@3.8.2) (2025-06-18)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.8.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.8.0...@bitgo/sdk-coin-stx@3.8.1) (2025-06-10)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

# [3.8.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.7.0...@bitgo/sdk-coin-stx@3.8.0) (2025-06-05)

### Features

- **root:** support node 22 ([c4ad6af](https://github.com/BitGo/BitGoJS/commit/c4ad6af2e8896221417c303f0f6b84652b493216))

# [3.7.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.6.3...@bitgo/sdk-coin-stx@3.7.0) (2025-06-02)

### Features

- rename audit function naming and signature ([1a885ab](https://github.com/BitGo/BitGoJS/commit/1a885ab60d30ca8595e284a728f2ab9d3c09994e))

## [3.6.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.6.2...@bitgo/sdk-coin-stx@3.6.3) (2025-05-28)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.6.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.6.1...@bitgo/sdk-coin-stx@3.6.2) (2025-05-22)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.6.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.6.0...@bitgo/sdk-coin-stx@3.6.1) (2025-05-20)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

# [3.6.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.5.7...@bitgo/sdk-coin-stx@3.6.0) (2025-05-07)

### Bug Fixes

- **sdk-coin-stx:** bug fix in recoverable amount calculation for sip10 ([8b72846](https://github.com/BitGo/BitGoJS/commit/8b72846d84f46ce4306dbb47cc87f2c6bd6fa371))
- **sdk-coin-stx:** return required fields for unsigned sweep ([8a50ff8](https://github.com/BitGo/BitGoJS/commit/8a50ff884931a806357e29b3e1b2053048781398))

### Features

- **sdk-coin-stx:** added recover method for wrw to support stx & sip10 token ([1ff6572](https://github.com/BitGo/BitGoJS/commit/1ff6572f8aa93b6c487efe17018fc730aaffef44))

## [3.5.7](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.5.6...@bitgo/sdk-coin-stx@3.5.7) (2025-04-29)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.5.6](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.5.5...@bitgo/sdk-coin-stx@3.5.6) (2025-04-25)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.5.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.5.4...@bitgo/sdk-coin-stx@3.5.5) (2025-04-15)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.5.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.5.3...@bitgo/sdk-coin-stx@3.5.4) (2025-04-04)

### Bug Fixes

- **sdk-coin-stx:** fix issue in verifyTx for sip10 tokens ([40c7597](https://github.com/BitGo/BitGoJS/commit/40c7597ccafa709da2254fa20621a06ba5d0161a))
- **sdk-coin-stx:** handling noneCV for sip10 ([f0cbac5](https://github.com/BitGo/BitGoJS/commit/f0cbac555685b6ad10ba2a20a720c7e651fae751))

## [3.5.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.5.2...@bitgo/sdk-coin-stx@3.5.3) (2025-04-02)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.5.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.5.1...@bitgo/sdk-coin-stx@3.5.2) (2025-03-28)

### Bug Fixes

- **sdk-coin-stx:** extracting memo from functionArgs ([d316b46](https://github.com/BitGo/BitGoJS/commit/d316b46f6bede2a06ddde8645717c0cc4988ee36))

## [3.5.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.5.0...@bitgo/sdk-coin-stx@3.5.1) (2025-03-20)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

# [3.5.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.4.0...@bitgo/sdk-coin-stx@3.5.0) (2025-03-18)

### Bug Fixes

- **sdk-coin-stx:** adding contractId instead of contractAddress & contractName for SIP10 tokens ([68d4db7](https://github.com/BitGo/BitGoJS/commit/68d4db725e0cb35d217a5a47f333af6dc13502f0))
- **sdk-coin-stx:** fix post condition issue in fungible token transfer builder ([be2dbc7](https://github.com/BitGo/BitGoJS/commit/be2dbc703a0e0845dc6af06f071458460d993821))
- **sdk-coin-stx:** from implementation issue for fungible token transfer builder ([eb709cc](https://github.com/BitGo/BitGoJS/commit/eb709cc8c0364418e84481b897d3061a37a7b19b))
- **sdk-coin-stx:** function arguments order fix ([419ba84](https://github.com/BitGo/BitGoJS/commit/419ba845ffaf4a7c05707984bb72a91d3af37073))
- **sdk-core:** set default multisig if empty ([e2727df](https://github.com/BitGo/BitGoJS/commit/e2727dfc89dd314a607b737e761e5eff824606af))

### Features

- **sdk-coin-stx:** added fungible token transfer builder for sip10 ([f17c040](https://github.com/BitGo/BitGoJS/commit/f17c04054e7cf4fa87d1e2c1b23b713e21498db8))
- **sdk-coin-stx:** implement verify transaction method ([2115f4a](https://github.com/BitGo/BitGoJS/commit/2115f4a7bddae8066ea10525c5f1f6245a104cb4))
- **sdk-coin-stx:** modified explain transaction to accomodate token transfer transactions ([ea9014d](https://github.com/BitGo/BitGoJS/commit/ea9014db643a88999b5c9c8e2b571c6b24cebf42))

# [3.4.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.26...@bitgo/sdk-coin-stx@3.4.0) (2025-03-06)

### Features

- **sdk-coin-stx:** add SIP10 skeleton ([1710f38](https://github.com/BitGo/BitGoJS/commit/1710f38296e836264b72dda0d6b04c0ee09cf293))

## [3.3.26](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.23...@bitgo/sdk-coin-stx@3.3.26) (2025-03-04)

### Bug Fixes

- dependency fixes for secp256 lib ([826db0b](https://github.com/BitGo/BitGoJS/commit/826db0b5481435bb38b251e8bb5ba8ce9f78d017))
- **root:** replace elliptic with noble/curves/secp256k1 ([50a208d](https://github.com/BitGo/BitGoJS/commit/50a208d68d8b313ccb9b8e638212f61617daf92a))

## [3.3.25](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.23...@bitgo/sdk-coin-stx@3.3.25) (2025-02-26)

### Bug Fixes

- **root:** replace elliptic with noble/curves/secp256k1 ([50a208d](https://github.com/BitGo/BitGoJS/commit/50a208d68d8b313ccb9b8e638212f61617daf92a))

## [3.3.24](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.23...@bitgo/sdk-coin-stx@3.3.24) (2025-02-20)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.3.23](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.22...@bitgo/sdk-coin-stx@3.3.23) (2025-02-19)

### Bug Fixes

- **root:** bump elliptic to 6.6.1 ([f588850](https://github.com/BitGo/BitGoJS/commit/f588850a3817db709213c3d44451b1ed93d8ac86))

## [3.3.22](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.21...@bitgo/sdk-coin-stx@3.3.22) (2025-02-11)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.3.21](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.20...@bitgo/sdk-coin-stx@3.3.21) (2025-02-05)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.3.20](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.19...@bitgo/sdk-coin-stx@3.3.20) (2025-01-28)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.3.19](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.18...@bitgo/sdk-coin-stx@3.3.19) (2025-01-23)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.3.18](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.17...@bitgo/sdk-coin-stx@3.3.18) (2025-01-23)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.3.17](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.16...@bitgo/sdk-coin-stx@3.3.17) (2025-01-20)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.3.16](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.15...@bitgo/sdk-coin-stx@3.3.16) (2025-01-15)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.3.15](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.14...@bitgo/sdk-coin-stx@3.3.15) (2025-01-09)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.3.14](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.13...@bitgo/sdk-coin-stx@3.3.14) (2025-01-03)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.3.13](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.12...@bitgo/sdk-coin-stx@3.3.13) (2024-12-24)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.3.12](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.11...@bitgo/sdk-coin-stx@3.3.12) (2024-12-19)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.3.11](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.9...@bitgo/sdk-coin-stx@3.3.11) (2024-12-17)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.3.10](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.9...@bitgo/sdk-coin-stx@3.3.10) (2024-12-17)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.3.9](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.8...@bitgo/sdk-coin-stx@3.3.9) (2024-12-12)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.3.8](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.7...@bitgo/sdk-coin-stx@3.3.8) (2024-12-11)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.3.7](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.6...@bitgo/sdk-coin-stx@3.3.7) (2024-12-03)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.3.6](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.5...@bitgo/sdk-coin-stx@3.3.6) (2024-11-26)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.3.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.4...@bitgo/sdk-coin-stx@3.3.5) (2024-11-21)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.3.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.2...@bitgo/sdk-coin-stx@3.3.4) (2024-11-19)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.3.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.2...@bitgo/sdk-coin-stx@3.3.3) (2024-11-14)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.3.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.1...@bitgo/sdk-coin-stx@3.3.2) (2024-11-08)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.3.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.3.0...@bitgo/sdk-coin-stx@3.3.1) (2024-11-07)

### Bug Fixes

- check if recipients is defined in verifyTransaction ([6022a62](https://github.com/BitGo/BitGoJS/commit/6022a6282173f312d38ed993757aae54050f8282))

# [3.3.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.27...@bitgo/sdk-coin-stx@3.3.0) (2024-11-01)

### Features

- **sdk-coin-stx:** added check for multiple reciepents ([58321c0](https://github.com/BitGo/BitGoJS/commit/58321c089337f7df9374fcbd901c5b8122410a02))

## [3.2.27](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.26...@bitgo/sdk-coin-stx@3.2.27) (2024-10-22)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.26](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.25...@bitgo/sdk-coin-stx@3.2.26) (2024-10-15)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.25](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.24...@bitgo/sdk-coin-stx@3.2.25) (2024-10-08)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.24](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.23...@bitgo/sdk-coin-stx@3.2.24) (2024-10-04)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.23](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.22...@bitgo/sdk-coin-stx@3.2.23) (2024-09-24)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.22](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.21...@bitgo/sdk-coin-stx@3.2.22) (2024-09-19)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.21](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.20...@bitgo/sdk-coin-stx@3.2.21) (2024-09-16)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.20](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.19...@bitgo/sdk-coin-stx@3.2.20) (2024-09-10)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.19](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.18...@bitgo/sdk-coin-stx@3.2.19) (2024-09-03)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.18](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.17...@bitgo/sdk-coin-stx@3.2.18) (2024-08-29)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.17](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.16...@bitgo/sdk-coin-stx@3.2.17) (2024-08-27)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.16](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.14...@bitgo/sdk-coin-stx@3.2.16) (2024-08-20)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.15](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.14...@bitgo/sdk-coin-stx@3.2.15) (2024-08-13)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.14](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.13...@bitgo/sdk-coin-stx@3.2.14) (2024-08-07)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.13](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.12...@bitgo/sdk-coin-stx@3.2.13) (2024-07-30)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.12](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.11...@bitgo/sdk-coin-stx@3.2.12) (2024-07-24)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.11](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.10...@bitgo/sdk-coin-stx@3.2.11) (2024-07-16)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.10](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.9...@bitgo/sdk-coin-stx@3.2.10) (2024-07-04)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.9](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.8...@bitgo/sdk-coin-stx@3.2.9) (2024-07-02)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.8](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.7...@bitgo/sdk-coin-stx@3.2.8) (2024-06-27)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.7](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.6...@bitgo/sdk-coin-stx@3.2.7) (2024-06-26)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.6](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.4...@bitgo/sdk-coin-stx@3.2.6) (2024-06-21)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.4...@bitgo/sdk-coin-stx@3.2.5) (2024-06-20)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.3...@bitgo/sdk-coin-stx@3.2.4) (2024-06-14)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.2...@bitgo/sdk-coin-stx@3.2.3) (2024-06-11)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.1...@bitgo/sdk-coin-stx@3.2.2) (2024-06-05)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.2.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.2.0...@bitgo/sdk-coin-stx@3.2.1) (2024-05-31)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

# [3.2.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.1.9...@bitgo/sdk-coin-stx@3.2.0) (2024-05-28)

### Features

- **sdk-coin-stx:** remove legacy support to pox-3 contract ([99e50d9](https://github.com/BitGo/BitGoJS/commit/99e50d92f03ad98df90694f091b7b45e00edc01f))

## [3.1.9](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.1.8...@bitgo/sdk-coin-stx@3.1.9) (2024-05-22)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.1.8](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.1.7...@bitgo/sdk-coin-stx@3.1.8) (2024-05-17)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.1.7](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.1.6...@bitgo/sdk-coin-stx@3.1.7) (2024-05-13)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.1.6](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.1.5...@bitgo/sdk-coin-stx@3.1.6) (2024-05-08)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.1.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.1.4...@bitgo/sdk-coin-stx@3.1.5) (2024-05-01)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.1.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.1.3...@bitgo/sdk-coin-stx@3.1.4) (2024-04-25)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.1.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.1.2...@bitgo/sdk-coin-stx@3.1.3) (2024-04-24)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.1.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.1.1...@bitgo/sdk-coin-stx@3.1.2) (2024-04-22)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.1.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.1.0...@bitgo/sdk-coin-stx@3.1.1) (2024-04-17)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

# [3.1.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.0.4...@bitgo/sdk-coin-stx@3.1.0) (2024-04-12)

### Features

- **sdk-coin-stx:** add support to nakamoto updgrade stack-stx tx ([f9cab3a](https://github.com/BitGo/BitGoJS/commit/f9cab3a0f836f3411f45e3ab1a04ee131680f649))

## [3.0.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.0.3...@bitgo/sdk-coin-stx@3.0.4) (2024-04-10)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.0.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.0.2...@bitgo/sdk-coin-stx@3.0.3) (2024-04-09)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.0.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.0.1...@bitgo/sdk-coin-stx@3.0.2) (2024-04-08)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [3.0.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@3.0.0...@bitgo/sdk-coin-stx@3.0.1) (2024-04-05)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

# [3.0.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.4.5...@bitgo/sdk-coin-stx@3.0.0) (2024-03-28)

### Features

- **root:** deprecate node 16 ([d3ec624](https://github.com/BitGo/BitGoJS/commit/d3ec6240bddae2a4ab7fa80c4a16efecc36210bd))

### BREAKING CHANGES

- **root:** Node 16 is no longer supported in bitgojs.
  TICKET: WP-1100

## [2.4.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.4.4...@bitgo/sdk-coin-stx@2.4.5) (2024-03-19)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.4.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.4.3...@bitgo/sdk-coin-stx@2.4.4) (2024-03-11)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.4.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.4.2...@bitgo/sdk-coin-stx@2.4.3) (2024-02-28)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.4.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.4.1...@bitgo/sdk-coin-stx@2.4.2) (2024-02-22)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.4.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.4.1) (2024-02-19)

### Bug Fixes

- **sdk-coin-stx:** fix half signed txn format ([4ced6f9](https://github.com/BitGo/BitGoJS/commit/4ced6f927b8e389c4701894f23367c87d89846b9))

## [2.3.30](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.30) (2024-01-30)

### Bug Fixes

- **sdk-coin-stx:** fix half signed txn format ([4ced6f9](https://github.com/BitGo/BitGoJS/commit/4ced6f927b8e389c4701894f23367c87d89846b9))

## [2.3.29](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.29) (2024-01-26)

### Bug Fixes

- **sdk-coin-stx:** fix half signed txn format ([4ced6f9](https://github.com/BitGo/BitGoJS/commit/4ced6f927b8e389c4701894f23367c87d89846b9))

## [2.3.28](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.28) (2024-01-26)

### Bug Fixes

- **sdk-coin-stx:** fix half signed txn format ([4ced6f9](https://github.com/BitGo/BitGoJS/commit/4ced6f927b8e389c4701894f23367c87d89846b9))

## [2.3.27](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.27) (2024-01-25)

### Bug Fixes

- **sdk-coin-stx:** fix half signed txn format ([4ced6f9](https://github.com/BitGo/BitGoJS/commit/4ced6f927b8e389c4701894f23367c87d89846b9))

## [2.3.26](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.26) (2024-01-22)

### Bug Fixes

- **sdk-coin-stx:** fix half signed txn format ([4ced6f9](https://github.com/BitGo/BitGoJS/commit/4ced6f927b8e389c4701894f23367c87d89846b9))

## [2.3.25](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.25) (2024-01-09)

### Bug Fixes

- **sdk-coin-stx:** fix half signed txn format ([4ced6f9](https://github.com/BitGo/BitGoJS/commit/4ced6f927b8e389c4701894f23367c87d89846b9))

## [2.3.24](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.24) (2024-01-03)

### Bug Fixes

- **sdk-coin-stx:** fix half signed txn format ([4ced6f9](https://github.com/BitGo/BitGoJS/commit/4ced6f927b8e389c4701894f23367c87d89846b9))

## [2.3.23](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.23) (2023-12-18)

### Bug Fixes

- **sdk-coin-stx:** fix half signed txn format ([4ced6f9](https://github.com/BitGo/BitGoJS/commit/4ced6f927b8e389c4701894f23367c87d89846b9))

## [2.3.22](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.22) (2023-12-12)

### Bug Fixes

- **sdk-coin-stx:** fix half signed txn format ([4ced6f9](https://github.com/BitGo/BitGoJS/commit/4ced6f927b8e389c4701894f23367c87d89846b9))

## [2.3.21](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.21) (2023-12-09)

### Bug Fixes

- **sdk-coin-stx:** fix half signed txn format ([4ced6f9](https://github.com/BitGo/BitGoJS/commit/4ced6f927b8e389c4701894f23367c87d89846b9))

## [2.3.20](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.20) (2023-12-05)

### Bug Fixes

- **sdk-coin-stx:** fix half signed txn format ([4ced6f9](https://github.com/BitGo/BitGoJS/commit/4ced6f927b8e389c4701894f23367c87d89846b9))

## [2.3.19](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.19) (2023-11-28)

### Bug Fixes

- **sdk-coin-stx:** fix half signed txn format ([4ced6f9](https://github.com/BitGo/BitGoJS/commit/4ced6f927b8e389c4701894f23367c87d89846b9))

## [2.3.18](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.18) (2023-11-24)

### Bug Fixes

- **sdk-coin-stx:** fix half signed txn format ([4ced6f9](https://github.com/BitGo/BitGoJS/commit/4ced6f927b8e389c4701894f23367c87d89846b9))

## [2.3.17](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.17) (2023-11-17)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.3.16](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.16) (2023-11-13)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.3.15](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.15) (2023-11-13)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.3.14](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.14) (2023-11-13)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.3.13](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.13) (2023-10-20)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.3.12](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.12) (2023-10-18)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.3.11](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.11) (2023-09-25)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.3.10](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.10) (2023-09-09)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.3.9](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.9) (2023-09-09)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.3.8](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.8) (2023-09-07)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.3.7](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.7) (2023-09-05)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.3.6](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.6) (2023-09-01)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.3.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.5) (2023-08-29)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.3.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.4) (2023-08-25)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.3.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.3) (2023-08-24)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.3.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.2) (2023-08-16)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.3.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.3.0...@bitgo/sdk-coin-stx@2.3.1) (2023-08-16)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

# [2.3.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.1.0...@bitgo/sdk-coin-stx@2.3.0) (2023-08-04)

### Features

- **root:** add node 18 to engines and CI ([9cc6a70](https://github.com/BitGo/BitGoJS/commit/9cc6a70ba807161b7c6a0ebe3d7c47f25c7c8eca))
- **root:** remove node 14 from engines ([6ec47cb](https://github.com/BitGo/BitGoJS/commit/6ec47cbd7996cc78bbf2cf7f16595c24fe43cd41))

# [2.2.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.1.0...@bitgo/sdk-coin-stx@2.2.0) (2023-07-28)

### Features

- **root:** add node 18 to engines and CI ([9cc6a70](https://github.com/BitGo/BitGoJS/commit/9cc6a70ba807161b7c6a0ebe3d7c47f25c7c8eca))
- **root:** remove node 14 from engines ([6ec47cb](https://github.com/BitGo/BitGoJS/commit/6ec47cbd7996cc78bbf2cf7f16595c24fe43cd41))

# [2.1.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.0.11...@bitgo/sdk-coin-stx@2.1.0) (2023-07-18)

### Features

- **sdk-coin-stx:** update stx staking contract name ([70459e5](https://github.com/BitGo/BitGoJS/commit/70459e53f189bac7c1631a9a70a630eb844a7f18))

## [2.0.11](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.0.10...@bitgo/sdk-coin-stx@2.0.11) (2023-06-21)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.0.10](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.0.9...@bitgo/sdk-coin-stx@2.0.10) (2023-06-14)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.0.9](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.0.8...@bitgo/sdk-coin-stx@2.0.9) (2023-06-13)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.0.8](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.0.7...@bitgo/sdk-coin-stx@2.0.8) (2023-06-07)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.0.7](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.0.6...@bitgo/sdk-coin-stx@2.0.7) (2023-06-05)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.0.6](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.0.5...@bitgo/sdk-coin-stx@2.0.6) (2023-05-25)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.0.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.0.4...@bitgo/sdk-coin-stx@2.0.5) (2023-05-17)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.0.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.0.3...@bitgo/sdk-coin-stx@2.0.4) (2023-05-10)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.0.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.0.2...@bitgo/sdk-coin-stx@2.0.3) (2023-05-03)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.0.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.0.1...@bitgo/sdk-coin-stx@2.0.2) (2023-04-25)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [2.0.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@2.0.0...@bitgo/sdk-coin-stx@2.0.1) (2023-04-20)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

# [2.0.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@1.4.15...@bitgo/sdk-coin-stx@2.0.0) (2023-04-13)

### Features

- **sdk-coin-stx:** update stx staking contract name ([e0701e0](https://github.com/BitGo/BitGoJS/commit/e0701e00d2aeb83459da518c2e7482cdfac68489))

### BREAKING CHANGES

- **sdk-coin-stx:** The old pox contract is no longer allowed, pox-2 must be used

BG-71631

## [1.4.15](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@1.4.14...@bitgo/sdk-coin-stx@1.4.15) (2023-02-17)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [1.4.14](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@1.4.11...@bitgo/sdk-coin-stx@1.4.14) (2023-02-16)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [1.4.13](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@1.4.11...@bitgo/sdk-coin-stx@1.4.13) (2023-02-08)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [1.4.12](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@1.4.11...@bitgo/sdk-coin-stx@1.4.12) (2023-01-30)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [1.4.11](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@1.4.10...@bitgo/sdk-coin-stx@1.4.11) (2023-01-25)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [1.4.10](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@1.4.9...@bitgo/sdk-coin-stx@1.4.10) (2022-12-23)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [1.4.9](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@1.4.8...@bitgo/sdk-coin-stx@1.4.9) (2022-12-20)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [1.4.8](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@1.4.7...@bitgo/sdk-coin-stx@1.4.8) (2022-12-09)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [1.4.7](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@1.4.6...@bitgo/sdk-coin-stx@1.4.7) (2022-12-06)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [1.4.6](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@1.4.5...@bitgo/sdk-coin-stx@1.4.6) (2022-12-01)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [1.4.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@1.4.0...@bitgo/sdk-coin-stx@1.4.5) (2022-11-29)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [1.4.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@1.4.0...@bitgo/sdk-coin-stx@1.4.4) (2022-11-04)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [1.4.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@1.4.0...@bitgo/sdk-coin-stx@1.4.2) (2022-10-27)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

## [1.4.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@1.4.0...@bitgo/sdk-coin-stx@1.4.1) (2022-10-25)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

# [1.4.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@1.1.0-rc.6...@bitgo/sdk-coin-stx@1.4.0) (2022-10-18)

### Bug Fixes

- **core:** fix bip32/ecpair, API vs Interface ([bec9c1e](https://github.com/BitGo/BitGoJS/commit/bec9c1e6ff0c23108dc27e171abdd3e4d2cfdfb1))
- **root:** align versions of bitcoinjs-lib ([b7eb929](https://github.com/BitGo/BitGoJS/commit/b7eb92998836a5945627ef1c80d74414b11f4867))

### Features

- update to work with bitcoinjs-lib@6 ([1950934](https://github.com/BitGo/BitGoJS/commit/1950934d9426385ee12b204cc7456327e4480618))

# [1.1.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@1.1.0-rc.6...@bitgo/sdk-coin-stx@1.1.0) (2022-07-19)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

# [1.1.0-rc.6](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@1.1.0-rc.4...@bitgo/sdk-coin-stx@1.1.0-rc.6) (2022-07-19)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

# [1.1.0-rc.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@1.1.0-rc.4...@bitgo/sdk-coin-stx@1.1.0-rc.5) (2022-07-18)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

# [1.1.0-rc.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@1.1.0-rc.3...@bitgo/sdk-coin-stx@1.1.0-rc.4) (2022-07-15)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

# [1.1.0-rc.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@1.1.0-rc.1...@bitgo/sdk-coin-stx@1.1.0-rc.3) (2022-07-15)

### Features

- **account-lib:** get rid of old ethereum lib ([abd2247](https://github.com/BitGo/BitGoJS/commit/abd2247047218d8cbd8ec7067d227721357f5fcc))

# [1.1.0-rc.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@1.1.0-rc.1...@bitgo/sdk-coin-stx@1.1.0-rc.2) (2022-07-14)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

# [1.1.0-rc.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-coin-stx@1.1.0-rc.0...@bitgo/sdk-coin-stx@1.1.0-rc.1) (2022-07-12)

**Note:** Version bump only for package @bitgo/sdk-coin-stx

# 1.1.0-rc.0 (2022-07-11)

### Features

- **sdk-coin-stx:** refactor stx to its own module ([80866b4](https://github.com/BitGo/BitGoJS/commit/80866b4161349efa513f801c0830029e5d5f36a3))
