export const landDelegationAbi = [
  {
    type: "function",
    name: "getAllAgreementHashes",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "agreementHashes", type: "bytes32[]" }],
  },
  {
    type: "function",
    name: "forceTerminateAgreement",
    stateMutability: "nonpayable",
    inputs: [{ name: "agreementHashes", type: "bytes32[]" }],
    outputs: [],
  },
  {
    type: "function",
    name: "getCurrentState",
    stateMutability: "view",
    inputs: [{ name: "agreementHash", type: "bytes32" }],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          { name: "owner", type: "address" },
          { name: "payoutOption", type: "uint8" },
          { name: "extensionRule", type: "uint8" },
          { name: "earlyTermination", type: "uint8" },
          { name: "terminatedAt", type: "uint64" },
          { name: "submittedAt", type: "uint64" },
          { name: "steward", type: "address" },
          { name: "endAt", type: "uint64" },
          { name: "payoutToken", type: "address" },
          { name: "nft", type: "address" },
          { name: "salary", type: "uint256" },
          { name: "released", type: "uint256" },
          { name: "ids", type: "uint256[]" },
        ],
      },
    ],
  },
] as const;
