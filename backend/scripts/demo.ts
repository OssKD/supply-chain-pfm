import { ethers } from 'hardhat'
import * as fs from 'fs'
import * as path from 'path'

/**
 * Fills the deployed contract with demo data: the four roles, then products at different stages, with paid orders,
 * a broker, a recall and temperatures from a sensor.
 * Running it twice is safe: roles and products that already exist are skipped.
 *
 * Usage: npm run demo (the Hardhat node must be running and the contract deployed)
 */

/** `account` is the number of the Hardhat account: import the same one in MetaMask. */
const ROLES = {
  supplier: { account: 1, name: 'Ahmed', city: 'Casablanca' },
  producer: { account: 2, name: 'Ayoub', city: 'Marrakech' },
  distributor: { account: 3, name: 'Redoane', city: 'Safi' },
  seller: { account: 5, name: 'Magasin El Jadida', city: 'El Jadida' },
}

/** The customer needs no role, only a wallet. */
const CUSTOMER_ACCOUNT = 6

const BROKER = { account: 7, name: 'Courtier Atlas', city: 'Rabat', commissionPercent: 5 }

/** Wallet of the simulated IoT sensor, also used by scripts/iot.ts. */
const SENSOR_ACCOUNT = 8

type DemoProduct = {
  name: string
  description: string
  quantity: number
  supplied?: boolean
  manufactured?: boolean
  /** Units sent to the distributor, then to the seller, then sold */
  distributed?: number
  listed?: number
  sold?: number
  /** Units ordered online by the customer. Without `delivered`, the order still waits for the seller. */
  ordered?: number
  /** The broker prepares the order instead of the customer */
  viaBroker?: boolean
  /** Units the broker proposes to the customer, who has not paid yet */
  proposed?: number
  /** Price of one unit in ETH, set by the seller */
  price?: string
  /** Allowed temperatures, then what the sensor measured, in degrees Celsius */
  temperatures?: { min: number; max: number; readings: number[] }
  delivered?: boolean
  /** Reason of the recall by the producer */
  recalled?: string
}

const PRODUCTS: DemoProduct[] = [
  // Every unit sold: complete journey
  { name: 'Television', description: '4K, 55 pouces', quantity: 50, supplied: true, manufactured: true, distributed: 50, listed: 50, sold: 48, price: '0.05', ordered: 2, viaBroker: true, delivered: true },
  // 3 units left out of 20 at the seller: low stock alert on the Dashboard. One paid order waits for the seller,
  // and one proposal of the broker waits for the customer.
  { name: 'Smartphone', description: '128 Go, noir', quantity: 100, supplied: true, manufactured: true, distributed: 60, listed: 20, sold: 17, price: '0.02', ordered: 1, proposed: 1 },
  // Manufactured, waiting for the distributor
  { name: 'Ordinateur portable', description: '16 Go de RAM', quantity: 40, supplied: true, manufactured: true },
  // Only created: use it to show the steps live
  { name: 'Tablette', description: '10 pouces', quantity: 30 },
  // Recalled by the producer: its QR page shows the warning
  { name: 'Chargeur USB-C', description: '65 W', quantity: 80, supplied: true, manufactured: true, distributed: 40, listed: 20, sold: 5, recalled: 'Risque de surchauffe' },
  // Must stay cold: one reading is out of range
  { name: 'Insuline', description: 'A conserver entre 2 et 8 degres', quantity: 60, supplied: true, manufactured: true, distributed: 40, listed: 20, price: '0.01', temperatures: { min: 2, max: 8, readings: [4.5, 4.8, 5.2, 5, 6.1, 9.2, 7.4, 5.5] } },
]

async function getDeployedContract() {
  const chainId = (await ethers.provider.getNetwork()).chainId.toString()
  const file = path.join(__dirname, '../../client/src/deployments.json')
  const address = JSON.parse(fs.readFileSync(file, 'utf8')).networks[chainId]?.SupplyChain?.address
  if (!address || (await ethers.provider.getCode(address)) === '0x') {
    throw new Error('The contract is not deployed on this blockchain. Run "npm run deploy:local" first.')
  }
  return ethers.getContractAt('SupplyChain', address)
}

async function main() {
  const contract = await getDeployedContract()
  const signers = await ethers.getSigners()
  const owner = signers[0]
  const supplier = signers[ROLES.supplier.account]
  const producer = signers[ROLES.producer.account]
  const distributor = signers[ROLES.distributor.account]
  const seller = signers[ROLES.seller.account]
  const customer = signers[CUSTOMER_ACCOUNT]
  const broker = signers[BROKER.account]
  const sensor = signers[SENSOR_ACCOUNT]

  /** Position of an address in one of the role lists, 0 when it is not there. */
  const findId = async (address: string, count: bigint, get: (id: number) => Promise<{ addr: string }>) => {
    for (let id = 1; id <= Number(count); id++) {
      if ((await get(id)).addr === address) return id
    }
    return 0
  }
  const findDistributorId = async () =>
    findId(distributor.address, await contract.distributorCtr(), (id) => contract.DISTRIBUTORS(id))
  const findSellerId = async () => findId(seller.address, await contract.sellerCtr(), (id) => contract.SELLERS(id))

  console.log('Roles')
  const registrations = [
    {
      role: 'Supplier',
      ...ROLES.supplier,
      address: supplier.address,
      id: await findId(supplier.address, await contract.supplierCtr(), (id) => contract.SUPPLIERS(id)),
      add: contract.connect(owner).addSupplier,
    },
    {
      role: 'Producer',
      ...ROLES.producer,
      address: producer.address,
      id: await findId(producer.address, await contract.producerCtr(), (id) => contract.PRODUCERS(id)),
      add: contract.connect(owner).addProducer,
    },
    {
      role: 'Distributor',
      ...ROLES.distributor,
      address: distributor.address,
      id: await findDistributorId(),
      add: contract.connect(owner).addDistributor,
    },
    {
      role: 'Seller',
      ...ROLES.seller,
      address: seller.address,
      id: await findSellerId(),
      add: contract.connect(owner).addSeller,
    },
  ]
  for (const { role, name, city, account, address, id, add } of registrations) {
    if (id > 0) {
      console.log(`  ${role}: account #${account} is already registered, skipped`)
      continue
    }
    await (await add(address, name, city)).wait()
    console.log(`  ${role}: ${name}, ${city} (account #${account}, ${address})`)
  }

  if ((await findId(broker.address, await contract.brokerCtr(), (id) => contract.BROKERS(id))) > 0) {
    console.log(`  Broker: account #${BROKER.account} is already registered, skipped`)
  } else {
    await (await contract.addBroker(broker.address, BROKER.name, BROKER.city, BROKER.commissionPercent)).wait()
    console.log(`  Broker: ${BROKER.name}, ${BROKER.city} (account #${BROKER.account}, ${broker.address})`)
  }
  if (!(await contract.sensors(sensor.address))) await (await contract.setSensor(sensor.address, true)).wait()
  console.log(`  IoT sensor: account #${SENSOR_ACCOUNT}, ${sensor.address}`)

  console.log('Products')
  const existing = new Set<string>()
  for (let id = 1; id <= Number(await contract.productCtr()); id++) {
    existing.add((await contract.ProductStock(id)).name)
  }
  const distributorId = await findDistributorId()
  const sellerId = await findSellerId()
  for (const p of PRODUCTS) {
    if (existing.has(p.name)) {
      console.log(`  ${p.name}: already exists, skipped`)
      continue
    }
    await (await contract.connect(producer).addProduct(p.name, p.description, p.quantity)).wait()
    const id = await contract.productCtr()
    if (p.supplied) await (await contract.connect(supplier).supplyProduct(id)).wait()
    if (p.manufactured) await (await contract.connect(producer).processProduct(id)).wait()
    if (p.distributed) await (await contract.connect(distributor).distributeProduct(id, p.distributed)).wait()
    if (p.listed) await (await contract.connect(seller).listForSale(id, distributorId, p.listed)).wait()
    if (p.sold) await (await contract.connect(seller).markProductSold(id, p.sold)).wait()
    const price = ethers.parseEther(p.price ?? '0')
    if (price > 0n) await (await contract.connect(seller).setPrice(id, price)).wait()
    if (p.ordered) {
      const value = price * BigInt(p.ordered)
      if (p.viaBroker) {
        await (await contract.connect(broker).proposeOrder(id, sellerId, p.ordered, customer.address)).wait()
        await (await contract.connect(customer).payOrder(await contract.orderCtr(), { value })).wait()
      } else {
        await (await contract.connect(customer).placeOrder(id, sellerId, p.ordered, { value })).wait()
      }
      const orderId = await contract.orderCtr()
      if (p.delivered) {
        await (await contract.connect(seller).shipOrder(orderId)).wait()
        await (await contract.connect(customer).confirmDelivery(orderId)).wait()
      }
    }
    if (p.proposed) {
      await (await contract.connect(broker).proposeOrder(id, sellerId, p.proposed, customer.address)).wait()
    }
    if (p.temperatures) {
      const tenths = (celsius: number) => Math.round(celsius * 10)
      const { min, max, readings } = p.temperatures
      await (await contract.connect(producer).setTemperatureRange(id, tenths(min), tenths(max))).wait()
      for (const celsius of readings) {
        await (await contract.connect(sensor).recordTemperature(id, tenths(celsius))).wait()
      }
    }
    if (p.recalled) await (await contract.connect(producer).recallProduct(id, p.recalled)).wait()
    console.log(`  #${id} ${p.name}: ${p.recalled ? 'Recalled' : await contract.showStage(id)}`)
  }

  console.log(`Customer: account #${CUSTOMER_ACCOUNT}, ${customer.address}`)
  console.log('Demo data ready. Refresh the site.')
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
