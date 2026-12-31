import { ethers } from 'hardhat'
import * as fs from 'fs'
import * as path from 'path'

/**
 * Simulates an IoT sensor: sends a temperature every few seconds until Ctrl+C.
 * The values are invented by this script. A real sensor would call the same function, recordTemperature.
 *
 * Usage: npm run iot (after npm run demo)
 * Another product: set IOT_PRODUCT to its number. A fixed number of readings: set IOT_COUNT.
 */

/** Hardhat account registered as a sensor by scripts/demo.ts. */
const SENSOR_ACCOUNT = 8
const DEFAULT_PRODUCT = 'Insuline'
const INTERVAL_MS = 5000
/** The simulated fridge aims for this temperature, in tenths of a degree. */
const TARGET = 50
/** One reading out of this many simulates a door left open. */
const DOOR_OPEN_EVERY = 8

async function main() {
  const file = path.join(__dirname, '../../client/src/deployments.json')
  const address = JSON.parse(fs.readFileSync(file, 'utf8')).networks['1337']?.SupplyChain?.address
  if (!address || (await ethers.provider.getCode(address)) === '0x') {
    throw new Error('The contract is not deployed. Run start-local.bat, then demo-local.bat.')
  }
  const sensor = (await ethers.getSigners())[SENSOR_ACCOUNT]
  const contract = (await ethers.getContractAt('SupplyChain', address)).connect(sensor)
  if (!(await contract.sensors(sensor.address))) {
    throw new Error('Account #8 is not registered as a sensor. Run demo-local.bat first.')
  }

  let productId = Number(process.env.IOT_PRODUCT ?? 0)
  for (let id = 1; !productId && id <= Number(await contract.productCtr()); id++) {
    if ((await contract.ProductStock(id)).name === DEFAULT_PRODUCT) productId = id
  }
  if (!productId) throw new Error(`Product "${DEFAULT_PRODUCT}" not found. Run demo-local.bat first.`)
  console.log(`Simulated sensor on product #${productId}. Open the Temperature page. Ctrl+C to stop.`)

  const count = Number(process.env.IOT_COUNT ?? Infinity)
  let temperature = TARGET
  for (let i = 1; i <= count; i++) {
    temperature += Math.round((TARGET - temperature) * 0.4 + (Math.random() - 0.5) * 10)
    if (i % DOOR_OPEN_EVERY === 0) temperature = 95 + Math.round(Math.random() * 20)
    await (await contract.recordTemperature(productId, temperature)).wait()
    const { alert } = (await contract.getReadings(productId)).at(-1)!
    console.log(`  ${(temperature / 10).toFixed(1)} C${alert ? '  <-- ALERT' : ''}`)
    if (i < count) await new Promise((resolve) => setTimeout(resolve, INTERVAL_MS))
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
