export const cropInvestmentBase = {
  Cotton: [4200, 3600, 2200, 4800, 5200, 4500, 3800, 6500, 3000, 2200],
  Rice: [4800, 2800, 1800, 6200, 4600, 3900, 4200, 5800, 3200, 2800],
  Wheat: [4000, 3000, 1800, 4200, 4800, 3200, 3600, 5200, 2800, 2400],
  Maize: [3800, 2600, 1700, 3900, 4300, 3600, 3200, 4800, 2600, 2100],
  Soybean: [3900, 3300, 1900, 4100, 4400, 3800, 3500, 5000, 2700, 2200],
}

export const investmentStages = [
  ['Land preparation', 'Ploughing, leveling and field preparation'],
  ['Seeds', 'Quality seed purchase'],
  ['Sowing', 'Seed sowing and initial labor'],
  ['Irrigation', 'Pump operation, canals and water management'],
  ['Fertilizer', 'Basal and split fertilizer application'],
  ['Crop protection', 'Pesticides, fungicides and spraying'],
  ['Weeding', 'Manual or mechanical weed control'],
  ['Harvesting', 'Cutting, collection and initial handling'],
  ['Transport', 'Transport to the mandi or local market'],
  ['Post-harvest', 'Storage, drying and packaging'],
]

const cropMarketData = {
  Rice: { profit: 128, market: '₹2,650/q', risk: 'Low' },
  Wheat: { profit: 96, market: '₹2,425/q', risk: 'Low' },
  Cotton: { profit: 142, market: '₹7,120/q', risk: 'Medium' },
  Maize: { profit: 88, market: '₹2,210/q', risk: 'Low' },
  Soybean: { profit: 108, market: '₹4,850/q', risk: 'Medium' },
}

export function recommendCrops({ season, soil, ph, budget }) {
  let ranked = [
    ['Cotton', 94, 'Strong market demand and suitable season'],
    ['Soybean', 88, 'Good fit for black soil and available water'],
    ['Rice', 82, 'Reliable yield with a moderate initial investment'],
  ]

  if (season === 'Rabi') {
    ranked = [
      ['Wheat', 93, 'Excellent seasonal match and established market'],
      ['Soybean', 78, 'Possible, but Rabi suitability is moderate'],
      ['Maize', 74, 'Good return with flexible sowing window'],
    ]
  } else if (soil === 'Sandy Soil') {
    ranked = [
      ['Maize', 86, 'Performs well in sandy, free-draining soil'],
      ['Cotton', 84, 'Tolerates sandy soils with irrigation support'],
      ['Soybean', 76, 'Moderate suitability with nutrient management'],
    ]
  }

  if (ph < 5.5 || ph > 8) {
    ranked = ranked.map(([crop, score, reason], index) => [
      crop,
      Math.max(55, score - 8 - index),
      `${reason}; soil pH needs correction`,
    ])
  }
  if (budget < 40000) {
    ranked = ranked.map(([crop, score, reason]) => [
      crop,
      score - 4,
      `${reason}; keep input costs under ₹40,000`,
    ])
  }

  return ranked.map(([name, score, reason]) => ({
    name,
    score,
    reason,
    season: name === 'Wheat' ? 'Rabi' : 'Kharif',
    ...cropMarketData[name],
  }))
}

export function buildInvestmentPlan(crop, acres) {
  const costs = cropInvestmentBase[crop]
  if (!costs) throw new RangeError('Unsupported crop')
  if (!Number.isFinite(acres) || acres <= 0 || acres > 10000) {
    throw new RangeError('Field size must be greater than 0 and no more than 10,000 acres')
  }

  const stages = investmentStages.map(([stage, description], index) => ({
    stage,
    description,
    amount: Math.round(costs[index] * acres),
  }))
  return {
    crop,
    acres,
    stages,
    total: stages.reduce((sum, stage) => sum + stage.amount, 0),
    isEstimate: true,
  }
}
