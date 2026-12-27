import { networkInterfaces } from 'os'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/** Adapters created by virtual machines, containers and VPNs: a phone cannot reach them. */
const VIRTUAL_ADAPTER = /virtual|vethernet|vmware|vbox|hyper-v|wsl|docker|br-|loopback|tailscale|zerotier|vpn/i
const WIFI_ADAPTER = /wi-?fi|wlan|wireless|^wl/i

/**
 * Addresses a phone on the same network can use to open this site, best guess first.
 * `localhost` would point to the phone itself, so it can never be used in a QR code.
 */
export async function GET(request: Request) {
  if (process.env.PUBLIC_URL) {
    return NextResponse.json({ urls: [process.env.PUBLIC_URL.replace(/\/$/, '')] })
  }

  const port = (request.headers.get('host') ?? '').split(':')[1]
  const suffix = port ? `:${port}` : ''
  // VirtualBox host-only adapters are often just named "Ethernet 2", hence the 192.168.56.x check
  const score = (name: string, address: string) =>
    VIRTUAL_ADAPTER.test(name) || address.startsWith('192.168.56.') ? 2 : WIFI_ADAPTER.test(name) ? 0 : 1

  const urls = Object.entries(networkInterfaces())
    .flatMap(([name, addresses]) => (addresses ?? []).map((a) => ({ name, ...a })))
    .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
    .sort((a, b) => score(a.name, a.address) - score(b.name, b.address))
    .map((a) => `http://${a.address}${suffix}`)

  return NextResponse.json({ urls })
}
