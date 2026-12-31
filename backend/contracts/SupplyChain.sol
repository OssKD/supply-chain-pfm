// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

contract SupplyChain {
    address public owner;

    constructor() {
        owner = msg.sender;
    }

    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner");
        _;
    }

    /// A suspended account keeps its history but can no longer act.
    modifier notSuspended() {
        require(!suspended[msg.sender], "Account suspended");
        _;
    }

    /// The product exists and has not been recalled.
    modifier usable(uint256 _productId) {
        require(_productId > 0 && _productId <= productCtr, "Invalid product id");
        require(RECALLS[_productId].timestamp == 0, "Product recalled");
        _;
    }

    enum ROLE {
        NONE,
        SUPPLIER,
        PRODUCER,
        DISTRIBUTOR,
        SELLER,
        BROKER
    }

    enum STAGE {
        Created,
        Processing,
        InTransit,
        ForSale,
        Sold
    }

    enum ACTION {
        Created,
        Supplied,
        Manufactured,
        Distributed,
        Listed,
        Sold,
        Shipped,
        Delivered,
        Recalled
    }

    enum ORDER_STATUS {
        Placed,
        Shipped,
        Delivered,
        Cancelled,
        Proposed, // prepared by a broker, the customer has not paid yet
        Refunded, // recalled after shipping, the customer got the money back
        Closed // never confirmed by the customer, the seller was paid after CLAIM_DELAY
    }

    uint256 public productCtr = 0;
    uint256 public supplierCtr = 0;
    uint256 public producerCtr = 0;
    uint256 public distributorCtr = 0;
    uint256 public sellerCtr = 0;
    uint256 public orderCtr = 0;
    uint256 public brokerCtr = 0;

    /// A broker cannot take more than this share of an order.
    uint256 public constant MAX_COMMISSION_PERCENT = 20;
    /// If the customer never confirms the delivery, the seller can claim the payment after this delay.
    uint256 public constant CLAIM_DELAY = 14 days;

    struct Product {
        uint256 id;
        string name;
        string description;
        uint256 supplierId;
        uint256 producerId;
        uint256 distributorId;
        uint256 sellerId;
        STAGE stage;
        uint256 quantity; // units ordered / manufactured
        uint256 soldQuantity; // units sold to final customers
    }

    /// One line of the product history: who did what, when, and how many units moved.
    /// fromRole / toRole are NONE when units enter (manufacturing) or leave (sale) the chain.
    struct Movement {
        ACTION action;
        address actor;
        ROLE actorRole;
        uint256 actorId;
        ROLE fromRole;
        uint256 fromId;
        ROLE toRole;
        uint256 toId;
        uint256 quantity;
        uint256 timestamp;
    }

    struct Actor {
        address addr;
        uint256 id;
        string name;
        string place;
        ROLE role;
    }

    /// An order from a final customer. The customer is only a wallet address: it needs no role.
    struct Order {
        uint256 id;
        uint256 productId;
        uint256 sellerId;
        address customer;
        uint256 quantity;
        ORDER_STATUS status;
        uint256 placedAt;
        uint256 shippedAt;
        uint256 deliveredAt;
        uint256 total; // wei paid by the customer
        uint256 brokerId; // 0 when the customer ordered without a broker
        uint256 commission; // wei of `total` that go to the broker
    }

    /// One measurement sent by a sensor. Temperatures are in tenths of a degree: 45 means 4.5 C.
    struct Reading {
        int16 temperature;
        bool alert; // outside the allowed range when it was recorded
        address sensor;
        uint64 timestamp;
    }

    /// Temperatures the product must stay between, in tenths of a degree.
    struct TemperatureRange {
        int16 min;
        int16 max;
        bool set;
    }

    /// timestamp is 0 when the product has not been recalled.
    struct Recall {
        string reason;
        uint256 timestamp;
    }

    mapping(uint256 => Product) public ProductStock;
    mapping(uint256 => Actor) public SUPPLIERS;
    mapping(uint256 => Actor) public PRODUCERS;
    mapping(uint256 => Actor) public DISTRIBUTORS;
    mapping(uint256 => Actor) public SELLERS;

    /// productId => role => actorId => units currently held by this actor
    mapping(uint256 => mapping(ROLE => mapping(uint256 => uint256))) public stockOf;
    mapping(uint256 => Movement[]) private history;

    mapping(uint256 => Order) public ORDERS;
    mapping(uint256 => Recall) public RECALLS;
    /// Accounts the owner has suspended. It covers every role held by the address.
    mapping(address => bool) public suspended;

    mapping(uint256 => Actor) public BROKERS;
    /// brokerId => percent of the order total
    mapping(uint256 => uint256) public commissionPercent;
    /// productId => sellerId => price of one unit in wei (0 = not sold online)
    mapping(uint256 => mapping(uint256 => uint256)) public priceOf;

    /// Wallets of the IoT devices that may record temperatures
    mapping(address => bool) public sensors;
    mapping(uint256 => TemperatureRange) public temperatureRange;
    mapping(uint256 => Reading[]) private readings;

    event ActorAdded(uint256 indexed actorId, ROLE indexed role, address indexed actor, string name, string place);
    event ProductAdded(uint256 indexed productId, string name);
    event ProductStageUpdated(uint256 indexed productId, STAGE indexed stage);
    event StockMoved(
        uint256 indexed productId,
        ACTION indexed action,
        address indexed actor,
        uint256 quantity,
        uint256 timestamp
    );
    event OrderUpdated(uint256 indexed orderId, ORDER_STATUS indexed status, address indexed customer);
    event ProductRecalled(uint256 indexed productId, address indexed producer, string reason);
    event ActorSuspended(address indexed actor, bool suspended);
    event PriceSet(uint256 indexed productId, uint256 indexed sellerId, uint256 price);
    event PaymentReleased(uint256 indexed orderId, uint256 sellerAmount, uint256 brokerAmount);
    event PaymentRefunded(uint256 indexed orderId, address indexed customer, uint256 amount);
    event SensorSet(address indexed sensor, bool allowed);
    event TemperatureRecorded(uint256 indexed productId, address indexed sensor, int16 temperature, bool alert);

    function addActor(
        address _address,
        string memory _name,
        string memory _place,
        ROLE _role
    ) public onlyOwner {
        require(_address != address(0), "Invalid address");
        require(_role != ROLE.NONE, "Invalid role");
        require(_role != ROLE.BROKER, "Use addBroker");

        if (_role == ROLE.SUPPLIER) {
            supplierCtr++;
            SUPPLIERS[supplierCtr] = Actor(_address, supplierCtr, _name, _place, _role);
            emit ActorAdded(supplierCtr, _role, _address, _name, _place);
        } else if (_role == ROLE.PRODUCER) {
            producerCtr++;
            PRODUCERS[producerCtr] = Actor(_address, producerCtr, _name, _place, _role);
            emit ActorAdded(producerCtr, _role, _address, _name, _place);
        } else if (_role == ROLE.DISTRIBUTOR) {
            distributorCtr++;
            DISTRIBUTORS[distributorCtr] = Actor(_address, distributorCtr, _name, _place, _role);
            emit ActorAdded(distributorCtr, _role, _address, _name, _place);
        } else if (_role == ROLE.SELLER) {
            sellerCtr++;
            SELLERS[sellerCtr] = Actor(_address, sellerCtr, _name, _place, _role);
            emit ActorAdded(sellerCtr, _role, _address, _name, _place);
        }
    }

    function addSupplier(address _address, string memory _name, string memory _place) public onlyOwner {
        addActor(_address, _name, _place, ROLE.SUPPLIER);
    }

    function addProducer(address _address, string memory _name, string memory _place) public onlyOwner {
        addActor(_address, _name, _place, ROLE.PRODUCER);
    }

    function addDistributor(address _address, string memory _name, string memory _place) public onlyOwner {
        addActor(_address, _name, _place, ROLE.DISTRIBUTOR);
    }

    function addSeller(address _address, string memory _name, string memory _place) public onlyOwner {
        addActor(_address, _name, _place, ROLE.SELLER);
    }

    /// A broker brings customers to the sellers and earns a share of each order it prepared.
    function addBroker(address _address, string memory _name, string memory _place, uint256 _commissionPercent)
        public
        onlyOwner
    {
        require(_address != address(0), "Invalid address");
        require(_commissionPercent <= MAX_COMMISSION_PERCENT, "Commission too high");
        brokerCtr++;
        BROKERS[brokerCtr] = Actor(_address, brokerCtr, _name, _place, ROLE.BROKER);
        commissionPercent[brokerCtr] = _commissionPercent;
        emit ActorAdded(brokerCtr, ROLE.BROKER, _address, _name, _place);
    }

    /// Suspends or reactivates a registered account. Nothing is deleted.
    function setSuspended(address _address, bool _suspended) public onlyOwner {
        require(
            findSupplier(_address) > 0 || findProducer(_address) > 0 || findDistributor(_address) > 0
                || findSeller(_address) > 0 || findBroker(_address) > 0,
            "Actor not found"
        );
        suspended[_address] = _suspended;
        emit ActorSuspended(_address, _suspended);
    }

    function addProduct(string memory _name, string memory _description, uint256 _quantity) public notSuspended {
        require(supplierCtr > 0 && producerCtr > 0 && distributorCtr > 0 && sellerCtr > 0, "All roles required");
        uint256 _producerId = findProducer(msg.sender);
        require(_producerId > 0, "Not producer");
        require(_quantity > 0, "Invalid quantity");
        productCtr++;
        ProductStock[productCtr] = Product(
            productCtr,
            _name,
            _description,
            0,
            0,
            0,
            0,
            STAGE.Created,
            _quantity,
            0
        );
        // No units exist yet: they enter the producer's stock in processProduct
        record(productCtr, ACTION.Created, ROLE.PRODUCER, _producerId, ROLE.NONE, 0, ROLE.NONE, 0, 0);
        emit ProductAdded(productCtr, _name);
    }

    function supplyProduct(uint256 _productId) public notSuspended usable(_productId) {
        uint256 _id = findSupplier(msg.sender);
        require(_id > 0, "Not supplier");
        require(ProductStock[_productId].stage == STAGE.Created, "Wrong stage");
        ProductStock[_productId].supplierId = _id;
        ProductStock[_productId].stage = STAGE.Processing;
        // Raw materials only, so no finished units are counted here
        record(_productId, ACTION.Supplied, ROLE.SUPPLIER, _id, ROLE.NONE, 0, ROLE.NONE, 0, 0);
        emit ProductStageUpdated(_productId, STAGE.Processing);
    }

    /// The producer manufactures the whole ordered quantity, which enters its stock.
    function processProduct(uint256 _productId) public notSuspended usable(_productId) {
        uint256 _id = findProducer(msg.sender);
        require(_id > 0, "Not producer");
        Product storage p = ProductStock[_productId];
        require(p.stage == STAGE.Processing, "Wrong stage");
        p.producerId = _id;
        p.stage = STAGE.InTransit;
        stockOf[_productId][ROLE.PRODUCER][_id] += p.quantity;
        record(_productId, ACTION.Manufactured, ROLE.PRODUCER, _id, ROLE.NONE, 0, ROLE.PRODUCER, _id, p.quantity);
        emit ProductStageUpdated(_productId, STAGE.InTransit);
    }

    /// The distributor takes `_quantity` units from the producer. Can be repeated while stock remains.
    function distributeProduct(uint256 _productId, uint256 _quantity) public notSuspended usable(_productId) {
        uint256 _id = findDistributor(msg.sender);
        require(_id > 0, "Not distributor");
        Product storage p = ProductStock[_productId];
        require(p.stage == STAGE.InTransit || p.stage == STAGE.ForSale, "Wrong stage");
        require(!suspended[PRODUCERS[p.producerId].addr], "Source suspended");
        moveStock(_productId, ROLE.PRODUCER, p.producerId, ROLE.DISTRIBUTOR, _id, _quantity);
        p.distributorId = _id;
        p.stage = STAGE.ForSale;
        record(
            _productId, ACTION.Distributed, ROLE.DISTRIBUTOR, _id,
            ROLE.PRODUCER, p.producerId, ROLE.DISTRIBUTOR, _id, _quantity
        );
        emit ProductStageUpdated(_productId, STAGE.ForSale);
    }

    /// The seller takes `_quantity` units from the chosen distributor. Can be repeated while stock remains.
    function listForSale(uint256 _productId, uint256 _distributorId, uint256 _quantity) public notSuspended usable(_productId) {
        uint256 _id = findSeller(msg.sender);
        require(_id > 0, "Not seller");
        Product storage p = ProductStock[_productId];
        require(p.stage == STAGE.ForSale, "Wrong stage");
        require(!suspended[DISTRIBUTORS[_distributorId].addr], "Source suspended");
        moveStock(_productId, ROLE.DISTRIBUTOR, _distributorId, ROLE.SELLER, _id, _quantity);
        p.sellerId = _id;
        record(
            _productId, ACTION.Listed, ROLE.SELLER, _id,
            ROLE.DISTRIBUTOR, _distributorId, ROLE.SELLER, _id, _quantity
        );
        emit ProductStageUpdated(_productId, STAGE.ForSale);
    }

    /// The seller sells `_quantity` units from its own stock.
    /// The product reaches the Sold stage once every unit has been sold.
    function markProductSold(uint256 _productId, uint256 _quantity) public notSuspended usable(_productId) {
        uint256 _id = findSeller(msg.sender);
        require(_id > 0, "Not seller");
        sellUnits(_productId, _id, _quantity);
        record(_productId, ACTION.Sold, ROLE.SELLER, _id, ROLE.SELLER, _id, ROLE.NONE, 0, _quantity);
        emit ProductStageUpdated(_productId, ProductStock[_productId].stage);
    }

    /// Each seller chooses its own price for one unit, in wei. A price of 0 stops online orders.
    function setPrice(uint256 _productId, uint256 _price) public notSuspended usable(_productId) {
        uint256 _id = findSeller(msg.sender);
        require(_id > 0, "Not seller");
        priceOf[_productId][_id] = _price;
        emit PriceSet(_productId, _id, _price);
    }

    /// Any wallet can order units that a seller holds, by paying the exact price.
    /// The contract keeps the money until the delivery is confirmed.
    /// The stock moves only when the seller ships, so an order alone cannot block a seller's units.
    function placeOrder(uint256 _productId, uint256 _sellerId, uint256 _quantity)
        public
        payable
        notSuspended
        usable(_productId)
    {
        Order storage o = createOrder(_productId, _sellerId, _quantity, msg.sender);
        require(msg.value == o.total, "Wrong amount");
        o.status = ORDER_STATUS.Placed;
        emit OrderUpdated(o.id, ORDER_STATUS.Placed, msg.sender);
    }

    /// A broker prepares an order for a customer. Nothing is paid until the customer accepts with payOrder.
    /// The price and the commission are fixed now, so nobody can change them afterwards.
    function proposeOrder(uint256 _productId, uint256 _sellerId, uint256 _quantity, address _customer)
        public
        notSuspended
        usable(_productId)
    {
        uint256 _brokerId = findBroker(msg.sender);
        require(_brokerId > 0, "Not broker");
        require(_customer != address(0) && _customer != msg.sender, "Invalid customer");
        Order storage o = createOrder(_productId, _sellerId, _quantity, _customer);
        o.status = ORDER_STATUS.Proposed;
        o.brokerId = _brokerId;
        o.commission = (o.total * commissionPercent[_brokerId]) / 100;
        emit OrderUpdated(o.id, ORDER_STATUS.Proposed, _customer);
    }

    /// The customer accepts the order prepared by the broker and pays it.
    function payOrder(uint256 _orderId) public payable notSuspended usable(ORDERS[_orderId].productId) {
        Order storage o = ORDERS[_orderId];
        require(o.customer == msg.sender, "Not your order");
        require(o.status == ORDER_STATUS.Proposed, "Wrong order status");
        require(!suspended[SELLERS[o.sellerId].addr] && !suspended[BROKERS[o.brokerId].addr], "Source suspended");
        require(stockOf[o.productId][ROLE.SELLER][o.sellerId] >= o.quantity, "Insufficient stock");
        require(msg.value == o.total, "Wrong amount");
        o.status = ORDER_STATUS.Placed;
        emit OrderUpdated(_orderId, ORDER_STATUS.Placed, msg.sender);
    }

    /// The seller sends the ordered units, which count as sold from now on.
    function shipOrder(uint256 _orderId) public notSuspended usable(ORDERS[_orderId].productId) {
        Order storage o = ORDERS[_orderId];
        require(SELLERS[o.sellerId].addr == msg.sender, "Not your order");
        require(o.status == ORDER_STATUS.Placed, "Wrong order status");
        sellUnits(o.productId, o.sellerId, o.quantity);
        o.status = ORDER_STATUS.Shipped;
        o.shippedAt = block.timestamp;
        record(
            o.productId, ACTION.Shipped, ROLE.SELLER, o.sellerId,
            ROLE.SELLER, o.sellerId, ROLE.NONE, 0, o.quantity
        );
        emit ProductStageUpdated(o.productId, ProductStock[o.productId].stage);
        emit OrderUpdated(_orderId, ORDER_STATUS.Shipped, o.customer);
    }

    /// Only the customer can say that the order has arrived. Still possible after a recall, because it is a fact.
    function confirmDelivery(uint256 _orderId) public {
        Order storage o = ORDERS[_orderId];
        require(o.customer == msg.sender, "Not your order");
        require(o.status == ORDER_STATUS.Shipped, "Wrong order status");
        o.status = ORDER_STATUS.Delivered;
        o.deliveredAt = block.timestamp;
        // The units left the stock when they were shipped
        record(o.productId, ACTION.Delivered, ROLE.NONE, 0, ROLE.NONE, 0, ROLE.NONE, 0, o.quantity);
        emit OrderUpdated(_orderId, ORDER_STATUS.Delivered, msg.sender);
        releasePayment(o);
    }

    /// The customer can cancel until the seller ships, or refuse a broker's proposal.
    /// After shipping, the money comes back only if the product has been recalled.
    function cancelOrder(uint256 _orderId) public {
        Order storage o = ORDERS[_orderId];
        require(o.customer == msg.sender, "Not your order");
        ORDER_STATUS _before = o.status;
        bool _recalled = _before == ORDER_STATUS.Shipped && RECALLS[o.productId].timestamp > 0;
        require(
            _before == ORDER_STATUS.Placed || _before == ORDER_STATUS.Proposed || _recalled, "Wrong order status"
        );
        // The status changes before the money moves, so a second call cannot be refunded again
        o.status = _recalled ? ORDER_STATUS.Refunded : ORDER_STATUS.Cancelled;
        emit OrderUpdated(_orderId, o.status, msg.sender);
        if (_before != ORDER_STATUS.Proposed) {
            emit PaymentRefunded(_orderId, msg.sender, o.total);
            require(sendMoney(msg.sender, o.total), "Payment failed");
        }
    }

    /// Protects the seller from a customer who never confirms. Refused after a recall.
    function claimPayment(uint256 _orderId) public notSuspended usable(ORDERS[_orderId].productId) {
        Order storage o = ORDERS[_orderId];
        require(SELLERS[o.sellerId].addr == msg.sender, "Not your order");
        require(o.status == ORDER_STATUS.Shipped, "Wrong order status");
        require(block.timestamp >= o.shippedAt + CLAIM_DELAY, "Too early to claim");
        o.status = ORDER_STATUS.Closed;
        emit OrderUpdated(_orderId, ORDER_STATUS.Closed, o.customer);
        releasePayment(o);
    }

    /// Allows or removes the wallet of an IoT device.
    function setSensor(address _sensor, bool _allowed) public onlyOwner {
        require(_sensor != address(0), "Invalid address");
        sensors[_sensor] = _allowed;
        emit SensorSet(_sensor, _allowed);
    }

    /// The producer that created the product says which temperatures are allowed, in tenths of a degree.
    function setTemperatureRange(uint256 _productId, int16 _min, int16 _max)
        public
        notSuspended
        usable(_productId)
    {
        require(history[_productId][0].actor == msg.sender, "Not the creator");
        require(_min < _max, "Invalid range");
        temperatureRange[_productId] = TemperatureRange(_min, _max, true);
    }

    /// Called by the IoT device. The contract itself decides whether the temperature is an alert.
    function recordTemperature(uint256 _productId, int16 _temperature) public {
        require(sensors[msg.sender], "Not a sensor");
        require(_productId > 0 && _productId <= productCtr, "Invalid product id");
        TemperatureRange memory t = temperatureRange[_productId];
        bool _alert = t.set && (_temperature < t.min || _temperature > t.max);
        readings[_productId].push(Reading(_temperature, _alert, msg.sender, uint64(block.timestamp)));
        emit TemperatureRecorded(_productId, msg.sender, _temperature, _alert);
    }

    /// Every temperature recorded for a product, oldest first.
    function getReadings(uint256 _productId) public view returns (Reading[] memory) {
        return readings[_productId];
    }

    /// The producer that made the product blocks it for everyone. This cannot be undone.
    function recallProduct(uint256 _productId, string memory _reason) public notSuspended usable(_productId) {
        uint256 _producerId = ProductStock[_productId].producerId;
        require(_producerId > 0, "Not manufactured");
        require(PRODUCERS[_producerId].addr == msg.sender, "Not the maker");
        require(bytes(_reason).length > 0, "Reason required");
        RECALLS[_productId] = Recall(_reason, block.timestamp);
        record(_productId, ACTION.Recalled, ROLE.PRODUCER, _producerId, ROLE.NONE, 0, ROLE.NONE, 0, 0);
        emit ProductRecalled(_productId, msg.sender, _reason);
    }

    /// Full dated history of a product, oldest first.
    function getHistory(uint256 _productId) public view returns (Movement[] memory) {
        require(_productId > 0 && _productId <= productCtr, "Invalid product id");
        return history[_productId];
    }

    /// Checks shared by direct orders and broker proposals. The caller sets the status.
    function createOrder(uint256 _productId, uint256 _sellerId, uint256 _quantity, address _customer)
        private
        returns (Order storage o)
    {
        require(_sellerId > 0 && _sellerId <= sellerCtr, "Invalid seller");
        address _seller = SELLERS[_sellerId].addr;
        require(!suspended[_seller], "Source suspended");
        require(_seller != _customer, "Own shop");
        require(_quantity > 0, "Invalid quantity");
        require(stockOf[_productId][ROLE.SELLER][_sellerId] >= _quantity, "Insufficient stock");
        uint256 _price = priceOf[_productId][_sellerId];
        require(_price > 0, "No price");
        orderCtr++;
        o = ORDERS[orderCtr];
        o.id = orderCtr;
        o.productId = _productId;
        o.sellerId = _sellerId;
        o.customer = _customer;
        o.quantity = _quantity;
        o.placedAt = block.timestamp;
        o.total = _price * _quantity;
    }

    /// Pays the broker its commission and the seller the rest. The caller has already changed the status.
    function releasePayment(Order storage o) private {
        uint256 _commission = o.commission;
        // A broker wallet that refuses money must not block the seller's payment
        if (_commission > 0 && !sendMoney(BROKERS[o.brokerId].addr, _commission)) {
            _commission = 0;
        }
        emit PaymentReleased(o.id, o.total - _commission, _commission);
        require(sendMoney(SELLERS[o.sellerId].addr, o.total - _commission), "Payment failed");
    }

    function sendMoney(address _to, uint256 _amount) private returns (bool _sent) {
        (_sent, ) = payable(_to).call{value: _amount}("");
    }

    /// Takes units out of a seller's stock and moves the product to Sold when none are left to sell.
    function sellUnits(uint256 _productId, uint256 _sellerId, uint256 _quantity) private {
        Product storage p = ProductStock[_productId];
        require(p.stage == STAGE.ForSale, "Wrong stage");
        require(_quantity > 0, "Invalid quantity");
        require(stockOf[_productId][ROLE.SELLER][_sellerId] >= _quantity, "Insufficient stock");
        stockOf[_productId][ROLE.SELLER][_sellerId] -= _quantity;
        p.soldQuantity += _quantity;
        if (p.soldQuantity == p.quantity) {
            p.stage = STAGE.Sold;
        }
    }

    function moveStock(
        uint256 _productId,
        ROLE _fromRole,
        uint256 _fromId,
        ROLE _toRole,
        uint256 _toId,
        uint256 _quantity
    ) private {
        require(_quantity > 0, "Invalid quantity");
        require(stockOf[_productId][_fromRole][_fromId] >= _quantity, "Insufficient stock");
        stockOf[_productId][_fromRole][_fromId] -= _quantity;
        stockOf[_productId][_toRole][_toId] += _quantity;
    }

    function record(
        uint256 _productId,
        ACTION _action,
        ROLE _actorRole,
        uint256 _actorId,
        ROLE _fromRole,
        uint256 _fromId,
        ROLE _toRole,
        uint256 _toId,
        uint256 _quantity
    ) private {
        Movement storage m = history[_productId].push();
        m.action = _action;
        m.actor = msg.sender;
        m.actorRole = _actorRole;
        m.actorId = _actorId;
        m.fromRole = _fromRole;
        m.fromId = _fromId;
        m.toRole = _toRole;
        m.toId = _toId;
        m.quantity = _quantity;
        m.timestamp = block.timestamp;
        emit StockMoved(_productId, _action, msg.sender, _quantity, block.timestamp);
    }

    function showStage(uint256 _productId) public view returns (string memory) {
        require(productCtr > 0, "No products");
        STAGE stage = ProductStock[_productId].stage;
        if (stage == STAGE.Created) return "Product Created";
        if (stage == STAGE.Processing) return "Processing Stage";
        if (stage == STAGE.InTransit) return "In Transit Stage";
        if (stage == STAGE.ForSale) return "For Sale Stage";
        return "Product Sold";
    }

    function findSupplier(address _address) private view returns (uint256) {
        for (uint256 i = 1; i <= supplierCtr; i++) {
            if (SUPPLIERS[i].addr == _address) return SUPPLIERS[i].id;
        }
        return 0;
    }

    function findProducer(address _address) private view returns (uint256) {
        for (uint256 i = 1; i <= producerCtr; i++) {
            if (PRODUCERS[i].addr == _address) return PRODUCERS[i].id;
        }
        return 0;
    }

    function findDistributor(address _address) private view returns (uint256) {
        for (uint256 i = 1; i <= distributorCtr; i++) {
            if (DISTRIBUTORS[i].addr == _address) return DISTRIBUTORS[i].id;
        }
        return 0;
    }

    function findSeller(address _address) private view returns (uint256) {
        for (uint256 i = 1; i <= sellerCtr; i++) {
            if (SELLERS[i].addr == _address) return SELLERS[i].id;
        }
        return 0;
    }

    function findBroker(address _address) private view returns (uint256) {
        for (uint256 i = 1; i <= brokerCtr; i++) {
            if (BROKERS[i].addr == _address) return BROKERS[i].id;
        }
        return 0;
    }

}
