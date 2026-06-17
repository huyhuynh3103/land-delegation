import { createPublicClient, defineChain, http, type Address, type Hex } from "viem";
import { writeFileSync, mkdirSync } from "node:fs";
import { landDelegationAbi } from "./abi.js";

const RPC_URL = "https://api.roninchain.com/rpc";
const CONTRACT_ADDRESS: Address = "0x6E1c680981a101BF6dC794e1d3bA7fa496eEA12E";
const BATCH_SIZE = Number(process.env.BATCH_SIZE ?? 500);
const OUT_DIR = "out";

// Ronin mainnet has a deployed Multicall3 at the canonical address.
const ronin = defineChain({
  id: 2020,
  name: "Ronin",
  nativeCurrency: { name: "RON", symbol: "RON", decimals: 18 },
  rpcUrls: { default: { http: [RPC_URL] } },
  contracts: {
    multicall3: {
      address: "0xcA11bde05977b3631167028862bE2a173976CA11",
      blockCreated: 26023535,
    },
  },
});

type RealTimeAgreement = {
  owner: Address;
  payoutOption: number;
  extensionRule: number;
  earlyTermination: number;
  terminatedAt: bigint;
  submittedAt: bigint;
  steward: Address;
  endAt: bigint;
  payoutToken: Address;
  nft: Address;
  salary: bigint;
  released: bigint;
  ids: readonly bigint[];
};

const client = createPublicClient({ chain: ronin, transport: http() });

const stringify = (v: unknown) =>
  JSON.stringify(v, (_k, val) => (typeof val === "bigint" ? val.toString() : val), 2);

async function main() {
  console.log(`Fetching all agreement hashes from ${CONTRACT_ADDRESS}...`);

  const hashes = (await client.readContract({
    address: CONTRACT_ADDRESS,
    abi: landDelegationAbi,
    functionName: "getAllAgreementHashes",
  })) as readonly Hex[];

  console.log(`Total agreements: ${hashes.length}`);
  console.log(`Querying current state in batches of ${BATCH_SIZE}...`);

  const active: { hash: Hex; state: RealTimeAgreement }[] = [];
  let failed = 0;

  for (let i = 0; i < hashes.length; i += BATCH_SIZE) {
    const batch = hashes.slice(i, i + BATCH_SIZE);
    const results = await client.multicall({
      allowFailure: true,
      contracts: batch.map((hash) => ({
        address: CONTRACT_ADDRESS,
        abi: landDelegationAbi,
        functionName: "getCurrentState",
        args: [hash],
      })),
    });

    for (let j = 0; j < results.length; j++) {
      const r = results[j];
      if (r.status !== "success") {
        failed++;
        continue;
      }
      const state = r.result as unknown as RealTimeAgreement;
      if (state.terminatedAt === 0n) {
        active.push({ hash: batch[j], state });
      }
    }

    console.log(
      `  ${Math.min(i + BATCH_SIZE, hashes.length)}/${hashes.length} — active so far: ${active.length}` +
        (failed ? ` (failed: ${failed})` : ""),
    );
  }

  mkdirSync(OUT_DIR, { recursive: true });
  const ts = new Date().toISOString().replace(/[:.]/g, "-");

  const hashesOnly = active.map((a) => a.hash);
  const hashesPath = `${OUT_DIR}/active-hashes-${ts}.json`;
  const fullPath = `${OUT_DIR}/active-agreements-${ts}.json`;

  writeFileSync(hashesPath, stringify(hashesOnly));
  writeFileSync(fullPath, stringify(active));

  console.log(`\nDone. Active: ${active.length} / ${hashes.length}`);
  if (failed) console.log(`Failed calls: ${failed}`);
  console.log(`  -> ${hashesPath}`);
  console.log(`  -> ${fullPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
