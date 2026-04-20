export const HELPER3_ABI = [
  {
    inputs: [{ internalType: 'address', name: 'token', type: 'address' }],
    name: 'getTokenInfo',
    outputs: [
      { internalType: 'uint256', name: 'version',        type: 'uint256' },
      { internalType: 'address', name: 'tokenManager',   type: 'address' },
      { internalType: 'address', name: 'quote',          type: 'address' },
      { internalType: 'uint256', name: 'lastPrice',      type: 'uint256' },
      { internalType: 'uint256', name: 'tradingFeeRate', type: 'uint256' },
      { internalType: 'uint256', name: 'minTradingFee',  type: 'uint256' },
      { internalType: 'uint256', name: 'launchTime',     type: 'uint256' },
      { internalType: 'uint256', name: 'offers',         type: 'uint256' },
      { internalType: 'uint256', name: 'maxOffers',      type: 'uint256' },
      { internalType: 'uint256', name: 'funds',          type: 'uint256' },
      { internalType: 'uint256', name: 'maxFunds',       type: 'uint256' },
      { internalType: 'bool',    name: 'liquidityAdded', type: 'bool'    },
    ],
    stateMutability: 'view',
    type: 'function',
  },
] as const;
