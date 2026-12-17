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

export function recommendCrops({ season, soil, ph, budget, water }) {
  const seasonScores = {
    Kharif: { Cotton: 88, Soybean: 84, Rice: 80, Maize: 78, Wheat: 55 },
    Rabi: { Wheat: 93, Maize: 82, Soybean: 76, Rice: 70, Cotton: 55 },
    Zaid: { Maize: 88, Rice: 80, Soybean: 70, Cotton: 66, Wheat: 55 },
  }
  const soilAdjustments = {
    'Black Soil': { Cotton: 7, Soybean: 5, Wheat: 2 },
    'Red Soil': { Soybean: 5, Maize: 4, Cotton: 3, Rice: -6 },
    'Alluvial Soil': { Rice: 8, Wheat: 6, Maize: 4, Soybean: 1 },
    'Sandy Soil': { Maize: 8, Cotton: 4, Soybean: -2, Rice: -8 },
    'Clay Soil': { Rice: 5, Wheat: 3, Cotton: -1, Maize: -3, Soybean: -2 },
  }
  const waterAdjustments = {
    Good: { Rice: 3 },
    Moderate: {},
    Limited: { Rice: -14, Cotton: -3, Maize: 2, Soybean: 2 },
    'Rain-fed': { Rice: -16, Cotton: -4, Maize: 3, Soybean: 3 },
  }
  const seasonName = seasonScores[season] ? season : 'Kharif'
  const soilName = soilAdjustments[soil] ? soil : 'Black Soil'
  const waterName = waterAdjustments[water] ? water : 'Good'
  const scores = seasonScores[seasonName]
  const soilEffects = soilAdjustments[soilName]
  const waterEffects = waterAdjustments[waterName]

  return Object.entries(scores)
    .map(([name, baseScore]) => {
      let score = baseScore + (soilEffects[name] || 0) + (waterEffects[name] || 0)
      const reasons = [`${seasonName} season, ${soilName.toLowerCase()} and ${waterName.toLowerCase()} water fit`]
      if (ph < 5.5 || ph > 8) {
        score -= 8
        reasons.push('soil pH needs correction')
      }
      if (budget < 40000) {
        score -= 4
        reasons.push('consider lower-cost inputs')
      }
      return {
        name,
        score: Math.max(40, Math.min(98, score)),
        reason: reasons.join('; '),
        season: seasonName,
        ...cropMarketData[name],
      }
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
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
