import TrezorConnect from "@trezor/connect";
import {
  serializeTransaction,
  toHex,
  type Address,
  type Hex,
  type LocalAccount,
} from "viem";
import { toAccount } from "viem/accounts";

let initialized = false;

async function ensureInit(): Promise<void> {
  if (initialized) return;
  await TrezorConnect.init({
    lazyLoad: false,
    manifest: {
      appName: "active-agreements",
      email: "dev@example.com",
      appUrl: "https://github.com/local/active-agreements",
    },
  });
  initialized = true;
}

/**
 * Build a viem LocalAccount that signs transactions on a Trezor device.
 * Only signTransaction is wired up — that's all writeContract needs.
 */
export async function createTrezorAccount(path: string): Promise<LocalAccount> {
  await ensureInit();

  const addr = await TrezorConnect.ethereumGetAddress({ path, showOnTrezor: false });
  if (!addr.success) {
    throw new Error(`Trezor getAddress failed: ${addr.payload.error}`);
  }
  const address = addr.payload.address as Address;

  return toAccount({
    address,
    async signTransaction(transaction, options) {
      const serializer = options?.serializer ?? serializeTransaction;

      if (transaction.chainId === undefined) {
        throw new Error("chainId is required for Trezor signing");
      }
      if (!transaction.to) {
        throw new Error("to is required for Trezor signing");
      }

      const common = {
        to: transaction.to,
        value: toHex(transaction.value ?? 0n),
        gasLimit: toHex(transaction.gas ?? 0n),
        nonce: toHex(transaction.nonce ?? 0),
        chainId: transaction.chainId,
        data: transaction.data ?? "0x",
      };

      const isEip1559 =
        transaction.type === "eip1559" ||
        transaction.maxFeePerGas !== undefined ||
        transaction.maxPriorityFeePerGas !== undefined;

      const signed = isEip1559
        ? await TrezorConnect.ethereumSignTransaction({
            path,
            transaction: {
              ...common,
              maxFeePerGas: toHex(transaction.maxFeePerGas ?? 0n),
              maxPriorityFeePerGas: toHex(transaction.maxPriorityFeePerGas ?? 0n),
            },
          })
        : await TrezorConnect.ethereumSignTransaction({
            path,
            transaction: {
              ...common,
              gasPrice: toHex(transaction.gasPrice ?? 0n),
            },
          });
      if (!signed.success) {
        throw new Error(`Trezor sign failed: ${signed.payload.error}`);
      }

      const { v, r, s } = signed.payload;
      return serializer(transaction, {
        r: r as Hex,
        s: s as Hex,
        v: BigInt(v),
      });
    },
    async signMessage() {
      throw new Error("signMessage is not supported by this Trezor account");
    },
    async signTypedData() {
      throw new Error("signTypedData is not supported by this Trezor account");
    },
  });
}
