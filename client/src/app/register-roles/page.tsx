'use client'

import { useState, useEffect } from 'react'
import { loadWeb3, getActiveAccount, getContract } from '@/lib/web3'
import { checkIsOwner, getContractOwner } from '@/lib/contractUtils'
import { parseTransactionError } from '@/lib/errorUtils'
import { showNotification } from '@/components/Notification'
import { DashboardSkeleton } from '@/components/dashboard/dashboard-skeleton'
import { DashboardPageShell } from '@/components/dashboard/page-shell'
import { loadActors } from '@/lib/chainData'
import { ROLE, shortAddress } from '@/lib/supplyChain'
import { Badge } from '@/components/ui/badge'
import { CITY_NAMES } from '@/lib/cities'
import { Notice } from '@/components/supply/notice'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

interface Role {
  addr: string
  id: string
  name: string
  place: string
  suspended: boolean
  commissionPercent?: number
  /** On-chain ROLE enum from Actor struct */
  role?: string
}

const ROLE_TYPES = [
  { type: 'rms', label: 'Supplier' },
  { type: 'man', label: 'Producer' },
  { type: 'dis', label: 'Distributor' },
  { type: 'ret', label: 'Seller' },
  { type: 'bro', label: 'Broker' },
] as const

type ChainContract = Awaited<ReturnType<typeof getContract>>['contract']

export default function RegisterRoles() {
  const [currentAccount, setCurrentAccount] = useState('')
  const [loading, setLoading] = useState(true)
  const [supplyChain, setSupplyChain] = useState<ChainContract | null>(null)
  const [isOwner, setIsOwner] = useState(false)
  const [contractOwner, setContractOwner] = useState<string>('')
  const [roles, setRoles] = useState<{
    rms: Role[]
    man: Role[]
    dis: Role[]
    ret: Role[]
    bro: Role[]
  }>({
    rms: [],
    man: [],
    dis: [],
    ret: [],
    bro: [],
  })

  /** Account being suspended or reactivated */
  const [changingAddress, setChangingAddress] = useState('')

  const [newRole, setNewRole] = useState({
    address: '',
    name: '',
    place: '',
    type: 'rms',
    commission: '5',
  })

  async function loadBlockchainData() {
    try {
      setLoading(true)
      const { contract } = await getContract()
      const account = await getActiveAccount()
      setSupplyChain(contract)
      setCurrentAccount(account)

      const actors = await loadActors(contract)
      const withRole = (role: number): Role[] =>
        actors.filter((a) => a.role === role).map((a) => ({ ...a, id: String(a.id), role: String(a.role) }))

      setRoles({
        rms: withRole(ROLE.SUPPLIER),
        man: withRole(ROLE.PRODUCER),
        dis: withRole(ROLE.DISTRIBUTOR),
        ret: withRole(ROLE.SELLER),
        bro: withRole(ROLE.BROKER),
      })
      
      // Check if current account is the owner
      const ownerStatus = await checkIsOwner()
      setIsOwner(ownerStatus)
      const owner = await getContractOwner()
      if (owner) setContractOwner(owner)
      
      setLoading(false)
    } catch (err: unknown) {
      console.error('Error loading blockchain data:', err)
      const parsedError = parseTransactionError(err)
      showNotification(parsedError.message, 'error')
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadWeb3()
    queueMicrotask(() => {
      void loadBlockchainData()
    })
  }, [])

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = event.target
    setNewRole((prevState) => ({
      ...prevState,
      [name]: value,
    }))
  }

  const handleRoleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    const { name, place, type } = newRole
    const address = newRole.address.trim()
    try {
      if (!supplyChain) {
        showNotification('Contract not ready. Refresh the page.', 'error')
        return
      }
      const account = await getActiveAccount()
      setCurrentAccount(account)
      let receipt
      switch (type) {
        case 'rms':
          receipt = await supplyChain.methods.addSupplier(address, name, place).send({ from: account })
          break
        case 'man':
          receipt = await supplyChain.methods.addProducer(address, name, place).send({ from: account })
          break
        case 'dis':
          receipt = await supplyChain.methods.addDistributor(address, name, place).send({ from: account })
          break
        case 'ret':
          receipt = await supplyChain.methods.addSeller(address, name, place).send({ from: account })
          break
        case 'bro':
          receipt = await supplyChain.methods
            .addBroker(address, name, place, Number(newRole.commission))
            .send({ from: account })
          break
        default:
          showNotification('Invalid role type selected', 'error')
          return
      }
      if (receipt) {
        showNotification('Role registered successfully!', 'success')
        loadBlockchainData()
        setNewRole({ address: '', name: '', place: '', type: 'rms', commission: '5' })
      }
    } catch (err: unknown) {
      console.error('Transaction error:', err)
      const parsedError = parseTransactionError(err)
      showNotification(parsedError.message, 'error')
    }
  }

  const handleSuspend = async (role: Role) => {
    if (!supplyChain) return
    setChangingAddress(role.addr)
    try {
      const account = await getActiveAccount()
      await supplyChain.methods.setSuspended(role.addr, !role.suspended).send({ from: account })
      showNotification(role.suspended ? `${role.name} is active again.` : `${role.name} is suspended.`, 'success')
      await loadBlockchainData()
    } catch (err: unknown) {
      console.error('Transaction error:', err)
      showNotification(parseTransactionError(err).message, 'error')
    } finally {
      setChangingAddress('')
    }
  }

  if (loading) {
    return (
      <DashboardPageShell heading="Register Roles" subheading="Give each company its role. Only the contract owner can do this.">
        <DashboardSkeleton />
      </DashboardPageShell>
    )
  }

  const missing = ROLE_TYPES.filter(({ type }) => type !== 'bro' && roles[type].length === 0).map(({ label }) => label.toLowerCase())
  const typedAddress = newRole.address.trim().toLowerCase()
  const isTyped = (addr: string) => typedAddress !== '' && addr.toLowerCase() === typedAddress
  const alreadyUsedBy = [
    ...(isTyped(contractOwner) ? ['the contract owner'] : []),
    ...ROLE_TYPES.flatMap(({ type, label }) =>
      roles[type].filter((role) => isTyped(role.addr)).map((role) => `${role.name} (${label.toLowerCase()})`),
    ),
  ]
  const selectedLabel = ROLE_TYPES.find(({ type }) => type === newRole.type)?.label

  return (
    <DashboardPageShell heading="Register Roles" subheading="Give each company its role. Only the contract owner can do this.">
      {!isOwner && (
        <Notice title="Switch to the owner account to register someone">
          <p className="break-all">Owner: {contractOwner || 'unknown'}</p>
          <p className="break-all">Your account: {currentAccount || 'not connected'}</p>
        </Notice>
      )}

      <Card>
        <CardHeader>
          <CardTitle>New participant</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleRoleSubmit} className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="role-type">Role</Label>
              <Select value={newRole.type} onValueChange={(value) => setNewRole((prev) => ({ ...prev, type: value }))}>
                <SelectTrigger id="role-type" className="w-full">
                  <SelectValue placeholder="Choose a role" />
                </SelectTrigger>
                <SelectContent>
                  {ROLE_TYPES.map(({ type, label }) => (
                    <SelectItem key={type} value={type}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="role-address">Wallet address</Label>
              {/* The name and autoComplete keep the browser from filling in an address typed earlier. */}
              <Input
                id="role-address"
                name="participant-wallet"
                autoComplete="off"
                placeholder="0x..."
                onChange={(event) => setNewRole((prev) => ({ ...prev, address: event.target.value }))}
                value={newRole.address}
                aria-describedby={alreadyUsedBy.length > 0 ? 'role-address-warning' : undefined}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="role-name">Company name</Label>
              <Input id="role-name" name="name" placeholder="Usine Tanger" onChange={handleInputChange} value={newRole.name} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="role-place">City</Label>
              <Input id="role-place" name="place" list="city-names" placeholder="Tangier" onChange={handleInputChange} value={newRole.place} required />
              <datalist id="city-names">
                {CITY_NAMES.map((city) => (
                  <option key={city} value={city} />
                ))}
              </datalist>
            </div>
            {newRole.type === 'bro' && (
              <div className="space-y-2">
                <Label htmlFor="role-commission">Commission (%)</Label>
                <Input
                  id="role-commission"
                  name="commission"
                  type="number"
                  min={0}
                  max={20}
                  step={1}
                  onChange={handleInputChange}
                  value={newRole.commission}
                  required
                />
                <p className="text-xs text-muted-foreground">The broker&apos;s share of each order it prepares, 20 % at most.</p>
              </div>
            )}
            {alreadyUsedBy.length > 0 && (
              <div id="role-address-warning" role="alert" className="sm:col-span-2">
                <Notice title="This address is already registered">
                  <p>It belongs to {alreadyUsedBy.join(', ')}. Check that you copied the address of the right account.</p>
                </Notice>
              </div>
            )}
            <Button type="submit" disabled={!isOwner} className="px-6 sm:col-span-2 sm:w-fit">
              {alreadyUsedBy.length > 0 ? 'Register anyway' : `Register ${selectedLabel?.toLowerCase()}`}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Registered participants</CardTitle>
          <CardDescription>
            {missing.length === 0
              ? 'All four roles are filled. The producer can create products. A broker is optional.'
              : `Still missing: ${missing.join(', ')}. All four roles are needed before the first product.`}{' '}
            A suspended account can no longer act, but its history stays on the blockchain.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {ROLE_TYPES.some(({ type }) => roles[type].length > 0) && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Role</TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead>City</TableHead>
                  <TableHead>Wallet address</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {ROLE_TYPES.flatMap(({ type, label }) =>
                  roles[type].map((role) => (
                    <TableRow key={`${type}-${role.id}`}>
                      <TableCell>
                        {label}
                        {role.commissionPercent !== undefined && ` (${role.commissionPercent} %)`}
                      </TableCell>
                      <TableCell className="font-medium">{role.name}</TableCell>
                      <TableCell>{role.place}</TableCell>
                      <TableCell className="text-xs text-muted-foreground" title={role.addr}>
                        {shortAddress(role.addr)}
                      </TableCell>
                      <TableCell>
                        {role.suspended ? <Badge variant="destructive">Suspended</Badge> : <Badge variant="outline">Active</Badge>}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={!isOwner || changingAddress !== ''}
                          onClick={() => handleSuspend(role)}
                          aria-label={`${role.suspended ? 'Reactivate' : 'Suspend'} ${role.name}`}
                        >
                          {role.suspended ? 'Reactivate' : 'Suspend'}
                        </Button>
                      </TableCell>
                    </TableRow>
                  )),
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </DashboardPageShell>
  )
}
