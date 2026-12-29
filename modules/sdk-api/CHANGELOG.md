# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [4.1.6](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%404.1.5...%40bitgo%2Fsdk-api%404.1.6) (2026-12-25)

**Note:** Version bump only for package @bitgo/sdk-api





## [4.1.5](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%404.1.4...%40bitgo%2Fsdk-api%404.1.5) (2026-12-23)

**Note:** Version bump only for package @bitgo/sdk-api





## [4.1.4](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%404.1.3...%40bitgo%2Fsdk-api%404.1.4) (2026-12-22)

**Note:** Version bump only for package @bitgo/sdk-api





## [4.1.3](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%404.1.2...%40bitgo%2Fsdk-api%404.1.3) (2026-12-18)

**Note:** Version bump only for package @bitgo/sdk-api





## [4.1.2](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%404.1.1...%40bitgo%2Fsdk-api%404.1.2) (2026-12-17)

**Note:** Version bump only for package @bitgo/sdk-api





## [4.1.1](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%404.1.0...%40bitgo%2Fsdk-api%404.1.1) (2026-12-15)

**Note:** Version bump only for package @bitgo/sdk-api





# [4.1.0](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%404.0.3...%40bitgo%2Fsdk-api%404.1.0) (2026-12-15)

### Bug Fixes

* **sdk-api,sdk-core:** harden yield mechanics and user-agent detection ([e36b483](https://github.com/BitGo/BitGoJS/commit/e36b48386cb19fb503d4e5cd8f62b79d090875d1))

### Features

* **sdk-api,sdk-core:** cooperatively yield during password rotation ([43116ea](https://github.com/BitGo/BitGoJS/commit/43116ea957fdb157ca122f5b7dfc9b4126ac1933))


## [4.0.3](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%404.0.2...%40bitgo%2Fsdk-api%404.0.3) (2026-12-10)

**Note:** Version bump only for package @bitgo/sdk-api





## [4.0.2](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%404.0.1...%40bitgo%2Fsdk-api%404.0.2) (2026-12-08)

### Bug Fixes

* **sdk-api:** move test-only proxy agent to dev dependencies (WCN-5237) ([ee7bf32](https://github.com/BitGo/BitGoJS/commit/ee7bf32758187c7facb0387495aff0ddaff1e20a))


## [4.0.1](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%404.0.0...%40bitgo%2Fsdk-api%404.0.1) (2026-12-04)

**Note:** Version bump only for package @bitgo/sdk-api





# [4.0.0](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%403.5.0...%40bitgo%2Fsdk-api%404.0.0) (2026-12-02)

### Bug Fixes

* **sdk-api:** require previous transactions for v1 non-segwit psbt inputs ([de63b52](https://github.com/BitGo/BitGoJS/commit/de63b52800f28eb86ed74b1d38430c4974849ebc))

### BREAKING CHANGES

* **sdk-api:** v1 signTransaction no longer signs PSBTs whose p2sh
  inputs only carry witnessUtxo. PSBTs built by this SDK now include the
  previous transactions; PSBTs built elsewhere must include
  nonWitnessUtxo for p2sh inputs.


# [3.5.0](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%403.4.4...%40bitgo%2Fsdk-api%403.5.0) (2026-11-26)

### Bug Fixes

* **sdk-api:** pipeline and safeguard changePassword rotation ([8d73ef0](https://github.com/BitGo/BitGoJS/commit/8d73ef0d0f0440ef55a4f3bb46d9acd4caab9252))

### Features

* **sdk-api,express:** configurable Argon2id concurrency limit ([8eb4cc9](https://github.com/BitGo/BitGoJS/commit/8eb4cc9d8bd9c19b2ab82d5c780a5c987eb12aa5))


## [3.4.4](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%403.4.3...%40bitgo%2Fsdk-api%403.4.4) (2026-11-24)

**Note:** Version bump only for package @bitgo/sdk-api





## [3.4.3](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%403.4.2...%40bitgo%2Fsdk-api%403.4.3) (2026-11-19)

**Note:** Version bump only for package @bitgo/sdk-api





## [3.4.2](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%403.4.1...%40bitgo%2Fsdk-api%403.4.2) (2026-11-18)

**Note:** Version bump only for package @bitgo/sdk-api





## [3.4.1](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%403.4.0...%40bitgo%2Fsdk-api%403.4.1) (2026-11-17)

**Note:** Version bump only for package @bitgo/sdk-api





# [3.4.0](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%403.3.0...%40bitgo%2Fsdk-api%403.4.0) (2026-11-12)

### Features

* **sdk-api:** wire hmacMethodBinding option into BitGoAPI ([3586b6a](https://github.com/BitGo/BitGoJS/commit/3586b6acc4106c2a04ee90ed90791e076962a946))


# [3.3.0](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%403.2.0...%40bitgo%2Fsdk-api%403.3.0) (2026-11-10)

### Bug Fixes

* **sdk-api:** reject non-ccm mode before v1 SJCL decrypt ([27b4481](https://github.com/BitGo/BitGoJS/commit/27b4481f10f4a8b1b45f0e7bdf70f48d5ec8ec37))
* **sdk-core:** screen the envelope SJCL actually decodes ([154d18a](https://github.com/BitGo/BitGoJS/commit/154d18a0dc46214c26a7cbb3f0f3646460a6f5bb))
* **sdk-core:** share v1 envelope screening with sdk-api ([c58ce64](https://github.com/BitGo/BitGoJS/commit/c58ce6485872f14dcf517eed1393a5784614f8a2))

### Features

* **sdk-api:** add upgradeEncryptionOnSign option ([ab6d04a](https://github.com/BitGo/BitGoJS/commit/ab6d04a62ea16a4fadc0d7d1fe6566fc0cf7a2cd))


# [3.2.0](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%403.1.7...%40bitgo%2Fsdk-api%403.2.0) (2026-11-05)

### Features

* **express:** add default domain-scoped CA trust for BitGo connection ([4354fd9](https://github.com/BitGo/BitGoJS/commit/4354fd95e88a17bbcc6acb9d941d7e3f46eeb2b5))


## [3.1.7](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%403.1.6...%40bitgo%2Fsdk-api%403.1.7) (2026-11-03)

**Note:** Version bump only for package @bitgo/sdk-api





## [3.1.6](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%403.1.5...%40bitgo%2Fsdk-api%403.1.6) (2026-10-29)

**Note:** Version bump only for package @bitgo/sdk-api





## [3.1.5](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%403.1.4...%40bitgo%2Fsdk-api%403.1.5) (2026-10-27)

### Bug Fixes

* **sdk-api:** throw from getECDHKeychain when the user has none (Refs: WCN-3735) ([41375d2](https://github.com/BitGo/BitGoJS/commit/41375d2c2ecbb7349463a22d0f73c4fcc644500d))
* **sdk-core:** validate password for UMKR share acceptance ([12675b8](https://github.com/BitGo/BitGoJS/commit/12675b80e45dc52dada05ad9c9e6489e10d4c430))


## [3.1.4](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%403.1.3...%40bitgo%2Fsdk-api%403.1.4) (2026-10-22)

**Note:** Version bump only for package @bitgo/sdk-api





## [3.1.3](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%403.1.2...%40bitgo%2Fsdk-api%403.1.3) (2026-10-21)

**Note:** Version bump only for package @bitgo/sdk-api





## [3.1.2](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%403.1.1...%40bitgo%2Fsdk-api%403.1.2) (2026-10-20)

**Note:** Version bump only for package @bitgo/sdk-api





## [3.1.1](https://github.com/BitGo/BitGoJS/compare/%40bitgo%2Fsdk-api%403.1.0...%40bitgo%2Fsdk-api%403.1.1) (2026-10-16)

**Note:** Version bump only for package @bitgo/sdk-api





# [3.1.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@3.0.7...@bitgo/sdk-api@3.1.0) (2026-10-13)


### Bug Fixes

* **sdk-api:** cover both keychain sets in the rotation total ([f3bce88](https://github.com/BitGo/BitGoJS/commit/f3bce88c5c709a6f4b235c59c6250f58ccdae951))
* **sdk-api:** emit terminal total for v1-only accounts ([245aa94](https://github.com/BitGo/BitGoJS/commit/245aa94823dae79f68578fe34d2934ec09d6b433))
* **sdk-api:** route browser v1 decrypt straight to SJCL ([1ba0e92](https://github.com/BitGo/BitGoJS/commit/1ba0e92c4360b98df8e67ea593c841fcef98ed84))


### Features

* **sdk-api,sdk-core:** add progress callback for password rotation ([67e0e3a](https://github.com/BitGo/BitGoJS/commit/67e0e3abb9d6a643f00ece197106955fafb54331))
* **sdk-api,sdk-core:** thread truthful keychain total into rotation progress ([f2a647a](https://github.com/BitGo/BitGoJS/commit/f2a647a769496c9d2a6fd2dfca2774bab2e29231))
* **sdk-core:** report an outcome for every listed keychain (option A) ([2c456e9](https://github.com/BitGo/BitGoJS/commit/2c456e9a3a1e23f28bec3dcc50ea6a557e7f2413))





## [3.0.7](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@3.0.6...@bitgo/sdk-api@3.0.7) (2026-10-09)

**Note:** Version bump only for package @bitgo/sdk-api





## [3.0.6](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@3.0.5...@bitgo/sdk-api@3.0.6) (2026-10-07)

**Note:** Version bump only for package @bitgo/sdk-api





## [3.0.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@3.0.4...@bitgo/sdk-api@3.0.5) (2026-10-01)

**Note:** Version bump only for package @bitgo/sdk-api





## [3.0.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@3.0.3...@bitgo/sdk-api@3.0.4) (2026-09-29)


### Bug Fixes

* **sdk-api:** sign HMAC over the real multipart body for .attach() requests ([d53e38c](https://github.com/BitGo/BitGoJS/commit/d53e38cc4cc376373b2dcb0f31e69ba9fde37ef4))





## [3.0.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@3.0.2...@bitgo/sdk-api@3.0.3) (2026-09-24)


### Bug Fixes

* **sdk-api:** always stage a batch when batching flow is enabled ([b16a838](https://github.com/BitGo/BitGoJS/commit/b16a8381412297a6f8b2c56228345923a96d2e5c))





## [3.0.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@3.0.1...@bitgo/sdk-api@3.0.2) (2026-09-22)

**Note:** Version bump only for package @bitgo/sdk-api





## [3.0.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@3.0.0...@bitgo/sdk-api@3.0.1) (2026-09-17)


### Reverts

* Revert "fix(sdk-api): route authenticate() to v2 login" ([2771dbb](https://github.com/BitGo/BitGoJS/commit/2771dbb4b389f96fa285b881ac6107abba3e2d37))





# [3.0.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@2.5.4...@bitgo/sdk-api@3.0.0) (2026-09-15)


### Bug Fixes

* **sdk-api:** route authenticate() to v2 login ([873e1ac](https://github.com/BitGo/BitGoJS/commit/873e1ac777a11e981736ade101d3d9267269edf8))


### Performance Improvements

* **sdk-core:** reuse Argon2 session for account password rotation ([e86be12](https://github.com/BitGo/BitGoJS/commit/e86be12199e5bac1ff73f7ac3e0835977edd3ab3))


### BREAKING CHANGES

* **sdk-api:** authenticateWithAccessToken now returns
Promise<void> instead of void. Callers that relied on synchronous
completion must await it; login now routes through /api/v2/user/login.

TICKET: WCN-2652





## [2.5.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@2.5.3...@bitgo/sdk-api@2.5.4) (2026-09-10)

**Note:** Version bump only for package @bitgo/sdk-api





## [2.5.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@2.5.2...@bitgo/sdk-api@2.5.3) (2026-09-09)

**Note:** Version bump only for package @bitgo/sdk-api





## [2.5.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@2.5.1...@bitgo/sdk-api@2.5.2) (2026-09-04)

**Note:** Version bump only for package @bitgo/sdk-api





## [2.5.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@2.5.0...@bitgo/sdk-api@2.5.1) (2026-09-01)

**Note:** Version bump only for package @bitgo/sdk-api





# [2.5.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@2.4.2...@bitgo/sdk-api@2.5.0) (2026-09-01)


### Features

* **sdk-api:** decrypt HKDF-only v2 envelopes without emitting them ([0cb4a0d](https://github.com/BitGo/BitGoJS/commit/0cb4a0d9d89f38b9761e0ea6c56fe019f2c56597))
* **sdk-api:** extend createEncryptionSession with a v1 shim ([8e6f989](https://github.com/BitGo/BitGoJS/commit/8e6f989ce0d13ca3058f3cceec2b76523c941168))





## [2.4.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@2.4.1...@bitgo/sdk-api@2.4.2) (2026-08-27)


### Bug Fixes

* skip ECDH decrypt for plaintext access tokens ([2d40a3d](https://github.com/BitGo/BitGoJS/commit/2d40a3da65b4a263805994558e27ddeff6834e28))





## [2.4.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@2.4.0...@bitgo/sdk-api@2.4.1) (2026-08-25)


### Bug Fixes

* **sdk-api:** skip doomed native v1 decrypt attempt in browser ([33cf9a6](https://github.com/BitGo/BitGoJS/commit/33cf9a62a24fd10b84905fa86be92a750e21546b))





# [2.4.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@2.3.2...@bitgo/sdk-api@2.4.0) (2026-08-20)


### Features

* **sdk-api:** drop-in native replacement for sjcl v1 decrypt ([49c9cbb](https://github.com/BitGo/BitGoJS/commit/49c9cbbdea8ab2a0cab736c6291139bd0e408a7a))





## [2.3.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@2.3.1...@bitgo/sdk-api@2.3.2) (2026-08-18)

**Note:** Version bump only for package @bitgo/sdk-api





## [2.3.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@2.3.0...@bitgo/sdk-api@2.3.1) (2026-08-14)

**Note:** Version bump only for package @bitgo/sdk-api





# [2.3.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@2.2.4...@bitgo/sdk-api@2.3.0) (2026-08-11)


### Bug Fixes

* force V1 auth when ecdhXprv is absent for addAccessToken ([423eda2](https://github.com/BitGo/BitGoJS/commit/423eda2c044108792a006c9be8e3478271f2e2ca))


### Features

* **sdk-api:** allow changePassword to pass through encryptionVersion ([f8b1005](https://github.com/BitGo/BitGoJS/commit/f8b1005a4f9650da70432d842889bb5c252bf919))





## [2.2.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@2.2.3...@bitgo/sdk-api@2.2.4) (2026-08-07)

**Note:** Version bump only for package @bitgo/sdk-api





## [2.2.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@2.2.2...@bitgo/sdk-api@2.2.3) (2026-08-04)

**Note:** Version bump only for package @bitgo/sdk-api





## [2.2.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@2.2.1...@bitgo/sdk-api@2.2.2) (2026-07-30)

**Note:** Version bump only for package @bitgo/sdk-api





## [2.2.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@2.2.0...@bitgo/sdk-api@2.2.1) (2026-07-28)


### Bug Fixes

* reject safe root creation on legacy MPCv1 ceremonies ([3c1d25d](https://github.com/BitGo/BitGoJS/commit/3c1d25d5207957c9082760209e7ff93b523401c4))





# [2.2.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@2.1.2...@bitgo/sdk-api@2.2.0) (2026-07-22)


### Features

* **sdk-core:** type BitGoBase.wallets() as BitGoApiV1Wallets ([0dcccf8](https://github.com/BitGo/BitGoJS/commit/0dcccf82d856297c2f35555b4e913ec6eaebae5b))





## [2.1.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@2.1.1...@bitgo/sdk-api@2.1.2) (2026-07-16)

**Note:** Version bump only for package @bitgo/sdk-api





## [2.1.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@2.1.0...@bitgo/sdk-api@2.1.1) (2026-07-14)

**Note:** Version bump only for package @bitgo/sdk-api





# [2.1.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@2.0.0...@bitgo/sdk-api@2.1.0) (2026-07-09)


### Features

* encryption tests for enterprise-bound ciphertext ([a36b806](https://github.com/BitGo/BitGoJS/commit/a36b806e78a506f4e578fa6ddb797b2c6be82cc0))





# [2.0.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.86.5...@bitgo/sdk-api@2.0.0) (2026-07-07)


### Features

* make encrypt/decrypt async ([7e845c3](https://github.com/BitGo/BitGoJS/commit/7e845c3041a08f8e7ade472eb43a5b997507d9ec))


### BREAKING CHANGES

* synchronous encrypt/decrypt callsites have been removed

Ticket: WCN-174





## [1.86.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.86.4...@bitgo/sdk-api@1.86.5) (2026-07-02)

**Note:** Version bump only for package @bitgo/sdk-api





## [1.86.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.86.3...@bitgo/sdk-api@1.86.4) (2026-06-30)

**Note:** Version bump only for package @bitgo/sdk-api





## [1.86.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.86.2...@bitgo/sdk-api@1.86.3) (2026-06-25)

**Note:** Version bump only for package @bitgo/sdk-api





## [1.86.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.86.1...@bitgo/sdk-api@1.86.2) (2026-06-23)

**Note:** Version bump only for package @bitgo/sdk-api





## [1.86.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.86.0...@bitgo/sdk-api@1.86.1) (2026-06-18)

**Note:** Version bump only for package @bitgo/sdk-api





# [1.86.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.85.0...@bitgo/sdk-api@1.86.0) (2026-06-16)


### Features

* **sdk-api:** pass recipient addresses to v1 billing fee endpoint ([ff0cbb7](https://github.com/BitGo/BitGoJS/commit/ff0cbb70dbeea56c357d4b44800c12a309888d91))
* skip forceV1Auth when HMAC present for SSO ([c578250](https://github.com/BitGo/BitGoJS/commit/c578250a1aa6df1ae44c641cb527dde1abbeb10e))





# [1.85.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.84.0...@bitgo/sdk-api@1.85.0) (2026-06-09)


### Features

* **sdk-api:** add enterprise to AddAccessTokenOptions ([a95bf93](https://github.com/BitGo/BitGoJS/commit/a95bf9309e1f5e0a0c6ec54c5d704c6c52a27ee2))
* thread encryptionVersion in SDK ([cb174f4](https://github.com/BitGo/BitGoJS/commit/cb174f47c34f113880650516a12d7b8c69d89e77))





# [1.84.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.83.0...@bitgo/sdk-api@1.84.0) (2026-06-04)


### Features

* default encryptAsync to v2 ([32b5688](https://github.com/BitGo/BitGoJS/commit/32b5688996f20ce8aedbfdf1d2ddf3d006212f07))
* migrate remaining sync decrypt/encrypt calls ([a52f1ae](https://github.com/BitGo/BitGoJS/commit/a52f1ae2a177c1fc02c82ff254cd08ed90760f16))





# [1.83.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.82.0...@bitgo/sdk-api@1.83.0) (2026-06-03)


### Features

* add encryptAsync to encrypt.ts ([7e6555a](https://github.com/BitGo/BitGoJS/commit/7e6555abddc947715ef57358ebef72b3d30d69cc))





# [1.82.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.81.1...@bitgo/sdk-api@1.82.0) (2026-06-02)


### Features

* add async counterparts for public encrypt/decrypt methods ([b4dde16](https://github.com/BitGo/BitGoJS/commit/b4dde16765309f64d97d86b0c30e6c099653355b))
* use decryptAsync/encryptAsync for remaining WRW flows ([195ecdf](https://github.com/BitGo/BitGoJS/commit/195ecdf2ac6fde20bfb18e49ba49f41c391dfba9))





## [1.81.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.81.0...@bitgo/sdk-api@1.81.1) (2026-05-28)

**Note:** Version bump only for package @bitgo/sdk-api





# [1.81.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.80.1...@bitgo/sdk-api@1.81.0) (2026-05-26)


### Features

* add v2 encrypt/decrypt support to WRW flows ([b45de2b](https://github.com/BitGo/BitGoJS/commit/b45de2b7a4def27b2c68fa1a99fcbfe5347dad28))





## [1.80.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.80.0...@bitgo/sdk-api@1.80.1) (2026-05-22)


### Bug Fixes

* bump vulnerable transitive dependencies ([d69ae10](https://github.com/BitGo/BitGoJS/commit/d69ae10f6dc32def06cb192b4df186021c998d91))





# [1.80.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.79.2...@bitgo/sdk-api@1.80.0) (2026-05-14)


### Features

* **sdk-api, sdk-core:** thread AAD through v2 encryption for DKLS context binding ([f9b7a24](https://github.com/BitGo/BitGoJS/commit/f9b7a24f34d04aa33f2451115b90fc94d9da53f2))
* **sdk-api:** add encryptAsync and createEncryptionSession on BitGoBase/BitGoAPI ([8879071](https://github.com/BitGo/BitGoJS/commit/887907110bbe4f5eb06a2f728a7ae4b1abb1f787))





## [1.79.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.79.1...@bitgo/sdk-api@1.79.2) (2026-05-05)

**Note:** Version bump only for package @bitgo/sdk-api





## [1.79.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.79.0...@bitgo/sdk-api@1.79.1) (2026-04-29)

**Note:** Version bump only for package @bitgo/sdk-api





# [1.79.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.78.0...@bitgo/sdk-api@1.79.0) (2026-04-28)


### Bug Fixes

* **sdk-api:** add explicit AES-GCM tagLength and clear salt on session destroy ([ac63494](https://github.com/BitGo/BitGoJS/commit/ac63494c0d94e93145c0b904ccc66c4b5c6ba957))
* **sdk-api:** address PR review nits for v2 encrypt ([49267e8](https://github.com/BitGo/BitGoJS/commit/49267e83b3560f82d4561e0d8aa6e14c2995a658))


### Features

* **sdk-api:** add HKDF session caching layer for multi-call operations ([933e2f8](https://github.com/BitGo/BitGoJS/commit/933e2f8b204c3b24b627c736871669860934144d))





# [1.78.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.77.0...@bitgo/sdk-api@1.78.0) (2026-04-22)


### Features

* **sdk-api:** add decryptAsync with v1/v2 auto-detection ([eb01c19](https://github.com/BitGo/BitGoJS/commit/eb01c198373ff2bb112de91be5a9d75cb0409156))
* **sdk-api:** add v2 encrypt/decrypt using Argon2id + AES-256-GCM ([0c0c1f2](https://github.com/BitGo/BitGoJS/commit/0c0c1f25fe1f9159cc52d00d3580769086cc89db))
* **sdk-api:** replace manual v2 envelope validation with io-ts codec ([f4ae573](https://github.com/BitGo/BitGoJS/commit/f4ae5730e6ea0479ecd2996c7529356449889ba3))





# [1.77.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.76.3...@bitgo/sdk-api@1.77.0) (2026-04-14)


### Features

* **sdk-core:** removing mention of mitm attack from hmac error ([8940333](https://github.com/BitGo/BitGoJS/commit/894033382560e22cd79bb9765b4ede3fc4dcb95f))





## [1.76.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.76.2...@bitgo/sdk-api@1.76.3) (2026-04-10)

**Note:** Version bump only for package @bitgo/sdk-api





## [1.76.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.76.1...@bitgo/sdk-api@1.76.2) (2026-04-08)


### Bug Fixes

* **sdk-api:** replace naive keychain batching with FFD bin packing ([7b5eaf0](https://github.com/BitGo/BitGoJS/commit/7b5eaf0c11f7a226cd897a12af210ead5cad9de5))





## [1.76.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.76.0...@bitgo/sdk-api@1.76.1) (2026-03-29)

**Note:** Version bump only for package @bitgo/sdk-api





# [1.76.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.75.5...@bitgo/sdk-api@1.76.0) (2026-03-27)


### Bug Fixes

* debug logger shows correct auth version ([fd4a300](https://github.com/BitGo/BitGoJS/commit/fd4a300c0dc334f95203823099610d198bafaab5))
* sdk hmac strategy init & clear ([d7698ad](https://github.com/BitGo/BitGoJS/commit/d7698adbf5e40dc36f49239eab913f38f083effa))
* web crypto strategy uses same hmac subject calc ([76129fd](https://github.com/BitGo/BitGoJS/commit/76129fd6badc085960e25f04ef94bcdf66f1a224))


### Features

* hmac authentication strategy and response verification ([26308ce](https://github.com/BitGo/BitGoJS/commit/26308ced6a9feb020fc3f23cff11449e16ebcfe4))





## [1.75.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.75.4...@bitgo/sdk-api@1.75.5) (2026-03-18)

**Note:** Version bump only for package @bitgo/sdk-api





## [1.75.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.75.3...@bitgo/sdk-api@1.75.4) (2026-03-10)

**Note:** Version bump only for package @bitgo/sdk-api





## [1.75.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.75.2...@bitgo/sdk-api@1.75.3) (2026-03-05)

**Note:** Version bump only for package @bitgo/sdk-api





## [1.75.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.75.1...@bitgo/sdk-api@1.75.2) (2026-03-03)

**Note:** Version bump only for package @bitgo/sdk-api





## [1.75.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.75.0...@bitgo/sdk-api@1.75.1) (2026-02-27)

**Note:** Version bump only for package @bitgo/sdk-api





# [1.75.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.74.1...@bitgo/sdk-api@1.75.0) (2026-02-24)


### Bug Fixes

* pass payloadsize to checkBatchFlow endpoint ([327a7b2](https://github.com/BitGo/BitGoJS/commit/327a7b22594cc74406f130abe908290dcc6cb485))


### Features

* integrate user change password batching flow ([effaa5f](https://github.com/BitGo/BitGoJS/commit/effaa5fa8da2eb88d86c16dddd433b9baed8645c))





## [1.74.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.74.0...@bitgo/sdk-api@1.74.1) (2026-02-13)

**Note:** Version bump only for package @bitgo/sdk-api





# [1.74.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.73.4...@bitgo/sdk-api@1.74.0) (2026-02-12)


### Features

* capture raw body bytes for v4 hmac calculation ([2019b7a](https://github.com/BitGo/BitGoJS/commit/2019b7acabe77a355ff0e8c5590c4d2ed4612b8c))





## [1.73.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.73.3...@bitgo/sdk-api@1.73.4) (2026-01-30)

**Note:** Version bump only for package @bitgo/sdk-api





## [1.73.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.73.2...@bitgo/sdk-api@1.73.3) (2026-01-22)

**Note:** Version bump only for package @bitgo/sdk-api





## [1.73.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.73.1...@bitgo/sdk-api@1.73.2) (2026-01-19)

**Note:** Version bump only for package @bitgo/sdk-api





## [1.73.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.73.0...@bitgo/sdk-api@1.73.1) (2026-01-14)

**Note:** Version bump only for package @bitgo/sdk-api





# [1.73.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.72.2...@bitgo/sdk-api@1.73.0) (2026-01-07)


### Bug Fixes

* browser check for user agent ([d4bd0aa](https://github.com/BitGo/BitGoJS/commit/d4bd0aaf6ff390b2a3c800cc06a8ebdb007fe467))


### Features

* add PSBT support for v1 transaction building ([1617968](https://github.com/BitGo/BitGoJS/commit/1617968cbbb8644d466266f0944e293198d3bbaa))
* add PSBT support with 10% rollout for v1 transactions ([ad01a92](https://github.com/BitGo/BitGoJS/commit/ad01a9227ceba834c425dd3c1e5b2e738fc780aa))
* implement PSBT fallback in wallet transactions ([1c1bde1](https://github.com/BitGo/BitGoJS/commit/1c1bde13782b67ad64c9edc3a3a15989829d292d))





## [1.72.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.72.1...@bitgo/sdk-api@1.72.2) (2025-12-23)

**Note:** Version bump only for package @bitgo/sdk-api





## [1.72.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.72.0...@bitgo/sdk-api@1.72.1) (2025-12-17)

**Note:** Version bump only for package @bitgo/sdk-api





# [1.72.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.71.9...@bitgo/sdk-api@1.72.0) (2025-12-11)


### Features

* add requestIdPrefix option to BitGoAPI ([b5ca774](https://github.com/BitGo/BitGoJS/commit/b5ca7747260f116e72bb5e776ebc46be30c50ff0))





## [1.71.9](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.71.8...@bitgo/sdk-api@1.71.9) (2025-12-05)

**Note:** Version bump only for package @bitgo/sdk-api





## [1.71.8](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.71.7...@bitgo/sdk-api@1.71.8) (2025-12-04)

**Note:** Version bump only for package @bitgo/sdk-api





## [1.71.7](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.71.6...@bitgo/sdk-api@1.71.7) (2025-11-26)

**Note:** Version bump only for package @bitgo/sdk-api





## [1.71.6](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.71.5...@bitgo/sdk-api@1.71.6) (2025-11-19)

**Note:** Version bump only for package @bitgo/sdk-api





## [1.71.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.71.4...@bitgo/sdk-api@1.71.5) (2025-11-13)

**Note:** Version bump only for package @bitgo/sdk-api





## [1.71.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.71.3...@bitgo/sdk-api@1.71.4) (2025-11-12)

**Note:** Version bump only for package @bitgo/sdk-api





## [1.71.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.71.2...@bitgo/sdk-api@1.71.3) (2025-11-06)

**Note:** Version bump only for package @bitgo/sdk-api





## [1.71.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.71.1...@bitgo/sdk-api@1.71.2) (2025-10-31)

**Note:** Version bump only for package @bitgo/sdk-api





## [1.71.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.71.0...@bitgo/sdk-api@1.71.1) (2025-10-29)

**Note:** Version bump only for package @bitgo/sdk-api





# [1.71.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.70.4...@bitgo/sdk-api@1.71.0) (2025-10-24)


### Features

* **sdk-hmac:** add Buffer support for HMAC generation ([ecabc9c](https://github.com/BitGo/BitGoJS/commit/ecabc9c8f6c7cff6bf6c82fd9158534befb699f1))





## [1.70.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.70.3...@bitgo/sdk-api@1.70.4) (2025-10-21)

**Note:** Version bump only for package @bitgo/sdk-api





## [1.70.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.70.2...@bitgo/sdk-api@1.70.3) (2025-10-16)

**Note:** Version bump only for package @bitgo/sdk-api





## [1.70.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.70.1...@bitgo/sdk-api@1.70.2) (2025-10-13)

**Note:** Version bump only for package @bitgo/sdk-api





## [1.70.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.70.0...@bitgo/sdk-api@1.70.1) (2025-10-09)


### Bug Fixes

* run check-fmt on code files only ([9745196](https://github.com/BitGo/BitGoJS/commit/9745196b02b9678c740d290a4638ceb153a8fd75))





# [1.70.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.69.2...@bitgo/sdk-api@1.70.0) (2025-10-08)


### Bug Fixes

* add explicit 'files' in package json ([3b00373](https://github.com/BitGo/BitGoJS/commit/3b0037396f6ac16bb9380bd85bf37f2b133068f4))


### Features

* **sdk-api:** adding support for passing constants in BitGoAPI options to the sdk ([7b85881](https://github.com/BitGo/BitGoJS/commit/7b8588161a6886668ac1e2669a5e311cd1c0a9c8))





## [1.69.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.69.1...@bitgo/sdk-api@1.69.2) (2025-10-02)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.69.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.69.0...@bitgo/sdk-api@1.69.1) (2025-09-29)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.69.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.68.3...@bitgo/sdk-api@1.69.0) (2025-09-25)

### Features

- configure learn to skip git operations ([ee3a622](https://github.com/BitGo/BitGoJS/commit/ee3a6220496476aa7f4545b5f4a9a3bf97d9bdb9))

## [1.68.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.68.2...@bitgo/sdk-api@1.68.3) (2025-09-03)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.68.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.68.1...@bitgo/sdk-api@1.68.2) (2025-08-30)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.68.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.68.0...@bitgo/sdk-api@1.68.1) (2025-08-29)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.68.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.67.0...@bitgo/sdk-api@1.68.0) (2025-08-27)

### Features

- **sdk-api:** new max limit prop on access token spending limit interf ([a679630](https://github.com/BitGo/BitGoJS/commit/a679630ee86495e4c9e99f469e6ef57eab91acf4))

# [1.67.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.66.3...@bitgo/sdk-api@1.67.0) (2025-08-22)

### Features

- **root:** migrate ts-node -> tsx ([ea180b4](https://github.com/BitGo/BitGoJS/commit/ea180b43001d8e956196bc07b32798e3a7031eeb))

## [1.66.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.66.2...@bitgo/sdk-api@1.66.3) (2025-08-22)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.66.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.66.1...@bitgo/sdk-api@1.66.2) (2025-08-19)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.66.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.66.0...@bitgo/sdk-api@1.66.1) (2025-08-14)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.66.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.65.4...@bitgo/sdk-api@1.66.0) (2025-08-07)

### Features

- **root:** use additonal headers on constants fetch ([bb229c9](https://github.com/BitGo/BitGoJS/commit/bb229c9f73ecf0a32d9c044d900552a82e6a9e1a))

## [1.65.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.65.3...@bitgo/sdk-api@1.65.4) (2025-07-31)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.65.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.65.2...@bitgo/sdk-api@1.65.3) (2025-07-30)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.65.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.65.0...@bitgo/sdk-api@1.65.2) (2025-07-25)

### Bug Fixes

- **sdk-api:** update BitGoAPIOptions to make evm url param optional ([eb7b1f8](https://github.com/BitGo/BitGoJS/commit/eb7b1f8998859ec56edb1e515ea4d71fb564497c))

## [1.65.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.65.0...@bitgo/sdk-api@1.65.1) (2025-07-23)

### Bug Fixes

- **sdk-api:** update BitGoAPIOptions to make evm url param optional ([eb7b1f8](https://github.com/BitGo/BitGoJS/commit/eb7b1f8998859ec56edb1e515ea4d71fb564497c))

# [1.65.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.64.4...@bitgo/sdk-api@1.65.0) (2025-07-15)

### Features

- **sdk-api:** add EVM configuration support to BitGoAPI constructor ([25e88f7](https://github.com/BitGo/BitGoJS/commit/25e88f72bd2a657aeb84055cc7081ecb7fb8ae06))

## [1.64.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.64.3...@bitgo/sdk-api@1.64.4) (2025-07-10)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.64.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.64.2...@bitgo/sdk-api@1.64.3) (2025-07-03)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.64.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.64.1...@bitgo/sdk-api@1.64.2) (2025-06-25)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.64.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.64.0...@bitgo/sdk-api@1.64.1) (2025-06-24)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.64.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.63.5...@bitgo/sdk-api@1.64.0) (2025-06-18)

### Features

- **sdk-api:** add method to create request for public AMS endpoints ([617b0fd](https://github.com/BitGo/BitGoJS/commit/617b0fd163ddc41b3dd1b3eb6031bfb5e6cf065e))

## [1.63.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.63.4...@bitgo/sdk-api@1.63.5) (2025-06-10)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.63.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.63.3...@bitgo/sdk-api@1.63.4) (2025-06-05)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.63.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.63.2...@bitgo/sdk-api@1.63.3) (2025-06-02)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.63.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.63.1...@bitgo/sdk-api@1.63.2) (2025-05-28)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.63.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.63.0...@bitgo/sdk-api@1.63.1) (2025-05-22)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.63.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.62.3...@bitgo/sdk-api@1.63.0) (2025-05-20)

### Bug Fixes

- update description details of fingerprintHash and initialHash ([15782b1](https://github.com/BitGo/BitGoJS/commit/15782b18675ce7abc4a50ae64399138d0053d186))

### Features

- add initialHash and fingerprintHash as auth options ([015350b](https://github.com/BitGo/BitGoJS/commit/015350b74610eeaa90ecfa116de610f5d27ba4d7))

## [1.62.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.62.2...@bitgo/sdk-api@1.62.3) (2025-05-07)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.62.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.62.1...@bitgo/sdk-api@1.62.2) (2025-04-29)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.62.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.62.0...@bitgo/sdk-api@1.62.1) (2025-04-25)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.62.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.61.5...@bitgo/sdk-api@1.62.0) (2025-04-15)

### Features

- **sdk-api:** add decryptKeys method for bulk wallet key decryption ([5a6e36f](https://github.com/BitGo/BitGoJS/commit/5a6e36f4adde42b414cd1e739b6f83103e07afbf))

## [1.61.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.61.4...@bitgo/sdk-api@1.61.5) (2025-04-04)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.61.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.61.3...@bitgo/sdk-api@1.61.4) (2025-04-02)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.61.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.61.2...@bitgo/sdk-api@1.61.3) (2025-03-28)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.61.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.61.1...@bitgo/sdk-api@1.61.2) (2025-03-20)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.61.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.61.0...@bitgo/sdk-api@1.61.1) (2025-03-18)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.61.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.60.0...@bitgo/sdk-api@1.61.0) (2025-03-06)

### Features

- **sdk-api:** update sdk to support non-json response ([567b4ae](https://github.com/BitGo/BitGoJS/commit/567b4ae9553c22eaa35aca6459a54270fa85c6a6))

# [1.60.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.58.8...@bitgo/sdk-api@1.60.0) (2025-03-04)

### Features

- **sdk-api:** add support of v3 in sdk-api ([611fe56](https://github.com/BitGo/BitGoJS/commit/611fe564b6261bac56b0dd48b41d5a218e152dc4))

# [1.59.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.58.8...@bitgo/sdk-api@1.59.0) (2025-02-26)

### Features

- **sdk-api:** add support of v3 in sdk-api ([611fe56](https://github.com/BitGo/BitGoJS/commit/611fe564b6261bac56b0dd48b41d5a218e152dc4))

## [1.58.9](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.58.8...@bitgo/sdk-api@1.58.9) (2025-02-20)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.58.8](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.58.7...@bitgo/sdk-api@1.58.8) (2025-02-19)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.58.7](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.58.6...@bitgo/sdk-api@1.58.7) (2025-02-11)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.58.6](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.58.5...@bitgo/sdk-api@1.58.6) (2025-02-05)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.58.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.58.4...@bitgo/sdk-api@1.58.5) (2025-01-28)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.58.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.58.3...@bitgo/sdk-api@1.58.4) (2025-01-23)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.58.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.58.2...@bitgo/sdk-api@1.58.3) (2025-01-23)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.58.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.58.1...@bitgo/sdk-api@1.58.2) (2025-01-20)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.58.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.58.0...@bitgo/sdk-api@1.58.1) (2025-01-15)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.58.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.57.6...@bitgo/sdk-api@1.58.0) (2025-01-09)

### Features

- adding support for non-bitgo recovery for coredao and oas ([37f5e49](https://github.com/BitGo/BitGoJS/commit/37f5e4996c115543d068750d633ea5c5ae723725))
- move hmac fns to own package ([7466b99](https://github.com/BitGo/BitGoJS/commit/7466b99cf2b48e3a746ae082127d7e4f0f95bfef))

## [1.57.6](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.57.5...@bitgo/sdk-api@1.57.6) (2025-01-03)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.57.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.57.4...@bitgo/sdk-api@1.57.5) (2024-12-24)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.57.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.57.3...@bitgo/sdk-api@1.57.4) (2024-12-19)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.57.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.57.1...@bitgo/sdk-api@1.57.3) (2024-12-17)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.57.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.57.1...@bitgo/sdk-api@1.57.2) (2024-12-17)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.57.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.57.0...@bitgo/sdk-api@1.57.1) (2024-12-12)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.57.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.56.8...@bitgo/sdk-api@1.57.0) (2024-12-11)

### Features

- **sdk-api:** implement custom proxy agent support in BitGoAPI ([cab3958](https://github.com/BitGo/BitGoJS/commit/cab3958288a685f261f67f70a82c520d74a64ec9))

## [1.56.8](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.56.7...@bitgo/sdk-api@1.56.8) (2024-12-03)

### Bug Fixes

- handle signPsbtRequest with Bluebird ([12df43d](https://github.com/BitGo/BitGoJS/commit/12df43db7c43f8dd99c451a83408d8226633f5de))
- **sdk-api:** type errors in old code ([f09599f](https://github.com/BitGo/BitGoJS/commit/f09599fab7052b1dc0689a28b0726857f1917965))

## [1.56.7](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.56.6...@bitgo/sdk-api@1.56.7) (2024-11-26)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.56.6](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.56.5...@bitgo/sdk-api@1.56.6) (2024-11-21)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.56.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.56.3...@bitgo/sdk-api@1.56.5) (2024-11-19)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.56.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.56.3...@bitgo/sdk-api@1.56.4) (2024-11-14)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.56.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.56.2...@bitgo/sdk-api@1.56.3) (2024-11-08)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.56.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.56.1...@bitgo/sdk-api@1.56.2) (2024-11-07)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.56.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.56.0...@bitgo/sdk-api@1.56.1) (2024-11-01)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.56.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.55.2...@bitgo/sdk-api@1.56.0) (2024-10-22)

### Features

- **sdk-api:** gpg encryption for passkey auth ([1eda08f](https://github.com/BitGo/BitGoJS/commit/1eda08f88cd2303c492882ce47fa7865604e7eb9))
- **sdk-api:** gpg passkey authentication ([2b96e37](https://github.com/BitGo/BitGoJS/commit/2b96e37638bbe336bd91c6a8c7aa6d1eb749dd52))

## [1.55.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.55.1...@bitgo/sdk-api@1.55.2) (2024-10-15)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.55.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.55.0...@bitgo/sdk-api@1.55.1) (2024-10-08)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.55.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.54.3...@bitgo/sdk-api@1.55.0) (2024-10-04)

### Bug Fixes

- move spec to unit-test scripto ([3a7f032](https://github.com/BitGo/BitGoJS/commit/3a7f0326d105a956597f66d2742c7c8a670ce9a7))
- **sdk-api:** use createPsbtDecode instead of createPsbtFromBuffer ([06d0b30](https://github.com/BitGo/BitGoJS/commit/06d0b30e6987678c8147f98781f17cdc4e9cb37b))

### Features

- add psbt signing for v1 wallets ([2c01a77](https://github.com/BitGo/BitGoJS/commit/2c01a77b42904bad9ab63cc31af4c9fdeea58f5e))
- **sdk-api:** assume unencrypted access token ([6b8dec1](https://github.com/BitGo/BitGoJS/commit/6b8dec1975ce99d6b144829f5a3d77a293e51d57))
- **sdk-api:** authenticateWithPasskey ([0dce834](https://github.com/BitGo/BitGoJS/commit/0dce834c5415d469e2332723998ac02f9ce1f98c))
- **sdk-api:** authenticateWithPasskey method ([4320e2b](https://github.com/BitGo/BitGoJS/commit/4320e2b57d52cd903e9d7e9721f5bbfe46eddb4f))

## [1.54.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.54.2...@bitgo/sdk-api@1.54.3) (2024-09-24)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.54.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.54.1...@bitgo/sdk-api@1.54.2) (2024-09-19)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.54.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.54.0...@bitgo/sdk-api@1.54.1) (2024-09-16)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.54.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.53.3...@bitgo/sdk-api@1.54.0) (2024-09-10)

### Features

- bump typescript to 4.9 ([6675058](https://github.com/BitGo/BitGoJS/commit/667505862b79d24e3f625e7306d949acf07691bf))

## [1.53.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.53.2...@bitgo/sdk-api@1.53.3) (2024-09-03)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.53.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.53.1...@bitgo/sdk-api@1.53.2) (2024-08-29)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.53.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.53.0...@bitgo/sdk-api@1.53.1) (2024-08-27)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.53.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.51.3...@bitgo/sdk-api@1.53.0) (2024-08-20)

### Features

- add debug logs to transactionBuilder ([f8764dd](https://github.com/BitGo/BitGoJS/commit/f8764dddd44785a38d97788bcde0b5e0deeaae70))

# [1.52.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.51.3...@bitgo/sdk-api@1.52.0) (2024-08-13)

### Features

- add debug logs to transactionBuilder ([f8764dd](https://github.com/BitGo/BitGoJS/commit/f8764dddd44785a38d97788bcde0b5e0deeaae70))

## [1.51.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.51.2...@bitgo/sdk-api@1.51.3) (2024-08-07)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.51.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.51.1...@bitgo/sdk-api@1.51.2) (2024-07-30)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.51.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.51.0...@bitgo/sdk-api@1.51.1) (2024-07-24)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.51.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.50.1...@bitgo/sdk-api@1.51.0) (2024-07-16)

### Features

- **root:** add Adata validation for DSG session validation ([2f01009](https://github.com/BitGo/BitGoJS/commit/2f0100912f7258625228ee058092900be8693d55))
- **sdk-api:** add adata param to encryption methods ([61e7be9](https://github.com/BitGo/BitGoJS/commit/61e7be99cbb99a03a4f6e50af82f6d95acd45785))

## [1.50.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.50.0...@bitgo/sdk-api@1.50.1) (2024-07-04)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.50.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.49.4...@bitgo/sdk-api@1.50.0) (2024-07-02)

### Features

- add `sweep` function for v1 wallets ([a78e2cf](https://github.com/BitGo/BitGoJS/commit/a78e2cfaec23d3a1d129b757e0bcba76ce12addf))
- **sdk-api:** add bscscan config ([2df7f75](https://github.com/BitGo/BitGoJS/commit/2df7f75caf9ff29be9a96150933b942701091e9a))

## [1.49.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.49.3...@bitgo/sdk-api@1.49.4) (2024-06-27)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.49.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.49.2...@bitgo/sdk-api@1.49.3) (2024-06-26)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.49.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.49.0...@bitgo/sdk-api@1.49.2) (2024-06-21)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.49.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.49.0...@bitgo/sdk-api@1.49.1) (2024-06-20)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.49.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.48.1...@bitgo/sdk-api@1.49.0) (2024-06-14)

### Features

- add `recover` function for v1 btc wallets ([16e3b25](https://github.com/BitGo/BitGoJS/commit/16e3b2550baab6d15795ee8314935ee3f13c5af1))

## [1.48.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.48.0...@bitgo/sdk-api@1.48.1) (2024-06-11)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.48.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.47.5...@bitgo/sdk-api@1.48.0) (2024-06-05)

### Features

- add forReset2fa flag in authenticate options ([1f65868](https://github.com/BitGo/BitGoJS/commit/1f658684ecabef457efd51f07e321a5048eaf6e2))

## [1.47.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.47.4...@bitgo/sdk-api@1.47.5) (2024-05-31)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.47.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.47.3...@bitgo/sdk-api@1.47.4) (2024-05-28)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.47.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.47.2...@bitgo/sdk-api@1.47.3) (2024-05-22)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.47.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.47.1...@bitgo/sdk-api@1.47.2) (2024-05-17)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.47.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.47.0...@bitgo/sdk-api@1.47.1) (2024-05-13)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.47.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.46.0...@bitgo/sdk-api@1.47.0) (2024-05-08)

### Features

- move verifyAddress func to own file ([07797bc](https://github.com/BitGo/BitGoJS/commit/07797bc9bc1265a878a066c41e971bd50b3abb0d))
- support creating v1 transaction to bech32 recipient ([2039ee5](https://github.com/BitGo/BitGoJS/commit/2039ee5e5677e48582e5e1b53281888a965b2f0d))

# [1.46.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.45.4...@bitgo/sdk-api@1.46.0) (2024-05-01)

### Features

- support bech32 recipient for v1 wallets ([b60c306](https://github.com/BitGo/BitGoJS/commit/b60c3068208d1c5422cc1388723343b0ddc82104))

## [1.45.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.45.3...@bitgo/sdk-api@1.45.4) (2024-04-25)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.45.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.45.2...@bitgo/sdk-api@1.45.3) (2024-04-24)

### Bug Fixes

- superagent upgrade to 9.0 ([6e9aa43](https://github.com/BitGo/BitGoJS/commit/6e9aa43a6d2999298abd450ceb168d664b8b926d))

## [1.45.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.45.1...@bitgo/sdk-api@1.45.2) (2024-04-22)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.45.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.45.0...@bitgo/sdk-api@1.45.1) (2024-04-17)

### Reverts

- Revert "feat: protect pass by value when sending data out" ([ef1497f](https://github.com/BitGo/BitGoJS/commit/ef1497ffdc9c158300c32a596828081d32eb6f3a))

# [1.45.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.44.2...@bitgo/sdk-api@1.45.0) (2024-04-12)

### Features

- **bitgo:** add PATCH and OPTIONS to redirectRequest ([4c8ba7a](https://github.com/BitGo/BitGoJS/commit/4c8ba7abb5718261774352e1a191f0ab5dc5e616))

## [1.44.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.44.1...@bitgo/sdk-api@1.44.2) (2024-04-10)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.44.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.44.0...@bitgo/sdk-api@1.44.1) (2024-04-09)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.44.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.43.6...@bitgo/sdk-api@1.44.0) (2024-04-08)

### Features

- protect pass by value when sending data out ([8755bdd](https://github.com/BitGo/BitGoJS/commit/8755bdd5f4174de21f0b7e4c1e7bb74fb9b8e40f))

## [1.43.6](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.43.5...@bitgo/sdk-api@1.43.6) (2024-04-05)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.43.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.43.4...@bitgo/sdk-api@1.43.5) (2024-03-28)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.43.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.43.3...@bitgo/sdk-api@1.43.4) (2024-03-19)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.43.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.43.2...@bitgo/sdk-api@1.43.3) (2024-03-11)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.43.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.43.1...@bitgo/sdk-api@1.43.2) (2024-02-28)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.43.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.43.0...@bitgo/sdk-api@1.43.1) (2024-02-22)

### Bug Fixes

- **sdk-api:** fix proxy after proxy-agent version bump ([4580762](https://github.com/BitGo/BitGoJS/commit/4580762212b6688a33239fb241de3c6e53a7dc58))

# [1.43.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.43.0) (2024-02-19)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **root:** bump proxy agent ([c15dd27](https://github.com/BitGo/BitGoJS/commit/c15dd2778f56620aab8ab85d20c929fce64c6f66))
- **sdk-api:** drop `superagent-proxy` dependency ([06a86fd](https://github.com/BitGo/BitGoJS/commit/06a86fd3def3865ac05713bd879e2d2df32c599d))
- **sdk-api:** fix proxy-agent usage ([1f194e2](https://github.com/BitGo/BitGoJS/commit/1f194e2cf4b2b8a1e33b7401676a33b09cf46ec9))
- **sdk-api:** remove sdk-api web bundle ([25da067](https://github.com/BitGo/BitGoJS/commit/25da06792476f5f9b23c33a0e31a361b1ae3b636))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))
- **statics:** make corrections for arbeth and opeth ([5dfc405](https://github.com/BitGo/BitGoJS/commit/5dfc405a36fc97b2c902fec44562b169d8013a18))

### Features

- improve logic and add unit test ([722d729](https://github.com/BitGo/BitGoJS/commit/722d729600ff6de2a04e93329d27e406f51a456b))
- **sdk-api:** add check to see if the derived xpub matches ([efef716](https://github.com/BitGo/BitGoJS/commit/efef7166e37a2de6b5dfe1d1ea3f4d9493d3a7dd))
- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.41.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.41.0) (2024-01-30)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** drop `superagent-proxy` dependency ([06a86fd](https://github.com/BitGo/BitGoJS/commit/06a86fd3def3865ac05713bd879e2d2df32c599d))
- **sdk-api:** fix proxy-agent usage ([1f194e2](https://github.com/BitGo/BitGoJS/commit/1f194e2cf4b2b8a1e33b7401676a33b09cf46ec9))
- **sdk-api:** remove sdk-api web bundle ([25da067](https://github.com/BitGo/BitGoJS/commit/25da06792476f5f9b23c33a0e31a361b1ae3b636))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))
- **statics:** make corrections for arbeth and opeth ([5dfc405](https://github.com/BitGo/BitGoJS/commit/5dfc405a36fc97b2c902fec44562b169d8013a18))

### Features

- improve logic and add unit test ([722d729](https://github.com/BitGo/BitGoJS/commit/722d729600ff6de2a04e93329d27e406f51a456b))
- **sdk-api:** add check to see if the derived xpub matches ([efef716](https://github.com/BitGo/BitGoJS/commit/efef7166e37a2de6b5dfe1d1ea3f4d9493d3a7dd))
- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.40.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.40.0) (2024-01-26)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** drop `superagent-proxy` dependency ([06a86fd](https://github.com/BitGo/BitGoJS/commit/06a86fd3def3865ac05713bd879e2d2df32c599d))
- **sdk-api:** fix proxy-agent usage ([1f194e2](https://github.com/BitGo/BitGoJS/commit/1f194e2cf4b2b8a1e33b7401676a33b09cf46ec9))
- **sdk-api:** remove sdk-api web bundle ([25da067](https://github.com/BitGo/BitGoJS/commit/25da06792476f5f9b23c33a0e31a361b1ae3b636))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))
- **statics:** make corrections for arbeth and opeth ([5dfc405](https://github.com/BitGo/BitGoJS/commit/5dfc405a36fc97b2c902fec44562b169d8013a18))

### Features

- improve logic and add unit test ([722d729](https://github.com/BitGo/BitGoJS/commit/722d729600ff6de2a04e93329d27e406f51a456b))
- **sdk-api:** add check to see if the derived xpub matches ([efef716](https://github.com/BitGo/BitGoJS/commit/efef7166e37a2de6b5dfe1d1ea3f4d9493d3a7dd))
- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.39.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.39.0) (2024-01-26)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** drop `superagent-proxy` dependency ([06a86fd](https://github.com/BitGo/BitGoJS/commit/06a86fd3def3865ac05713bd879e2d2df32c599d))
- **sdk-api:** fix proxy-agent usage ([1f194e2](https://github.com/BitGo/BitGoJS/commit/1f194e2cf4b2b8a1e33b7401676a33b09cf46ec9))
- **sdk-api:** remove sdk-api web bundle ([25da067](https://github.com/BitGo/BitGoJS/commit/25da06792476f5f9b23c33a0e31a361b1ae3b636))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))
- **statics:** make corrections for arbeth and opeth ([5dfc405](https://github.com/BitGo/BitGoJS/commit/5dfc405a36fc97b2c902fec44562b169d8013a18))

### Features

- improve logic and add unit test ([722d729](https://github.com/BitGo/BitGoJS/commit/722d729600ff6de2a04e93329d27e406f51a456b))
- **sdk-api:** add check to see if the derived xpub matches ([efef716](https://github.com/BitGo/BitGoJS/commit/efef7166e37a2de6b5dfe1d1ea3f4d9493d3a7dd))
- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.38.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.38.0) (2024-01-25)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** drop `superagent-proxy` dependency ([06a86fd](https://github.com/BitGo/BitGoJS/commit/06a86fd3def3865ac05713bd879e2d2df32c599d))
- **sdk-api:** fix proxy-agent usage ([1f194e2](https://github.com/BitGo/BitGoJS/commit/1f194e2cf4b2b8a1e33b7401676a33b09cf46ec9))
- **sdk-api:** remove sdk-api web bundle ([25da067](https://github.com/BitGo/BitGoJS/commit/25da06792476f5f9b23c33a0e31a361b1ae3b636))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))
- **statics:** make corrections for arbeth and opeth ([5dfc405](https://github.com/BitGo/BitGoJS/commit/5dfc405a36fc97b2c902fec44562b169d8013a18))

### Features

- improve logic and add unit test ([722d729](https://github.com/BitGo/BitGoJS/commit/722d729600ff6de2a04e93329d27e406f51a456b))
- **sdk-api:** add check to see if the derived xpub matches ([efef716](https://github.com/BitGo/BitGoJS/commit/efef7166e37a2de6b5dfe1d1ea3f4d9493d3a7dd))
- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.37.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.37.0) (2024-01-22)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** drop `superagent-proxy` dependency ([06a86fd](https://github.com/BitGo/BitGoJS/commit/06a86fd3def3865ac05713bd879e2d2df32c599d))
- **sdk-api:** fix proxy-agent usage ([1f194e2](https://github.com/BitGo/BitGoJS/commit/1f194e2cf4b2b8a1e33b7401676a33b09cf46ec9))
- **sdk-api:** remove sdk-api web bundle ([25da067](https://github.com/BitGo/BitGoJS/commit/25da06792476f5f9b23c33a0e31a361b1ae3b636))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))
- **statics:** make corrections for arbeth and opeth ([5dfc405](https://github.com/BitGo/BitGoJS/commit/5dfc405a36fc97b2c902fec44562b169d8013a18))

### Features

- improve logic and add unit test ([722d729](https://github.com/BitGo/BitGoJS/commit/722d729600ff6de2a04e93329d27e406f51a456b))
- **sdk-api:** add check to see if the derived xpub matches ([efef716](https://github.com/BitGo/BitGoJS/commit/efef7166e37a2de6b5dfe1d1ea3f4d9493d3a7dd))
- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.36.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.36.0) (2024-01-09)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** drop `superagent-proxy` dependency ([06a86fd](https://github.com/BitGo/BitGoJS/commit/06a86fd3def3865ac05713bd879e2d2df32c599d))
- **sdk-api:** fix proxy-agent usage ([1f194e2](https://github.com/BitGo/BitGoJS/commit/1f194e2cf4b2b8a1e33b7401676a33b09cf46ec9))
- **sdk-api:** remove sdk-api web bundle ([25da067](https://github.com/BitGo/BitGoJS/commit/25da06792476f5f9b23c33a0e31a361b1ae3b636))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))
- **statics:** make corrections for arbeth and opeth ([5dfc405](https://github.com/BitGo/BitGoJS/commit/5dfc405a36fc97b2c902fec44562b169d8013a18))

### Features

- improve logic and add unit test ([722d729](https://github.com/BitGo/BitGoJS/commit/722d729600ff6de2a04e93329d27e406f51a456b))
- **sdk-api:** add check to see if the derived xpub matches ([efef716](https://github.com/BitGo/BitGoJS/commit/efef7166e37a2de6b5dfe1d1ea3f4d9493d3a7dd))
- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.35.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.35.0) (2024-01-03)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** drop `superagent-proxy` dependency ([06a86fd](https://github.com/BitGo/BitGoJS/commit/06a86fd3def3865ac05713bd879e2d2df32c599d))
- **sdk-api:** fix proxy-agent usage ([1f194e2](https://github.com/BitGo/BitGoJS/commit/1f194e2cf4b2b8a1e33b7401676a33b09cf46ec9))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))
- **statics:** make corrections for arbeth and opeth ([5dfc405](https://github.com/BitGo/BitGoJS/commit/5dfc405a36fc97b2c902fec44562b169d8013a18))

### Features

- improve logic and add unit test ([722d729](https://github.com/BitGo/BitGoJS/commit/722d729600ff6de2a04e93329d27e406f51a456b))
- **sdk-api:** add check to see if the derived xpub matches ([efef716](https://github.com/BitGo/BitGoJS/commit/efef7166e37a2de6b5dfe1d1ea3f4d9493d3a7dd))
- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.34.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.34.0) (2023-12-18)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** drop `superagent-proxy` dependency ([06a86fd](https://github.com/BitGo/BitGoJS/commit/06a86fd3def3865ac05713bd879e2d2df32c599d))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))
- **statics:** make corrections for arbeth and opeth ([5dfc405](https://github.com/BitGo/BitGoJS/commit/5dfc405a36fc97b2c902fec44562b169d8013a18))

### Features

- improve logic and add unit test ([722d729](https://github.com/BitGo/BitGoJS/commit/722d729600ff6de2a04e93329d27e406f51a456b))
- **sdk-api:** add check to see if the derived xpub matches ([efef716](https://github.com/BitGo/BitGoJS/commit/efef7166e37a2de6b5dfe1d1ea3f4d9493d3a7dd))
- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.33.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.33.0) (2023-12-12)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** drop `superagent-proxy` dependency ([06a86fd](https://github.com/BitGo/BitGoJS/commit/06a86fd3def3865ac05713bd879e2d2df32c599d))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))
- **statics:** make corrections for arbeth and opeth ([5dfc405](https://github.com/BitGo/BitGoJS/commit/5dfc405a36fc97b2c902fec44562b169d8013a18))

### Features

- improve logic and add unit test ([722d729](https://github.com/BitGo/BitGoJS/commit/722d729600ff6de2a04e93329d27e406f51a456b))
- **sdk-api:** add check to see if the derived xpub matches ([efef716](https://github.com/BitGo/BitGoJS/commit/efef7166e37a2de6b5dfe1d1ea3f4d9493d3a7dd))
- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.32.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.32.0) (2023-12-09)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** drop `superagent-proxy` dependency ([06a86fd](https://github.com/BitGo/BitGoJS/commit/06a86fd3def3865ac05713bd879e2d2df32c599d))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))
- **statics:** make corrections for arbeth and opeth ([5dfc405](https://github.com/BitGo/BitGoJS/commit/5dfc405a36fc97b2c902fec44562b169d8013a18))

### Features

- improve logic and add unit test ([722d729](https://github.com/BitGo/BitGoJS/commit/722d729600ff6de2a04e93329d27e406f51a456b))
- **sdk-api:** add check to see if the derived xpub matches ([efef716](https://github.com/BitGo/BitGoJS/commit/efef7166e37a2de6b5dfe1d1ea3f4d9493d3a7dd))
- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.31.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.31.0) (2023-12-05)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** drop `superagent-proxy` dependency ([06a86fd](https://github.com/BitGo/BitGoJS/commit/06a86fd3def3865ac05713bd879e2d2df32c599d))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))
- **statics:** make corrections for arbeth and opeth ([5dfc405](https://github.com/BitGo/BitGoJS/commit/5dfc405a36fc97b2c902fec44562b169d8013a18))

### Features

- improve logic and add unit test ([722d729](https://github.com/BitGo/BitGoJS/commit/722d729600ff6de2a04e93329d27e406f51a456b))
- **sdk-api:** add check to see if the derived xpub matches ([efef716](https://github.com/BitGo/BitGoJS/commit/efef7166e37a2de6b5dfe1d1ea3f4d9493d3a7dd))
- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.30.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.30.0) (2023-11-28)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** drop `superagent-proxy` dependency ([06a86fd](https://github.com/BitGo/BitGoJS/commit/06a86fd3def3865ac05713bd879e2d2df32c599d))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))
- **statics:** make corrections for arbeth and opeth ([5dfc405](https://github.com/BitGo/BitGoJS/commit/5dfc405a36fc97b2c902fec44562b169d8013a18))

### Features

- improve logic and add unit test ([722d729](https://github.com/BitGo/BitGoJS/commit/722d729600ff6de2a04e93329d27e406f51a456b))
- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.29.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.29.0) (2023-11-24)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** drop `superagent-proxy` dependency ([06a86fd](https://github.com/BitGo/BitGoJS/commit/06a86fd3def3865ac05713bd879e2d2df32c599d))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))
- **statics:** make corrections for arbeth and opeth ([5dfc405](https://github.com/BitGo/BitGoJS/commit/5dfc405a36fc97b2c902fec44562b169d8013a18))

### Features

- improve logic and add unit test ([722d729](https://github.com/BitGo/BitGoJS/commit/722d729600ff6de2a04e93329d27e406f51a456b))
- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.28.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.28.0) (2023-11-17)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** drop `superagent-proxy` dependency ([06a86fd](https://github.com/BitGo/BitGoJS/commit/06a86fd3def3865ac05713bd879e2d2df32c599d))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))
- **statics:** make corrections for arbeth and opeth ([5dfc405](https://github.com/BitGo/BitGoJS/commit/5dfc405a36fc97b2c902fec44562b169d8013a18))

### Features

- improve logic and add unit test ([722d729](https://github.com/BitGo/BitGoJS/commit/722d729600ff6de2a04e93329d27e406f51a456b))
- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.27.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.27.0) (2023-11-13)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** drop `superagent-proxy` dependency ([06a86fd](https://github.com/BitGo/BitGoJS/commit/06a86fd3def3865ac05713bd879e2d2df32c599d))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))

### Features

- improve logic and add unit test ([722d729](https://github.com/BitGo/BitGoJS/commit/722d729600ff6de2a04e93329d27e406f51a456b))
- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.26.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.26.0) (2023-11-13)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** drop `superagent-proxy` dependency ([06a86fd](https://github.com/BitGo/BitGoJS/commit/06a86fd3def3865ac05713bd879e2d2df32c599d))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))

### Features

- improve logic and add unit test ([722d729](https://github.com/BitGo/BitGoJS/commit/722d729600ff6de2a04e93329d27e406f51a456b))
- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.25.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.25.0) (2023-11-13)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** drop `superagent-proxy` dependency ([06a86fd](https://github.com/BitGo/BitGoJS/commit/06a86fd3def3865ac05713bd879e2d2df32c599d))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))

### Features

- improve logic and add unit test ([722d729](https://github.com/BitGo/BitGoJS/commit/722d729600ff6de2a04e93329d27e406f51a456b))
- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.24.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.24.0) (2023-10-20)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** drop `superagent-proxy` dependency ([06a86fd](https://github.com/BitGo/BitGoJS/commit/06a86fd3def3865ac05713bd879e2d2df32c599d))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))

### Features

- improve logic and add unit test ([722d729](https://github.com/BitGo/BitGoJS/commit/722d729600ff6de2a04e93329d27e406f51a456b))
- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.23.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.23.0) (2023-10-18)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** drop `superagent-proxy` dependency ([06a86fd](https://github.com/BitGo/BitGoJS/commit/06a86fd3def3865ac05713bd879e2d2df32c599d))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))

### Features

- improve logic and add unit test ([722d729](https://github.com/BitGo/BitGoJS/commit/722d729600ff6de2a04e93329d27e406f51a456b))
- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.22.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.22.0) (2023-09-25)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** drop `superagent-proxy` dependency ([06a86fd](https://github.com/BitGo/BitGoJS/commit/06a86fd3def3865ac05713bd879e2d2df32c599d))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))

### Features

- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.21.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.21.0) (2023-09-09)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))

### Features

- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.20.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.20.0) (2023-09-09)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))

### Features

- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.19.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.19.0) (2023-09-07)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))

### Features

- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.18.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.18.0) (2023-09-05)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))

### Features

- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.17.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.17.0) (2023-09-01)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))

### Features

- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.16.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.16.0) (2023-08-29)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))

### Features

- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.15.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.15.0) (2023-08-25)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))

### Features

- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

# [1.14.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.14.0) (2023-08-24)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))

### Features

- **sdk-api:** add size correction factor for transactions created ([5f0131c](https://github.com/BitGo/BitGoJS/commit/5f0131cd7016ad7dc4cf4b0be177e0c7ab7f4d25))
- **sdk-api:** test for fully signed tx of v1 safe wallet ([ec91fb6](https://github.com/BitGo/BitGoJS/commit/ec91fb616187983611044230097236fa9229f55d))
- **utxo-lib:** add tests for v1 safe wallets with uncompressed ([4ac75f0](https://github.com/BitGo/BitGoJS/commit/4ac75f0031a40aa17de37f176e3493284cba4cac))

## [1.13.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.13.2) (2023-08-16)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))

## [1.13.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.13.0...@bitgo/sdk-api@1.13.1) (2023-08-16)

### Bug Fixes

- **bitgo:** add overrides and resolutions to pkgs ([14c33b4](https://github.com/BitGo/BitGoJS/commit/14c33b4bbffda09ba6a389f540c1fb8cc2a43bf9))
- **sdk-api:** upgrade critical vulnerabilities from snyk scan ([cd97347](https://github.com/BitGo/BitGoJS/commit/cd97347046b1a6644db6682e9f8e9ca8b5fe4ad7))

# [1.13.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.11.3...@bitgo/sdk-api@1.13.0) (2023-08-04)

### Features

- **unspents:** fix unspents module setup ([687f4c3](https://github.com/BitGo/BitGoJS/commit/687f4c3c29885b1e5b5bf9d79782d265937d6f1d)), closes [#3651](https://github.com/BitGo/BitGoJS/issues/3651)

# [1.12.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.11.3...@bitgo/sdk-api@1.12.0) (2023-07-28)

### Features

- **unspents:** fix unspents module setup ([687f4c3](https://github.com/BitGo/BitGoJS/commit/687f4c3c29885b1e5b5bf9d79782d265937d6f1d)), closes [#3651](https://github.com/BitGo/BitGoJS/issues/3651)

## [1.11.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.11.2...@bitgo/sdk-api@1.11.3) (2023-07-18)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.11.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.11.1...@bitgo/sdk-api@1.11.2) (2023-06-21)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.11.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.11.0...@bitgo/sdk-api@1.11.1) (2023-06-14)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.11.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.10.6...@bitgo/sdk-api@1.11.0) (2023-06-13)

### Features

- **sdk-api:** add snowtrace api token support in BitgoAPI ([3f9efd8](https://github.com/BitGo/BitGoJS/commit/3f9efd88638b1d72fd63becd7f6173166ede59a9))

## [1.10.6](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.10.5...@bitgo/sdk-api@1.10.6) (2023-06-07)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.10.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.10.4...@bitgo/sdk-api@1.10.5) (2023-06-05)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.10.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.10.3...@bitgo/sdk-api@1.10.4) (2023-05-25)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.10.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.10.2...@bitgo/sdk-api@1.10.3) (2023-05-17)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.10.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.10.1...@bitgo/sdk-api@1.10.2) (2023-05-10)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.10.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.10.0...@bitgo/sdk-api@1.10.1) (2023-05-03)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.10.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.9.12...@bitgo/sdk-api@1.10.0) (2023-04-25)

### Features

- **sdk-core:** add enterprise method to fetch ecdsa config ([59a2eae](https://github.com/BitGo/BitGoJS/commit/59a2eaea91c03bca95f485e933bfdd3b52896796))
- **sdk-core:** initate, sign and verify ecdsa challenges for enterprise ([529ad9e](https://github.com/BitGo/BitGoJS/commit/529ad9e43e5123359c7417f3af2f5766e752474e))
- **sdk-core:** update ecdsa signing to use enterprise challenge ([c626f00](https://github.com/BitGo/BitGoJS/commit/c626f00e141db2ef4147b3e0c4badf1776729465))

## [1.9.12](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.9.11...@bitgo/sdk-api@1.9.12) (2023-04-20)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.9.11](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.9.10...@bitgo/sdk-api@1.9.11) (2023-04-13)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.9.10](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.9.9...@bitgo/sdk-api@1.9.10) (2023-02-17)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.9.9](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.9.6...@bitgo/sdk-api@1.9.9) (2023-02-16)

### Bug Fixes

- **bitgo:** remove enforcement of HMAC verification on all non-prod environments ([118722c](https://github.com/BitGo/BitGoJS/commit/118722c80bfcf8cfc850e07d575ecf10aacb3fd2))

## [1.9.8](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.9.6...@bitgo/sdk-api@1.9.8) (2023-02-08)

### Bug Fixes

- **bitgo:** remove enforcement of HMAC verification on all non-prod environments ([118722c](https://github.com/BitGo/BitGoJS/commit/118722c80bfcf8cfc850e07d575ecf10aacb3fd2))

## [1.9.7](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.9.6...@bitgo/sdk-api@1.9.7) (2023-01-30)

### Bug Fixes

- **bitgo:** remove enforcement of HMAC verification on all non-prod environments ([118722c](https://github.com/BitGo/BitGoJS/commit/118722c80bfcf8cfc850e07d575ecf10aacb3fd2))

## [1.9.6](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.9.5...@bitgo/sdk-api@1.9.6) (2023-01-25)

### Bug Fixes

- **sdk-api:** don't throw a TypeError for errors without request body ([bbdc642](https://github.com/BitGo/BitGoJS/commit/bbdc642419a092d9373e3ed0f1112722954dd827))

## [1.9.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.9.4...@bitgo/sdk-api@1.9.5) (2022-12-23)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.9.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.9.3...@bitgo/sdk-api@1.9.4) (2022-12-20)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.9.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.9.2...@bitgo/sdk-api@1.9.3) (2022-12-09)

### Bug Fixes

- enable cookie propagation gating for test and prod ([da6ddb3](https://github.com/BitGo/BitGoJS/commit/da6ddb30d99cb50f1434399a967f7d99e9fc5187))

## [1.9.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.9.1...@bitgo/sdk-api@1.9.2) (2022-12-06)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.9.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.9.0...@bitgo/sdk-api@1.9.1) (2022-12-01)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.9.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.4.0...@bitgo/sdk-api@1.9.0) (2022-11-29)

### Features

- allow the sdk to optionally send cookies with the request to custom domains ([e40349e](https://github.com/BitGo/BitGoJS/commit/e40349e8e36e946fe8630e94b0796e34b4aee51b))

# [1.8.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.4.0...@bitgo/sdk-api@1.8.0) (2022-11-04)

### Features

- allow the sdk to optionally send cookies with the request to custom domains ([e40349e](https://github.com/BitGo/BitGoJS/commit/e40349e8e36e946fe8630e94b0796e34b4aee51b))

# [1.6.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.4.0...@bitgo/sdk-api@1.6.0) (2022-10-27)

### Features

- allow the sdk to optionally send cookies with the request to custom domains ([e40349e](https://github.com/BitGo/BitGoJS/commit/e40349e8e36e946fe8630e94b0796e34b4aee51b))

# [1.5.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.4.0...@bitgo/sdk-api@1.5.0) (2022-10-25)

### Features

- allow the sdk to optionally send cookies with the request to custom domains ([e40349e](https://github.com/BitGo/BitGoJS/commit/e40349e8e36e946fe8630e94b0796e34b4aee51b))

# [1.4.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.33...@bitgo/sdk-api@1.4.0) (2022-10-18)

### Bug Fixes

- **core:** fix bip32/ecpair, API vs Interface ([bec9c1e](https://github.com/BitGo/BitGoJS/commit/bec9c1e6ff0c23108dc27e171abdd3e4d2cfdfb1))
- **sdk-api:** fix txValueLimit type ([029abab](https://github.com/BitGo/BitGoJS/commit/029ababf75eb04a51211782b8b99a476346bf3ff))

### Features

- **sdk-coin-polygon:** support recovery ([15d6021](https://github.com/BitGo/BitGoJS/commit/15d602164d3a2b504d7995e65aa0fbcb38f98e89))
- **utxo-lib:** export BIP32/ECPair interfaces ([8628507](https://github.com/BitGo/BitGoJS/commit/862850781b2e8b36c71608c5ae71424b9ebe9dee))

# [1.1.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.33...@bitgo/sdk-api@1.1.0) (2022-07-19)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.33](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.31...@bitgo/sdk-api@1.1.0-rc.33) (2022-07-19)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.32](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.31...@bitgo/sdk-api@1.1.0-rc.32) (2022-07-18)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.31](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.30...@bitgo/sdk-api@1.1.0-rc.31) (2022-07-15)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.30](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.28...@bitgo/sdk-api@1.1.0-rc.30) (2022-07-15)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.29](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.28...@bitgo/sdk-api@1.1.0-rc.29) (2022-07-14)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.28](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.27...@bitgo/sdk-api@1.1.0-rc.28) (2022-07-12)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.27](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.26...@bitgo/sdk-api@1.1.0-rc.27) (2022-07-11)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.26](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.25...@bitgo/sdk-api@1.1.0-rc.26) (2022-07-07)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.25](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.24...@bitgo/sdk-api@1.1.0-rc.25) (2022-07-05)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.24](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.23...@bitgo/sdk-api@1.1.0-rc.24) (2022-07-01)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.23](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.22...@bitgo/sdk-api@1.1.0-rc.23) (2022-06-30)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.22](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.21...@bitgo/sdk-api@1.1.0-rc.22) (2022-06-30)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.21](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.19...@bitgo/sdk-api@1.1.0-rc.21) (2022-06-29)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.20](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.19...@bitgo/sdk-api@1.1.0-rc.20) (2022-06-29)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.19](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.18...@bitgo/sdk-api@1.1.0-rc.19) (2022-06-27)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.18](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.17...@bitgo/sdk-api@1.1.0-rc.18) (2022-06-23)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.17](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.16...@bitgo/sdk-api@1.1.0-rc.17) (2022-06-22)

### Bug Fixes

- add dependency check to fix current and future dependency resolutions ([3074335](https://github.com/BitGo/BitGoJS/commit/30743356cff4ebb6d9e185f1a493b187614a1ea9))

# [1.1.0-rc.16](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.15...@bitgo/sdk-api@1.1.0-rc.16) (2022-06-21)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.15](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.14...@bitgo/sdk-api@1.1.0-rc.15) (2022-06-16)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.14](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.13...@bitgo/sdk-api@1.1.0-rc.14) (2022-06-14)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.13](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.12...@bitgo/sdk-api@1.1.0-rc.13) (2022-06-14)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.12](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.11...@bitgo/sdk-api@1.1.0-rc.12) (2022-06-13)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.11](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.10...@bitgo/sdk-api@1.1.0-rc.11) (2022-06-10)

### Features

- move coinFactory from bitgo to sdk-core ([fb7e902](https://github.com/BitGo/BitGoJS/commit/fb7e902c150a25c40310dc040ca6a8833b097cef))

# [1.1.0-rc.10](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.9...@bitgo/sdk-api@1.1.0-rc.10) (2022-06-07)

### Bug Fixes

- **sdk-api:** api uses own version ([e2091e9](https://github.com/BitGo/BitGoJS/commit/e2091e9074f392fcebea468c8cb60cb6eb445b84))

# [1.1.0-rc.9](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.8...@bitgo/sdk-api@1.1.0-rc.9) (2022-06-07)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.8](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.7...@bitgo/sdk-api@1.1.0-rc.8) (2022-06-02)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.7](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.6...@bitgo/sdk-api@1.1.0-rc.7) (2022-06-02)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.6](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.5...@bitgo/sdk-api@1.1.0-rc.6) (2022-06-01)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.5](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.4...@bitgo/sdk-api@1.1.0-rc.5) (2022-05-23)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.4](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.3...@bitgo/sdk-api@1.1.0-rc.4) (2022-05-19)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.2...@bitgo/sdk-api@1.1.0-rc.3) (2022-05-17)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.2](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.1...@bitgo/sdk-api@1.1.0-rc.2) (2022-05-16)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.1.0-rc.0...@bitgo/sdk-api@1.1.0-rc.1) (2022-05-13)

**Note:** Version bump only for package @bitgo/sdk-api

# [1.1.0-rc.0](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.0.1-rc.3...@bitgo/sdk-api@1.1.0-rc.0) (2022-05-13)

### Features

- **bitgo:** added sdk version to constants call ([6ee0b6a](https://github.com/BitGo/BitGoJS/commit/6ee0b6af92eb204ec220b09de8212f6061d39afb))

## [1.0.1-rc.3](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.0.1-rc.2...@bitgo/sdk-api@1.0.1-rc.3) (2022-05-12)

**Note:** Version bump only for package @bitgo/sdk-api

## [1.0.1-rc.1](https://github.com/BitGo/BitGoJS/compare/@bitgo/sdk-api@1.0.1-rc.0...@bitgo/sdk-api@1.0.1-rc.1) (2022-04-19)

**Note:** Version bump only for package @bitgo/sdk-api
