import { useEffect, useMemo, useRef, useState } from 'react'
import { apiRequest } from './api.js'
import { getMandiCities, getModuleDemoResult } from './moduleDemos.js'
import './App.css'

const modules = [
  ['Crop Advisor', 'Crop suggestions', '🌾'],
  ['Crop Scan', 'Image health check', '🔎'],
  ['Disease & Pest', 'Early detection', '🦠'],
  ['Weather', 'Local forecasts', '🌦️'],
  ['Smart Phone Notifications', 'Timely reminders', '🔔'],
  ['Fertilizer', 'NPK guidance', '🧪'],
  ['Trusted Medicine Advisor', 'Safe treatment checks', '💊'],
  ['Soil Analysis', 'Soil health report', '🪨'],
  ['Daily Health', 'Crop monitoring', '📈'],
  ['Mandi Prices', 'Live market rates', '🏷️'],
  ['Seed Prices', 'Compare seed cost', '🌱'],
  ['Market Compare', 'Nearby markets', '📍'],
  ['Investment', 'Cost calculator', '₹'],
  ['Profit AI', 'Revenue forecast', '📊'],
]

async function analyzeLeafImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = 120
        canvas.height = 120
        const context = canvas.getContext('2d', { willReadFrequently: true })
        if (!context) throw new Error('Canvas analysis is unavailable')
        context.drawImage(image, 0, 0, 120, 120)
        const pixels = context.getImageData(0, 0, 120, 120).data
        let brown = 0
        let yellow = 0
        let dark = 0
        for (let i = 0; i < pixels.length; i += 16) {
          const r = pixels[i]
          const g = pixels[i + 1]
          const b = pixels[i + 2]
          if (r > g * 1.05 && r > b * 1.15) brown++
          if (r > 115 && g > 95 && b < r * 0.75) yellow++
          if (r + g + b < 190) dark++
        }
        resolve(brown + yellow + dark > 13 ? 'damaged' : 'healthy')
      } catch {
        reject(new Error('Could not analyze this scan. Try capturing the image again.'))
      }
    }
    image.onerror = () => reject(new Error('Could not read the captured image. Try scanning it again.'))
    image.src = dataUrl
  })
}

const moduleCopy = {
  'Crop Scan': {
    fields: [['Crop name', 'text']],
    action: 'Analyze Scanned Leaf',
    heading: 'Scan crop health with your camera',
    description: 'Run a prototype leaf screening with your camera. It is not a disease diagnosis.',
  },
  'Disease & Pest': {
    fields: [['Affected crop', 'select'], ['Visible symptoms', 'text']],
    action: 'Identify Problem',
    heading: 'Disease and pest detection',
    description: 'Enter symptoms for a sample symptom-based suggestion, not a medical diagnosis.',
  },
  'Weather': {
    fields: [],
    action: 'Refresh My Location',
    heading: 'Weather intelligence',
    description: 'Get a local forecast and farming precautions for the selected period.',
  },
  'Smart Phone Notifications': {
    fields: [['Notification type', 'select'], ['Notification time', 'time']],
    action: 'Schedule Reminder',
    heading: 'Schedule a farm notification',
    description: 'Schedule a browser reminder while KRUSHI remains open on this device.',
  },
  'Fertilizer': {
    fields: [['Crop', 'select'], ['Field size (acre)', 'number']],
    action: 'Find Best Fertilizer',
    heading: 'Fertilizer scan & estimate',
    description: 'Scan the crop or soil for sample fertilizer guidance, estimated cost and a nearby shop search.',
  },
  'Trusted Medicine Advisor': {
    fields: [['Crop', 'select'], ['Disease or pest', 'text']],
    action: 'Find Safe Treatment',
    heading: 'Trusted medicine advisor',
    description: 'Compare commonly used treatments and safety precautions.',
  },
  'Soil Analysis': {
    fields: [['Nitrogen (kg/acre)', 'number'], ['Phosphorus (kg/acre)', 'number'], ['Potassium (kg/acre)', 'number'], ['Soil pH', 'number']],
    action: 'Analyze Soil',
    heading: 'Understand your soil health',
    description: 'Review nutrient levels and receive soil improvement recommendations.',
  },
  'Daily Health': {
    fields: [['Crop stage', 'select'], ['Health condition', 'select'], ['Field notes', 'text']],
    action: 'Save Daily Record',
    heading: 'Daily crop health monitoring',
    description: 'Record field observations and track crop progress over time.',
  },
  'Mandi Prices': {
    fields: [['Crop', 'select'], ['Mandi city', 'select']],
    action: 'Check Mandi Price',
    heading: 'Latest mandi price checker',
    description: 'Compare today’s indicative market price and recent trend.',
  },
  'Seed Prices': {
    fields: [['Seed type', 'select'], ['Quantity (kg)', 'number']],
    action: 'Compare Seed Prices',
    heading: 'Compare seed suppliers',
    description: 'Estimate seed cost across nearby suppliers and varieties.',
  },
  'Market Compare': {
    fields: [['Crop', 'select'], ['Search radius (km)', 'number']],
    action: 'Compare Nearby Markets',
    heading: 'Find the best nearby market',
    description: 'Compare distance, price and transport cost for local markets.',
  },
  'Investment': {
    fields: [['Crop', 'select'], ['Field size (acre)', 'number']],
    action: 'Calculate Investment',
    heading: 'Farm investment calculator',
    description: 'Calculate the total investment required before sowing.',
  },
  'Profit AI': {
    fields: [['Crop', 'select'], ['Expected yield (q)', 'number'], ['Mandi price (₹/q)', 'number'], ['Total investment (₹)', 'number']],
    action: 'Predict Profit',
    heading: 'AI profit prediction',
    description: 'Estimate revenue, profit and break-even yield for the selected crop.',
  },
}

const selectDefaults = {
  'Affected crop': 'Cotton',
  'Crop': 'Cotton',
  'Crop stage': 'Vegetative',
  'Health condition': 'Healthy',
  'Mandi city': 'Lasalgaon',
  'Notification type': 'Weather alerts',
  'Seed type': 'Cotton',
}

function App() {
  const [active, setActive] = useState('Crop Advisor')
  const [form, setForm] = useState({
    location: 'Nashik, Maharashtra',
    soil: 'Black Soil',
    ph: '7',
    water: 'Good',
    budget: '50000',
    season: 'Kharif',
  })
  const [results, setResults] = useState(null)
  const [advisorError, setAdvisorError] = useState('')
  const [advisorNotice, setAdvisorNotice] = useState('')
  const [advisorLoading, setAdvisorLoading] = useState(false)
  const [moduleValues, setModuleValues] = useState({})
  const [moduleResult, setModuleResult] = useState(null)
  const [moduleError, setModuleError] = useState('')
  const [recentRecords, setRecentRecords] = useState([])
  const [scanImage, setScanImage] = useState('')
  const [scanStatus, setScanStatus] = useState('')
  const [investmentPlan, setInvestmentPlan] = useState([])
  const [investmentPlanId, setInvestmentPlanId] = useState(null)
  const [investmentSaveState, setInvestmentSaveState] = useState('')
  const [savedInvestmentPlans, setSavedInvestmentPlans] = useState([])
  const [cameraState, setCameraState] = useState('idle')
  const [cameraError, setCameraError] = useState('')
  const [location, setLocation] = useState(null)
  const [weatherInfo, setWeatherInfo] = useState(null)
  const [apiStatus, setApiStatus] = useState('Checking')
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)
  const notificationTimersRef = useRef(new Set())
  const weather = useMemo(() => ({ temp: '28°C', rain: '72%', humidity: '68%' }), [])

  const update = (event) => setForm({ ...form, [event.target.name]: event.target.value })
  const saveRecord = async (type, payload) => {
    const record = await apiRequest('/api/records', {
      method: 'POST',
      body: JSON.stringify({ type, payload }),
    })
    setRecentRecords((records) => [record, ...records].slice(0, 6))
    return record
  }

  useEffect(() => {
    let activeRequest = true
    apiRequest('/api/health')
      .then(() => {
        if (activeRequest) setApiStatus('Connected')
      })
      .catch(() => {
        if (activeRequest) setApiStatus('Offline')
      })
    return () => {
      activeRequest = false
    }
  }, [])

  useEffect(() => {
    if (active !== 'Investment') return
    let activeRequest = true
    apiRequest('/api/investment-plans')
      .then(({ plans }) => {
        if (activeRequest) setSavedInvestmentPlans(plans)
      })
      .catch((error) => {
        if (activeRequest) setModuleError(`Saved plans could not be loaded: ${error.message}`)
      })
    return () => {
      activeRequest = false
    }
  }, [active])

  useEffect(() => {
    const recordType = {
      'Crop Scan': 'crop-scan',
      Fertilizer: 'crop-scan',
      'Daily Health': 'daily-health',
      'Smart Phone Notifications': 'alert',
      Weather: 'module-result',
    }[active]
    if (!recordType) return
    let activeRequest = true
    apiRequest(`/api/records?type=${recordType}`)
      .then(({ records }) => {
        const matchingRecords = ['Weather', 'Crop Scan', 'Fertilizer'].includes(active)
          ? records.filter((record) => record.payload.module === active)
          : records
        if (activeRequest) setRecentRecords(matchingRecords.slice(0, 6))
      })
      .catch((error) => {
        if (activeRequest) setModuleError(`Recent records could not be loaded: ${error.message}`)
      })
    return () => {
      activeRequest = false
    }
  }, [active])

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    setCameraState('idle')
  }

  const startCamera = async () => {
    setCameraError('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera is not supported in this browser.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }
      setCameraState('live')
    } catch {
      setCameraError('Camera permission is required. Allow camera access and try again.')
    }
  }

  const captureScan = () => {
    if (!videoRef.current || cameraState !== 'live') return
    const canvas = canvasRef.current
    canvas.width = videoRef.current.videoWidth
    canvas.height = videoRef.current.videoHeight
    const context = canvas.getContext('2d')
    context.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height)
    setScanImage(canvas.toDataURL('image/jpeg', 0.92))
    setScanStatus('')
  }

  useEffect(() => {
    if (active !== 'Weather') return
    let isCurrent = true
    const fallback = { latitude: 19.9975, longitude: 73.7898, label: 'Nashik, Maharashtra' }
    const loadWeather = async (coords, label) => {
      if (!isCurrent) return
      setLocation({ ...coords, label })
      setWeatherInfo({ status: 'Locating weather...' })
      let result
      try {
        const query = new URLSearchParams({
          latitude: String(coords.latitude),
          longitude: String(coords.longitude),
        })
        const data = await apiRequest(`/api/weather?${query}`)
        if (!isCurrent) return
        setWeatherInfo({
          status: 'Live',
          temperature: Math.round(data.current.temperature_2m),
          humidity: data.current.relative_humidity_2m,
          rain: data.current.precipitation,
          rainChance: data.daily.precipitation_probability_max?.[0],
        })
        result = {
          title: `${label} weather`,
          score: `${Math.round(data.current.temperature_2m)}°C`,
          items: [
            `Humidity: ${data.current.relative_humidity_2m}%`,
            `Rain now: ${data.current.precipitation} mm`,
            `Today's rain chance: ${data.daily.precipitation_probability_max?.[0] ?? 0}%`,
            data.daily.precipitation_probability_max?.[0] > 60
              ? 'Plan spraying or fertilizer application after the rain.'
              : 'Weather is suitable for routine field operations.',
          ],
        }
      } catch {
        if (!isCurrent) return
        setWeatherInfo({ status: 'Fallback' })
        result = {
          title: `${label} weather`,
          score: 'Sample 28°C',
          items: ['Humidity: 68%', 'Rain chance: 72%', 'Avoid spraying during heavy rain', 'Live forecast is unavailable; these values are sample data.'],
        }
      }
      if (!isCurrent) return
      setModuleResult(result)
      try {
        await saveRecord('module-result', { module: 'Weather', location: label, result })
      } catch (error) {
        setModuleError(`Weather result could not be saved: ${error.message}`)
      }
    }

    if (!navigator.geolocation) {
      loadWeather(fallback, fallback.label)
      return () => {
        isCurrent = false
      }
    }
    navigator.geolocation.getCurrentPosition(
      (position) => loadWeather({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      }, 'Your current location'),
      () => loadWeather(fallback, fallback.label),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 300000 }
    )
    return () => {
      isCurrent = false
    }
  }, [active])

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    notificationTimersRef.current.forEach((timer) => window.clearTimeout(timer))
  }, [])

  const analyze = async (event) => {
    event.preventDefault()
    setAdvisorLoading(true)
    setAdvisorError('')
    setAdvisorNotice('')
    setResults(null)
    try {
      const response = await apiRequest('/api/recommendations/crops', {
        method: 'POST',
        body: JSON.stringify({ ...form, ph: Number(form.ph), budget: Number(form.budget) }),
      })
      setResults(response.recommendations)
      setAdvisorNotice(response.disclaimer)
    } catch (error) {
      setAdvisorError(`Could not get crop recommendations: ${error.message}`)
    } finally {
      setAdvisorLoading(false)
    }
  }

  const updateModule = (event) => {
    setModuleError('')
    setModuleValues({ ...moduleValues, [event.target.name]: event.target.value })
  }

  const saveInvestmentPlan = async () => {
    if (!investmentPlanId) return
    setInvestmentSaveState('Saving...')
    try {
      const saved = await apiRequest(`/api/investment-plans/${investmentPlanId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          stages: investmentPlan.map(({ stage, amount }) => ({ stage, amount: Number(amount) })),
        }),
      })
      setInvestmentPlan(saved.stages)
      setSavedInvestmentPlans((plans) => plans.map((plan) => plan.id === saved.id ? { ...plan, ...saved } : plan))
      setInvestmentSaveState('Saved to this device')
    } catch (error) {
      setInvestmentSaveState(`Could not save changes: ${error.message}`)
    }
  }

  const loadInvestmentPlan = (plan) => {
    setInvestmentPlanId(plan.id)
    setInvestmentPlan(plan.stages)
    setModuleValues({
      ...moduleValues,
      Crop: plan.crop,
      'Field size (acre)': String(plan.acres),
    })
    setInvestmentSaveState('Saved')
    setModuleResult({
      title: `${plan.crop} investment estimate`,
      score: `₹${plan.total.toLocaleString('en-IN')} total`,
      items: [`${plan.stages.length} cost stages`, `Field size: ${plan.acres} acre${plan.acres === 1 ? '' : 's'}`, 'Edit amounts and save when ready.'],
    })
  }

  const runModule = async (event) => {
    event.preventDefault()
    setModuleError('')
    const name = active
    const value = (key) => moduleValues[key] || ''

    if (name === 'Weather') {
      if (!navigator.geolocation) {
        setModuleResult({
          title: 'Location unavailable',
          score: 'Nashik fallback',
          items: ['Enable location access for accurate local weather', 'Demo weather: 28°C, 72% rain chance'],
        })
        return
      }
      setModuleResult({ title: 'Updating current location...', score: 'Locating', items: ['Reading your GPS position', 'Loading the latest forecast'] })
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const latitude = position.coords.latitude
          const longitude = position.coords.longitude
          setLocation({ latitude, longitude, label: 'Your current location' })
          try {
            const query = new URLSearchParams({ latitude: String(latitude), longitude: String(longitude) })
            const data = await apiRequest(`/api/weather?${query}`)
            setModuleResult({
              title: 'Current location weather',
              score: `${Math.round(data.current.temperature_2m)}°C`,
              items: [
                `Humidity: ${data.current.relative_humidity_2m}%`,
                `Rain now: ${data.current.precipitation} mm`,
                `Today's rain chance: ${data.daily.precipitation_probability_max?.[0] ?? 0}%`,
                'Weather data refreshes from your GPS position',
              ],
            })
          } catch {
            setModuleResult({
              title: 'Current location weather',
              score: '28°C',
              items: ['Humidity: 68%', 'Rain chance: 72%', 'Live weather could not be reached', 'Use the fallback guidance for field planning'],
            })
          }
        },
        () => setModuleResult({
          title: 'Location access is blocked',
          score: 'Nashik fallback',
          items: ['Allow location permission in browser settings', 'Fallback weather: 28°C and 72% rain chance'],
        }),
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 300000 }
      )
      return
    }

    if (name === 'Smart Phone Notifications') {
      if (typeof window.Notification === 'undefined') {
        setModuleError('This browser does not support desktop notifications.')
        return
      }
      const notificationType = value('Notification type') || 'Weather alerts'
      const time = value('Notification time')
      const permission = window.Notification.permission === 'default'
        ? await window.Notification.requestPermission()
        : window.Notification.permission
      if (permission !== 'granted') {
        setModuleError('Notification permission was not granted. Allow it in your browser settings to schedule a reminder.')
        return
      }
      const [hours, minutes] = time.split(':').map(Number)
      const scheduledAt = new Date()
      scheduledAt.setHours(hours, minutes, 0, 0)
      if (scheduledAt <= new Date()) scheduledAt.setDate(scheduledAt.getDate() + 1)
      const delay = scheduledAt.getTime() - Date.now()
      const timer = window.setTimeout(() => {
        try {
          new window.Notification(`KRUSHI: ${notificationType}`, {
            body: 'Your scheduled farm reminder is due.',
          })
        } catch (error) {
          setModuleError(`Reminder could not be displayed: ${error.message}`)
        } finally {
          notificationTimersRef.current.delete(timer)
        }
      }, delay)
      notificationTimersRef.current.add(timer)
      const result = {
        title: 'Farm reminder scheduled',
        score: scheduledAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        items: [
          `Reminder: ${notificationType}`,
          `Scheduled for ${scheduledAt.toLocaleString()}.`,
          'Keep this browser tab open; this demo reminder does not run after the app closes.',
        ],
      }
      setModuleResult(result)
      try {
        await saveRecord('alert', { notificationType, scheduledAt: scheduledAt.toISOString(), result })
      } catch (error) {
        setModuleError(`Reminder is scheduled for this session, but could not be saved: ${error.message}`)
      }
      return
    }

    if (name === 'Crop Scan' || name === 'Fertilizer') {
      if (!scanImage) {
        setModuleResult({
          title: 'Camera scan required',
          score: 'Waiting',
          items: ['Start the camera and capture a clear leaf or soil image', 'Use good daylight and keep the plant in focus'],
        })
        return
      }

      setScanStatus('Analyzing')
      let status
      try {
        status = await analyzeLeafImage(scanImage)
      } catch (error) {
        setScanStatus('')
        setModuleError(error.message)
        return
      }
      setScanStatus(status)
      const cropName = (value(name === 'Crop Scan' ? 'Crop name' : 'Crop') || 'Crop').trim()
      let result
      if (name === 'Crop Scan' && status === 'damaged') {
        result = {
          title: `${cropName} may show leaf stress`,
          score: 'Prototype screening',
          items: [
            'Possible discoloration or damage detected; this is not a disease diagnosis.',
            'Check both sides of several leaves and compare with unaffected plants.',
            'Remove severely damaged leaves and avoid overwatering.',
            'Ask a local agriculture extension officer before using crop medicines.',
            'Use any product only when its label lists your crop and follow label directions.',
          ],
        }
      } else if (name === 'Crop Scan') {
        result = {
          title: `${cropName} looks healthy`,
          score: 'Prototype screening',
          items: [
            'No obvious discoloration pattern detected in this scan.',
            'Keep a consistent irrigation schedule and avoid waterlogging.',
            'Maintain soil health with a soil-test-based nutrient plan.',
            'Check plants weekly; this camera check cannot rule out disease.',
          ],
        }
      } else {
        const acres = Math.max(0.1, Number(value('Field size (acre)')) || 1)
        const estimatedPrice = status === 'damaged' ? 920 : 780
        const locationLabel = location?.label || 'your current area'
        const mapsQuery = encodeURIComponent(`agriculture fertilizer shop near ${locationLabel}`)
        result = {
          title: `Sample fertilizer plan for ${cropName}`,
          score: status === 'damaged' ? 'Review crop stress first' : 'Health support',
          items: [
            `Example product: ${status === 'damaged' ? 'balanced NPK fertilizer' : 'soil-test-based NPK + organic matter'}`,
            `Example price: ₹${Math.round(estimatedPrice * acres).toLocaleString('en-IN')} for ${acres} acre${acres === 1 ? '' : 's'}; confirm local prices`,
            'Confirm crop, growth stage and soil test before buying or applying.',
            'Suggestions and prices are examples, not verified product endorsements or live inventory.',
          ],
          link: {
            href: `https://www.google.com/maps/search/?api=1&query=${mapsQuery}`,
            label: 'Search nearby fertilizer shops on Maps',
          },
        }
      }
      setModuleResult(result)
      try {
        await saveRecord('crop-scan', { crop: cropName, status, module: name, result })
      } catch (error) {
        setModuleError(`Scan result could not be saved: ${error.message}`)
      }
      return
    }

    if (name === 'Investment') {
      const cropName = value('Crop') || 'Cotton'
      const acres = Number(value('Field size (acre)')) || 1
      try {
        const plan = await apiRequest('/api/investment-plans', {
          method: 'POST',
          body: JSON.stringify({ crop: cropName, acres }),
        })
        setInvestmentPlanId(plan.id)
        setInvestmentPlan(plan.stages)
        setInvestmentSaveState('Saved')
        setSavedInvestmentPlans((plans) => [plan, ...plans.filter((saved) => saved.id !== plan.id)].slice(0, 25))
        setModuleResult({
          title: `${cropName} investment estimate`,
          score: `₹${plan.total.toLocaleString('en-IN')} total`,
          items: [
            `${plan.stages.length} cost stages from land preparation through post-harvest`,
            `Field size: ${plan.acres} acre${plan.acres === 1 ? '' : 's'}`,
            'These are sample estimates; adjust them to local costs.',
          ],
        })
      } catch (error) {
        setModuleError(`Could not create investment plan: ${error.message}`)
      }
      return
    }

    let result
    try {
      result = getModuleDemoResult(name, moduleValues)
    } catch (error) {
      setModuleError(error.message)
      return
    }
    setModuleResult(result)
    try {
      const recordType = name === 'Daily Health' ? 'daily-health' : 'module-result'
      await saveRecord(recordType, { module: name, inputs: moduleValues, result })
    } catch (error) {
      setModuleError(`Result could not be saved: ${error.message}`)
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">K</div>
          <div><strong>KRISHI MIND</strong><span>Smart Farming</span></div>
        </div>
        <nav>
          {modules.map(([name, subtitle, icon]) => (
            <button
              className={active === name ? 'nav-item active' : 'nav-item'}
              key={name}
              onClick={() => {
                stopCamera()
                setActive(name)
                setModuleResult(null)
                setModuleError('')
                setRecentRecords([])
                setModuleValues({})
                setScanImage('')
                setScanStatus('')
                setInvestmentPlan([])
                setInvestmentPlanId(null)
                setInvestmentSaveState('')
              }}
            >
              <span className="nav-icon">{icon}</span>
              <span><strong>{name}</strong><small>{subtitle}</small></span>
            </button>
          ))}
        </nav>
        <div className="profile">
          <div className="avatar">RK</div>
          <div><strong>Ramesh Kumar</strong><small>Farmer</small></div>
          <button aria-label="Profile menu">⋮</button>
        </div>
      </aside>

      <main>
        <header className="topbar">
          <div>
            <span className="eyebrow">NAMASTE, RAMESH</span>
            <h1>{active === 'Crop Advisor' ? 'Crop Selection Advisor' : active}</h1>
          </div>
          <div className="weather-strip">
            <span className={apiStatus === 'Connected' ? 'api-badge connected' : 'api-badge'}>API <strong>{apiStatus}</strong></span>
            <span>☀️ <strong>{weatherInfo?.temperature ? `${weatherInfo.temperature}°C` : weather.temp}</strong></span>
            <span>🌧️ <strong>{weatherInfo?.rainChance ? `${weatherInfo.rainChance}%` : weather.rain}</strong></span>
            <span>💧 <strong>{weatherInfo?.humidity ? `${weatherInfo.humidity}%` : weather.humidity}</strong></span>
          </div>
        </header>

        {active === 'Crop Advisor' ? (
          <div className="dashboard">
            <section className="advisor-card">
              <div className="card-heading">
                <div className="heading-icon">🌾</div>
                <div><h2>Plan your next harvest</h2><p>Enter farm details to compare sample crop recommendations.</p></div>
              </div>

              <form onSubmit={analyze}>
                <label>Farm location
                  <input name="location" value={form.location} onChange={update} />
                </label>
                <div className="form-row">
                  <label>Soil type
                    <select name="soil" value={form.soil} onChange={update}>
                      <option>Black Soil</option><option>Red Soil</option><option>Alluvial Soil</option><option>Sandy Soil</option><option>Clay Soil</option>
                    </select>
                  </label>
                  <label>Soil pH
                    <input name="ph" type="number" min="4" max="10" step="0.1" value={form.ph} onChange={update} />
                  </label>
                </div>
                <div className="form-row">
                  <label>Water availability
                    <select name="water" value={form.water} onChange={update}>
                      <option>Good</option><option>Moderate</option><option>Limited</option><option>Rain-fed</option>
                    </select>
                  </label>
                  <label>Farming budget (₹)
                    <input name="budget" type="number" min="10000" step="5000" value={form.budget} onChange={update} />
                  </label>
                </div>
                <label>Planting season
                  <select name="season" value={form.season} onChange={update}>
                    <option>Kharif</option><option>Rabi</option><option>Zaid</option>
                  </select>
                </label>
                <button className="analyze-button" type="submit" disabled={advisorLoading}>
                  <span>✦</span> {advisorLoading ? 'Analyzing...' : 'Analyze & Recommend Crops'}
                </button>
              </form>
              {advisorError && <p className="form-error" role="alert">{advisorError}</p>}
            </section>

            <aside className="insights">
              {results ? (
                <>
                  <div className="results-heading">
                    <span>DEMO RECOMMENDATIONS</span><strong>{results.length} crops</strong>
                  </div>
                  {advisorNotice && <p className="prototype-notice">{advisorNotice}</p>}
                  {results.map((crop, index) => (
                    <article className={index === 0 ? 'crop-result featured' : 'crop-result'} key={crop.name}>
                      <div className="rank">{index + 1}</div>
                      <div className="crop-info">
                        <div className="crop-title"><h3>{crop.name}</h3><span>{crop.score}% match</span></div>
                        <p>{crop.reason}</p>
                        <div className="metrics">
                          <div><small>Est. profit</small><strong>₹{crop.profit}K</strong></div>
                          <div><small>Mandi price</small><strong>{crop.market}</strong></div>
                          <div><small>Risk</small><strong>{crop.risk}</strong></div>
                        </div>
                      </div>
                    </article>
                  ))}
                  <button className="view-report">View full analysis →</button>
                </>
              ) : (
                <>
                  <div className="prediction-card">
                    <div className="prediction-head"><span>DEMO ADVISOR</span><span>Ready</span></div>
                    <div className="prediction-icon">🌱</div>
                    <h3>Ready for smarter planting?</h3>
                    <p>Complete the farm profile to compare suitable crops, expected profit and market demand.</p>
                  </div>
                  <div className="factor-card">
                    <h3>Inputs used in this demo</h3>
                    {['Planting season', 'Soil type and pH', 'Water availability', 'Farming budget', 'Sample market prices', 'Farm location saved as context'].map((factor) => (
                      <div className="factor" key={factor}><span>✓</span>{factor}</div>
                    ))}
                  </div>
                </>
              )}
            </aside>
          </div>
        ) : (
          <div className="module-workspace">
            <section className="module-form-card">
              <div className="card-heading">
                <div className="heading-icon">{modules.find(([name]) => name === active)?.[2]}</div>
                <div>
                  <h2>{moduleCopy[active]?.heading || active}</h2>
                  <p>{moduleCopy[active]?.description || 'Enter details to use this KRISHI MIND module.'}</p>
                </div>
              </div>
              {active === 'Investment' && savedInvestmentPlans.length > 0 && (
                <div className="saved-plans">
                  <strong>Saved plans on this device</strong>
                  {savedInvestmentPlans.map((plan) => (
                    <div className="saved-plan-row" key={plan.id}>
                      <span>{plan.crop} · {plan.acres} acre · ₹{plan.total.toLocaleString('en-IN')}</span>
                      <button type="button" onClick={() => loadInvestmentPlan(plan)}>Open</button>
                    </div>
                  ))}
                </div>
              )}
              <form onSubmit={runModule}>
                {(moduleCopy[active]?.fields || [['Information', 'text']]).map(([labelText, type]) => (
                  <label key={labelText}>
                    {labelText}
                    {type === 'select' ? (
                      <select
                        name={labelText}
                        value={moduleValues[labelText] || selectDefaults[labelText] || ''}
                        onChange={updateModule}
                        required
                      >
                        {labelText === 'Crop' || labelText === 'Affected crop' || labelText === 'Seed type' ? (
                          <><option>Cotton</option><option>Rice</option><option>Wheat</option><option>Maize</option><option>Soybean</option></>
                        ) : labelText === 'Mandi city' ? (
                          getMandiCities().map((city) => <option key={city}>{city}</option>)
                        ) : labelText === 'Crop stage' ? (
                          <><option>Vegetative</option><option>Flowering</option><option>Fruiting</option><option>Harvest ready</option></>
                        ) : labelText === 'Health condition' ? (
                          <><option>Healthy</option><option>Needs attention</option><option>Signs of disease</option><option>Pest damage</option></>
                        ) : labelText === 'Forecast period' ? (
                          <><option>Today</option><option>3-day forecast</option><option>7-day forecast</option></>
                        ) : labelText === 'Notification type' ? (
                          <><option>Weather alerts</option><option>Crop health alerts</option><option>Mandi prices</option><option>All notifications</option></>
                        ) : (
                          <><option>Not specified</option></>
                        )}
                      </select>
                    ) : (
                      <input
                        name={labelText}
                        type={type}
                        min={labelText === 'Soil pH' ? '3' : labelText === 'Field size (acre)' ? '0.1' : ['Nitrogen (kg/acre)', 'Phosphorus (kg/acre)', 'Potassium (kg/acre)', 'Total investment (₹)'].includes(labelText) ? '0' : type === 'number' ? '0.1' : undefined}
                        max={labelText === 'Soil pH' ? '10' : undefined}
                        step={labelText === 'Soil pH' ? '0.1' : type === 'number' ? '0.1' : undefined}
                        required={!['Crop name', 'Field notes'].includes(labelText)}
                        accept={type === 'file' ? 'image/*' : undefined}
                        value={type === 'file' ? undefined : (moduleValues[labelText] || '')}
                        onChange={updateModule}
                        placeholder={type === 'file' ? undefined : `Enter ${labelText.toLowerCase()}`}
                      />
                    )}
                  </label>
                ))}
                {active === 'Weather' && (
                  <div className="weather-location-card">
                    <div className="location-pin">●</div>
                    <div>
                      <strong>{location?.label || 'Finding your location...'}</strong>
                      <small>
                        {location
                          ? `${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}`
                          : 'Browser location is being traced'}
                      </small>
                    </div>
                    <span>{weatherInfo?.status || 'Live'}</span>
                  </div>
                )}
                {(active === 'Crop Scan' || active === 'Fertilizer') && (
                  <div className="camera-panel">
                    <div className="camera-preview">
                      {cameraState === 'live' ? (
                        <video ref={videoRef} muted playsInline />
                      ) : scanImage ? (
                        <img src={scanImage} alt="Captured crop or soil" />
                      ) : (
                        <div className="camera-placeholder">
                          <span>📷</span>
                          <strong>Camera is ready</strong>
                          <small>Point at the leaf, affected area or soil</small>
                        </div>
                      )}
                    </div>
                    {cameraError && <p className="camera-error">{cameraError}</p>}
                    <div className="camera-actions">
                      {cameraState !== 'live' ? (
                        <button type="button" onClick={startCamera}>Open Camera</button>
                      ) : (
                        <>
                          <button type="button" className="capture-button" onClick={captureScan}>Capture Scan</button>
                          <button type="button" className="camera-stop" onClick={stopCamera}>Stop</button>
                        </>
                      )}
                    </div>
                    <canvas ref={canvasRef} hidden />
                  </div>
                )}
                {active === 'Crop Scan' && scanImage && (
                  <div className="scan-preview">
                    <img src={scanImage} alt="Captured crop leaf preview" />
                    <div>
                      <strong>Image ready</strong>
                      <span>{scanStatus === 'damaged' ? 'Possible damage detected' : scanStatus === 'healthy' ? 'Healthy appearance detected' : 'Ready for prototype screening'}</span>
                    </div>
                  </div>
                )}
                <button className="analyze-button" type="submit">
                  <span>✦</span> {moduleCopy[active]?.action || 'Run Module'}
                </button>
                {moduleError && <p className="form-error" role="alert">{moduleError}</p>}
                {active === 'Investment' && investmentPlan.length > 0 && (
                  <div className="investment-table">
                    <div className="investment-table-head">
                      <strong>Stage-wise investment</strong>
                      <span>You can edit each amount</span>
                    </div>
                    {investmentPlan.map((item, index) => (
                      <div className="investment-stage" key={item.stage}>
                        <div>
                          <strong>{item.stage}</strong>
                          <small>{item.description}</small>
                        </div>
                        <label>
                          ₹
                          <input
                            type="number"
                            min="0"
                            value={item.amount}
                            onChange={(event) => {
                              const amount = Number(event.target.value) || 0
                              const updated = investmentPlan.map((stage, stageIndex) =>
                                stageIndex === index ? { ...stage, amount } : stage
                              )
                              setInvestmentPlan(updated)
                              setInvestmentSaveState('Unsaved changes')
                              setModuleResult({
                                title: `${moduleValues.Crop || 'Cotton'} investment estimate`,
                                score: `₹${updated.reduce((total, stage) => total + stage.amount, 0).toLocaleString('en-IN')} total`,
                                items: [`${updated.length} editable cost stages`, 'Save changes to persist this plan'],
                              })
                            }}
                          />
                        </label>
                      </div>
                    ))}
                    <div className="investment-total">
                      <span>Total investment</span>
                      <strong>₹{investmentPlan.reduce((total, item) => total + item.amount, 0).toLocaleString('en-IN')}</strong>
                    </div>
                    <div className="investment-save-row">
                      <span>{investmentSaveState}</span>
                      <button type="button" onClick={saveInvestmentPlan} disabled={!investmentPlanId || investmentSaveState === 'Saving...'}>
                        Save changes
                      </button>
                    </div>
                  </div>
                )}
              </form>
              {recentRecords.length > 0 && (
                <section className="history-panel">
                  <h3>Recent {active === 'Smart Phone Notifications' ? 'reminders' : active === 'Daily Health' ? 'field records' : active === 'Weather' ? 'forecasts' : 'scans'}</h3>
                  {recentRecords.map((record) => (
                    <div className="history-entry" key={record.id}>
                      <strong>{record.payload.result?.title || record.payload.module || 'Farm record'}</strong>
                      <small>{new Date(record.createdAt).toLocaleString()}</small>
                    </div>
                  ))}
                </section>
              )}
            </section>
            <aside className="module-result-card">
              {moduleResult ? (
                <>
                  <div className="result-status">
                    <span>
                      {active === 'Crop Scan'
                        ? 'PROTOTYPE SCREENING'
                        : active === 'Fertilizer'
                          ? 'SAMPLE ESTIMATE'
                          : active === 'Weather'
                            ? weatherInfo?.status === 'Live' ? 'LIVE FORECAST' : 'WEATHER SAMPLE'
                            : 'DEMO RESULT'}
                    </span>
                    <strong>{moduleResult.score}</strong>
                  </div>
                  <div className="module-result-icon">{modules.find(([name]) => name === active)?.[2]}</div>
                  <h2>{moduleResult.title}</h2>
                  <ul>
                    {moduleResult.items.map((item) => <li key={item}><span>✓</span>{item}</li>)}
                  </ul>
                  {moduleResult.link && <a className="module-result-link" href={moduleResult.link.href} target="_blank" rel="noreferrer">{moduleResult.link.label}</a>}
                </>
              ) : (
                <>
                  <div className="prediction-head"><span>MODULE STATUS</span><span>Ready</span></div>
                  <div className="module-result-icon">{modules.find(([name]) => name === active)?.[2]}</div>
                  <h2>Ready to analyze</h2>
                  <p>Enter the details and run this module to see a demo result.</p>
                </>
              )}
            </aside>
          </div>
        )}
      </main>
    </div>
  )
}

export default App
