'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { showNotification } from '@/components/Notification'
import { DashboardPageShell } from '@/components/dashboard/page-shell'
import { DashboardSkeleton } from '@/components/dashboard/dashboard-skeleton'
import { TemperatureChart } from '@/components/supply/temperature-chart'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useChainData } from '@/hooks/useChainData'
import { useSend } from '@/hooks/useSend'
import type { ChainData } from '@/lib/chainData'
import { ACTION, sameAddress } from '@/lib/supplyChain'
import { loadTemperatures, parseTenths, type TemperatureLog } from '@/lib/temperature'
import { getContract } from '@/lib/web3'

/** How often the chart looks for new readings, so that a running sensor shows up live. */
const REFRESH_MS = 5000

type SensorsViewProps = { data: ChainData; account: string; reload: () => void }

function SensorsView({ data, account, reload }: SensorsViewProps) {
  // Start on the last product a sensor has measured
  const measured = data.products.findLast((p) => data.temperatures[Number(p.id)].readings.length > 0)
  const [productId, setProductId] = useState(Number((measured ?? data.products[0]).id))
  const [live, setLive] = useState<{ productId: number; log: TemperatureLog } | null>(null)
  const [access, setAccess] = useState({ isOwner: false, isSensor: false })
  const [low, setLow] = useState('')
  const [high, setHigh] = useState('')
  const [celsius, setCelsius] = useState('')
  const [sensor, setSensor] = useState('')
  const [version, setVersion] = useState(0)
  const { send, sending } = useSend(() => {
    setVersion((v) => v + 1)
    reload()
  })

  useEffect(() => {
    let cancelled = false
    const refresh = async () => {
      if (document.hidden) return
      try {
        const { contract } = await getContract()
        const log = await loadTemperatures(contract, productId)
        if (!cancelled) setLive({ productId, log })
      } catch (err) {
        console.error('Error reading the temperatures:', err)
      }
    }
    void refresh()
    const timer = setInterval(refresh, REFRESH_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [productId, version])

  useEffect(() => {
    let cancelled = false
    const readAccess = async () => {
      const { contract } = await getContract()
      const [owner, isSensor] = await Promise.all([
        contract.methods.owner().call(),
        contract.methods.sensors(account).call(),
      ])
      if (!cancelled) setAccess({ isOwner: sameAddress(String(owner), account), isSensor: Boolean(isSensor) })
    }
    readAccess().catch((err) => console.error('Error reading the sensor rights:', err))
    return () => {
      cancelled = true
    }
  }, [account, version])

  const product = data.products.find((p) => Number(p.id) === productId)
  const log = live?.productId === productId ? live.log : data.temperatures[productId]
  const creator = data.movements.find((m) => m.productId === productId && m.action === ACTION.CREATED)?.actor
  const isCreator = creator !== undefined && sameAddress(creator, account)

  const handleRange = async (event: FormEvent) => {
    event.preventDefault()
    const min = parseTenths(low)
    const max = parseTenths(high)
    if (min === null || max === null) {
      showNotification('Write temperatures like 2 or 7.5.', 'error')
      return
    }
    if (await send('setTemperatureRange', [productId, min, max], 'Allowed temperatures saved.')) {
      setLow('')
      setHigh('')
    }
  }

  const handleReading = async (event: FormEvent) => {
    event.preventDefault()
    const tenths = parseTenths(celsius)
    if (tenths === null) {
      showNotification('Write a temperature like 4 or 7.5.', 'error')
      return
    }
    if (await send('recordTemperature', [productId, tenths], 'Temperature recorded.')) setCelsius('')
  }

  const handleSensor = (allowed: boolean) => async (event: { preventDefault: () => void }) => {
    event.preventDefault()
    if (await send('setSensor', [sensor.trim(), allowed], allowed ? 'Sensor added.' : 'Sensor removed.')) setSensor('')
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Temperature of a product</CardTitle>
          <CardDescription>New readings appear by themselves every few seconds.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <select
            value={productId}
            onChange={(event) => setProductId(Number(event.target.value))}
            aria-label="Product"
            className="h-9 rounded-md border border-input bg-card px-3 text-sm"
          >
            {data.products.map((p) => (
              <option key={p.id} value={p.id}>
                #{p.id} {p.name}
              </option>
            ))}
          </select>
          <TemperatureChart key={productId} log={log} />
        </CardContent>
      </Card>

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>1. Add a sensor</CardTitle>
            <CardDescription>
              {access.isOwner ? 'Each device has its own wallet.' : 'Only the contract owner can do this.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSensor(true)} className="space-y-3">
              <Input
                name="sensor-wallet"
                autoComplete="off"
                value={sensor}
                onChange={(event) => setSensor(event.target.value)}
                placeholder="0x..."
                aria-label="Wallet address of the sensor"
                disabled={!access.isOwner}
                required
              />
              <div className="flex gap-2">
                <Button type="submit" disabled={!access.isOwner || sending}>
                  Add
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={!access.isOwner || sending || !sensor.trim()}
                  onClick={handleSensor(false)}
                >
                  Remove
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>2. Allowed range</CardTitle>
            <CardDescription>
              {isCreator && !product?.recall
                ? 'A reading outside this range is an alert.'
                : product?.recall
                  ? 'This product has been recalled.'
                  : 'Only the producer that created the product can do this.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleRange} className="space-y-3">
              <div className="flex items-center gap-2 text-sm">
                <Input
                  inputMode="text"
                  value={low}
                  onChange={(event) => setLow(event.target.value)}
                  placeholder="2"
                  aria-label="Lowest temperature in degrees Celsius"
                  disabled={!isCreator}
                  required
                />
                to
                <Input
                  inputMode="text"
                  value={high}
                  onChange={(event) => setHigh(event.target.value)}
                  placeholder="8"
                  aria-label="Highest temperature in degrees Celsius"
                  disabled={!isCreator}
                  required
                />
                °C
              </div>
              <Button type="submit" disabled={!isCreator || sending || Boolean(product?.recall)}>
                Save
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>3. Send a reading</CardTitle>
            <CardDescription>
              {access.isSensor ? 'This account is a sensor.' : 'Only a registered sensor account can do this.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleReading} className="space-y-3">
              <div className="flex items-center gap-2 text-sm">
                <Input
                  inputMode="text"
                  value={celsius}
                  onChange={(event) => setCelsius(event.target.value)}
                  placeholder="4.5"
                  aria-label="Measured temperature in degrees Celsius"
                  disabled={!access.isSensor}
                  required
                />
                °C
              </div>
              <Button type="submit" disabled={!access.isSensor || sending}>
                {sending ? 'Sending…' : 'Record'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </>
  )
}

export default function SensorsPage() {
  const { data, loading, account, reload } = useChainData()
  return (
    <DashboardPageShell
      heading="Temperature"
      subheading="IoT sensors record the temperature of a product. The contract flags every reading out of range."
    >
      {loading ? (
        <DashboardSkeleton />
      ) : !data || data.products.length === 0 ? (
        <p className="text-muted-foreground">No products yet. Create one from Order Materials.</p>
      ) : (
        <SensorsView data={data} account={account} reload={reload} />
      )}
    </DashboardPageShell>
  )
}
