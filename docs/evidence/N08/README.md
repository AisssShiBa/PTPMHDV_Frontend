# N08 evidence — KYC two-way API acceptance

**Result: FAIL (partial live acceptance).** The isolated Docker run completed
both approval and rejection/resubmission flows through the Gateway. Admin and
mobile KYC APIs, notification inbox, and ticket-authenticated Socket.IO passed.
Wallet database tier advanced from 0 to 1 without changing balance, held
balance, or ledger count, but `GET /wallets/me` still reported tier 0 and the
old daily limit. See `gaps` in [n08-live.json](./n08-live.json).

The observed Wallet API mismatch comes from the current Gateway token carrying
`kycTier: 0`; Wallet uses that claim instead of the updated Wallet row. The
backend business rule was not changed in this scope.

The run used synthetic accounts and generated PNG documents in an isolated
Compose project. It did not use real identity documents, a production KYC
provider, the Admin browser UI, or an Android emulator/physical device. The
mobile notification-to-profile/tier-cache refresh path remains NOT_RUN because
there is no shared KYC profile refresh bridge to connect without changing the
other feature owner's code.

Raw sanitized output: [n08-live.json](./n08-live.json) and
[n08-live.log](./n08-live.log). The isolated containers, network and volumes
were removed after the run. UI screenshot evidence is
[NOT_RUN](./screens/NOT_RUN.md).
