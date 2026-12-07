const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(__dirname, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// TURSO: use Turso (via an embedded replica) when TURSO_DATABASE_URL is set,
// otherwise fall back to the local SQLite file exactly as before.

let db;
if (process.env.TURSO_DATABASE_URL) {
  const Database = require('libsql');
  db = new Database(path.join(DATA_DIR, 'turso-replica.db'), {
    syncUrl: process.env.TURSO_DATABASE_URL,
    authToken: process.env.TURSO_AUTH_TOKEN,
  });
  db.sync();
} else {
  const { DatabaseSync } = require('node:sqlite');
  db = new DatabaseSync(path.join(DATA_DIR, 'sportswear.sqlite'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
}
db.exec(`
  CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, first_name TEXT NOT NULL, last_name TEXT NOT NULL, company TEXT DEFAULT '', phone TEXT DEFAULT '', role TEXT NOT NULL DEFAULT 'customer', customer_type TEXT NOT NULL DEFAULT 'retail', requested_customer_type TEXT DEFAULT '', addresses TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY, sku TEXT UNIQUE NOT NULL, name TEXT NOT NULL, category TEXT NOT NULL, subcategory TEXT DEFAULT '', brand TEXT DEFAULT '', price REAL NOT NULL, wholesale_price REAL, description TEXT DEFAULT '', image_url TEXT DEFAULT '', images TEXT NOT NULL DEFAULT '[]', colors TEXT NOT NULL DEFAULT '[]', sizes TEXT NOT NULL DEFAULT '[]', variants TEXT NOT NULL DEFAULT '[]', specifications TEXT NOT NULL DEFAULT '{}', published INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS carts (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, items TEXT NOT NULL DEFAULT '[]', updated_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), lines TEXT NOT NULL, subtotal REAL NOT NULL, shipping REAL NOT NULL, total REAL NOT NULL, address TEXT NOT NULL, shipping_method TEXT NOT NULL, status TEXT NOT NULL, payment_method TEXT NOT NULL, payment_status TEXT NOT NULL, tracking_number TEXT DEFAULT '', invoice_number TEXT UNIQUE NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS payment_events (id TEXT PRIMARY KEY, processed_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS returns (id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id), user_id TEXT NOT NULL REFERENCES users(id), reason TEXT NOT NULL, details TEXT DEFAULT '', status TEXT NOT NULL DEFAULT 'requested', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS resources (id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT DEFAULT '', file_url TEXT NOT NULL, file_name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'document', published INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS cms_pages (id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', seo_title TEXT DEFAULT '', seo_description TEXT DEFAULT '', published INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS banners (id TEXT PRIMARY KEY, title TEXT NOT NULL, subtitle TEXT DEFAULT '', image_url TEXT DEFAULT '', link_url TEXT DEFAULT '/shop', published INTEGER NOT NULL DEFAULT 1, sort_order INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS uploads (name TEXT PRIMARY KEY, mime TEXT NOT NULL, data BLOB NOT NULL, created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS orders_user_idx ON orders(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS products_category_idx ON products(category, published);
`);

const orderColumns = new Set(
  db
    .prepare('PRAGMA table_info(orders)')
    .all()
    .map((column) => column.name),
);
if (!orderColumns.has('stripe_session_id'))
  db.exec('ALTER TABLE orders ADD COLUMN stripe_session_id TEXT');
if (!orderColumns.has('stripe_payment_intent_id'))
  db.exec('ALTER TABLE orders ADD COLUMN stripe_payment_intent_id TEXT');
if (!orderColumns.has('inventory_committed'))
  db.exec(
    'ALTER TABLE orders ADD COLUMN inventory_committed INTEGER NOT NULL DEFAULT 1',
  );
db.exec(
  'CREATE UNIQUE INDEX IF NOT EXISTS orders_stripe_session_idx ON orders(stripe_session_id) WHERE stripe_session_id IS NOT NULL',
);

const now = () => new Date().toISOString();
const id = () => crypto.randomUUID();
const json = (value, fallback) => {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};
const cartMatchesOrder = (cartItems, lines) => {
  const normalize = (items, productId, size, color, quantity) =>
    items
      .map(
        (item) =>
          `${productId(item)}|${size(item)}|${color(item)}|${Number(quantity(item)) || 0}`,
      )
      .sort();
  return (
    JSON.stringify(
      normalize(
        cartItems,
        (item) => item.id,
        (item) => item.selectedSize || '',
        (item) => item.selectedColor || '',
        (item) => item.qty,
      ),
    ) ===
    JSON.stringify(
      normalize(
        lines,
        (line) => line.productId,
        (line) => line.size || '',
        (line) => line.color || '',
        (line) => line.quantity,
      ),
    )
  );
};
const readJson = (req) =>
  new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 12 * 1024 * 1024)
        reject(new Error('Request body is too large.'));
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error('Request body must be valid JSON.'));
      }
    });
    req.on('error', reject);
  });
const readRaw = (req, maxBytes = 1024 * 1024) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Request body is too large.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
const verifyStripeSignature = (rawBody, header, secret) => {
  const parts = Object.fromEntries(
    String(header || '')
      .split(',')
      .map((item) => item.split('=')),
  );
  const timestamp = Number(parts.t);
  if (!timestamp || Math.abs(Date.now() / 1000 - timestamp) > 300 || !parts.v1)
    return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.`)
    .update(rawBody)
    .digest();
  try {
    const actual = Buffer.from(parts.v1, 'hex');
    return (
      actual.length === expected.length &&
      crypto.timingSafeEqual(actual, expected)
    );
  } catch {
    return false;
  }
};
const stripeMinorAmount = (amount, currency) => {
  const digits = new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
  }).resolvedOptions().maximumFractionDigits;
  return Math.round(Number(amount) * 10 ** digits);
};
const stripeRequest = async (
  form,
  endpoint = '/v1/checkout/sessions',
  idempotencyKey,
) => {
  if (!process.env.STRIPE_SECRET_KEY)
    throw new Error(
      'Online card payments are not configured. Choose cash on delivery or contact the store.',
    );
  let response;
  try {
    response = await fetch(`https://api.stripe.com${endpoint}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body: form.toString(),
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    console.error(
      'Stripe Checkout connection failed:',
      error.cause?.code || error.name || 'network error',
    );
    throw new Error(
      "Could not connect to Stripe to start payment. Check the server's internet connection and Stripe settings, then try again.",
    );
  }
  const result = await response.json();
  if (!response.ok) {
    console.error(
      'Stripe session creation failed:',
      result.error?.type,
      result.error?.code,
    );
    throw new Error(
      'Could not start secure payment. Please try again or choose cash on delivery.',
    );
  }
  return result;
};
const send = (res, status, payload) => {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(payload));
};
const fail = (res, status, message) => send(res, status, { error: message });
const safeUser = (row) => ({
  id: row.id,
  email: row.email,
  firstName: row.first_name,
  lastName: row.last_name,
  company: row.company,
  phone: row.phone,
  role: row.role,
  customerType: row.customer_type,
  requestedCustomerType: row.requested_customer_type || '',
  addresses: json(row.addresses, []),
});
const safeProduct = (row) => ({
  id: row.id,
  sku: row.sku,
  styleNumber: row.sku,
  productName: row.name,
  name: row.name,
  category: row.category,
  subcategory: row.subcategory,
  brand: row.brand,
  price: row.price,
  wholesalePrice: row.wholesale_price,
  description: row.description,
  shortDesc: row.description,
  imgUrl: row.image_url,
  images: json(row.images, []),
  colors: json(row.colors, []),
  sizes: json(row.sizes, []),
  variants: json(row.variants, []),
  specifications: json(row.specifications, {}),
  reviews: [
    { rating: 4.8, text: 'Comfortable fit and everyday apparel quality.' },
  ],
  avgRating: 4.8,
  published: Boolean(row.published),
  inStock: json(row.variants, []).some((variant) => Number(variant.stock) > 0),
  highInventory: json(row.variants, []).some(
    (variant) => Number(variant.stock) >= 30,
  ),
  isNew: new Date(row.created_at).getTime() > Date.now() - 30 * 86400000,
});
const readProduct = (body) => ({
  id: body.id || id(),
  sku: String(body.sku || body.styleNumber || '').trim(),
  name: String(body.name || body.productName || '').trim(),
  category: String(body.category || '').trim(),
  subcategory: String(body.subcategory || '').trim(),
  brand: String(body.brand || '').trim(),
  price: Number(body.price),
  wholesalePrice:
    body.wholesalePrice === '' || body.wholesalePrice == null
      ? null
      : Number(body.wholesalePrice),
  description: String(body.description || body.shortDesc || '').trim(),
  imageUrl: String(body.imageUrl || body.imgUrl || ''),
  images: JSON.stringify(body.images || []),
  colors: JSON.stringify(body.colors || []),
  sizes: JSON.stringify(body.sizes || []),
  variants: JSON.stringify(body.variants || []),
  specifications: JSON.stringify(body.specifications || {}),
  published: body.published === false ? 0 : 1,
});
// The admin form sends the stock it loaded (loadedStock) alongside the edited stock; apply only the admin's change to live stock so orders placed while the form was open are not overwritten.
const mergeVariantStock = (currentVariants, incoming) => {
  const live = new Map(
    json(currentVariants, []).map((v) => [
      `${v.size}|${v.color}`,
      Number(v.stock) || 0,
    ]),
  );
  return incoming.map(({ loadedStock, ...variant }) => {
    const key = `${variant.size}|${variant.color}`;
    const stock = Number(variant.stock) || 0;
    return {
      ...variant,
      stock:
        live.has(key) &&
        loadedStock != null &&
        Number.isFinite(Number(loadedStock))
          ? Math.max(0, live.get(key) + stock - Number(loadedStock))
          : stock,
    };
  });
};
const getProduct = (productId) =>
  db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
const saveProduct = (p) => {
  const stamp = now();
  db.prepare(
    `INSERT INTO products (id,sku,name,category,subcategory,brand,price,wholesale_price,description,image_url,images,colors,sizes,variants,specifications,published,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET sku=excluded.sku,name=excluded.name,category=excluded.category,subcategory=excluded.subcategory,brand=excluded.brand,price=excluded.price,wholesale_price=excluded.wholesale_price,description=excluded.description,image_url=excluded.image_url,images=excluded.images,colors=excluded.colors,sizes=excluded.sizes,variants=excluded.variants,specifications=excluded.specifications,published=excluded.published,updated_at=excluded.updated_at`,
  ).run(
    p.id,
    p.sku,
    p.name,
    p.category,
    p.subcategory,
    p.brand,
    p.price,
    p.wholesalePrice,
    p.description,
    p.imageUrl,
    p.images,
    p.colors,
    p.sizes,
    p.variants,
    p.specifications,
    p.published,
    stamp,
    stamp,
  );
  return safeProduct(getProduct(p.id));
};

function seedProducts() {
  if (db.prepare('SELECT COUNT(*) AS count FROM products').get().count) return;
  const rows = [
    [
      'PC54',
      'Classic Cotton Crewneck Tee',
      'T-Shirts',
      0.1,
      'image2.png',
      'A classic cotton crewneck tee.',
      'Natural|Black|Navy',
      'S|M|L|XL|2XL|3XL',
    ],
    [
      '5000',
      'Essential Jersey T-Shirt',
      'T-Shirts',
      7.5,
      'image5.png',
      'Lightweight jersey for everyday wear.',
      'Light Blue|Stone|Black|Red',
      'S|M|L|XL|2XL|3XL',
    ],
    [
      'LNS01',
      "Men's Linen Blend Shirt",
      'Shirts',
      32,
      'images.jpg',
      'A breathable linen blend button-down.',
      'Natural|Light Blue|Navy',
      'S|M|L|XL|2XL',
    ],
    [
      'KN204',
      'Textured Knit Cardigan',
      'Sweaters',
      48,
      'images4.jpg',
      'A warm textured layer.',
      'Navy|Charcoal|Oatmeal',
      'S|M|L|XL|2XL',
    ],
    [
      'JKT88',
      'Lightweight Puffer Jacket',
      'Jackets',
      64,
      'images6.jpg',
      'A lightweight insulated jacket.',
      'Black|Blue|Olive',
      'S|M|L|XL|2XL',
    ],
    [
      'FL100',
      'Buffalo Check Flannel Shirt',
      'Shirts',
      28,
      'images7.jpg',
      'A brushed flannel with a classic check.',
      'Black|Red|Forest green',
      'S|M|L|XL|2XL|3XL',
    ],
    [
      'SU210',
      'Everyday Tailored Suit',
      'Suits',
      149,
      'images8.jpg',
      'A clean, modern suit set.',
      'Taupe|Navy|Black',
      'S|M|L|XL',
    ],
    [
      'PLD22',
      'Heritage Plaid Button-Down',
      'Shirts',
      34,
      'image10.jpg',
      'A soft woven plaid shirt.',
      'Burgundy|Brown|Charcoal',
      'S|M|L|XL|2XL',
    ],
    [
      'DM550',
      'Washed Denim Work Shirt',
      'Shirts',
      36,
      'image13.jpg',
      'A washed denim shirt with utility pockets.',
      'Light blue|Denim blue',
      'S|M|L|XL|2XL',
    ],
    [
      'PL600',
      'Performance Polo Shirt',
      'Polos',
      18,
      'image14.jpg',
      'A smart short-sleeve performance polo.',
      'Red|Black|White|Navy',
      'S|M|L|XL|2XL|3XL',
    ],
    [
      'OW410',
      "Men's Classic Outerwear Set",
      'Jackets',
      82,
      'image12.jpg',
      'A coordinated cold-weather wardrobe.',
      'Navy|Brown|Olive',
      'S|M|L|XL',
    ],
    [
      'CT120',
      'Colorblock Everyday Tee',
      'T-Shirts',
      9,
      'image5.png',
      'A comfortable everyday tee.',
      'Natural|Red|Navy|Gray',
      'XS|S|M|L|XL|2XL',
    ],
    [
      'LJ808',
      "Men's Leather Moto Jacket",
      'Jackets',
      119,
      'image9.jpg',
      'A classic moto jacket with zip details.',
      'Black',
      'S|M|L|XL|2XL',
    ],
    [
      'WV330',
      'Soft Woven Shirt Collection',
      'Shirts',
      26,
      'image11.jpg',
      'A versatile woven shirt with a soft feel.',
      'Light blue|Navy|Forest green|Burgundy',
      'S|M|L|XL|2XL',
    ],
  ];
  const colors = {
    Natural: '#f4f0e8',
    Black: '#101010',
    Navy: '#1d3151',
    Red: '#b52332',
    'Light Blue': '#dbe9f5',
    Stone: '#ded8d0',
    Charcoal: '#55514b',
    Oatmeal: '#d0c7b9',
    Blue: '#31465a',
    Olive: '#6b6d64',
    'Forest green': '#334a40',
    Taupe: '#c4b9a9',
    Burgundy: '#9f2433',
    Brown: '#4d3d2e',
    'Light blue': '#9db4c6',
    'Denim blue': '#344d68',
    White: '#f0f0ec',
    Gray: '#90969a',
  };
  for (const [
    sku,
    name,
    category,
    price,
    image,
    description,
    colorText,
    sizeText,
  ] of rows) {
    const colorNames = colorText.split('|');
    const sizes = sizeText.split('|');
    const variants = colorNames.flatMap((color) =>
      sizes.map((size) => ({
        sku: `${sku}-${size}-${color.replaceAll(' ', '').toUpperCase()}`,
        size,
        color: colors[color] || '#777777',
        stock: 40,
      })),
    );
    saveProduct({
      id: sku,
      sku,
      name,
      category,
      subcategory: '',
      brand: 'S.B. Sportswear',
      price,
      wholesalePrice: null,
      description,
      imageUrl: `/api/assets/${image}`,
      images: JSON.stringify([]),
      colors: JSON.stringify(
        colorNames.map((color) => colors[color] || '#777777'),
      ),
      sizes: JSON.stringify(sizes),
      variants: JSON.stringify(variants),
      specifications: JSON.stringify({
        Fit: 'Regular',
        Material: 'Apparel fabric',
      }),
      published: 1,
    });
  }
}
seedProducts();
db.prepare(
  "INSERT OR IGNORE INTO settings(key,value) VALUES ('shippingMethods', ?)",
).run(
  JSON.stringify([
    {
      id: 'standard',
      name: 'Standard delivery',
      charge: 0,
      estimatedDays: '5–7 business days',
      active: true,
    },
    {
      id: 'express',
      name: 'Express delivery',
      charge: 12,
      estimatedDays: '2–3 business days',
      active: true,
    },
  ]),
);
db.prepare("INSERT OR IGNORE INTO settings(key,value) VALUES ('site', ?)").run(
  JSON.stringify({
    currency: String(process.env.STORE_CURRENCY || 'USD').toUpperCase(),
    freeShippingThreshold: 100,
    returnWindowDays: 30,
  }),
);
for (const [slug, title, body] of [
  [
    'about',
    'About S.B. Sportswear',
    'Apparel for work, teams, and everyday wear.',
  ],
  [
    'shipping',
    'Shipping policy',
    'Shipping options and delivery estimates are shown at checkout.',
  ],
  [
    'returns',
    'Returns policy',
    'Customers can request a return from their order history.',
  ],
  [
    'faq',
    'Frequently asked questions',
    'Contact S.B. Sportswear for help with products, orders, or returns.',
  ],
  [
    'privacy',
    'Privacy policy',
    'Your account information is used to support your orders.',
  ],
  [
    'terms',
    'Terms of use',
    'These terms apply to use of the S.B. Sportswear website.',
  ],
])
  db.prepare(
    'INSERT OR IGNORE INTO cms_pages(id,slug,title,body,seo_title,seo_description,published,updated_at) VALUES (?,?,?,?,?,?,1,?)',
  ).run(id(), slug, title, body, title, body, now());

const hashPassword = (
  password,
  salt = crypto.randomBytes(16).toString('hex'),
) => `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}`;
const verifyPassword = (password, saved) => {
  const [salt, hash] = String(saved).split(':');
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return (
    expected.length === derived.length &&
    crypto.timingSafeEqual(derived, expected)
  );
};
if (
  process.env.NODE_ENV === 'production' &&
  (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)
)
  throw new Error(
    'Set a random JWT_SECRET with at least 32 characters before starting the production API.',
  );
const jwtSecret =
  process.env.JWT_SECRET ||
  'local-development-only-secret-change-before-deployment';
const signToken = (user) => {
  const head = Buffer.from(
    JSON.stringify({ alg: 'HS256', typ: 'JWT' }),
  ).toString('base64url');
  const body = Buffer.from(
    JSON.stringify({
      sub: user.id,
      role: user.role,
      exp: Math.floor(Date.now() / 1000) + 60 * 60 * 12,
    }),
  ).toString('base64url');
  const signature = crypto
    .createHmac('sha256', jwtSecret)
    .update(`${head}.${body}`)
    .digest('base64url');
  return `${head}.${body}.${signature}`;
};
const getUser = (req) => {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const [head, body, sig] = token.split('.');
  if (!head || !body || !sig) return null;
  const expected = crypto
    .createHmac('sha256', jwtSecret)
    .update(`${head}.${body}`)
    .digest();
  let actual;
  try {
    actual = Buffer.from(sig, 'base64url');
  } catch {
    return null;
  }
  if (
    expected.length !== actual.length ||
    !crypto.timingSafeEqual(expected, actual)
  )
    return null;
  const payload = json(Buffer.from(body, 'base64url').toString(), {});
  if (!payload.sub || payload.exp < Date.now() / 1000) return null;
  const row = db.prepare('SELECT * FROM users WHERE id=?').get(payload.sub);
  return row ? safeUser(row) : null;
};
const requireUser = (req, res) => {
  const user = getUser(req);
  if (!user) {
    fail(res, 401, 'Please sign in to continue.');
    return null;
  }
  return user;
};
const requireAdmin = (req, res) => {
  const user = requireUser(req, res);
  if (user && user.role !== 'admin') {
    fail(res, 403, 'Admin access required.');
    return null;
  }
  return user;
};
const setting = (key) =>
  json(
    db.prepare('SELECT value FROM settings WHERE key=?').get(key)?.value,
    {},
  );
const setSetting = (key, value) =>
  db
    .prepare(
      'INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
    )
    .run(key, JSON.stringify(value));

function seedAdmin() {
  const email = String(process.env.ADMIN_EMAIL || '')
    .trim()
    .toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!email || password.length < 12) return;
  const exists = db.prepare('SELECT id FROM users WHERE email=?').get(email);
  if (!exists)
    db.prepare(
      "INSERT INTO users(id,email,password_hash,first_name,last_name,role,created_at) VALUES(?,?,?,?,?,'admin',?)",
    ).run(id(), email, hashPassword(password), 'Site', 'Administrator', now());
}
seedAdmin();

async function route(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const pathname = decodeURIComponent(url.pathname);
  const method = req.method;
  if (method === 'POST' && pathname === '/api/stripe/webhook') {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!webhookSecret)
      return fail(res, 503, 'Stripe webhook is not configured.');
    const rawBody = await readRaw(req);
    if (
      !verifyStripeSignature(
        rawBody,
        req.headers['stripe-signature'],
        webhookSecret,
      )
    )
      return fail(res, 400, 'Invalid Stripe signature.');
    const event = json(rawBody.toString('utf8'), null);
    if (!event?.id || !event.type)
      return fail(res, 400, 'Invalid Stripe event.');
    if (db.prepare('SELECT id FROM payment_events WHERE id=?').get(event.id))
      return send(res, 200, { received: true });
    const session = event.data?.object;
    if (event.type === 'charge.refunded') {
      const paymentIntentId = session?.payment_intent;
      if (paymentIntentId)
        db.prepare(
          "UPDATE orders SET payment_status='refunded',updated_at=? WHERE stripe_payment_intent_id=? AND payment_status='paid'",
        ).run(now(), paymentIntentId);
      db.prepare('INSERT INTO payment_events(id,processed_at) VALUES(?,?)').run(
        event.id,
        now(),
      );
      return send(res, 200, { received: true });
    }
    if (
      [
        'checkout.session.completed',
        'checkout.session.async_payment_succeeded',
        'checkout.session.expired',
        'checkout.session.async_payment_failed',
      ].includes(event.type)
    ) {
      const orderId = session?.metadata?.orderId;
      const order =
        orderId &&
        db
          .prepare('SELECT * FROM orders WHERE id=? AND stripe_session_id=?')
          .get(orderId, session.id);
      if (order) {
        db.exec('BEGIN IMMEDIATE');
        try {
          const expectedCurrency = String(
            process.env.STORE_CURRENCY || process.env.STRIPE_CURRENCY || 'USD',
          ).toLowerCase();
          if (
            [
              'checkout.session.completed',
              'checkout.session.async_payment_succeeded',
            ].includes(event.type) &&
            session.payment_status === 'paid' &&
            Number(session.amount_total) ===
              stripeMinorAmount(order.total, expectedCurrency) &&
            session.currency === expectedCurrency
          ) {
            let inventoryAvailable = true;
            if (!order.inventory_committed) {
              const lines = json(order.lines, []);
              const changed = new Map();
              for (const line of lines) {
                let staged = changed.get(line.productId);
                if (!staged) {
                  const product = getProduct(line.productId);
                  if (!product) {
                    inventoryAvailable = false;
                    break;
                  }
                  staged = {
                    id: product.id,
                    variants: json(product.variants, []),
                  };
                  changed.set(line.productId, staged);
                }
                const variant = staged.variants.find(
                  (item) => item.sku === line.sku,
                );
                if (!variant || Number(variant.stock) < Number(line.quantity)) {
                  inventoryAvailable = false;
                  break;
                }
                variant.stock = Number(variant.stock) - Number(line.quantity);
              }
              if (inventoryAvailable)
                for (const item of changed.values())
                  db.prepare(
                    'UPDATE products SET variants=?,updated_at=? WHERE id=?',
                  ).run(JSON.stringify(item.variants), now(), item.id);
            }
            if (inventoryAvailable) {
              db.prepare(
                "UPDATE orders SET status='placed',payment_status='paid',inventory_committed=1,stripe_payment_intent_id=?,updated_at=? WHERE id=? AND payment_status='pending'",
              ).run(session.payment_intent || null, now(), orderId);
              const cart = json(
                db
                  .prepare('SELECT items FROM carts WHERE user_id=?')
                  .get(order.user_id)?.items,
                [],
              );
              if (cartMatchesOrder(cart, json(order.lines, [])))
                db.prepare(
                  "UPDATE carts SET items='[]',updated_at=? WHERE user_id=?",
                ).run(now(), order.user_id);
            } else {
              if (!session.payment_intent)
                throw new Error(
                  'Paid Stripe Checkout session has no payment intent for inventory refund.',
                );
              await stripeRequest(
                new URLSearchParams({ payment_intent: session.payment_intent }),
                '/v1/refunds',
                `inventory-shortage-${event.id}`,
              );
              db.prepare(
                "UPDATE orders SET status='cancelled',payment_status='refunded',inventory_committed=0,stripe_payment_intent_id=?,updated_at=? WHERE id=? AND payment_status='pending'",
              ).run(session.payment_intent, now(), orderId);
            }
          } else if (
            [
              'checkout.session.expired',
              'checkout.session.async_payment_failed',
            ].includes(event.type) &&
            order.payment_status === 'pending'
          ) {
            if (order.inventory_committed) {
              const lines = json(order.lines, []);
              const changed = new Map();
              for (const line of lines) {
                let staged = changed.get(line.productId);
                if (!staged) {
                  const product = getProduct(line.productId);
                  if (!product) continue;
                  staged = {
                    id: product.id,
                    variants: json(product.variants, []),
                  };
                  changed.set(line.productId, staged);
                }
                const variant = staged.variants.find(
                  (item) => item.sku === line.sku,
                );
                if (variant)
                  variant.stock = Number(variant.stock) + Number(line.quantity);
              }
              for (const item of changed.values())
                db.prepare(
                  'UPDATE products SET variants=?,updated_at=? WHERE id=?',
                ).run(JSON.stringify(item.variants), now(), item.id);
            }
            db.prepare(
              "UPDATE orders SET status='cancelled',payment_status='failed',inventory_committed=0,updated_at=? WHERE id=?",
            ).run(now(), orderId);
          }
          db.prepare(
            'INSERT INTO payment_events(id,processed_at) VALUES(?,?)',
          ).run(event.id, now());
          db.exec('COMMIT');
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      } else
        db.prepare(
          'INSERT INTO payment_events(id,processed_at) VALUES(?,?)',
        ).run(event.id, now());
    } else
      db.prepare('INSERT INTO payment_events(id,processed_at) VALUES(?,?)').run(
        event.id,
        now(),
      );
    return send(res, 200, { received: true });
  }
  if (method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }
  if (method === 'GET' && (pathname === '/api' || pathname === '/api/health')) {
    const website = process.env.CLIENT_URL || 'http://localhost:3000';
    return send(res, 200, {
      status: 'ok',
      message: 'S.B. Sportswear API is running',
      website,
    });
  }
  if (method === 'GET' && pathname.startsWith('/api/assets/')) {
    const name = path.basename(pathname.slice('/api/assets/'.length));
    const file = path.join(ROOT, 'src', 'Images', name);
    if (!fs.existsSync(file)) return fail(res, 404, 'Image not found.');
    res.writeHead(200, {
      'Content-Type':
        {
          '.png': 'image/png',
          '.jpg': 'image/jpeg',
          '.jpeg': 'image/jpeg',
          '.avif': 'image/avif',
        }[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'public, max-age=86400',
    });
    return fs.createReadStream(file).pipe(res);
  }
  // TURSO: uploaded files are now read from the database (survives restarts and redeploys).
  if (method === 'GET' && pathname.startsWith('/uploads/')) {
    const name = path.basename(pathname);
    const row = db
      .prepare('SELECT mime,data FROM uploads WHERE name=?')
      .get(name);
    if (row) {
      res.writeHead(200, {
        'Content-Type': row.mime,
        'Content-Disposition': 'inline',
        'Cache-Control': 'public, max-age=86400',
      });
      return res.end(Buffer.from(row.data));
    }
    // Fallback: files that were saved to disk before the move to Turso (local use only).
    const file = path.join(UPLOAD_DIR, name);
    if (!fs.existsSync(file)) return fail(res, 404, 'File not found.');
    res.writeHead(200, {
      'Content-Type':
        {
          '.png': 'image/png',
          '.jpg': 'image/jpeg',
          '.jpeg': 'image/jpeg',
          '.webp': 'image/webp',
          '.pdf': 'application/pdf',
        }[path.extname(file)] || 'application/octet-stream',
      'Content-Disposition': 'inline',
    });
    return fs.createReadStream(file).pipe(res);
  }
  if (method === 'POST' && pathname === '/api/auth/register') {
    const b = await readJson(req);
    const email = String(b.email || '')
      .trim()
      .toLowerCase();
    if (
      !email.includes('@') ||
      String(b.password || '').length < 8 ||
      !b.firstName ||
      !b.lastName
    )
      return fail(
        res,
        400,
        'Enter a valid email, first and last name, and a password of at least 8 characters.',
      );
    if (db.prepare('SELECT id FROM users WHERE email=?').get(email))
      return fail(res, 409, 'An account with this email already exists.');
    const userId = id();
    db.prepare(
      'INSERT INTO users(id,email,password_hash,first_name,last_name,company,phone,created_at) VALUES(?,?,?,?,?,?,?,?)',
    ).run(
      userId,
      email,
      hashPassword(b.password),
      String(b.firstName).trim(),
      String(b.lastName).trim(),
      String(b.company || ''),
      String(b.phone || ''),
      now(),
    );
    db.prepare('INSERT INTO carts(user_id,items,updated_at) VALUES(?,?,?)').run(
      userId,
      '[]',
      now(),
    );
    const user = safeUser(
      db.prepare('SELECT * FROM users WHERE id=?').get(userId),
    );
    return send(res, 201, { user, token: signToken(user) });
  }
  if (method === 'POST' && pathname === '/api/auth/login') {
    const b = await readJson(req);
    const row = db.prepare('SELECT * FROM users WHERE email=?').get(
      String(b.email || '')
        .trim()
        .toLowerCase(),
    );
    if (!row || !verifyPassword(String(b.password || ''), row.password_hash))
      return fail(res, 401, 'Email or password is incorrect.');
    const user = safeUser(row);
    return send(res, 200, { user, token: signToken(user) });
  }
  if (method === 'GET' && pathname === '/api/auth/me') {
    const user = requireUser(req, res);
    return user && send(res, 200, { user });
  }
  if (method === 'PATCH' && pathname === '/api/account/profile') {
    const user = requireUser(req, res);
    if (!user) return;
    const b = await readJson(req);
    const requestType =
      user.role === 'customer' && b.requestWholesale ? 'wholesale' : null;
    db.prepare(
      'UPDATE users SET first_name=?,last_name=?,company=?,phone=?,addresses=?,requested_customer_type=COALESCE(?,requested_customer_type) WHERE id=?',
    ).run(
      String(b.firstName || user.firstName),
      String(b.lastName || user.lastName),
      String(b.company ?? user.company),
      String(b.phone ?? user.phone),
      JSON.stringify(Array.isArray(b.addresses) ? b.addresses : user.addresses),
      requestType,
      user.id,
    );
    return send(res, 200, {
      user: safeUser(db.prepare('SELECT * FROM users WHERE id=?').get(user.id)),
    });
  }
  if (method === 'PATCH' && pathname === '/api/account/password') {
    const user = requireUser(req, res);
    if (!user) return;
    const b = await readJson(req);
    const row = db
      .prepare('SELECT password_hash FROM users WHERE id=?')
      .get(user.id);
    if (!verifyPassword(String(b.currentPassword || ''), row.password_hash))
      return fail(res, 400, 'Current password is incorrect.');
    if (String(b.newPassword || '').length < 8)
      return fail(res, 400, 'New password must have at least 8 characters.');
    db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(
      hashPassword(b.newPassword),
      user.id,
    );
    return send(res, 200, { message: 'Password updated.' });
  }
  if (method === 'GET' && pathname === '/api/products') {
    const user = getUser(req);
    let rows = db
      .prepare('SELECT * FROM products WHERE published=1')
      .all()
      .map(safeProduct);
    const q = (url.searchParams.get('q') || '').toLowerCase();
    const category = url.searchParams.get('category');
    const brand = url.searchParams.get('brand');
    const size = url.searchParams.get('size');
    const color = url.searchParams.get('color');
    const min = Number(url.searchParams.get('minPrice') || 0);
    const max = Number(url.searchParams.get('maxPrice') || Infinity);
    rows = rows.filter(
      (p) =>
        (!q ||
          `${p.name} ${p.sku} ${p.category} ${p.brand}`
            .toLowerCase()
            .includes(q)) &&
        (!category || p.category === category) &&
        (!brand || p.brand === brand) &&
        (!size || p.sizes.includes(size)) &&
        (!color || p.colors.includes(color)) &&
        p.price >= min &&
        p.price <= max,
    );
    const sort = url.searchParams.get('sort');
    if (sort === 'price-asc') rows.sort((a, b) => a.price - b.price);
    if (sort === 'price-desc') rows.sort((a, b) => b.price - a.price);
    if (sort === 'name') rows.sort((a, b) => a.name.localeCompare(b.name));
    if (user?.customerType === 'wholesale')
      rows = rows.map((p) => ({ ...p, price: p.wholesalePrice ?? p.price }));
    return send(res, 200, {
      products: rows,
      categories: [...new Set(rows.map((p) => p.category))],
      brands: [...new Set(rows.map((p) => p.brand).filter(Boolean))],
    });
  }
  if (method === 'GET' && pathname.startsWith('/api/products/')) {
    const row = getProduct(pathname.split('/').pop());
    if (!row) return fail(res, 404, 'Product not found.');
    const product = safeProduct(row);
    if (!product.published && getUser(req)?.role !== 'admin')
      return fail(res, 404, 'Product not found.');
    const user = getUser(req);
    if (user?.customerType === 'wholesale')
      product.price = product.wholesalePrice ?? product.price;
    return send(res, 200, { product });
  }
  if (method === 'GET' && pathname === '/api/cart') {
    const user = requireUser(req, res);
    if (!user) return;
    const row = db
      .prepare('SELECT items FROM carts WHERE user_id=?')
      .get(user.id);
    return send(res, 200, { items: json(row?.items, []) });
  }
  if (method === 'PUT' && pathname === '/api/cart') {
    const user = requireUser(req, res);
    if (!user) return;
    const b = await readJson(req);
    const items = Array.isArray(b.items) ? b.items : [];
    db.prepare(
      'INSERT INTO carts(user_id,items,updated_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET items=excluded.items,updated_at=excluded.updated_at',
    ).run(user.id, JSON.stringify(items), now());
    return send(res, 200, { items });
  }
  if (method === 'POST' && pathname === '/api/checkout') {
    const user = requireUser(req, res);
    if (!user) return;
    const b = await readJson(req);
    const cart = json(
      db.prepare('SELECT items FROM carts WHERE user_id=?').get(user.id)?.items,
      [],
    );
    const paymentMethod =
      b.paymentMethod === 'stripe'
        ? 'stripe'
        : b.paymentMethod === 'cash_on_delivery'
          ? 'cash_on_delivery'
          : '';
    if (!paymentMethod) return fail(res, 400, 'Choose a valid payment method.');
    if (
      paymentMethod === 'stripe' &&
      (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET)
    )
      return fail(
        res,
        503,
        'Online payments are not available yet. Please choose cash on delivery.',
      );
    if (!cart.length) return fail(res, 400, 'Your cart is empty.');
    const address =
      (user.addresses || []).find((a) => a.id === b.addressId) || b.address;
    if (!address || !address.line1 || !address.city || !address.postalCode)
      return fail(res, 400, 'Select or enter a complete delivery address.');
    const methods = setting('shippingMethods');
    const shippingMethod = methods.find(
      (m) => m.id === b.shippingMethod && m.active,
    );
    if (!shippingMethod)
      return fail(res, 400, 'Choose an active shipping method.');
    const config = setting('site');
    const orderId = `ORD-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const invoice = `INV-${Date.now().toString(36).toUpperCase()}`;
    let lines = [];
    let subtotal = 0;
    let shipping = 0;
    const requestedStripeStock = new Map();
    const startingStock = new Map();
    const pendingStripeStock = new Map();
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const pending of db
        .prepare(
          "SELECT lines FROM orders WHERE payment_method='stripe' AND payment_status='pending' AND inventory_committed=0",
        )
        .all())
        for (const line of json(pending.lines, [])) {
          const key = `${line.productId}|${line.sku}`;
          pendingStripeStock.set(
            key,
            (pendingStripeStock.get(key) || 0) + Number(line.quantity || 0),
          );
        }
      for (const item of cart) {
        const p = getProduct(item.id);
        if (!p || !p.published)
          throw new Error(
            `${item.productName || item.name || 'A product'} in your cart is no longer available. Remove it and try again.`,
          );
        const variants = json(p.variants, []);
        const requestedSku = String(item.variantSku || '').trim();
        const legacySku = String(item.sku || '').trim();
        const variant = variants.find(
          (v) =>
            (!requestedSku || v.sku === requestedSku) &&
            (!legacySku || legacySku === p.sku || v.sku === legacySku) &&
            (!item.selectedSize || v.size === item.selectedSize) &&
            (!item.selectedColor || v.color === item.selectedColor),
        );
        const qty = Number(item.qty);
        if (!Number.isSafeInteger(qty) || qty < 1)
          throw new Error(
            `${p.name} quantity must be a whole number greater than zero.`,
          );
        if (!variant || Number(variant.stock) < qty)
          throw new Error(
            `${p.name} does not have enough stock for the requested size and color.`,
          );
        const stockKey = `${p.id}|${variant.sku}`;
        if (!startingStock.has(stockKey))
          startingStock.set(stockKey, Number(variant.stock));
        const requested = (requestedStripeStock.get(stockKey) || 0) + qty;
        if (
          requested + (pendingStripeStock.get(stockKey) || 0) >
          startingStock.get(stockKey)
        )
          throw new Error(
            `${p.name} does not have enough unreserved stock for the requested size and color.`,
          );
        requestedStripeStock.set(stockKey, requested);
        const price =
          user.customerType === 'wholesale'
            ? (p.wholesale_price ?? p.price)
            : p.price;
        subtotal += price * qty;
        lines.push({
          productId: p.id,
          sku: variant.sku,
          name: p.name,
          category: p.category,
          brand: p.brand,
          size: variant.size,
          color: variant.color,
          quantity: qty,
          unitPrice: price,
          lineTotal: price * qty,
          imageUrl: p.image_url,
        });
        if (paymentMethod === 'cash_on_delivery') {
          variant.stock = Number(variant.stock) - qty;
          db.prepare(
            'UPDATE products SET variants=?,updated_at=? WHERE id=?',
          ).run(JSON.stringify(variants), now(), p.id);
        }
      }
      shipping =
        config.freeShippingThreshold != null &&
        subtotal >= Number(config.freeShippingThreshold)
          ? 0
          : Number(shippingMethod.charge || 0);
      db.prepare(
        'INSERT INTO orders(id,user_id,lines,subtotal,shipping,total,address,shipping_method,status,payment_method,payment_status,invoice_number,created_at,updated_at,inventory_committed) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      ).run(
        orderId,
        user.id,
        JSON.stringify(lines),
        subtotal,
        shipping,
        subtotal + shipping,
        JSON.stringify(address),
        shippingMethod.name,
        paymentMethod === 'stripe' ? 'pending_payment' : 'placed',
        paymentMethod,
        paymentMethod === 'stripe' ? 'pending' : 'due_on_delivery',
        invoice,
        now(),
        now(),
        paymentMethod === 'stripe' ? 0 : 1,
      );
      if (paymentMethod === 'cash_on_delivery')
        db.prepare(
          "UPDATE carts SET items='[]',updated_at=? WHERE user_id=?",
        ).run(now(), user.id);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      return fail(res, 409, error.message);
    }
    const order = {
      id: orderId,
      lines,
      subtotal,
      shipping,
      total: subtotal + shipping,
      address,
      shippingMethod: shippingMethod.name,
      status: paymentMethod === 'stripe' ? 'pending_payment' : 'placed',
      paymentMethod,
      paymentStatus: paymentMethod === 'stripe' ? 'pending' : 'due_on_delivery',
      invoiceNumber: invoice,
      createdAt: now(),
    };
    if (paymentMethod === 'stripe') {
      try {
        const currency = String(
          process.env.STORE_CURRENCY || process.env.STRIPE_CURRENCY || 'USD',
        ).toLowerCase();
        if (!/^[a-z]{3}$/.test(currency))
          throw new Error(
            'STRIPE_CURRENCY must be a three-letter currency code.',
          );
        const baseUrl = String(
          process.env.PUBLIC_APP_URL || process.env.CLIENT_URL || '',
        ).replace(/\/$/, '');
        if (
          !/^https:\/\//i.test(baseUrl) &&
          process.env.NODE_ENV === 'production'
        )
          throw new Error(
            'Set PUBLIC_APP_URL to your public HTTPS storefront URL.',
          );
        const form = new URLSearchParams({
          mode: 'payment',
          currency,
          customer_email: db
            .prepare('SELECT email FROM users WHERE id=?')
            .get(user.id).email,
          client_reference_id: orderId,
          'metadata[orderId]': orderId,
          success_url: `${baseUrl}/account/invoices/${encodeURIComponent(orderId)}?payment=success`,
          cancel_url: `${baseUrl}/checkout?payment=cancelled&orderId=${encodeURIComponent(orderId)}`,
        });
        lines.forEach((line, index) => {
          const prefix = `line_items[${index}]`;
          form.set(`${prefix}[price_data][currency]`, currency);
          form.set(
            `${prefix}[price_data][unit_amount]`,
            String(stripeMinorAmount(line.unitPrice, currency)),
          );
          form.set(
            `${prefix}[price_data][product_data][name]`,
            `${line.name} (${line.size}, ${line.color})`,
          );
          form.set(`${prefix}[quantity]`, String(line.quantity));
        });
        if (shipping > 0) {
          const index = lines.length;
          form.set(`line_items[${index}][price_data][currency]`, currency);
          form.set(
            `line_items[${index}][price_data][unit_amount]`,
            String(stripeMinorAmount(shipping, currency)),
          );
          form.set(
            `line_items[${index}][price_data][product_data][name]`,
            `Shipping: ${shippingMethod.name}`,
          );
          form.set(`line_items[${index}][quantity]`, '1');
        }
        const session = await stripeRequest(form);
        db.prepare('UPDATE orders SET stripe_session_id=? WHERE id=?').run(
          session.id,
          orderId,
        );
        return send(res, 201, { order, paymentUrl: session.url });
      } catch (error) {
        db.exec('BEGIN IMMEDIATE');
        try {
          db.prepare(
            "DELETE FROM orders WHERE id=? AND payment_status='pending'",
          ).run(orderId);
          db.exec('COMMIT');
        } catch (rollbackError) {
          db.exec('ROLLBACK');
          console.error('Could not remove failed Stripe order:', rollbackError);
        }
        return fail(
          res,
          502,
          error.message || 'Could not start secure payment.',
        );
      }
    }
    return send(res, 201, { order });
  }
  if (method === 'GET' && pathname === '/api/orders') {
    const user = requireUser(req, res);
    if (!user) return;
    const rows =
      user.role === 'admin'
        ? db
            .prepare(
              "SELECT o.*,u.email,u.first_name,u.last_name FROM orders o JOIN users u ON u.id=o.user_id WHERE o.payment_method!='stripe' OR o.payment_status IN ('paid','refunded') ORDER BY o.created_at DESC",
            )
            .all()
        : db
            .prepare(
              "SELECT * FROM orders WHERE user_id=? AND (payment_method!='stripe' OR payment_status IN ('paid','refunded')) ORDER BY created_at DESC",
            )
            .all(user.id);
    return send(res, 200, {
      orders: rows.map((o) => ({
        ...o,
        lines: json(o.lines, []),
        address: json(o.address, {}),
        paymentStatus: o.payment_status,
        paymentMethod: o.payment_method,
        shippingMethod: o.shipping_method,
        trackingNumber: o.tracking_number,
        invoiceNumber: o.invoice_number,
        createdAt: o.created_at,
        updatedAt: o.updated_at,
        customerEmail: o.email,
        customerName: o.first_name
          ? `${o.first_name} ${o.last_name}`
          : undefined,
      })),
    });
  }
  if (
    method === 'POST' &&
    /^\/api\/orders\/[^/]+\/cancel-payment$/.test(pathname)
  ) {
    const user = requireUser(req, res);
    if (!user) return;
    const orderId = pathname.split('/')[3];
    const order = db
      .prepare(
        "SELECT * FROM orders WHERE id=? AND user_id=? AND payment_method='stripe'",
      )
      .get(orderId, user.id);
    if (!order) return fail(res, 404, 'Payment order not found.');
    if (order.payment_status !== 'pending')
      return send(res, 200, { cancelled: order.payment_status === 'failed' });
    if (!order.stripe_session_id)
      return fail(
        res,
        409,
        'The Stripe Checkout session is not ready to cancel.',
      );
    try {
      await stripeRequest(
        new URLSearchParams(),
        `/v1/checkout/sessions/${encodeURIComponent(order.stripe_session_id)}/expire`,
      );
    } catch (error) {
      return fail(
        res,
        409,
        'Stripe could not cancel this payment session. If payment completed, your order will be confirmed automatically.',
      );
    }
    db.exec('BEGIN IMMEDIATE');
    try {
      const current = db
        .prepare('SELECT payment_status FROM orders WHERE id=?')
        .get(orderId);
      if (current?.payment_status === 'pending') {
        if (order.inventory_committed)
          for (const line of json(order.lines, [])) {
            const product = getProduct(line.productId);
            if (!product) continue;
            const variants = json(product.variants, []);
            const variant = variants.find((item) => item.sku === line.sku);
            if (variant)
              variant.stock = Number(variant.stock) + Number(line.quantity);
            db.prepare(
              'UPDATE products SET variants=?,updated_at=? WHERE id=?',
            ).run(JSON.stringify(variants), now(), product.id);
          }
        db.prepare(
          "UPDATE orders SET status='cancelled',payment_status='failed',inventory_committed=0,updated_at=? WHERE id=? AND payment_status='pending'",
        ).run(now(), orderId);
      }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      console.error('Could not release cancelled Stripe reservation:', error);
      return fail(
        res,
        500,
        'Payment was cancelled, but reserved stock could not be released. Please contact the store.',
      );
    }
    return send(res, 200, { cancelled: true });
  }
  if (method === 'GET' && pathname.startsWith('/api/orders/')) {
    const user = requireUser(req, res);
    if (!user) return;
    const o = db
      .prepare(
        'SELECT o.*,u.email,u.first_name,u.last_name FROM orders o JOIN users u ON u.id=o.user_id WHERE o.id=?',
      )
      .get(pathname.split('/').pop());
    if (!o || (user.role !== 'admin' && o.user_id !== user.id))
      return fail(res, 404, 'Order not found.');
    return send(res, 200, {
      order: {
        ...o,
        lines: json(o.lines, []),
        address: json(o.address, {}),
        paymentStatus: o.payment_status,
        paymentMethod: o.payment_method,
        shippingMethod: o.shipping_method,
        trackingNumber: o.tracking_number,
        invoiceNumber: o.invoice_number,
        createdAt: o.created_at,
        customerEmail: o.email,
        customerName: `${o.first_name} ${o.last_name}`,
      },
    });
  }
  if (
    method === 'POST' &&
    pathname.startsWith('/api/orders/') &&
    pathname.endsWith('/returns')
  ) {
    const user = requireUser(req, res);
    if (!user) return;
    const orderId = pathname.split('/')[3];
    const order = db
      .prepare(
        'SELECT id,status,created_at FROM orders WHERE id=? AND user_id=?',
      )
      .get(orderId, user.id);
    if (!order) return fail(res, 404, 'Order not found.');
    if (order.status !== 'delivered')
      return fail(
        res,
        409,
        'A return can be requested after the order is delivered.',
      );
    const windowDays = Number(setting('site').returnWindowDays || 30);
    if (
      Date.now() - new Date(order.created_at).getTime() >
      windowDays * 86400000
    )
      return fail(res, 409, 'The return window for this order has closed.');
    const b = await readJson(req);
    if (!String(b.reason || '').trim())
      return fail(res, 400, 'Choose a return reason.');
    const returnId = `RET-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
    db.prepare(
      "INSERT INTO returns(id,order_id,user_id,reason,details,status,created_at,updated_at) VALUES(?,?,?,?,?,'requested',?,?)",
    ).run(
      returnId,
      orderId,
      user.id,
      String(b.reason),
      String(b.details || ''),
      now(),
      now(),
    );
    return send(res, 201, {
      returnRequest: {
        id: returnId,
        orderId,
        reason: b.reason,
        status: 'requested',
      },
    });
  }
  if (method === 'GET' && pathname === '/api/returns') {
    const user = requireUser(req, res);
    if (!user) return;
    const rows =
      user.role === 'admin'
        ? db
            .prepare(
              'SELECT r.*,o.total,u.email FROM returns r JOIN orders o ON o.id=r.order_id JOIN users u ON u.id=r.user_id ORDER BY r.created_at DESC',
            )
            .all()
        : db
            .prepare(
              'SELECT * FROM returns WHERE user_id=? ORDER BY created_at DESC',
            )
            .all(user.id);
    return send(res, 200, { returns: rows });
  }
  if (method === 'POST' && pathname === '/api/admin/upload') {
    if (!requireAdmin(req, res)) return;
    const b = await readJson(req);
    const match = String(b.data || '').match(
      /^data:(image\/(?:png|jpeg|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/,
    );
    if (!match) return fail(res, 400, 'Upload a PNG, JPG, WebP image, or PDF.');
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 8 * 1024 * 1024)
      return fail(res, 413, 'File must be 8 MB or smaller.');
    const ext =
      match[1] === 'application/pdf'
        ? '.pdf'
        : { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp' }[
            match[1]
          ];
    const fileName = `${id()}${ext}`;
    // TURSO: store the file in the database instead of on disk.
    db.prepare(
      'INSERT INTO uploads(name,mime,data,created_at) VALUES(?,?,?,?)',
    ).run(fileName, match[1], buffer, now());
    return send(res, 201, { fileUrl: `/uploads/${fileName}`, fileName });
  }
  if (pathname.startsWith('/api/admin/')) {
    if (!requireAdmin(req, res)) return;
    if (pathname === '/api/admin/products' && method === 'POST') {
      const p = readProduct(await readJson(req));
      if (
        !p.sku ||
        !p.name ||
        !p.category ||
        !Number.isFinite(p.price) ||
        p.price < 0
      )
        return fail(
          res,
          400,
          'SKU, name, category and a valid price are required.',
        );
      try {
        return send(res, 201, { product: saveProduct(p) });
      } catch (e) {
        return fail(
          res,
          409,
          e.message.includes('UNIQUE')
            ? 'That SKU already exists.'
            : 'Could not save product.',
        );
      }
    }
    if (pathname.startsWith('/api/admin/products/') && method === 'PUT') {
      const productId = pathname.split('/').pop();
      const b = await readJson(req);
      const current = getProduct(productId);
      if (!current) return fail(res, 404, 'Product not found.');
      const p = readProduct({
        ...b,
        variants: mergeVariantStock(
          current.variants,
          Array.isArray(b.variants) ? b.variants : [],
        ),
        id: productId,
      });
      if (
        !p.sku ||
        !p.name ||
        !p.category ||
        !Number.isFinite(p.price) ||
        p.price < 0
      )
        return fail(
          res,
          400,
          'SKU, name, category and a valid price are required.',
        );
      try {
        return send(res, 200, { product: saveProduct(p) });
      } catch (e) {
        return fail(
          res,
          409,
          e.message.includes('UNIQUE')
            ? 'That SKU already exists.'
            : 'Could not save product.',
        );
      }
    }
    if (pathname.startsWith('/api/admin/products/') && method === 'DELETE') {
      db.prepare('DELETE FROM products WHERE id=?').run(
        pathname.split('/').pop(),
      );
      return send(res, 200, { message: 'Product deleted.' });
    }
    if (pathname === '/api/admin/products' && method === 'GET')
      return send(res, 200, {
        products: db
          .prepare('SELECT * FROM products ORDER BY updated_at DESC')
          .all()
          .map(safeProduct),
      });
    if (pathname === '/api/admin/customers' && method === 'GET')
      return send(res, 200, {
        customers: db
          .prepare(
            "SELECT id,email,first_name AS firstName,last_name AS lastName,company,phone,customer_type AS customerType,requested_customer_type AS requestedCustomerType,created_at AS createdAt FROM users WHERE role='customer' ORDER BY created_at DESC",
          )
          .all(),
      });
    if (pathname.startsWith('/api/admin/customers/') && method === 'PATCH') {
      const b = await readJson(req);
      if (!['retail', 'wholesale'].includes(b.customerType))
        return fail(res, 400, 'Choose retail or wholesale pricing.');
      const result = db
        .prepare(
          "UPDATE users SET customer_type=?,requested_customer_type='' WHERE id=? AND role='customer'",
        )
        .run(b.customerType, pathname.split('/').pop());
      if (!result.changes) return fail(res, 404, 'Customer not found.');
      return send(res, 200, { message: 'Customer pricing updated.' });
    }
    if (pathname.startsWith('/api/admin/orders/') && method === 'PATCH') {
      const orderId = pathname.split('/').pop();
      const b = await readJson(req);
      const statuses = [
        'placed',
        'processing',
        'shipped',
        'delivered',
        'cancelled',
      ];
      if (!statuses.includes(b.status))
        return fail(res, 400, 'Invalid order status.');
      if (
        b.paymentStatus &&
        !['due_on_delivery', 'paid', 'failed'].includes(b.paymentStatus)
      )
        return fail(res, 400, 'Invalid COD payment status.');
      const order = db
        .prepare(
          'SELECT status,lines,payment_method,payment_status FROM orders WHERE id=?',
        )
        .get(orderId);
      if (!order) return fail(res, 404, 'Order not found.');
      if (
        order.payment_method === 'stripe' &&
        order.payment_status === 'pending'
      )
        return fail(
          res,
          409,
          'This order is awaiting Stripe payment. It cannot be edited until payment completes or the Checkout Session expires.',
        );
      if (order.payment_method === 'stripe' && b.paymentStatus)
        return fail(
          res,
          400,
          'Stripe payment status is updated by verified webhooks only.',
        );
      const direction =
        order.status === b.status
          ? 0
          : order.status === 'cancelled'
            ? 1
            : b.status === 'cancelled'
              ? -1
              : 0;
      const lines = json(order.lines, []);
      const changed = new Map();
      db.exec('BEGIN IMMEDIATE');
      try {
        if (direction) {
          for (const line of lines) {
            let staged = changed.get(line.productId);
            if (!staged) {
              const p = getProduct(line.productId);
              if (!p) continue;
              staged = { id: p.id, variants: json(p.variants, []) };
              changed.set(line.productId, staged);
            }
            const variant = staged.variants.find((v) => v.sku === line.sku);
            if (!variant) continue;
            if (direction < 0 && Number(variant.stock) < Number(line.quantity))
              throw new Error(
                `Not enough stock to reopen cancelled order ${orderId}.`,
              );
            variant.stock =
              Number(variant.stock) + direction * Number(line.quantity);
          }
          for (const item of changed.values())
            db.prepare(
              'UPDATE products SET variants=?,updated_at=? WHERE id=?',
            ).run(JSON.stringify(item.variants), now(), item.id);
        }
        db.prepare(
          'UPDATE orders SET status=?,payment_status=COALESCE(?,payment_status),tracking_number=COALESCE(?,tracking_number),updated_at=? WHERE id=?',
        ).run(
          b.status,
          b.paymentStatus || null,
          b.trackingNumber ?? null,
          now(),
          orderId,
        );
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        return fail(res, 409, error.message);
      }
      return send(res, 200, { message: 'Order updated.' });
    }
    if (pathname === '/api/admin/returns' && method === 'GET')
      return send(res, 200, {
        returns: db
          .prepare(
            'SELECT r.*,o.total,u.email FROM returns r JOIN orders o ON o.id=r.order_id JOIN users u ON u.id=r.user_id ORDER BY r.created_at DESC',
          )
          .all(),
      });
    if (pathname.startsWith('/api/admin/returns/') && method === 'PATCH') {
      const b = await readJson(req);
      if (!['approved', 'rejected'].includes(b.status))
        return fail(res, 400, 'Return must be approved or rejected.');
      db.prepare('UPDATE returns SET status=?,updated_at=? WHERE id=?').run(
        b.status,
        now(),
        pathname.split('/').pop(),
      );
      return send(res, 200, { message: 'Return request updated.' });
    }
    if (pathname === '/api/admin/settings' && method === 'GET')
      return send(res, 200, {
        shippingMethods: setting('shippingMethods'),
        site: setting('site'),
      });
    if (pathname === '/api/admin/settings' && method === 'PUT') {
      const b = await readJson(req);
      if (Array.isArray(b.shippingMethods))
        setSetting('shippingMethods', b.shippingMethods);
      if (b.site && typeof b.site === 'object') setSetting('site', b.site);
      return send(res, 200, {
        shippingMethods: setting('shippingMethods'),
        site: setting('site'),
      });
    }
    if (pathname === '/api/admin/resources' && method === 'GET')
      return send(res, 200, {
        resources: db
          .prepare('SELECT * FROM resources ORDER BY created_at DESC')
          .all(),
      });
    if (pathname === '/api/admin/resources' && method === 'POST') {
      const b = await readJson(req);
      if (!b.title || !b.fileUrl)
        return fail(res, 400, 'Resource title and uploaded file are required.');
      const resourceId = id();
      db.prepare(
        'INSERT INTO resources(id,title,description,file_url,file_name,kind,published,created_at) VALUES(?,?,?,?,?,?,?,?)',
      ).run(
        resourceId,
        b.title,
        b.description || '',
        b.fileUrl,
        b.fileName || path.basename(b.fileUrl),
        b.kind || 'document',
        b.published === false ? 0 : 1,
        now(),
      );
      return send(res, 201, { resource: { id: resourceId, ...b } });
    }
    if (pathname.startsWith('/api/admin/resources/') && method === 'DELETE') {
      db.prepare('DELETE FROM resources WHERE id=?').run(
        pathname.split('/').pop(),
      );
      return send(res, 200, { message: 'Resource deleted.' });
    }
    if (pathname === '/api/admin/pages' && method === 'GET')
      return send(res, 200, {
        pages: db.prepare('SELECT * FROM cms_pages ORDER BY slug').all(),
      });
    if (pathname === '/api/admin/pages' && method === 'PUT') {
      const b = await readJson(req);
      if (!b.slug || !b.title)
        return fail(res, 400, 'Page slug and title are required.');
      const pageId = b.id || id();
      db.prepare(
        'INSERT INTO cms_pages(id,slug,title,body,seo_title,seo_description,published,updated_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(slug) DO UPDATE SET title=excluded.title,body=excluded.body,seo_title=excluded.seo_title,seo_description=excluded.seo_description,published=excluded.published,updated_at=excluded.updated_at',
      ).run(
        pageId,
        b.slug,
        b.title,
        b.body || '',
        b.seoTitle || '',
        b.seoDescription || '',
        b.published === false ? 0 : 1,
        now(),
      );
      return send(res, 200, {
        page: db.prepare('SELECT * FROM cms_pages WHERE slug=?').get(b.slug),
      });
    }
    if (pathname.startsWith('/api/admin/pages/') && method === 'DELETE') {
      db.prepare(
        'UPDATE cms_pages SET published=0,updated_at=? WHERE slug=?',
      ).run(now(), pathname.split('/').pop());
      return send(res, 200, { message: 'Page unpublished.' });
    }
    if (pathname === '/api/admin/banners' && method === 'GET')
      return send(res, 200, {
        banners: db
          .prepare('SELECT * FROM banners ORDER BY sort_order,updated_at DESC')
          .all(),
      });
    if (
      pathname === '/api/admin/banners' &&
      (method === 'POST' || method === 'PUT')
    ) {
      const b = await readJson(req);
      if (!String(b.title || '').trim())
        return fail(res, 400, 'Banner title is required.');
      const bannerId = b.id || id();
      db.prepare(
        'INSERT INTO banners(id,title,subtitle,image_url,link_url,published,sort_order,updated_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,subtitle=excluded.subtitle,image_url=excluded.image_url,link_url=excluded.link_url,published=excluded.published,sort_order=excluded.sort_order,updated_at=excluded.updated_at',
      ).run(
        bannerId,
        String(b.title),
        String(b.subtitle || ''),
        String(b.imageUrl || ''),
        String(b.linkUrl || '/shop'),
        b.published === false ? 0 : 1,
        Number(b.sortOrder) || 0,
        now(),
      );
      return send(res, 200, {
        banner: db.prepare('SELECT * FROM banners WHERE id=?').get(bannerId),
      });
    }
    if (pathname.startsWith('/api/admin/banners/') && method === 'DELETE') {
      db.prepare('DELETE FROM banners WHERE id=?').run(
        pathname.split('/').pop(),
      );
      return send(res, 200, { message: 'Banner deleted.' });
    }
  }
  if (method === 'GET' && pathname === '/api/resources')
    return send(res, 200, {
      resources: db
        .prepare(
          'SELECT id,title,description,file_url AS fileUrl,file_name AS fileName,kind FROM resources WHERE published=1 ORDER BY created_at DESC',
        )
        .all(),
    });
  if (method === 'GET' && pathname === '/api/banners')
    return send(res, 200, {
      banners: db
        .prepare(
          'SELECT id,title,subtitle,image_url AS imageUrl,link_url AS linkUrl FROM banners WHERE published=1 ORDER BY sort_order,updated_at DESC',
        )
        .all(),
    });
  if (method === 'GET' && pathname.startsWith('/api/pages/')) {
    const page = db
      .prepare(
        'SELECT slug,title,body,seo_title AS seoTitle,seo_description AS seoDescription FROM cms_pages WHERE slug=? AND published=1',
      )
      .get(pathname.split('/').pop());
    return page ? send(res, 200, { page }) : fail(res, 404, 'Page not found.');
  }
  if (method === 'GET' && pathname === '/api/shipping-methods')
    return send(res, 200, {
      shippingMethods: setting('shippingMethods').filter((m) => m.active),
    });
  if (method === 'GET' && pathname === '/api/store-settings') {
    const config = setting('site');
    return send(res, 200, {
      freeShippingThreshold: config.freeShippingThreshold,
      returnWindowDays: config.returnWindowDays,
      currency: String(
        process.env.STORE_CURRENCY || config.currency || 'USD',
      ).toUpperCase(),
      stripeEnabled: Boolean(
        process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET,
      ),
    });
  }
  if (method === 'GET' && pathname === '/api/invoices') {
    const user = requireUser(req, res);
    if (!user) return;
    const orders = db.prepare(
      user.role === 'admin'
        ? "SELECT * FROM orders WHERE payment_method!='stripe' OR payment_status IN ('paid','refunded') ORDER BY created_at DESC"
        : "SELECT * FROM orders WHERE user_id=? AND (payment_method!='stripe' OR payment_status IN ('paid','refunded')) ORDER BY created_at DESC",
    );
    const rows = user.role === 'admin' ? orders.all() : orders.all(user.id);
    return send(res, 200, {
      invoices: rows.map((o) => ({
        orderId: o.id,
        invoiceNumber: o.invoice_number,
        total: o.total,
        status: o.payment_status,
        createdAt: o.created_at,
      })),
    });
  }
  // Serve React frontend in production
  if (process.env.NODE_ENV === 'production') {
    const BUILD_DIR = path.join(ROOT, 'build');
    const INDEX_FILE = path.join(BUILD_DIR, 'index.html');

    if (!fs.existsSync(INDEX_FILE)) {
      return send(res, 503, {
        error: 'Frontend build not found',
      });
    }

    const requestedPath = decodeURIComponent(pathname);
    const requestedFile = path.resolve(BUILD_DIR, `.${requestedPath}`);

    if (
      requestedFile.startsWith(BUILD_DIR + path.sep) &&
      fs.existsSync(requestedFile) &&
      fs.statSync(requestedFile).isFile()
    ) {
      const ext = path.extname(requestedFile).toLowerCase();

      const contentTypes = {
        '.html': 'text/html',
        '.js': 'application/javascript',
        '.css': 'text/css',
        '.json': 'application/json',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.gif': 'image/gif',
        '.svg': 'image/svg+xml',
        '.ico': 'image/x-icon',
        '.webp': 'image/webp',
        '.woff': 'font/woff',
        '.woff2': 'font/woff2',
        '.ttf': 'font/ttf',
        '.map': 'application/json',
      };

      res.writeHead(200, {
        'Content-Type': contentTypes[ext] || 'application/octet-stream',
      });

      return fs.createReadStream(requestedFile).pipe(res);
    }

    return fs.createReadStream(INDEX_FILE).pipe(res);
  }
  return fail(res, 404, 'API route not found.');
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin || '';
  const allowed = new Set([
    process.env.CLIENT_URL || 'http://localhost:3000',
    'http://127.0.0.1:3000',
  ]);
  if (allowed.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization',
    );
    res.setHeader(
      'Access-Control-Allow-Methods',
      'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    );
  }
  try {
    await route(req, res);
  } catch (error) {
    console.error(error);
    if (!res.headersSent)
      fail(res, 500, 'Something went wrong. Please try again.');
    else res.end();
  }
});
const port = Number(process.env.PORT || 5001);
server.listen(port, '0.0.0.0', () => {
  console.log(`S.B. Sportswear application listening on port ${port}`);
});
process.on('SIGINT', () => {
  db.close();
  server.close(() => process.exit(0));
});
