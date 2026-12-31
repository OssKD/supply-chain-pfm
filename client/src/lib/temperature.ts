// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyContract = { methods: any }

/** One measurement sent by an IoT sensor, in degrees Celsius. */
export type TemperatureReading = { celsius: number; alert: boolean; sensor: string; timestamp: number }

export type TemperatureLog = {
  /** Oldest first */
  readings: TemperatureReading[]
  /** Allowed temperatures, null when the producer has not chosen them */
  range: { min: number; max: number } | null
}

/** The contract stores tenths of a degree, because Solidity has no decimal numbers. */
const fromTenths = (value: unknown) => Number(value) / 10

export async function loadTemperatures(contract: AnyContract, productId: number): Promise<TemperatureLog> {
  const [rows, range] = await Promise.all([
    contract.methods.getReadings(productId).call() as Promise<Record<string, unknown>[]>,
    contract.methods.temperatureRange(productId).call() as Promise<Record<string, unknown>>,
  ])
  return {
    readings: rows.map((row) => ({
      celsius: fromTenths(row.temperature),
      alert: Boolean(row.alert),
      sensor: String(row.sensor),
      timestamp: Number(row.timestamp),
    })),
    range: range.set ? { min: fromTenths(range.min), max: fromTenths(range.max) } : null,
  }
}

/** Tenths of a degree for the contract. Null when the text is not a temperature it can store. */
export function parseTenths(raw: string): number | null {
  const text = raw.trim().replace(',', '.')
  if (!/^-?\d{1,3}(\.\d)?$/.test(text)) return null
  return Math.round(Number(text) * 10)
}

export const formatCelsius = (celsius: number) => `${celsius.toFixed(1)} °C`
