import { expect } from 'chai'
import { ethers } from 'hardhat'

describe('SupplyChain', () => {
  async function deployFixture() {
    const [owner, supplier, producer, distributor, seller, other] = await ethers.getSigners()
    const SupplyChain = await ethers.getContractFactory('SupplyChain')
    const supplyChain = await SupplyChain.deploy()
    await supplyChain.waitForDeployment()

    return { supplyChain, owner, supplier, producer, distributor, seller, other }
  }

  it('sets the deployer as owner', async () => {
    const { supplyChain, owner } = await deployFixture()
    const contractOwner = await supplyChain.owner()
    expect(contractOwner).to.equal(owner.address)
  })

  it('reverts addProduct when roles are not registered', async () => {
    const { supplyChain, producer } = await deployFixture()

    await expect(
      supplyChain.connect(producer).addProduct('Steel coil', 'Batch A', 100),
    ).to.be.revertedWith('All roles required')
  })

  it('reverts addProduct for owner when owner is not a registered producer', async () => {
    const { supplyChain, owner, supplier, producer, distributor, seller } = await deployFixture()

    await supplyChain.connect(owner).addSupplier(supplier.address, 'Acme Supply', 'City')
    await supplyChain.connect(owner).addProducer(producer.address, 'Fab Inc', 'City')
    await supplyChain.connect(owner).addDistributor(distributor.address, 'LogiCo', 'City')
    await supplyChain.connect(owner).addSeller(seller.address, 'Retail One', 'City')

    await expect(supplyChain.connect(owner).addProduct('Steel coil', 'Batch A', 100)).to.be.revertedWith('Not producer')
  })

  it('allows producer to add a product after registering all roles', async () => {
    const { supplyChain, owner, supplier, producer, distributor, seller } = await deployFixture()

    await supplyChain.connect(owner).addSupplier(supplier.address, 'Acme Supply', 'City')
    await supplyChain.connect(owner).addProducer(producer.address, 'Fab Inc', 'City')
    await supplyChain.connect(owner).addDistributor(distributor.address, 'LogiCo', 'City')
    await supplyChain.connect(owner).addSeller(seller.address, 'Retail One', 'City')

    await expect(
      supplyChain.connect(producer).addProduct('Steel coil', 'Batch A', 100),
    ).to.not.be.reverted

    const ctr = await supplyChain.productCtr()
    expect(ctr).to.equal(1n)

    const product = await supplyChain.ProductStock(1)
    expect(product.name).to.equal('Steel coil')
    expect(product.description).to.equal('Batch A')
    expect(product.quantity).to.equal(100n)
  })

  it('progresses through supply chain stages with the correct roles', async () => {
    const { supplyChain, owner, supplier, producer, distributor, seller } = await deployFixture()

    await supplyChain.connect(owner).addSupplier(supplier.address, 'Acme Supply', 'City')
    await supplyChain.connect(owner).addProducer(producer.address, 'Fab Inc', 'City')
    await supplyChain.connect(owner).addDistributor(distributor.address, 'LogiCo', 'City')
    await supplyChain.connect(owner).addSeller(seller.address, 'Retail One', 'City')
    await supplyChain.connect(producer).addProduct('Steel coil', 'Batch A', 100)

    await supplyChain.connect(supplier).supplyProduct(1)
    await supplyChain.connect(producer).processProduct(1)
    await supplyChain.connect(distributor).distributeProduct(1, 100)
    await supplyChain.connect(seller).listForSale(1, 1, 100)
    await supplyChain.connect(seller).markProductSold(1, 100)

    const stage = await supplyChain.showStage(1)
    expect(stage).to.equal('Product Sold')
  })

  it('reverts when a non-supplier tries to supply a product', async () => {
    const { supplyChain, owner, supplier, producer, distributor, seller, other } = await deployFixture()

    await supplyChain.connect(owner).addSupplier(supplier.address, 'Acme Supply', 'City')
    await supplyChain.connect(owner).addProducer(producer.address, 'Fab Inc', 'City')
    await supplyChain.connect(owner).addDistributor(distributor.address, 'LogiCo', 'City')
    await supplyChain.connect(owner).addSeller(seller.address, 'Retail One', 'City')
    await supplyChain.connect(producer).addProduct('Steel coil', 'Batch A', 100)

    await expect(supplyChain.connect(other).supplyProduct(1)).to.be.reverted
  })

  // Product 1: 100 TVs manufactured, ready to be distributed
  async function manufacturedFixture() {
    const ctx = await deployFixture()
    const { supplyChain, supplier, producer, distributor, seller, other } = ctx
    await supplyChain.addSupplier(supplier.address, 'Acme Supply', 'Casablanca')
    await supplyChain.addProducer(producer.address, 'Fab Inc', 'Tangier')
    await supplyChain.addDistributor(distributor.address, 'LogiCo', 'Rabat')
    await supplyChain.addDistributor(other.address, 'LogiTwo', 'Fes')
    await supplyChain.addSeller(seller.address, 'Retail One', 'Marrakech')
    await supplyChain.connect(producer).addProduct('TV', '4K', 100)
    await supplyChain.connect(supplier).supplyProduct(1)
    await supplyChain.connect(producer).processProduct(1)
    return ctx
  }

  /** Price of one unit at the seller in the fixtures below */
  const PRICE = ethers.parseEther('0.01')
  const ROLE = { PRODUCER: 2, DISTRIBUTOR: 3, SELLER: 4 }

  it('tracks the stock of every actor (100 / 60 / 20 / 5)', async () => {
    const { supplyChain, distributor, seller } = await manufacturedFixture()
    expect(await supplyChain.stockOf(1, ROLE.PRODUCER, 1)).to.equal(100n)

    await supplyChain.connect(distributor).distributeProduct(1, 60)
    await supplyChain.connect(seller).listForSale(1, 1, 20)
    await supplyChain.connect(seller).markProductSold(1, 5)

    expect(await supplyChain.stockOf(1, ROLE.PRODUCER, 1)).to.equal(40n)
    expect(await supplyChain.stockOf(1, ROLE.DISTRIBUTOR, 1)).to.equal(40n)
    expect(await supplyChain.stockOf(1, ROLE.SELLER, 1)).to.equal(15n)
    expect((await supplyChain.ProductStock(1)).soldQuantity).to.equal(5n)
    expect(await supplyChain.showStage(1)).to.equal('For Sale Stage')
  })

  it('refuses to move or sell more units than the stock', async () => {
    const { supplyChain, distributor, seller, other } = await manufacturedFixture()
    await expect(supplyChain.connect(distributor).distributeProduct(1, 101)).to.be.revertedWith('Insufficient stock')
    await supplyChain.connect(distributor).distributeProduct(1, 60)
    await expect(supplyChain.connect(other).distributeProduct(1, 41)).to.be.revertedWith('Insufficient stock')
    await expect(supplyChain.connect(seller).listForSale(1, 1, 61)).to.be.revertedWith('Insufficient stock')
    await expect(supplyChain.connect(seller).listForSale(1, 2, 1)).to.be.revertedWith('Insufficient stock')
    await supplyChain.connect(seller).listForSale(1, 1, 20)
    await expect(supplyChain.connect(seller).markProductSold(1, 21)).to.be.revertedWith('Insufficient stock')
  })

  it('refuses a zero quantity', async () => {
    const { supplyChain, producer, distributor, seller } = await manufacturedFixture()
    await expect(supplyChain.connect(producer).addProduct('TV', '4K', 0)).to.be.revertedWith('Invalid quantity')
    await expect(supplyChain.connect(distributor).distributeProduct(1, 0)).to.be.revertedWith('Invalid quantity')
    await supplyChain.connect(distributor).distributeProduct(1, 60)
    await expect(supplyChain.connect(seller).listForSale(1, 1, 0)).to.be.revertedWith('Invalid quantity')
    await expect(supplyChain.connect(seller).markProductSold(1, 0)).to.be.revertedWith('Invalid quantity')
  })

  it('reaches the Sold stage only when every unit is sold', async () => {
    const { supplyChain, distributor, seller, other } = await manufacturedFixture()
    await supplyChain.connect(distributor).distributeProduct(1, 60)
    await supplyChain.connect(other).distributeProduct(1, 40)
    await supplyChain.connect(seller).listForSale(1, 1, 60)
    await supplyChain.connect(seller).listForSale(1, 2, 40)
    await supplyChain.connect(seller).markProductSold(1, 99)
    expect(await supplyChain.showStage(1)).to.equal('For Sale Stage')
    await supplyChain.connect(seller).markProductSold(1, 1)
    expect(await supplyChain.showStage(1)).to.equal('Product Sold')
  })

  it('records who acted, when, and how many units moved', async () => {
    const { supplyChain, distributor, seller } = await manufacturedFixture()
    const tx = await supplyChain.connect(distributor).distributeProduct(1, 60)
    const block = await ethers.provider.getBlock((await tx.wait())!.blockNumber)
    await supplyChain.connect(seller).listForSale(1, 1, 20)
    await supplyChain.connect(seller).markProductSold(1, 5)

    const history = await supplyChain.getHistory(1)
    expect(history.map((m) => Number(m.action))).to.deep.equal([0, 1, 2, 3, 4, 5])
    expect(history.map((m) => Number(m.quantity))).to.deep.equal([0, 0, 100, 60, 20, 5])
    expect(history[3].actor).to.equal(distributor.address)
    expect(history[3].timestamp).to.equal(BigInt(block!.timestamp))
    await expect(supplyChain.getHistory(2)).to.be.revertedWith('Invalid product id')
  })

  // Manufactured product with 20 units at the seller, and a customer without any role
  async function onSaleFixture() {
    const ctx = await manufacturedFixture()
    const { supplyChain, distributor, seller } = ctx
    await supplyChain.connect(distributor).distributeProduct(1, 60)
    await supplyChain.connect(seller).listForSale(1, 1, 20)
    await supplyChain.connect(seller).setPrice(1, PRICE)
    const signers = await ethers.getSigners()
    return { ...ctx, customer: signers[6], stranger: signers[7] }
  }

  describe('customer orders', () => {
    it('goes from placed to shipped to delivered', async () => {
      const { supplyChain, seller, customer } = await onSaleFixture()
      await supplyChain.connect(customer).placeOrder(1, 1, 3, { value: PRICE * 3n })
      // Ordering alone moves no stock
      expect(await supplyChain.stockOf(1, ROLE.SELLER, 1)).to.equal(20n)

      await supplyChain.connect(seller).shipOrder(1)
      expect(await supplyChain.stockOf(1, ROLE.SELLER, 1)).to.equal(17n)
      expect((await supplyChain.ProductStock(1)).soldQuantity).to.equal(3n)

      await supplyChain.connect(customer).confirmDelivery(1)
      const order = await supplyChain.ORDERS(1)
      expect(order.status).to.equal(2n)
      expect(order.customer).to.equal(customer.address)
      expect(order.deliveredAt).to.be.greaterThan(0n)
      expect((await supplyChain.ProductStock(1)).soldQuantity).to.equal(3n)

      const history = await supplyChain.getHistory(1)
      expect(history.slice(-2).map((m) => Number(m.action))).to.deep.equal([6, 7])
      expect(history.at(-1)!.actor).to.equal(customer.address)
    })

    it('lets only the right person act, in the right order', async () => {
      const { supplyChain, seller, customer, stranger } = await onSaleFixture()
      await supplyChain.connect(customer).placeOrder(1, 1, 3, { value: PRICE * 3n })
      await expect(supplyChain.connect(customer).confirmDelivery(1)).to.be.revertedWith('Wrong order status')
      await expect(supplyChain.connect(stranger).shipOrder(1)).to.be.revertedWith('Not your order')
      await expect(supplyChain.connect(stranger).cancelOrder(1)).to.be.revertedWith('Not your order')
      await supplyChain.connect(seller).shipOrder(1)
      await expect(supplyChain.connect(seller).shipOrder(1)).to.be.revertedWith('Wrong order status')
      await expect(supplyChain.connect(seller).confirmDelivery(1)).to.be.revertedWith('Not your order')
      await expect(supplyChain.connect(customer).cancelOrder(1)).to.be.revertedWith('Wrong order status')
      await supplyChain.connect(customer).confirmDelivery(1)
      await expect(supplyChain.connect(customer).confirmDelivery(1)).to.be.revertedWith('Wrong order status')
    })

    it('refuses invalid orders and orders that do not exist', async () => {
      const { supplyChain, seller, customer } = await onSaleFixture()
      const shop = supplyChain.connect(customer)
      await expect(shop.placeOrder(1, 1, 0, { value: PRICE * 0n })).to.be.revertedWith('Invalid quantity')
      await expect(shop.placeOrder(1, 1, 21, { value: PRICE * 21n })).to.be.revertedWith('Insufficient stock')
      await expect(shop.placeOrder(1, 2, 1, { value: PRICE * 1n })).to.be.revertedWith('Invalid seller')
      await expect(shop.placeOrder(2, 1, 1, { value: PRICE * 1n })).to.be.revertedWith('Invalid product id')
      await expect(supplyChain.connect(seller).placeOrder(1, 1, 1, { value: PRICE * 1n })).to.be.revertedWith('Own shop')
      await expect(supplyChain.connect(seller).shipOrder(9)).to.be.revertedWith('Invalid product id')
      await expect(shop.confirmDelivery(9)).to.be.revertedWith('Not your order')
    })

    it('never ships more than the stock when orders compete', async () => {
      const { supplyChain, seller, customer, stranger } = await onSaleFixture()
      await supplyChain.connect(customer).placeOrder(1, 1, 15, { value: PRICE * 15n })
      await supplyChain.connect(stranger).placeOrder(1, 1, 15, { value: PRICE * 15n })
      await supplyChain.connect(seller).shipOrder(1)
      await expect(supplyChain.connect(seller).shipOrder(2)).to.be.revertedWith('Insufficient stock')
      await supplyChain.connect(stranger).cancelOrder(2)
      expect(await supplyChain.stockOf(1, ROLE.SELLER, 1)).to.equal(5n)
    })

    it('reaches the Sold stage when the last units are shipped', async () => {
      const { supplyChain, distributor, seller, customer } = await onSaleFixture()
      await supplyChain.connect(distributor).distributeProduct(1, 40)
      await supplyChain.connect(seller).listForSale(1, 1, 80)
      await supplyChain.connect(seller).markProductSold(1, 90)
      await supplyChain.connect(customer).placeOrder(1, 1, 10, { value: PRICE * 10n })
      await supplyChain.connect(seller).shipOrder(1)
      expect(await supplyChain.showStage(1)).to.equal('Product Sold')
    })
  })

  describe('product recall', () => {
    it('blocks every step, records the reason and keeps the history', async () => {
      const { supplyChain, producer, distributor, seller, customer } = await onSaleFixture()
      await supplyChain.connect(customer).placeOrder(1, 1, 2, { value: PRICE * 2n })
      await supplyChain.connect(customer).placeOrder(1, 1, 1, { value: PRICE * 1n })
      await supplyChain.connect(seller).shipOrder(2)
      await supplyChain.connect(producer).recallProduct(1, 'Overheating')

      const recall = await supplyChain.RECALLS(1)
      expect(recall.reason).to.equal('Overheating')
      expect(recall.timestamp).to.be.greaterThan(0n)
      expect(Number((await supplyChain.getHistory(1)).at(-1)!.action)).to.equal(8)

      const blocked = 'Product recalled'
      await expect(supplyChain.connect(distributor).distributeProduct(1, 1)).to.be.revertedWith(blocked)
      await expect(supplyChain.connect(seller).listForSale(1, 1, 1)).to.be.revertedWith(blocked)
      await expect(supplyChain.connect(seller).markProductSold(1, 1)).to.be.revertedWith(blocked)
      await expect(supplyChain.connect(customer).placeOrder(1, 1, 1, { value: PRICE * 1n })).to.be.revertedWith(blocked)
      await expect(supplyChain.connect(seller).shipOrder(1)).to.be.revertedWith(blocked)
      await expect(supplyChain.connect(producer).recallProduct(1, 'Again')).to.be.revertedWith(blocked)

      // The customer can still cancel, or confirm what has already been shipped
      await supplyChain.connect(customer).cancelOrder(1)
      await supplyChain.connect(customer).confirmDelivery(2)
    })

    it('is reserved for the producer that made the product, with a reason', async () => {
      const { supplyChain, owner, producer, seller, stranger } = await onSaleFixture()
      await supplyChain.addProducer(stranger.address, 'Fab Two', 'Fes')
      for (const signer of [owner, seller, stranger]) {
        await expect(supplyChain.connect(signer).recallProduct(1, 'x')).to.be.revertedWith('Not the maker')
      }
      await expect(supplyChain.connect(producer).recallProduct(1, '')).to.be.revertedWith('Reason required')
      await supplyChain.connect(producer).addProduct('Radio', 'FM', 5)
      await expect(supplyChain.connect(producer).recallProduct(2, 'x')).to.be.revertedWith('Not manufactured')
    })
  })

  describe('suspended accounts', () => {
    it('blocks the actor, keeps its history, and can be undone', async () => {
      const { supplyChain, distributor } = await onSaleFixture()
      const before = (await supplyChain.getHistory(1)).length
      await supplyChain.setSuspended(distributor.address, true)
      await expect(supplyChain.connect(distributor).distributeProduct(1, 1)).to.be.revertedWith('Account suspended')
      // Registering the same address again does not lift the suspension
      await supplyChain.addDistributor(distributor.address, 'LogiCo bis', 'Rabat')
      await expect(supplyChain.connect(distributor).distributeProduct(1, 1)).to.be.revertedWith('Account suspended')

      expect((await supplyChain.getHistory(1)).length).to.equal(before)
      expect((await supplyChain.DISTRIBUTORS(1)).name).to.equal('LogiCo')
      expect(await supplyChain.stockOf(1, ROLE.DISTRIBUTOR, 1)).to.equal(40n)

      await supplyChain.setSuspended(distributor.address, false)
      await supplyChain.connect(distributor).distributeProduct(1, 1)
    })

    it('blocks every role', async () => {
      const { supplyChain, supplier, producer, seller, customer } = await onSaleFixture()
      await supplyChain.connect(producer).addProduct('Radio', 'FM', 5)
      await supplyChain.connect(customer).placeOrder(1, 1, 1, { value: PRICE * 1n })
      for (const actor of [supplier, producer, seller]) await supplyChain.setSuspended(actor.address, true)
      const blocked = 'Account suspended'
      await expect(supplyChain.connect(supplier).supplyProduct(2)).to.be.revertedWith(blocked)
      await expect(supplyChain.connect(producer).addProduct('Radio', 'FM', 5)).to.be.revertedWith(blocked)
      await expect(supplyChain.connect(producer).processProduct(2)).to.be.revertedWith(blocked)
      await expect(supplyChain.connect(producer).recallProduct(1, 'x')).to.be.revertedWith(blocked)
      await expect(supplyChain.connect(seller).listForSale(1, 1, 1)).to.be.revertedWith(blocked)
      await expect(supplyChain.connect(seller).markProductSold(1, 1)).to.be.revertedWith(blocked)
      await expect(supplyChain.connect(seller).shipOrder(1)).to.be.revertedWith(blocked)
    })

    it('stops others from taking units held by a suspended account', async () => {
      const { supplyChain, producer, distributor, seller, customer } = await onSaleFixture()
      for (const actor of [producer, distributor, seller]) {
        await supplyChain.setSuspended(actor.address, true)
      }
      await supplyChain.setSuspended(distributor.address, false)
      await expect(supplyChain.connect(distributor).distributeProduct(1, 1)).to.be.revertedWith('Source suspended')
      await expect(supplyChain.connect(customer).placeOrder(1, 1, 1, { value: PRICE * 1n })).to.be.revertedWith('Source suspended')
      await supplyChain.setSuspended(seller.address, false)
      await supplyChain.setSuspended(distributor.address, true)
      await expect(supplyChain.connect(seller).listForSale(1, 1, 1)).to.be.revertedWith('Source suspended')
    })

    it('is reserved for the owner and for registered accounts', async () => {
      const { supplyChain, seller, distributor, stranger } = await onSaleFixture()
      await expect(supplyChain.connect(seller).setSuspended(distributor.address, true)).to.be.revertedWith('Only owner')
      await expect(supplyChain.setSuspended(stranger.address, true)).to.be.revertedWith('Actor not found')
    })
  })

  describe('payment', () => {
    it('keeps the money until the customer confirms the delivery, then pays the seller', async () => {
      const { supplyChain, seller, customer } = await onSaleFixture()
      await expect(
        supplyChain.connect(customer).placeOrder(1, 1, 3, { value: PRICE * 3n }),
      ).to.changeEtherBalances([customer, supplyChain], [-PRICE * 3n, PRICE * 3n])
      await expect(supplyChain.connect(seller).shipOrder(1)).to.changeEtherBalance(supplyChain, 0)
      await expect(supplyChain.connect(customer).confirmDelivery(1)).to.changeEtherBalances(
        [supplyChain, seller],
        [-PRICE * 3n, PRICE * 3n],
      )
    })

    it('refuses a wrong amount and a product without a price', async () => {
      const { supplyChain, producer, seller, customer } = await onSaleFixture()
      const shop = supplyChain.connect(customer)
      await expect(shop.placeOrder(1, 1, 3, { value: PRICE })).to.be.revertedWith('Wrong amount')
      await expect(shop.placeOrder(1, 1, 1, { value: PRICE * 2n })).to.be.revertedWith('Wrong amount')
      await expect(supplyChain.connect(producer).setPrice(1, 1)).to.be.revertedWith('Not seller')
      await supplyChain.connect(seller).setPrice(1, 0)
      await expect(shop.placeOrder(1, 1, 1)).to.be.revertedWith('No price')
    })

    it('gives the money back once when the customer cancels', async () => {
      const { supplyChain, customer } = await onSaleFixture()
      await supplyChain.connect(customer).placeOrder(1, 1, 3, { value: PRICE * 3n })
      await expect(supplyChain.connect(customer).cancelOrder(1)).to.changeEtherBalance(customer, PRICE * 3n)
      await expect(supplyChain.connect(customer).cancelOrder(1)).to.be.revertedWith('Wrong order status')
    })

    it('refunds a shipped order only after a recall', async () => {
      const { supplyChain, producer, seller, customer } = await onSaleFixture()
      await supplyChain.connect(customer).placeOrder(1, 1, 2, { value: PRICE * 2n })
      await supplyChain.connect(seller).shipOrder(1)
      await expect(supplyChain.connect(customer).cancelOrder(1)).to.be.revertedWith('Wrong order status')
      await supplyChain.connect(producer).recallProduct(1, 'Overheating')
      await expect(supplyChain.connect(customer).cancelOrder(1)).to.changeEtherBalance(customer, PRICE * 2n)
      expect((await supplyChain.ORDERS(1)).status).to.equal(5n)
      await expect(supplyChain.connect(customer).confirmDelivery(1)).to.be.revertedWith('Wrong order status')
    })

    it('lets the seller claim the payment after 14 days without an answer', async () => {
      const { supplyChain, seller, customer, stranger } = await onSaleFixture()
      await supplyChain.connect(customer).placeOrder(1, 1, 2, { value: PRICE * 2n })
      await supplyChain.connect(seller).shipOrder(1)
      await expect(supplyChain.connect(seller).claimPayment(1)).to.be.revertedWith('Too early to claim')
      await ethers.provider.send('evm_increaseTime', [14 * 24 * 3600])
      await expect(supplyChain.connect(stranger).claimPayment(1)).to.be.revertedWith('Not your order')
      await expect(supplyChain.connect(seller).claimPayment(1)).to.changeEtherBalance(seller, PRICE * 2n)
      await expect(supplyChain.connect(customer).confirmDelivery(1)).to.be.revertedWith('Wrong order status')
    })
  })

  describe('broker', () => {
    async function brokerFixture() {
      const ctx = await onSaleFixture()
      const broker = (await ethers.getSigners())[8]
      await ctx.supplyChain.addBroker(broker.address, 'Courtier Atlas', 'Rabat', 5)
      return { ...ctx, broker }
    }

    it('prepares an order, the customer pays it, and the commission is split on delivery', async () => {
      const { supplyChain, seller, customer, broker } = await brokerFixture()
      await supplyChain.connect(broker).proposeOrder(1, 1, 4, customer.address)
      expect((await supplyChain.ORDERS(1)).status).to.equal(4n)
      // Neither the price nor the commission can change once proposed
      await supplyChain.connect(seller).setPrice(1, PRICE * 9n)

      await supplyChain.connect(customer).payOrder(1, { value: PRICE * 4n })
      await supplyChain.connect(seller).shipOrder(1)
      const commission = (PRICE * 4n * 5n) / 100n
      await expect(supplyChain.connect(customer).confirmDelivery(1)).to.changeEtherBalances(
        [supplyChain, seller, broker],
        [-PRICE * 4n, PRICE * 4n - commission, commission],
      )
    })

    it('lets the customer refuse, without moving any money', async () => {
      const { supplyChain, customer, stranger, broker } = await brokerFixture()
      await supplyChain.connect(customer).placeOrder(1, 1, 1, { value: PRICE })
      await supplyChain.connect(broker).proposeOrder(1, 1, 4, customer.address)
      await expect(supplyChain.connect(stranger).payOrder(2, { value: PRICE * 4n })).to.be.revertedWith('Not your order')
      await expect(supplyChain.connect(customer).payOrder(2, { value: 1n })).to.be.revertedWith('Wrong amount')
      await expect(supplyChain.connect(customer).cancelOrder(2)).to.changeEtherBalance(supplyChain, 0)
      await expect(supplyChain.connect(customer).payOrder(2, { value: PRICE * 4n })).to.be.revertedWith(
        'Wrong order status',
      )
    })

    it('is registered by the owner, with a limited commission, and can be suspended', async () => {
      const { supplyChain, seller, customer, stranger, broker } = await brokerFixture()
      await expect(supplyChain.connect(stranger).addBroker(stranger.address, 'x', 'y', 5)).to.be.revertedWith('Only owner')
      await expect(supplyChain.addBroker(stranger.address, 'x', 'y', 21)).to.be.revertedWith('Commission too high')
      await expect(supplyChain.addActor(stranger.address, 'x', 'y', 5)).to.be.revertedWith('Use addBroker')
      await expect(supplyChain.connect(seller).proposeOrder(1, 1, 1, customer.address)).to.be.revertedWith('Not broker')
      await expect(supplyChain.connect(broker).proposeOrder(1, 1, 1, broker.address)).to.be.revertedWith('Invalid customer')
      await supplyChain.connect(broker).proposeOrder(1, 1, 1, customer.address)
      await supplyChain.setSuspended(broker.address, true)
      await expect(supplyChain.connect(broker).proposeOrder(1, 1, 1, customer.address)).to.be.revertedWith(
        'Account suspended',
      )
      await expect(supplyChain.connect(customer).payOrder(1, { value: PRICE })).to.be.revertedWith('Source suspended')
    })

    it('does not block the seller when the broker wallet refuses money', async () => {
      const { supplyChain, seller, customer } = await brokerFixture()
      // The supply chain contract itself has no receive function, so it refuses plain transfers
      const refusing = await (await ethers.getContractFactory('SupplyChain')).deploy()
      const address = await refusing.getAddress()
      await supplyChain.addBroker(address, 'Contract', 'Rabat', 10)
      await ethers.provider.send('hardhat_impersonateAccount', [address])
      await ethers.provider.send('hardhat_setBalance', [address, '0xde0b6b3a7640000'])
      await supplyChain.connect(await ethers.getSigner(address)).proposeOrder(1, 1, 1, customer.address)
      await supplyChain.connect(customer).payOrder(1, { value: PRICE })
      await supplyChain.connect(seller).shipOrder(1)
      await expect(supplyChain.connect(customer).confirmDelivery(1)).to.changeEtherBalance(seller, PRICE)
    })
  })

  describe('IoT temperatures', () => {
    it('records readings and flags those outside the range', async () => {
      const { supplyChain, producer, stranger: sensor } = await onSaleFixture()
      await supplyChain.setSensor(sensor.address, true)
      await supplyChain.connect(sensor).recordTemperature(1, 300)
      await supplyChain.connect(producer).setTemperatureRange(1, 20, 80)
      for (const t of [20, 80, 81, -5]) await supplyChain.connect(sensor).recordTemperature(1, t)
      const readings = await supplyChain.getReadings(1)
      expect(readings.map((x) => Number(x.temperature))).to.deep.equal([300, 20, 80, 81, -5])
      expect(readings.map((x) => x.alert)).to.deep.equal([false, false, false, true, true])
      expect(readings[0].sensor).to.equal(sensor.address)
    })

    it('accepts only registered sensors, and the range only from the producer', async () => {
      const { supplyChain, producer, seller, stranger } = await onSaleFixture()
      await expect(supplyChain.connect(stranger).recordTemperature(1, 40)).to.be.revertedWith('Not a sensor')
      await expect(supplyChain.connect(stranger).setSensor(stranger.address, true)).to.be.revertedWith('Only owner')
      await expect(supplyChain.connect(seller).setTemperatureRange(1, 20, 80)).to.be.revertedWith('Not the creator')
      await expect(supplyChain.connect(producer).setTemperatureRange(1, 80, 80)).to.be.revertedWith('Invalid range')
      await supplyChain.setSensor(stranger.address, true)
      await expect(supplyChain.connect(stranger).recordTemperature(9, 40)).to.be.revertedWith('Invalid product id')
      await supplyChain.setSensor(stranger.address, false)
      await expect(supplyChain.connect(stranger).recordTemperature(1, 40)).to.be.revertedWith('Not a sensor')
    })
  })
})
