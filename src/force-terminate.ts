import {
  createPublicClient,
  createWalletClient,
  defineChain,
  http,
  type Address,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { readFileSync, readdirSync } from "node:fs";
import { landDelegationAbi } from "./abi.js";
import { createTrezorAccount } from "./trezor.js";

process.loadEnvFile(".env");

const RPC_URL = "https://api.roninchain.com/rpc";
const CONTRACT_ADDRESS: Address = "0x6E1c680981a101BF6dC794e1d3bA7fa496eEA12E";
const BATCH_SIZE = Number(process.env.BATCH_SIZE ?? 50);
const OUT_DIR = "out";

const ronin = defineChain({
  id: 2020,
  name: "Ronin",
  nativeCurrency: { name: "RON", symbol: "RON", decimals: 18 },
  rpcUrls: { default: { http: [RPC_URL] } },
});

const args = process.argv.slice(2);
const USE_TREZOR = args.includes("--trezor");
const TREZOR_PATH = process.env.TREZOR_PATH ?? "m/44'/60'/0'/0/0";
const positional = args.filter((a) => !a.startsWith("--"));

function resolveHashesFile(): string {
  const arg = positional[0];
  if (arg) return arg;
  const files = readdirSync(OUT_DIR)
    .filter((f) => f.startsWith("active-hashes-") && f.endsWith(".json"))
    .sort();
  if (files.length === 0) {
    throw new Error(`No active-hashes-*.json found in ${OUT_DIR}/`);
  }
  return `${OUT_DIR}/${files[files.length - 1]}`;
}

async function main() {
  const file = resolveHashesFile();
  const hashes = JSON.parse(readFileSync(file, "utf8")) as Hex[];
  if (!Array.isArray(hashes) || hashes.length === 0) {
    throw new Error(`No hashes found in ${file}`);
  }

  let account;
  if (USE_TREZOR) {
    console.log(`Signer:   Trezor (${TREZOR_PATH}) — confirm on device`);
    account = await createTrezorAccount(TREZOR_PATH);
  } else {
    const pk = process.env.PRIVATE_KEY;
    if (!pk) throw new Error("PRIVATE_KEY missing in .env (or pass --trezor)");
    const privateKey = (pk.startsWith("0x") ? pk : `0x${pk}`) as Hex;
    account = privateKeyToAccount(privateKey);
  }
  const publicClient = createPublicClient({ chain: ronin, transport: http() });
  const walletClient = createWalletClient({
    account,
    chain: ronin,
    transport: http(),
  });

  console.log(`File:     ${file}`);
  console.log(`Hashes:   ${hashes.length}`);
  console.log(`Sender:   ${account.address}`);
  console.log(`Batch:    ${BATCH_SIZE}`);
  console.log(`Contract: ${CONTRACT_ADDRESS}\n`);

  let sent = 0;
  let failed = 0;

  for (let i = 0; i < hashes.length; i += BATCH_SIZE) {
    const batch = hashes.slice(i, i + BATCH_SIZE);
    const idx = `${i + 1}-${Math.min(i + BATCH_SIZE, hashes.length)}/${hashes.length}`;

    try {
      const { request } = await publicClient.simulateContract({
        account,
        address: CONTRACT_ADDRESS,
        abi: landDelegationAbi,
        functionName: "forceTerminateAgreement",
        args: [batch],
      });

      const txHash = await walletClient.writeContract(request);
      console.log(`[${idx}] sent ${txHash}`);

      const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
      if (receipt.status === "success") {
        sent += batch.length;
        console.log(`[${idx}] ok   block=${receipt.blockNumber} gas=${receipt.gasUsed}`);
      } else {
        failed += batch.length;
        console.log(`[${idx}] FAIL on-chain revert`);
      }
    } catch (err) {
      failed += batch.length;
      console.error(`[${idx}] ERROR`, err instanceof Error ? err.message : err);
    }
  }

  console.log(`\nDone. terminated=${sent} failed=${failed} total=${hashes.length}`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
