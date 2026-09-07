// server.js — EventSpark REST API & Static Web Server (India Edition)
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const Razorpay = require('razorpay');
const QRCode = require('qrcode');

const db = require('./db');
const { sendTicketEmail, sendContactEmail, sendNewsletterWelcome } = require('./email');

const app = express();
const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(48).toString('hex');
const ADMIN_JWT_SECRET = process.env.ADMIN_JWT_SECRET || crypto.randomBytes(48).toString('hex');

// Middleware
const configuredOrigins = String(process.env.FRONTEND_ORIGIN || '').split(',').map(v => v.trim()).filter(Boolean);
const allowedOrigins = new Set([
  ...configuredOrigins,
  `http://localhost:${PORT}`,
  `http://127.0.0.1:${PORT}`,
  'http://localhost:4000',
  'http://127.0.0.1:4000',
  process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
  process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : ''
].filter(Boolean));
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(new Error('CORS origin not allowed'));
  }
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Wait for the database schema/seed migration before API handlers run.
app.use(async (req, res, next) => {
  try {
    await db.ready;
    next();
  } catch (err) {
    console.error('Database initialization failed:', err);
    res.status(503).json({ success: false, error: 'Database initialization failed.' });
  }
});

// Vercel serves files from public/ through its CDN. Local development uses the same directory.
const PUBLIC_DIR = path.join(__dirname, 'public');
app.use(express.static(PUBLIC_DIR));

// Razorpay Client
let razorpay = null;
if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
  try {
    razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });
    console.log('⚡ Razorpay Gateway initialized.');
  } catch (err) {
    console.warn('⚠️ Razorpay initialization warning:', err.message);
  }
}

// -----------------------------------------------------------------------------
// Authentication Helper Middlewares
// -----------------------------------------------------------------------------
function authenticateUser(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing or invalid token' });
  }
  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired token' });
  }
}

function optionalUserAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      req.user = jwt.verify(token, JWT_SECRET);
    } catch (e) {
      req.user = null;
    }
  }
  next();
}

function authenticateAdmin(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Admin token required' });
  }
  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, ADMIN_JWT_SECRET);
    req.admin = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Unauthorized: Invalid admin token' });
  }
}

// Helper: format category labels nicely for Indian users
const INDIAN_CITIES = [
  'Mumbai','Pune','Bangalore','Bengaluru','Delhi NCR','Delhi','Hyderabad','Nashik','Goa',
  'Ahmedabad','Jaipur','Kolkata','Chennai','Lucknow','Indore','Surat','Chandigarh','Kochi',
  'Nagpur','Bhubaneswar','Thiruvananthapuram'
];
const INDIAN_CITY_KEYS = new Set(INDIAN_CITIES.map(c => c.toLowerCase()));
function isIndianCity(city) { return INDIAN_CITY_KEYS.has(String(city || '').trim().toLowerCase()); }

const categoryLabels = {
  'concert': 'CONCERT & LIVE MUSIC',
  'college': 'COLLEGE & TECH FEST',
  'corporate': 'CONFERENCE & STARTUP',
  'general': 'FOOD & NIGHTLIFE',
  'electronic': 'ELECTRONIC & CLUB',
  'avant-garde': 'ART & THEATRE',
  'cinema': 'CINEMA & SCREENING',
  'culinary': 'FOOD & BEVERAGE'
};

// Helper: normalize event object
function formatEvent(row) {
  let custom = {};
  let schedule = [];
  try { custom = JSON.parse(row.custom_fields || '{}'); } catch (e) {}
  try { schedule = JSON.parse(row.schedule || '[]'); } catch (e) {}

  const lineup = row.special_guests
    ? row.special_guests.split(';').map(s => s.trim()).filter(Boolean)
    : [];

  const tiers = custom.tiers || [
    {
      name: 'General Admission',
      price: Math.round((row.price || 0) / 100),
      desc: 'Standard entry pass.'
    }
  ];

  const catKey = String(row.category || 'concert').trim().toLowerCase().replace(/\s+/g, '-');

  return {
    id: `esp-${String(row.id).padStart(2, '0')}`,
    rawId: row.id,
    index: custom.index || String(row.id).padStart(2, '0'),
    title: row.title,
    category: catKey,
    categoryLabel: categoryLabels[catKey] || catKey.toUpperCase(),
    date: row.event_date || 'Date TBA',
    doors: row.timing || '07:00 PM onwards',
    venue: row.venue || 'Venue TBA',
    city: (row.city || 'Mumbai').toLowerCase(),
    cityName: (row.city || 'MUMBAI').toUpperCase(),
    price: row.price > 0 ? `₹ ${(row.price / 100).toLocaleString('en-IN')}` : 'FREE RSVP',
    priceNum: Math.round((row.price || 0) / 100),
    badge: custom.badge || (row.featured ? 'FEATURED' : 'LIVE EVENT'),
    status: custom.status || (row.is_paid ? 'PASSES OPEN' : 'FREE ENTRY'),
    image: row.image_data || 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?q=80&w=1200&auto=format&fit=crop',
    bannerImage: row.banner_image || row.image_data || 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?q=80&w=1600&auto=format&fit=crop',
    lineup: lineup.length ? lineup : ['Special Headliner', 'Guest Artists'],
    description: row.description || row.details || 'An electrifying event experience on EventSpark.',
    details: row.details || row.description,
    ageLimit: row.age_limit || 'All ages',
    isPaid: Boolean(row.is_paid),
    featured: Boolean(row.featured),
    tags: custom.tags || ['Live', 'India', 'Entertainment'],
    tiers: tiers,
    schedule: schedule
  };
}

// -----------------------------------------------------------------------------
// 1. Public Event API Endpoints
// -----------------------------------------------------------------------------

// GET /api/events — list published events
app.get('/api/events', async (req, res) => {
  try {
    const { category, city, search, limit, sort } = req.query;
    let query = `SELECT * FROM events WHERE status = 'published'`;
    const params = [];

    if (category && category !== 'all') {
      const categoryKey = String(category).trim().toLowerCase().replace(/\s+/g, '-');
      query += ` AND LOWER(REPLACE(category, ' ', '-')) = ?`;
      params.push(categoryKey);
    }
    if (city && city !== 'all') {
      query += ` AND LOWER(city) = ?`;
      params.push(city.toLowerCase());
    }
    if (search) {
      query += ` AND (title LIKE ? OR description LIKE ? OR venue LIKE ? OR special_guests LIKE ? OR city LIKE ?)`;
      const s = `%${search}%`;
      params.push(s, s, s, s, s);
    }

    if (sort === 'price-low') {
      query += ` ORDER BY price ASC, id ASC`;
    } else if (sort === 'price-high') {
      query += ` ORDER BY price DESC, id ASC`;
    } else {
      query += ` ORDER BY featured DESC, id ASC`;
    }

    if (limit && !isNaN(parseInt(limit, 10))) {
      query += ` LIMIT ${parseInt(limit, 10)}`;
    }

    const rows = await db.prepare(query).all(...params);
    const totalCount = (await db.prepare(`SELECT COUNT(*) as count FROM events WHERE status = 'published'`).get()).count;

    const events = rows.map(formatEvent);
    res.json({
      success: true,
      count: events.length,
      totalCount: totalCount,
      data: events
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/events/:id — single event
app.get('/api/events/:id', async (req, res) => {
  try {
    let id = req.params.id;
    if (id.startsWith('esp-')) {
      id = parseInt(id.replace('esp-', ''), 10);
    }

    let event = null;
    if (!isNaN(id)) {
      event = await db.prepare('SELECT * FROM events WHERE id = ?').get(id);
    }
    if (!event) {
      event = await db.prepare('SELECT * FROM events WHERE title = ?').get(req.params.id);
    }

    if (!event) {
      return res.status(404).json({ success: false, error: 'Event not found' });
    }

    res.json({ success: true, data: formatEvent(event) });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// -----------------------------------------------------------------------------
// 2. Host Proposal & Curatorial Review Submission
// -----------------------------------------------------------------------------
app.post('/api/host-request', async (req, res) => {
  try {
    const {
      name,
      organisation,
      email,
      phone,
      eventName,
      category,
      city,
      description,
      eventDate,
      timing,
      venue,
      details,
      specialGuests,
      ageLimit,
      isPaid,
      price,
      customFields,
      imageData
    } = req.body;

    if (!name || !email || !eventName || !city || !description) {
      return res.status(400).json({ success: false, error: 'Please provide all required fields: name, email, event title, city, description.' });
    }
    if (!isIndianCity(city)) {
      return res.status(400).json({ success: false, error: 'Please select a valid Indian city.' });
    }

    const stmt = db.prepare(`
      INSERT INTO host_requests (
        name, organisation, email, phone, event_name, category, city, description,
        event_date, timing, venue, details, special_guests, age_limit, is_paid, price,
        custom_fields, image_data, status
      ) VALUES (
        @name, @organisation, @email, @phone, @eventName, @category, @city, @description,
        @eventDate, @timing, @venue, @details, @specialGuests, @ageLimit, @isPaid, @price,
        @customFields, @imageData, 'pending'
      )
    `);

    const result = await stmt.run({
      name: name.trim(),
      organisation: organisation ? organisation.trim() : '',
      email: email.trim(),
      phone: phone ? phone.trim() : '',
      eventName: eventName.trim(),
      category: category || 'concert',
      city: city.trim(),
      description: description.trim(),
      eventDate: eventDate || 'Date TBA',
      timing: timing || '07:00 PM onwards',
      venue: venue ? venue.trim() : 'Venue TBA',
      details: details ? details.trim() : description.trim(),
      specialGuests: specialGuests ? specialGuests.trim() : '',
      ageLimit: ageLimit || 'All ages',
      isPaid: isPaid ? 1 : 0,
      price: price ? Math.round(Number(price) * 100) : 0,
      customFields: typeof customFields === 'object' ? JSON.stringify(customFields) : (customFields || '{}'),
      schedule: typeof schedule === 'object' ? JSON.stringify(schedule) : (schedule || '[]'),
      status: ['draft','pending','published','cancelled'].includes(status) ? status : 'published'
    });

    res.status(201).json({
      success: true,
      message: 'Event proposal submitted successfully! Our team will review and publish it within 24 hours.',
      requestId: result.lastInsertRowid
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// -----------------------------------------------------------------------------
// 3. Newsletter & Contact Inquiries
// -----------------------------------------------------------------------------
app.post('/api/newsletter', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email || !email.includes('@')) {
      return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
    }

    const cleanEmail = email.toLowerCase().trim();
    try {
      await db.prepare('INSERT INTO newsletter_subscribers (email) VALUES (?)').run(cleanEmail);
    } catch (e) {}

    const vipCode = `ESP-VIP-${Math.floor(1000 + Math.random() * 9000)}-INDIA`;
    sendNewsletterWelcome(cleanEmail).catch(console.error);

    res.json({
      success: true,
      message: 'Welcome to EventSpark Stay-in-the-Loop list!',
      vipCode: vipCode
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/contact', async (req, res) => {
  try {
    const { name, email, subject, message, type } = req.body;
    if (!name || !email || !message) {
      return res.status(400).json({ success: false, error: 'Name, email, and message are required.' });
    }

    const result = await sendContactEmail({
      name: String(name).trim(),
      email: String(email).trim().toLowerCase(),
      subject: String(subject || 'General Inquiry').trim(),
      message: String(message).trim(),
      type: type || 'General'
    });

    if (result?.error) {
      console.error('Contact email delivery failed:', result.error);
      return res.status(502).json({ success: false, error: `Contact email could not be delivered: ${result.error}` });
    }

    res.json({ success: true, message: 'Your message has been sent successfully.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// -----------------------------------------------------------------------------
// 4. User Authentication & Profile (My Passes)
// -----------------------------------------------------------------------------
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password || password.length < 6) {
      return res.status(400).json({ success: false, error: 'Name, email, and password (min 6 chars) are required.' });
    }

    const cleanEmail = email.toLowerCase().trim();
    const existing = await db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
    if (existing) {
      return res.status(400).json({ success: false, error: 'An account with this email already exists. Please log in.' });
    }

    const hash = bcrypt.hashSync(password, 10);
    const result = await db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)').run(name.trim(), cleanEmail, hash);
    const userId = result.lastInsertRowid;

    const token = jwt.sign({ id: userId, email: cleanEmail, name: name.trim() }, JWT_SECRET, { expiresIn: '30d' });

    res.status(201).json({
      success: true,
      token,
      user: { id: userId, name: name.trim(), email: cleanEmail }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'Email and password are required.' });
    }

    const cleanEmail = email.toLowerCase().trim();
    const user = await db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail);
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ success: false, error: 'Invalid email or password.' });
    }

    const token = jwt.sign({ id: user.id, email: user.email, name: user.name }, JWT_SECRET, { expiresIn: '30d' });

    res.json({
      success: true,
      token,
      user: { id: user.id, name: user.name, email: user.email }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/auth/me', authenticateUser, async (req, res) => {
  try {
    const user = await db.prepare('SELECT id, name, email, created_at FROM users WHERE id = ?').get(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, error: 'User not found.' });
    }

    const passes = await db.prepare(`
      SELECT r.*,
             COALESCE(r.event_date, e.event_date) AS event_date,
             COALESCE(r.event_timing, e.timing) AS event_timing,
             COALESCE(r.event_city, e.city) AS event_city,
             COALESCE(r.event_venue, e.venue) AS event_venue,
             COALESCE(r.event_category, e.category) AS event_category,
             COALESCE(r.event_description, e.description) AS event_description,
             e.image_data AS event_image, e.banner_image AS event_banner_image
      FROM registrations r
      LEFT JOIN events e ON (
        LOWER(TRIM(r.event_name)) = LOWER(TRIM(e.title))
        OR LOWER(TRIM(r.event_name)) LIKE '%' || LOWER(TRIM(e.title)) || '%'
        OR LOWER(TRIM(e.title)) LIKE '%' || LOWER(TRIM(r.event_name)) || '%'
      )
      WHERE r.user_id = ? OR LOWER(TRIM(r.email)) = LOWER(TRIM(?))
      ORDER BY r.id DESC
    `).all(user.id, user.email);

    const passesWithQr = await Promise.all(passes.map(async (pass) => {
      const qrPayload = JSON.stringify({
        ticketCode: pass.ticket_code,
        event: pass.event_name,
        name: `${pass.first_name || ''} ${pass.last_name || ''}`.trim(),
        count: pass.ticket_count,
        tier: pass.tier_name
      });
      let qrDataUrl = null;
      try { qrDataUrl = await QRCode.toDataURL(qrPayload, { width: 320, margin: 2 }); } catch (e) {}
      return { ...pass, qrDataUrl };
    }));

    res.json({
      success: true,
      user,
      passes: passesWithQr
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// -----------------------------------------------------------------------------
// 5. Ticketing & Razorpay Payment Processing (authenticated users only)
// -----------------------------------------------------------------------------

// POST /api/create-order
app.post('/api/create-order', authenticateUser, async (req, res) => {
  try {
    const {
      eventName,
      ticketCount,
      firstName,
      lastName,
      email,
      phone,
      organisation,
      note,
      tierName,
      unitPrice
    } = req.body;

    // IMPORTANT: the checkout email is the ticket delivery email.
    // It is intentionally independent from the authenticated account email.
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!eventName || !firstName || !cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ success: false, error: 'Please enter a valid email address for ticket delivery.' });
    }

    const count = parseInt(ticketCount, 10) || 1;
    const pricePerTicket = Number(unitPrice) || 0;
    const totalAmountPaise = Math.round(pricePerTicket * count * 100);

    let orderId = `ORDER-ESP-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

    if (totalAmountPaise > 0) {
      if (!razorpay) {
        return res.status(503).json({ success: false, error: 'Online payment is not configured. Please add Razorpay credentials to .env.' });
      }
      const rpOrder = await razorpay.orders.create({
        amount: totalAmountPaise,
        currency: 'INR',
        receipt: `rcpt_${Date.now()}`,
        notes: { eventName, tierName: tierName || 'General Pass', email: cleanEmail }
      });
      orderId = rpOrder.id;
    }

    await db.prepare(`
      INSERT INTO payment_orders (
        order_id, user_id, event_name, ticket_count, first_name, last_name,
        email, phone, organisation, note, tier_name, amount, status
      ) VALUES (
        @orderId, @userId, @eventName, @ticketCount, @firstName, @lastName,
        @email, @phone, @organisation, @note, @tierName, @amount, 'CREATED'
      )
    `).run({
      orderId,
      userId: req.user ? req.user.id : null,
      eventName,
      ticketCount: count,
      firstName: firstName.trim(),
      lastName: (lastName || '').trim(),
      email: cleanEmail,
      phone: (phone || '').trim(),
      organisation: (organisation || '').trim(),
      note: (note || '').trim(),
      tierName: tierName || 'General Pass',
      amount: totalAmountPaise
    });

    res.json({
      success: true,
      orderId,
      amount: totalAmountPaise,
      currency: 'INR',
      razorpayKeyId: process.env.RAZORPAY_KEY_ID || null,
      isFree: totalAmountPaise === 0
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/verify-payment
app.post('/api/verify-payment', authenticateUser, async (req, res) => {
  try {
    const {
      orderId,
      paymentId,
      signature,
      firstName,
      lastName,
      email,
      phone,
      eventName,
      ticketCount,
      tierName,
      unitPrice,
      organisation,
      note
    } = req.body;

    const cleanEmail = (email || '').trim().toLowerCase();
    const count = parseInt(ticketCount, 10) || 1;
    const paymentOrder = orderId ? await db.prepare('SELECT * FROM payment_orders WHERE order_id = ?').get(orderId) : null;
    if (!paymentOrder) return res.status(404).json({ success: false, error: 'Payment order not found.' });
    if (paymentOrder.status === 'PAID') return res.status(409).json({ success: false, error: 'This payment order has already been completed.' });

    // A payment order must belong to the authenticated account.
    if (!paymentOrder.user_id || Number(paymentOrder.user_id) !== Number(req.user.id)) {
      return res.status(403).json({ success: false, error: 'You must be logged in with the account that started this ticket purchase.' });
    }

    const amountPaise = Number(paymentOrder.amount);
    const assignedPaymentId = paymentId || `FREE-${Date.now()}`;
    const isPaidOrder = amountPaise > 0;

    if (isPaidOrder) {
      if (!razorpay || !process.env.RAZORPAY_KEY_SECRET || !paymentId || !signature) {
        return res.status(400).json({ success: false, error: 'A verified Razorpay payment is required.' });
      }
      const generatedSignature = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
        .update(`${orderId}|${paymentId}`).digest('hex');
      if (!/^[a-f0-9]{64}$/i.test(signature) || !crypto.timingSafeEqual(Buffer.from(generatedSignature, 'hex'), Buffer.from(signature, 'hex'))) {
        return res.status(400).json({ success: false, error: 'Payment signature verification failed.' });
      }
    }

    // The checkout email saved in payment_orders is authoritative.
    // This means an account logged in as A can buy for email B, and the ticket is emailed to B.
    // Trust booking data stored when the order was created instead of client-supplied price/count/email.
    const trusted = {
      userId: paymentOrder.user_id, firstName: paymentOrder.first_name, lastName: paymentOrder.last_name,
      email: paymentOrder.email, phone: paymentOrder.phone, eventName: paymentOrder.event_name,
      ticketCount: paymentOrder.ticket_count, tierName: paymentOrder.tier_name, amount: paymentOrder.amount,
      organisation: paymentOrder.organisation, note: paymentOrder.note
    };

    const ticketCode = `ESP-${Math.random().toString(36).substring(2, 6).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const eventRow = await db.prepare(`
      SELECT event_date, timing, city, venue, category, description
      FROM events
      WHERE LOWER(TRIM(title)) = LOWER(TRIM(?))
         OR LOWER(TRIM(title)) LIKE '%' || LOWER(TRIM(?)) || '%'
         OR LOWER(TRIM(?)) LIKE '%' || LOWER(TRIM(title)) || '%'
      ORDER BY CASE WHEN LOWER(TRIM(title)) = LOWER(TRIM(?)) THEN 0 ELSE 1 END, id ASC
      LIMIT 1
    `).get(trusted.eventName, trusted.eventName, trusted.eventName, trusted.eventName);

    const registrationData = {
      userId: trusted.userId || (req.user ? req.user.id : null),
      ticketCode, orderId, paymentId: assignedPaymentId,
      firstName: trusted.firstName || 'Attendee', lastName: trusted.lastName || '', email: trusted.email,
      phone: trusted.phone || '', eventName: trusted.eventName, ticketCount: trusted.ticketCount,
      tierName: trusted.tierName || 'General Pass', amount: trusted.amount,
      organisation: trusted.organisation || '', note: trusted.note || '',
      eventDate: eventRow?.event_date || null, eventTiming: eventRow?.timing || null,
      eventCity: eventRow?.city || null, eventVenue: eventRow?.venue || null,
      eventCategory: eventRow?.category || null, eventDescription: eventRow?.description || null
    };

    const stmt = db.prepare(`
      INSERT INTO registrations (
        user_id, ticket_code, order_id, payment_id, first_name, last_name,
        email, phone, event_name, ticket_count, tier_name, amount, organisation, note, event_date, event_timing, event_city, event_venue, event_category, event_description, status
      ) VALUES (
        @userId, @ticketCode, @orderId, @paymentId, @firstName, @lastName,
        @email, @phone, @eventName, @ticketCount, @tierName, @amount, @organisation, @note, @eventDate, @eventTiming, @eventCity, @eventVenue, @eventCategory, @eventDescription, 'BOOKED'
      )
    `);
    const regResult = await stmt.run(registrationData);

    try {
      await db.prepare(`UPDATE payment_orders SET status = 'PAID', payment_id = ? WHERE order_id = ?`).run(assignedPaymentId, orderId);
    } catch (e) {}

    // Generate QR code data URL
    const qrPayload = JSON.stringify({
      ticketCode,
      event: registrationData.eventName,
      name: `${registrationData.firstName} ${registrationData.lastName}`.trim(),
      count: registrationData.ticketCount,
      tier: registrationData.tierName
    });
    const qrDataUrl = await QRCode.toDataURL(qrPayload, { width: 320, margin: 2 });

    // Send confirmation email
    sendTicketEmail({
      ticket_code: ticketCode,
      event_name: registrationData.eventName,
      first_name: registrationData.firstName,
      last_name: registrationData.lastName,
      email: registrationData.email,
      phone: registrationData.phone,
      ticket_count: registrationData.ticketCount,
      tier_name: registrationData.tierName,
      amount: registrationData.amount
    }).catch(console.error);

    res.json({
      success: true,
      message: 'Ticket booked successfully! Pass issued.',
      pass: {
        id: regResult.lastInsertRowid,
        ticketCode,
        eventName: registrationData.eventName,
        attendeeName: `${registrationData.firstName} ${registrationData.lastName}`.trim(),
        email: registrationData.email,
        deliveryEmail: registrationData.email,
        phone: registrationData.phone,
        ticketCount: registrationData.ticketCount,
        tierName: registrationData.tierName,
        amount: registrationData.amount,
        status: 'BOOKED',
        qrDataUrl
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/health', (req, res) => res.json({ success: true, service: 'EventSpark API' }));

// -----------------------------------------------------------------------------
// 6. Admin Portal API Endpoints (Protected with JWT)
// -----------------------------------------------------------------------------

app.post('/api/admin/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ success: false, error: 'Username and password required.' });
    }

    const admin = await db.prepare('SELECT * FROM admin_users WHERE username = ?').get(username);
    if (!admin || !bcrypt.compareSync(password, admin.password_hash)) {
      return res.status(401).json({ success: false, error: 'Invalid admin credentials.' });
    }

    const token = jwt.sign({ id: admin.id, username: admin.username, role: 'admin' }, ADMIN_JWT_SECRET, { expiresIn: '7d' });

    res.json({
      success: true,
      token,
      admin: { id: admin.id, username: admin.username }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/admin/stats', authenticateAdmin, async (req, res) => {
  try {
    const totalEvents = (await db.prepare('SELECT COUNT(*) as count FROM events').get()).count;
    const publishedEvents = (await db.prepare(`SELECT COUNT(*) as count FROM events WHERE status = 'published'`).get()).count;
    const totalRegistrations = (await db.prepare('SELECT COUNT(*) as count FROM registrations').get()).count;
    const checkedInCount = (await db.prepare(`SELECT COUNT(*) as count FROM registrations WHERE status = 'CHECKED_IN'`).get()).count;
    const totalRevenue = (await db.prepare('SELECT SUM(amount) as total FROM registrations').get()).total || 0;
    const pendingRequests = (await db.prepare(`SELECT COUNT(*) as count FROM host_requests WHERE status = 'pending'`).get()).count;
    const totalSubscribers = (await db.prepare('SELECT COUNT(*) as count FROM newsletter_subscribers').get()).count;

    res.json({
      success: true,
      stats: {
        totalEvents,
        publishedEvents,
        totalRegistrations,
        checkedInCount,
        totalRevenueCents: totalRevenue,
        totalRevenueFormatted: `₹ ${(totalRevenue / 100).toLocaleString('en-IN')}`,
        pendingRequests,
        totalSubscribers
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/admin/host-requests', authenticateAdmin, async (req, res) => {
  try {
    const requests = await db.prepare('SELECT * FROM host_requests ORDER BY id DESC').all();
    res.json({ success: true, data: requests });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/admin/host-requests/:id/approve', authenticateAdmin, async (req, res) => {
  try {
    const reqId = parseInt(req.params.id, 10);
    const hostReq = await db.prepare('SELECT * FROM host_requests WHERE id = ?').get(reqId);
    if (!hostReq) {
      return res.status(404).json({ success: false, error: 'Host request not found.' });
    }

    const result = await db.prepare(`
      INSERT INTO events (
        title, category, description, event_date, timing, venue, city, details,
        special_guests, age_limit, is_paid, price, image_data, custom_fields, status, host_request_id
      ) VALUES (
        @title, @category, @description, @event_date, @timing, @venue, @city, @details,
        @special_guests, @age_limit, @is_paid, @price, @image_data, @custom_fields, 'published', @host_request_id
      )
    `).run({
      title: hostReq.event_name,
      category: hostReq.category || 'concert',
      description: hostReq.description,
      event_date: hostReq.event_date || 'Date TBA',
      timing: hostReq.timing || '07:00 PM onwards',
      venue: hostReq.venue || 'Venue TBA',
      city: hostReq.city,
      details: hostReq.details || hostReq.description,
      special_guests: hostReq.special_guests || '',
      age_limit: hostReq.age_limit || 'All ages',
      is_paid: hostReq.is_paid || 0,
      price: hostReq.price || 0,
      image_data: hostReq.image_data || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?q=80&w=1200&auto=format&fit=crop',
      custom_fields: hostReq.custom_fields || '{}',
      host_request_id: hostReq.id
    });

    await db.prepare(`UPDATE host_requests SET status = 'approved' WHERE id = ?`).run(reqId);

    res.json({
      success: true,
      message: `Event approved and published! Event ID: ${result.lastInsertRowid}`,
      eventId: result.lastInsertRowid
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/admin/host-requests/:id/reject', authenticateAdmin, async (req, res) => {
  try {
    const reqId = parseInt(req.params.id, 10);
    await db.prepare(`UPDATE host_requests SET status = 'rejected' WHERE id = ?`).run(reqId);
    res.json({ success: true, message: 'Host request rejected.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/admin/events', authenticateAdmin, async (req, res) => {
  try {
    const events = await db.prepare('SELECT * FROM events ORDER BY id DESC').all();
    res.json({ success: true, data: events });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/admin/events', authenticateAdmin, async (req, res) => {
  try {
    const {
      title, category, icon, description, eventDate, timing, venue, city, details,
      specialGuests, ageLimit, isPaid, price, featured, imageData, bannerImage, customFields, schedule, status
    } = req.body;

    if (!title || !description || !city) {
      return res.status(400).json({ success: false, error: 'Title, description, and city are required.' });
    }
    if (!isIndianCity(city)) {
      return res.status(400).json({ success: false, error: 'Please select a valid Indian city.' });
    }

    const pricePaise = price ? Math.round(Number(price) * 100) : 0;

    // Only one event may be featured at a time.
    if (featured) await db.prepare('UPDATE events SET featured = 0').run();

    const result = await db.prepare(`
      INSERT INTO events (
        title, category, icon, description, event_date, timing, venue, city, details,
        special_guests, age_limit, is_paid, price, featured, image_data, banner_image, custom_fields, schedule, status
      ) VALUES (
        @title, @category, @icon, @description, @eventDate, @timing, @venue, @city, @details,
        @specialGuests, @ageLimit, @isPaid, @price, @featured, @imageData, @bannerImage, @customFields, @schedule, @status
      )
    `).run({
      title: title.trim(),
      category: category || 'concert',
      icon: icon || '⚡',
      description: description.trim(),
      eventDate: eventDate || 'Date TBA',
      timing: timing || '07:00 PM onwards',
      venue: venue || 'Venue TBA',
      city: city.trim(),
      details: details || description,
      specialGuests: specialGuests || '',
      ageLimit: ageLimit || 'All ages',
      isPaid: isPaid ? 1 : 0,
      price: pricePaise,
      featured: featured ? 1 : 0,
      imageData: imageData || 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?q=80&w=1200&auto=format&fit=crop',
      bannerImage: bannerImage || imageData || 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?q=80&w=1600&auto=format&fit=crop',
      customFields: typeof customFields === 'object' ? JSON.stringify(customFields) : (customFields || '{}'),
      schedule: typeof schedule === 'object' ? JSON.stringify(schedule) : (schedule || '[]'),
      status: ['draft','pending','published','cancelled'].includes(status) ? status : 'published'
    });

    res.status(201).json({ success: true, message: 'Event created successfully', eventId: result.lastInsertRowid });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.put('/api/admin/events/:id', authenticateAdmin, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ success: false, error: 'Invalid event ID.' });
    }

    const existing = await db.prepare('SELECT * FROM events WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Event not found.' });
    }

    const {
      title, category, icon, description, eventDate, timing, venue, city, details,
      specialGuests, ageLimit, isPaid, price, featured, imageData, bannerImage, customFields, schedule, status
    } = req.body;

    if (!title || !description || !city) {
      return res.status(400).json({ success: false, error: 'Title, description, and city are required.' });
    }
    if (!isIndianCity(city)) {
      return res.status(400).json({ success: false, error: 'Please select a valid Indian city.' });
    }

    const pricePaise = price === '' || price == null ? 0 : Math.max(0, Math.round(Number(price) * 100));
    const safeStatus = ['draft', 'pending', 'published', 'cancelled'].includes(status) ? status : (existing.status || 'published');

    if (featured) await db.prepare("UPDATE events SET featured = 0 WHERE id != ?").run(id);

    await db.prepare(`
      UPDATE events SET
        title = @title, category = @category, icon = @icon, description = @description, event_date = @eventDate,
        timing = @timing, venue = @venue, city = @city, details = @details,
        special_guests = @specialGuests, age_limit = @ageLimit, is_paid = @isPaid, price = @price,
        featured = @featured, image_data = @imageData, banner_image = @bannerImage,
        custom_fields = @customFields, schedule = @schedule, status = @status
      WHERE id = @id
    `).run({
      id,
      title: title.trim(),
      category: category || 'concert',
      icon: icon || existing.icon || '⚡',
      description: description.trim(),
      eventDate: eventDate || 'Date TBA',
      timing: timing || '07:00 PM onwards',
      venue: venue || 'Venue TBA',
      city: city.trim(),
      details: details || description.trim(),
      specialGuests: specialGuests || '',
      ageLimit: ageLimit || 'All ages',
      isPaid: isPaid ? 1 : 0,
      price: pricePaise,
      featured: featured ? 1 : 0,
      imageData: imageData || existing.image_data || '',
      bannerImage: bannerImage || existing.banner_image || imageData || existing.image_data || '',
      customFields: typeof customFields === 'object' ? JSON.stringify(customFields) : (customFields || existing.custom_fields || '{}'),
      schedule: typeof schedule === 'object' ? JSON.stringify(schedule) : (schedule || existing.schedule || '[]'),
      status: safeStatus
    });

    res.json({ success: true, message: 'Event updated successfully.' });
  } catch (err) {
    if (String(err.message).includes('UNIQUE constraint failed: events.title')) {
      return res.status(409).json({ success: false, error: 'Another event already uses this title.' });
    }
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/admin/events/:id', authenticateAdmin, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    await db.prepare('DELETE FROM events WHERE id = ?').run(id);
    res.json({ success: true, message: 'Event deleted successfully.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/admin/registrations', authenticateAdmin, async (req, res) => {
  try {
    const { eventName, search, status } = req.query;
    let query = 'SELECT * FROM registrations WHERE 1=1';
    const params = [];

    if (eventName) {
      query += ' AND event_name = ?';
      params.push(eventName);
    }
    if (status) {
      query += ' AND status = ?';
      params.push(status);
    }
    if (search) {
      query += ' AND (ticket_code LIKE ? OR first_name LIKE ? OR last_name LIKE ? OR email LIKE ?)';
      const s = `%${search}%`;
      params.push(s, s, s, s);
    }

    query += ' ORDER BY id DESC';
    const registrations = await db.prepare(query).all(...params);
    res.json({ success: true, count: registrations.length, data: registrations });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/admin/registrations/:ticketCode/checkin — turnstile validator with clear ALREADY USED alert
app.post('/api/admin/registrations/:ticketCode/checkin', authenticateAdmin, async (req, res) => {
  try {
    const ticketCode = req.params.ticketCode.trim().toUpperCase();
    const reg = await db.prepare('SELECT * FROM registrations WHERE ticket_code = ?').get(ticketCode);

    if (!reg) {
      return res.status(404).json({
        success: false,
        valid: false,
        alreadyUsed: false,
        error: 'INVALID PASS: Ticket code not recognized in system.'
      });
    }

    // CHECK IF ALREADY SCANNED / USED
    if (reg.status === 'CHECKED_IN') {
      const scanTimeFormatted = reg.used_at ? new Date(reg.used_at).toLocaleString('en-IN') : 'Earlier Session';
      return res.status(409).json({
        success: false,
        valid: true,
        alreadyUsed: true,
        message: `⚠️ TICKET ALREADY USED! This pass was already checked in on ${scanTimeFormatted}. Entry Denied.`,
        firstScannedAt: reg.used_at,
        pass: reg
      });
    }

    // FIRST TIME VALID CHECK-IN
    const now = new Date().toISOString();
    await db.prepare(`
      UPDATE registrations
      SET status = 'CHECKED_IN', used_at = ?, used_by_admin_id = ?
      WHERE ticket_code = ?
    `).run(now, req.admin.id, ticketCode);

    res.json({
      success: true,
      valid: true,
      alreadyUsed: false,
      message: `✅ TICKET VALID & CHECKED IN! Entry Approved (${reg.ticket_count} Attendee(s)).`,
      pass: {
        ...reg,
        status: 'CHECKED_IN',
        used_at: now
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/admin/subscribers', authenticateAdmin, async (req, res) => {
  try {
    const subscribers = await db.prepare('SELECT * FROM newsletter_subscribers ORDER BY id DESC').all();
    res.json({ success: true, count: subscribers.length, data: subscribers });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Final Express error handler for predictable Vercel 500 responses.
app.use((err, req, res, next) => {
  console.error('EventSpark request error:', err);
  if (res.headersSent) return next(err);
  res.status(500).json({ success: false, error: 'Internal server error.' });
});

// Fallback route
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'Endpoint not found' });
  }
  if (req.path === '/events.html' || req.path === '/events') {
    return res.sendFile(path.join(PUBLIC_DIR, 'events.html'));
  }
  if (req.path === '/admin.html' || req.path === '/admin') {
    return res.sendFile(path.join(PUBLIC_DIR, 'admin.html'));
  }
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

// Start Server locally; Vercel also detects the exported Express app.
if (require.main === module) app.listen(PORT, '0.0.0.0', () => {
  console.log(`
  ⚡ ========================================================= ⚡
     EVENTSPARK INDIA EDITION SERVER ONLINE
     Homepage:     http://localhost:${PORT}
     All Events:   http://localhost:${PORT}/events.html
     Admin Portal: http://localhost:${PORT}/admin.html
  ⚡ ========================================================= ⚡
  `);
});

module.exports = app;
