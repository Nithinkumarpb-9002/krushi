const crops = ['Cotton', 'Rice', 'Wheat', 'Maize', 'Soybean']
const marketPrices = {
  Cotton: { Lasalgaon: 7120, Nashik: 6980, Pune: 6840 },
  Rice: { Lasalgaon: 2650, Nashik: 2540, Pune: 2600 },
  Wheat: { Lasalgaon: 2425, Nashik: 2350, Pune: 2390 },
  Maize: { Lasalgaon: 2210, Nashik: 2140, Pune: 2180 },
  Soybean: { Lasalgaon: 4850, Nashik: 4720, Pune: 4780 },
}
const markets = [
  { name: 'Lasalgaon', distance: 12 },
  { name: 'Nashik', distance: 28 },
  { name: 'Pune', distance: 68 },
]
const seedPricesPerKg = {
  Cotton: 850,
  Rice: 75,
  Wheat: 55,
  Maize: 180,
  Soybean: 120,
}

function requiredText(values, key) {
  const text = String(values[key] || '').trim()
  if (!text) throw new Error(`${key} is required`)
  return text
}

function positiveNumber(values, key, { allowZero = false } = {}) {
  const number = Number(values[key])
  if (!Number.isFinite(number) || (allowZero ? number < 0 : number <= 0)) {
    throw new Error(`${key} must be ${allowZero ? 'zero or greater' : 'greater than zero'}`)
  }
  return number
}

function selectedCrop(values) {
  const crop = requiredText(values, 'Crop')
  if (!crops.includes(crop)) throw new Error('Choose a supported crop')
  return crop
}

function classifySymptoms(symptoms) {
  const text = symptoms.toLowerCase()
  if (/hole|chew|caterpillar|insect|aphid|sticky|web|mite|bug/.test(text)) {
    return {
      title: 'Possible insect or pest damage',
      items: [
        'Inspect leaf undersides and nearby stems for insects or eggs.',
        'For a small affected area, remove pests by hand and protect beneficial insects.',
        'Ask a local agriculture extension officer before selecting a control product.',
      ],
    }
  }
  if (/spot|mold|mould|fung|rust|lesion|powder/.test(text)) {
    return {
      title: 'Possible fungal-like leaf symptoms',
      items: [
        'Remove badly affected leaves and avoid working with wet foliage.',
        'Improve airflow and avoid overhead irrigation where practical.',
        'Get a local diagnosis before applying a fungicide; follow its crop label.',
      ],
    }
  }
  if (/yellow|wilt|dry|pale|curl/.test(text)) {
    return {
      title: 'Possible water or nutrient stress',
      items: [
        'Check soil moisture and drainage before changing irrigation.',
        'Use a soil test before adding fertilizer; symptoms alone cannot identify a deficiency.',
        'If damage spreads, ask an agricultural extension officer to inspect the crop.',
      ],
    }
  }
  return {
    title: 'Cause is unclear from the description',
    items: [
      'Record when symptoms started and whether they are spreading.',
      'Inspect multiple plants and the underside of leaves.',
      'Share clear photos with a local agriculture extension officer for diagnosis.',
    ],
  }
}

function nutrientBand(value, low, high) {
  if (value < low) return 'Low'
  if (value > high) return 'High'
  return 'Moderate'
}

export function getModuleDemoResult(name, values) {
  if (name === 'Disease & Pest') {
    const crop = requiredText(values, 'Affected crop')
    const symptoms = requiredText(values, 'Visible symptoms')
    const match = classifySymptoms(symptoms)
    return {
      title: `${match.title} in ${crop}`,
      score: 'Sample symptom check',
      items: [...match.items, 'This tool does not confirm a disease or replace an expert diagnosis.'],
    }
  }

  if (name === 'Trusted Medicine Advisor') {
    const crop = selectedCrop(values)
    const condition = requiredText(values, 'Disease or pest')
    return {
      title: `Treatment safety for ${crop}`,
      score: 'Safety checklist',
      items: [
        `Condition entered: ${condition}`,
        'Confirm the cause before treating; similar symptoms can have different causes.',
        'Use only locally registered products whose label lists this crop and target pest.',
        'Follow the product label, protective equipment and harvest-interval directions.',
        'Ask a qualified local agriculture adviser before applying a pesticide.',
      ],
    }
  }

  if (name === 'Soil Analysis') {
    const nitrogen = positiveNumber(values, 'Nitrogen (kg/acre)', { allowZero: true })
    const phosphorus = positiveNumber(values, 'Phosphorus (kg/acre)', { allowZero: true })
    const potassium = positiveNumber(values, 'Potassium (kg/acre)', { allowZero: true })
    const ph = Number(values['Soil pH'])
    if (!Number.isFinite(ph) || ph < 3 || ph > 10) throw new Error('Soil pH must be between 3 and 10')
    const bands = {
      nitrogen: nutrientBand(nitrogen, 40, 100),
      phosphorus: nutrientBand(phosphorus, 20, 60),
      potassium: nutrientBand(potassium, 80, 180),
    }
    const concerns = Object.entries(bands).filter(([, band]) => band !== 'Moderate').length + (ph < 5.5 || ph > 8.5 ? 1 : 0)
    return {
      title: concerns === 0 ? 'Sample soil profile looks balanced' : 'Sample soil profile needs review',
      score: `${Math.max(40, 100 - concerns * 15)}/100 demo score`,
      items: [
        `Nitrogen: ${bands.nitrogen} (${nitrogen} kg/acre)`,
        `Phosphorus: ${bands.phosphorus} (${phosphorus} kg/acre)`,
        `Potassium: ${bands.potassium} (${potassium} kg/acre)`,
        `Soil pH: ${ph} (${ph < 5.5 ? 'acidic range' : ph > 8.5 ? 'alkaline range' : 'near-neutral range'})`,
        'Illustrative bands only; use a laboratory soil test for fertilizer decisions.',
      ],
    }
  }

  if (name === 'Daily Health') {
    const stage = requiredText(values, 'Crop stage')
    const condition = requiredText(values, 'Health condition')
    const notes = String(values['Field notes'] || '').trim()
    return {
      title: 'Daily crop check recorded',
      score: new Date().toLocaleDateString('en-IN'),
      items: [
        `Growth stage: ${stage}`,
        `Reported condition: ${condition}`,
        notes ? `Field note: ${notes}` : 'No additional field notes entered.',
        'Compare records over time and investigate changes early.',
      ],
    }
  }

  if (name === 'Mandi Prices') {
    const crop = selectedCrop(values)
    const city = requiredText(values, 'Mandi city')
    const price = marketPrices[crop][city] || marketPrices[crop].Nashik
    return {
      title: `Sample ${crop} mandi rate · ${city}`,
      score: `₹${price.toLocaleString('en-IN')}/quintal`,
      items: [
        `Indicative demo rate for ${crop} in ${city}: ₹${price.toLocaleString('en-IN')}/quintal.`,
        'This is sample data, not a live quote. Confirm today’s rate with the mandi.',
      ],
    }
  }

  if (name === 'Seed Prices') {
    const variety = requiredText(values, 'Seed type')
    if (!Object.hasOwn(seedPricesPerKg, variety)) throw new Error('Choose a supported seed type')
    const quantity = positiveNumber(values, 'Quantity (kg)')
    const basePrice = seedPricesPerKg[variety]
    const suppliers = [
      { name: 'Local co-operative (sample)', multiplier: 1 },
      { name: 'Agri retailer (sample)', multiplier: 1.08 },
      { name: 'Online supplier (sample)', multiplier: 1.14 },
    ].map((supplier) => ({
      ...supplier,
      total: Math.round(basePrice * quantity * supplier.multiplier),
    }))
    suppliers.sort((a, b) => a.total - b.total)
    return {
      title: `Sample ${variety} seed comparison`,
      score: `From ₹${suppliers[0].total.toLocaleString('en-IN')}`,
      items: [
        ...suppliers.map((supplier) => `${supplier.name}: ₹${supplier.total.toLocaleString('en-IN')} for ${quantity} kg`),
        'Sample prices only; check variety, certification, germination rate and local availability.',
      ],
    }
  }

  if (name === 'Market Compare') {
    const crop = selectedCrop(values)
    const radius = positiveNumber(values, 'Search radius (km)')
    const candidates = markets
      .filter((market) => market.distance <= radius)
      .map((market) => {
        const price = marketPrices[crop][market.name]
        const estimatedTransport = Math.round(market.distance * 3)
        return { ...market, price, estimatedTransport, net: price - estimatedTransport }
      })
      .sort((a, b) => b.net - a.net)
    if (candidates.length === 0) {
      return {
        title: 'No sample market within this radius',
        score: `${radius} km`,
        items: ['Increase the search radius to include more demo markets.'],
      }
    }
    return {
      title: `Best sample net return: ${candidates[0].name}`,
      score: `₹${candidates[0].net.toLocaleString('en-IN')}/quintal`,
      items: candidates.map((market) =>
        `${market.name}: ₹${market.price.toLocaleString('en-IN')}/q, ${market.distance} km away, about ₹${market.estimatedTransport}/q transport; estimated net ₹${market.net.toLocaleString('en-IN')}/q`
      ).concat('Distances, prices and transport estimates are demo data.'),
    }
  }

  if (name === 'Profit AI') {
    const crop = selectedCrop(values)
    const yieldQuintals = positiveNumber(values, 'Expected yield (q)')
    const price = positiveNumber(values, 'Mandi price (₹/q)')
    const investment = positiveNumber(values, 'Total investment (₹)', { allowZero: true })
    const revenue = Math.round(yieldQuintals * price)
    const netProfit = revenue - investment
    const returnPercent = investment === 0 ? null : Math.round((netProfit / investment) * 100)
    const breakEvenYield = investment === 0 ? 0 : Math.ceil(investment / price)
    return {
      title: `${crop} profit estimate`,
      score: `${netProfit < 0 ? 'Loss' : 'Profit'} ₹${Math.abs(netProfit).toLocaleString('en-IN')}`,
      items: [
        `Estimated revenue: ₹${revenue.toLocaleString('en-IN')}`,
        `Investment: ₹${investment.toLocaleString('en-IN')}`,
        `Estimated net: ₹${netProfit.toLocaleString('en-IN')}`,
        `Break-even yield: ${breakEvenYield} quintals`,
        returnPercent === null ? 'ROI is unavailable when investment is zero.' : `Estimated ROI: ${returnPercent}%`,
        'This is a scenario calculator, not a guaranteed return.',
      ],
    }
  }

  throw new Error(`No demo flow is configured for ${name}`)
}

export function getMandiCities() {
  return markets.map(({ name }) => name)
}
