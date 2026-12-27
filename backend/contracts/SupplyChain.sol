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

    enum ROLE {
        NONE,
        SUPPLIER,
        PRODUCER,
        DISTRIBUTOR,
        SELLER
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
        Sold
    }

    uint256 public productCtr = 0;
    uint256 public supplierCtr = 0;
    uint256 public producerCtr = 0;
    uint256 public distributorCtr = 0;
    uint256 public sellerCtr = 0;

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

    mapping(uint256 => Product) public ProductStock;
    mapping(uint256 => Actor) public SUPPLIERS;
    mapping(uint256 => Actor) public PRODUCERS;
    mapping(uint256 => Actor) public DISTRIBUTORS;
    mapping(uint256 => Actor) public SELLERS;

    /// productId => role => actorId => units currently held by this actor
    mapping(uint256 => mapping(ROLE => mapping(uint256 => uint256))) public stockOf;
    mapping(uint256 => Movement[]) private history;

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

    function addActor(
        address _address,
        string memory _name,
        string memory _place,
        ROLE _role
    ) public onlyOwner {
        require(_address != address(0), "Invalid address");
        require(_role != ROLE.NONE, "Invalid role");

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

    function addProduct(string memory _name, string memory _description, uint256 _quantity) public {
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

    function supplyProduct(uint256 _productId) public {
        require(_productId > 0 && _productId <= productCtr, "Invalid product id");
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
    function processProduct(uint256 _productId) public {
        require(_productId > 0 && _productId <= productCtr, "Invalid product id");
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
    function distributeProduct(uint256 _productId, uint256 _quantity) public {
        require(_productId > 0 && _productId <= productCtr, "Invalid product id");
        uint256 _id = findDistributor(msg.sender);
        require(_id > 0, "Not distributor");
        Product storage p = ProductStock[_productId];
        require(p.stage == STAGE.InTransit || p.stage == STAGE.ForSale, "Wrong stage");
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
    function listForSale(uint256 _productId, uint256 _distributorId, uint256 _quantity) public {
        require(_productId > 0 && _productId <= productCtr, "Invalid product id");
        uint256 _id = findSeller(msg.sender);
        require(_id > 0, "Not seller");
        Product storage p = ProductStock[_productId];
        require(p.stage == STAGE.ForSale, "Wrong stage");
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
    function markProductSold(uint256 _productId, uint256 _quantity) public {
        require(_productId > 0 && _productId <= productCtr, "Invalid product id");
        uint256 _id = findSeller(msg.sender);
        require(_id > 0, "Not seller");
        Product storage p = ProductStock[_productId];
        require(p.stage == STAGE.ForSale, "Wrong stage");
        require(_quantity > 0, "Invalid quantity");
        require(stockOf[_productId][ROLE.SELLER][_id] >= _quantity, "Insufficient stock");
        stockOf[_productId][ROLE.SELLER][_id] -= _quantity;
        p.soldQuantity += _quantity;
        if (p.soldQuantity == p.quantity) {
            p.stage = STAGE.Sold;
        }
        record(_productId, ACTION.Sold, ROLE.SELLER, _id, ROLE.SELLER, _id, ROLE.NONE, 0, _quantity);
        emit ProductStageUpdated(_productId, p.stage);
    }

    /// Full dated history of a product, oldest first.
    function getHistory(uint256 _productId) public view returns (Movement[] memory) {
        require(_productId > 0 && _productId <= productCtr, "Invalid product id");
        return history[_productId];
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

}
