DROP TABLE IF EXISTS sales, products CASCADE;

CREATE TABLE products (
    id            SERIAL PRIMARY KEY,
    sku           TEXT UNIQUE NOT NULL,
    name          TEXT NOT NULL,
    category      TEXT NOT NULL,
    unit_cost     NUMERIC(10,2) NOT NULL,
    unit_price    NUMERIC(10,2) NOT NULL,
    stock         INTEGER NOT NULL CHECK (stock >= 0),
    reorder_point INTEGER NOT NULL DEFAULT 50
);

CREATE TABLE sales (
    id         SERIAL PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES products(id),
    quantity   INTEGER NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(10,2) NOT NULL,
    sold_at    DATE NOT NULL
);

CREATE INDEX idx_sales_product_date ON sales(product_id, sold_at);
CREATE INDEX idx_sales_date ON sales(sold_at);
