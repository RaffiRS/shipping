CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  sku VARCHAR(100) UNIQUE NOT NULL,
  category VARCHAR(100),
  price NUMERIC(12,2) NOT NULL,
  stock INT NOT NULL,
  description TEXT
);

INSERT INTO products (name, sku, category, price, stock, description)
VALUES
('Kemeja Batik Premium', 'BATIK-001', 'Fashion', 150000, 50, 'Kemeja batik lengan panjang'),
('Headphone Wireless', 'ELEC-001', 'Elektronik', 350000, 30, 'Headphone bluetooth')
ON CONFLICT (sku) DO NOTHING;
