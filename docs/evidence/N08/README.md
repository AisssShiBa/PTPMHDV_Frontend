# N08 evidence — KYC two-way API acceptance

**Current result: PASS-API on Backend `origin/main` commit
`520cd01f78977db88a56ef07a7898d1577ddbf5b` (PR #88), which includes the
persisted Wallet KYC-tier fix.** The committed live log/JSON below are
historical evidence from the pre-fix branch at `5fbdaa0`.

**Historical result: FAIL (partial live acceptance).** The isolated Docker run
completed both approval and rejection/resubmission flows through the Gateway. Admin and
mobile KYC APIs, notification inbox, and ticket-authenticated Socket.IO passed.
Wallet database tier advanced from 0 to 1 without changing balance, held
balance, or ledger count, but `GET /wallets/me` still reported tier 0 and the
old daily limit in all three session states:

| State | KYC tier | Daily limit | Monthly limit | JWT `kycTier` |
|---|---:|---:|---:|---:|
| Old access token | 0 | 500000.00 | 2000000.00 | null |
| After mobile refresh | 0 | 500000.00 | 2000000.00 | null |
| After login again | 0 | 500000.00 | 2000000.00 | null |

See `approval.walletOldToken`, `approval.walletAfterRefresh`,
`approval.walletAfterLoginAgain`, and `gaps` in
[n08-live.json](./n08-live.json).

The historical pre-fix run exposed a Wallet API mismatch. At that revision the
Wallet controller preferred `auth.kycTier` over the Wallet row and the Gateway
signed a compatibility claim defaulting to 0. The pre-fix source read `kycTier` as follows:
`gateway/src/middlewares/authenticate.ts:90-92`, `gateway/src/utils/gatewayToken.ts:64-74`,
and `services/wallet-service/src/controllers/wallet.controller.ts:40-42`. In
that historical run, the API remained wrong after refresh and login again, so
the finding was not stale-token-only. Backend main `520cd01` subsequently
changed Wallet tier resolution to use persisted data.

The historical run used synthetic accounts and generated PNG documents in an isolated
Compose project. It did not use real identity documents, a production KYC
provider, the Admin browser UI, or an Android emulator/physical device. The
mobile notification-to-profile/tier-cache refresh path remains NOT_RUN because
there is no shared KYC profile refresh bridge to connect without changing the
other feature owner's code.

Raw sanitized output: [n08-live.json](./n08-live.json) and
[n08-live.log](./n08-live.log). The isolated containers, network and volumes
were removed after the run. UI screenshot evidence is
[NOT_RUN](./screens/NOT_RUN.md).
