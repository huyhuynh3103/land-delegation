# active-agreements

Scripts for the Ronin LandDelegation contract (`0x6E1c680981a101BF6dC794e1d3bA7fa496eEA12E`):
take a snapshot of currently active agreements, then force-terminate them — signing
with a local private key or a Trezor device.

## Setup

```bash
npm install
```

Create a `.env` file (only needed for force-terminate with a local key):

```ini
PRIVATE_KEY=0x...        # signer key; omit when using --trezor
# BATCH_SIZE=50          # optional, txs per batch
# TREZOR_PATH=m/44'/60'/0'/0/0   # optional, derivation path for --trezor
```

## Build

Type-check and emit JS to `dist/`:

```bash
npm run build
```

The `start` and `force-terminate` scripts run the TypeScript directly via `tsx`, so a
build is not required to run them — it's only for type-checking / producing `dist/`.

## Run a snapshot

Fetches every agreement hash, queries current state in batches, and writes the ones
that are not yet terminated to `out/`:

```bash
npm start
```

Outputs two timestamped files:

- `out/active-hashes-<ts>.json` — hashes only (input for force-terminate)
- `out/active-agreements-<ts>.json` — full state per active agreement

## Force-terminate

Sends `forceTerminateAgreement` for each batch of hashes. With no file argument it
uses the most recent `out/active-hashes-*.json`.

With a local private key (from `.env`):

```bash
npm run force-terminate
# or target a specific snapshot file:
npm run force-terminate -- out/active-hashes-2026-06-17T10-00-00-000Z.json
```

With a Trezor (confirm each transaction on the device):

```bash
npm run force-terminate -- --trezor
# combine with an explicit file:
npm run force-terminate -- --trezor out/active-hashes-2026-06-17T10-00-00-000Z.json
```

The signer must be authorized to call `forceTerminateAgreement` on the contract.
