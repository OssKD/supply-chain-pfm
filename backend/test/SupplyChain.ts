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
})
