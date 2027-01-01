// Brings the database up to date each time the server starts.
// It only ever ADDS missing tables and columns. It never deletes or rewrites data.
const pool = require('./db');

const TABLES = [
  `CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    full_name VARCHAR(100), phone_number VARCHAR(20), profile_picture VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS listings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    seller_id INT NOT NULL,
    title VARCHAR(150) NOT NULL, description TEXT,
    category VARCHAR(50) NOT NULL, price DECIMAL(12,2) NOT NULL,
    image_url VARCHAR(255), location VARCHAR(100),
    status VARCHAR(20) DEFAULT 'active',
    listing_order TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL,
    FOREIGN KEY (seller_id) REFERENCES users(id))`,
  `CREATE TABLE IF NOT EXISTS bump_subscriptions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    seller_id INT NOT NULL, listing_id INT NOT NULL,
    subscription_type VARCHAR(20) NOT NULL, amount_charged DECIMAL(10,2) NOT NULL,
    expiry_date DATETIME NOT NULL, auto_renew BOOLEAN DEFAULT FALSE,
    status VARCHAR(20) DEFAULT 'active', created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (seller_id) REFERENCES users(id), FOREIGN KEY (listing_id) REFERENCES listings(id))`,
  `CREATE TABLE IF NOT EXISTS buyer_contact_access (
    id INT AUTO_INCREMENT PRIMARY KEY,
    buyer_id INT NOT NULL, subscription_type VARCHAR(20) NOT NULL,
    amount_charged DECIMAL(10,2) NOT NULL, expiry_date DATETIME NOT NULL,
    auto_renew BOOLEAN DEFAULT FALSE, status VARCHAR(20) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (buyer_id) REFERENCES users(id))`,
  `CREATE TABLE IF NOT EXISTS payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL, user_type VARCHAR(20) NOT NULL, feature VARCHAR(30) NOT NULL,
    amount DECIMAL(10,2) NOT NULL, currency VARCHAR(10) DEFAULT 'ZMW',
    subscription_type VARCHAR(20), payment_method VARCHAR(30),
    status VARCHAR(20) DEFAULT 'pending', transaction_ref VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, completed_at TIMESTAMP NULL,
    FOREIGN KEY (user_id) REFERENCES users(id))`,
  `CREATE TABLE IF NOT EXISTS listing_images (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL, listing_id INT NULL, position INT NOT NULL DEFAULT 0,
    mime VARCHAR(20) NOT NULL, data MEDIUMBLOB NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_img_listing (listing_id), INDEX idx_img_user (user_id))`,
  `CREATE TABLE IF NOT EXISTS favourites (
    user_id INT NOT NULL, listing_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (user_id, listing_id))`,
  `CREATE TABLE IF NOT EXISTS conversations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    listing_id INT NOT NULL, buyer_id INT NOT NULL, seller_id INT NOT NULL,
    last_message_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_conv (listing_id, buyer_id), INDEX idx_conv_seller (seller_id), INDEX idx_conv_buyer (buyer_id))`,
  `CREATE TABLE IF NOT EXISTS messages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    conversation_id INT NOT NULL, sender_id INT NOT NULL, body TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_msg_conv (conversation_id, id))`,
  `CREATE TABLE IF NOT EXISTS reports (
    id INT AUTO_INCREMENT PRIMARY KEY,
    listing_id INT NOT NULL, user_id INT NOT NULL, reason VARCHAR(60) NOT NULL, details VARCHAR(1000),
    status VARCHAR(20) NOT NULL DEFAULT 'open', created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`,
  // Proof that a person may list a property. Only admins can open these.
  `CREATE TABLE IF NOT EXISTS property_documents (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL, listing_id INT NULL, filename VARCHAR(150) NOT NULL,
    mime VARCHAR(20) NOT NULL, data MEDIUMBLOB NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_doc_listing (listing_id), INDEX idx_doc_user (user_id))`,
  // One row each time a seller marks something as sold to a buyer
  `CREATE TABLE IF NOT EXISTS sales (
    id INT AUTO_INCREMENT PRIMARY KEY,
    conversation_id INT NOT NULL, listing_id INT NOT NULL, seller_id INT NOT NULL, buyer_id INT NOT NULL,
    size VARCHAR(20) NULL, colour VARCHAR(20) NULL, qty INT NOT NULL DEFAULT 1,
    status VARCHAR(20) NOT NULL DEFAULT 'done', created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_sale_conv (conversation_id))`,
  `CREATE TABLE IF NOT EXISTS ratings (
    sale_id INT NOT NULL, rater_id INT NOT NULL, rated_id INT NOT NULL,
    stars TINYINT NOT NULL, tags VARCHAR(500) NOT NULL DEFAULT '[]',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (sale_id, rater_id), INDEX idx_rated (rated_id))`,
  // What happened to each email, so the team can help someone who says nothing arrived. Kept for 30 days.
  `CREATE TABLE IF NOT EXISTS email_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(100) NOT NULL, subject VARCHAR(150) NOT NULL, result VARCHAR(20) NOT NULL, detail VARCHAR(300) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX idx_email_time (created_at))`,
  `CREATE TABLE IF NOT EXISTS settings (name VARCHAR(40) PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS admin_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    admin_id INT NOT NULL, action VARCHAR(60) NOT NULL, target VARCHAR(200) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS adverts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    advertiser VARCHAR(100) NOT NULL, headline VARCHAR(80) NOT NULL, link VARCHAR(500) NOT NULL,
    placement VARCHAR(20) NOT NULL, mime VARCHAR(20) NOT NULL, data MEDIUMBLOB NOT NULL,
    ends_at DATE NOT NULL, amount_paid DECIMAL(10,2) NOT NULL DEFAULT 0,
    views INT NOT NULL DEFAULT 0, clicks INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS password_resets (
    token_hash CHAR(64) PRIMARY KEY, user_id INT NOT NULL, expires_at DATETIME NOT NULL)`,
];

const COLUMNS = [
  ['listings', 'subcategory', 'VARCHAR(60) NULL'],
  ['listings', 'item_condition', 'VARCHAR(20) NULL'],
  ['listings', 'price_type', "VARCHAR(20) NOT NULL DEFAULT 'fixed'"],
  ['listings', 'area', 'VARCHAR(100) NULL'],
  ['listings', 'employer', 'VARCHAR(100) NULL'],
  ['listings', 'work_mode', 'VARCHAR(20) NULL'],
  ['listings', 'address', 'VARCHAR(200) NULL'],
  ['listings', 'variants', 'TEXT NULL'], // clothing stock: [{ size, colour, qty }]
  ['listings', 'specs', 'TEXT NULL'], // item details: { brand: 'HP', includes: ['Charger'] }
  ['listings', 'spec_text', 'VARCHAR(1000) NULL'], // the same, as plain words for search
  ['ratings', 'reported_at', 'DATETIME NULL'],
  ['ratings', 'report_note', 'VARCHAR(300) NULL'],
  ['ratings', 'removed_at', 'DATETIME NULL'],
  ['messages', 'sale_id', 'INT NULL'],
  ['listings', 'pay_period', 'VARCHAR(10) NULL'],
  ['listing_images', 'filename', 'VARCHAR(150) NULL'],
  ['listings', 'views', 'INT NOT NULL DEFAULT 0'],
  ['listings', 'proof_type', 'VARCHAR(80) NULL'],
  ['listings', 'review_note', 'VARCHAR(500) NULL'],
  ['payments', 'listing_id', 'INT NULL'],
  ['buyer_contact_access', 'feature', "VARCHAR(30) NOT NULL DEFAULT 'contact_reveal'"],
  ['users', 'role', "VARCHAR(20) NOT NULL DEFAULT 'user'"],
  ['users', 'suspended_at', 'DATETIME NULL'],
  ['users', 'deleted_at', 'DATETIME NULL'],
  ['users', 'password_changed_at', 'DATETIME NULL'],
];

// Early versions used fixed ENUM lists here, which would refuse new values such as 'pending'.
const WIDEN = [
  ['listings', 'status', "VARCHAR(20) DEFAULT 'active'"],
  ['payments', 'feature', 'VARCHAR(30) NOT NULL'],
];

module.exports = async function migrate() {
  for (const sql of TABLES) await pool.query(sql);
  for (const [table, column, type] of COLUMNS) {
    const [rows] = await pool.query(
      'SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?',
      [table, column]
    );
    if (!rows.length) await pool.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  }
  for (const [table, column, type] of WIDEN) {
    const [rows] = await pool.query(
      "SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ? AND data_type = 'enum'",
      [table, column]
    );
    if (rows.length) await pool.query(`ALTER TABLE ${table} MODIFY COLUMN ${column} ${type}`);
  }
};
