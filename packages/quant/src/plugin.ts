import { quantBacktest, quantData, quantStrategies } from "./tools.js"

const server = async () => ({
  tool: {
    quant_strategies: quantStrategies,
    quant_data: quantData,
    quant_backtest: quantBacktest,
  },
})

export default { id: "opencode-quant", server }