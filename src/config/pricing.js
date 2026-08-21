// Pinned pricing constants — every number here is covered by tests/cost.test.js.
// Nowhere else in the codebase should a raw price appear.
export const pricing = {
  apiCallCostPerUnit: 0.001, // $0.001 per API call

  aiToken: {
    input: 0.000003,        // $3 / 1M input tokens
    cachedInput: 0.00000075, // $0.75 / 1M cached-input tokens — cheaper than fresh input
    output: 0.000015,        // $15 / 1M output tokens
    // Reasoning tokens are billed at the OUTPUT rate — intentionally no separate constant.
  },
};
