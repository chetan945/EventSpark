// db.js — EventSpark database adapter
// Uses local SQLite through Node's built-in node:sqlite during local development
// and Turso/libSQL over HTTPS when TURSO_DATABASE_URL + TURSO_AUTH_TOKEN are set.
// This keeps the same SQL model while making the database durable and Vercel-safe.

const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const isRemote = Boolean(process.env.TURSO_DATABASE_URL && process.env.TURSO_AUTH_TOKEN);
const localDbPath = path.join(__dirname, 'eventspark.db');
const remoteBaseUrl = String(process.env.TURSO_DATABASE_URL || '').replace(/^libsql:/, 'https:').replace(/\/$/, '');
const remotePipelineUrl = remoteBaseUrl ? `${remoteBaseUrl}/v2/pipeline` : '';

function encodeArg(value) {
  if (value === null || value === undefined) return { type: 'null' };
  if (Buffer.isBuffer(value)) return { type: 'blob', base64: value.toString('base64') };
  if (typeof value === 'bigint') return { type: 'integer', value: value.toString() };
  if (typeof value === 'number') {
    if (Number.isInteger(value)) return { type: 'integer', value: String(value) };
    return { type: 'float', value };
  }
  if (typeof value === 'boolean') return { type: 'integer', value: value ? '1' : '0' };
  return { type: 'text', value: String(value) };
}

function decodeValue(value) {
  if (!value || value.type === 'null') return null;
  switch (value.type) {
    case 'integer': {
      const n = Number(value.value);
      return Number.isSafeInteger(n) ? n : BigInt(value.value);
    }
    case 'float': return Number(value.value);
    case 'blob': return Buffer.from(value.base64 || '', 'base64');
    case 'text':
    default: return value.value;
  }
}

function normalizeArgs(args) {
  if (args.length === 1 && args[0] && typeof args[0] === 'object' && !Array.isArray(args[0]) && !Buffer.isBuffer(args[0])) {
    return { named_args: Object.entries(args[0]).map(([name, value]) => ({ name: name.replace(/^[@:$]/, ''), value: encodeArg(value) })) };
  }
  return { args: args.map(encodeArg) };
}

async function remoteExecute(sql, args = []) {
  const stmt = { sql, ...normalizeArgs(args) };
  const response = await fetch(remotePipelineUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.TURSO_AUTH_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      requests: [
        { type: 'execute', stmt },
        { type: 'close' }
      ]
    })
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error?.message || data?.message || `Turso request failed (${response.status})`);
  }

  const first = data?.results?.[0];
  if (!first) throw new Error('Turso returned an empty response.');
  if (first.type === 'error') throw new Error(first.error?.message || 'Turso SQL execution failed.');

  return first.response?.result || { cols: [], rows: [], affected_row_count: 0, last_insert_rowid: null };
}

class StatementAdapter {
  constructor(sql, localStatement, database) {
    this.sql = sql;
    this.localStatement = localStatement;
    this.database = database;
  }

  async all(...args) {
    if (isRemote) {
      const result = await remoteExecute(this.sql, args);
      const cols = result.cols || [];
      return (result.rows || []).map(row => Object.fromEntries(cols.map((col, i) => [col.name, decodeValue(row[i])] )));
    }
    const values = args.length === 1 && args[0] && typeof args[0] === 'object' && !Array.isArray(args[0]) && !Buffer.isBuffer(args[0])
      ? [args[0]]
      : args;
    return this.localStatement.all(...values);
  }

  async get(...args) {
    const rows = await this.all(...args);
    return rows[0];
  }

  async run(...args) {
    if (isRemote) {
      const result = await remoteExecute(this.sql, args);
      return {
        changes: Number(result.affected_row_count || 0),
        lastInsertRowid: result.last_insert_rowid == null ? 0 : decodeValue({ type: 'integer', value: String(result.last_insert_rowid) })
      };
    }
    const values = args.length === 1 && args[0] && typeof args[0] === 'object' && !Array.isArray(args[0]) && !Buffer.isBuffer(args[0])
      ? [args[0]]
      : args;
    const result = this.localStatement.run(...values);
    return {
      changes: Number(result.changes || 0),
      lastInsertRowid: Number(result.lastInsertRowid || 0)
    };
  }
}

class DatabaseAdapter {
  constructor() {
    this.local = null;
    if (!isRemote) {
      this.local = new DatabaseSync(localDbPath);
      try { this.local.exec('PRAGMA journal_mode = WAL'); } catch (_) {}
    }
  }

  prepare(sql) {
    return new StatementAdapter(sql, this.local ? this.local.prepare(sql) : null, this);
  }

  async exec(sql) {
    if (isRemote) {
      const statements = sql.split(';').map(s => s.trim()).filter(Boolean);
      if (!statements.length) return;
      const response = await fetch(remotePipelineUrl, {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.TURSO_AUTH_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ requests: [...statements.map(statement => ({ type: 'execute', stmt: { sql: statement } })), { type: 'close' }] })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.message || `Turso schema request failed (${response.status})`);
      const error = (data.results || []).find(result => result.type === 'error');
      if (error) throw new Error(error.error?.message || 'Turso schema migration failed.');
      return;
    }
    this.local.exec(sql);
  }

  async init() {
    await this.exec(`
      CREATE TABLE IF NOT EXISTS registrations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        ticket_code TEXT UNIQUE NOT NULL,
        order_id TEXT NOT NULL,
        payment_id TEXT NOT NULL,
        first_name TEXT NOT NULL,
        last_name TEXT NOT NULL,
        email TEXT NOT NULL,
        phone TEXT NOT NULL,
        event_name TEXT,
        ticket_count INTEGER NOT NULL DEFAULT 1,
        amount INTEGER NOT NULL DEFAULT 0,
        tier_name TEXT DEFAULT 'General Pass',
        organisation TEXT,
        note TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        status TEXT NOT NULL DEFAULT 'BOOKED',
        used_at TEXT,
        used_by_admin_id INTEGER,
        event_date TEXT,
        event_timing TEXT,
        event_city TEXT,
        event_venue TEXT,
        event_category TEXT,
        event_description TEXT
      );
      CREATE TABLE IF NOT EXISTS host_requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        organisation TEXT,
        email TEXT NOT NULL,
        phone TEXT,
        event_name TEXT NOT NULL,
        category TEXT,
        city TEXT NOT NULL,
        description TEXT NOT NULL,
        event_date TEXT,
        timing TEXT,
        venue TEXT,
        details TEXT,
        special_guests TEXT,
        age_limit TEXT,
        is_paid INTEGER DEFAULT 0,
        price INTEGER DEFAULT 0,
        custom_fields TEXT DEFAULT '{}',
        schedule TEXT DEFAULT '[]',
        image_data TEXT,
        status TEXT DEFAULT 'pending',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT UNIQUE NOT NULL,
        category TEXT NOT NULL,
        icon TEXT DEFAULT '⚡',
        description TEXT NOT NULL,
        event_date TEXT,
        timing TEXT,
        venue TEXT,
        city TEXT,
        details TEXT,
        special_guests TEXT,
        age_limit TEXT,
        is_paid INTEGER DEFAULT 0,
        price INTEGER DEFAULT 0,
        featured INTEGER DEFAULT 0,
        custom_fields TEXT DEFAULT '{}',
        schedule TEXT DEFAULT '[]',
        image_data TEXT,
        banner_image TEXT,
        status TEXT DEFAULT 'published',
        host_request_id INTEGER,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS payment_orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id TEXT UNIQUE NOT NULL,
        user_id INTEGER,
        event_name TEXT NOT NULL,
        ticket_count INTEGER NOT NULL,
        first_name TEXT NOT NULL,
        last_name TEXT NOT NULL,
        email TEXT NOT NULL,
        phone TEXT NOT NULL,
        organisation TEXT,
        note TEXT,
        tier_name TEXT DEFAULT 'General Pass',
        amount INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'CREATED',
        payment_id TEXT UNIQUE,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS admin_users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS newsletter_subscribers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
    `);

    const migrations = [
      ['host_requests', 'event_date', 'TEXT'], ['host_requests', 'timing', 'TEXT'], ['host_requests', 'venue', 'TEXT'],
      ['host_requests', 'details', 'TEXT'], ['host_requests', 'special_guests', 'TEXT'], ['host_requests', 'age_limit', 'TEXT'],
      ['host_requests', 'is_paid', 'INTEGER DEFAULT 0'], ['host_requests', 'price', 'INTEGER DEFAULT 0'],
      ['registrations', 'user_id', 'INTEGER'], ['registrations', 'event_name', 'TEXT'], ['registrations', 'tier_name', "TEXT DEFAULT 'General Pass'"],
      ['registrations', 'status', "TEXT NOT NULL DEFAULT 'BOOKED'"], ['registrations', 'used_at', 'TEXT'], ['registrations', 'used_by_admin_id', 'INTEGER'],
      ['registrations', 'event_date', 'TEXT'], ['registrations', 'event_timing', 'TEXT'], ['registrations', 'event_city', 'TEXT'],
      ['registrations', 'event_venue', 'TEXT'], ['registrations', 'event_category', 'TEXT'], ['registrations', 'event_description', 'TEXT'],
      ['events', 'banner_image', 'TEXT'], ['payment_orders', 'tier_name', "TEXT DEFAULT 'General Pass'"]
    ];

    const tableColumns = new Map();
    for (const table of [...new Set(migrations.map(([name]) => name))]) {
      const rows = await this.prepare(`PRAGMA table_info(${table})`).all();
      tableColumns.set(table, new Set(rows.map(row => row.name)));
    }
    for (const [table, column, type] of migrations) {
      if (!tableColumns.get(table)?.has(column)) {
        try { await this.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`); } catch (_) {}
      }
    }

    await this.seedEvents();
    await this.backfillRegistrationSnapshots();

    try {
      await this.exec(`DELETE FROM events WHERE LOWER(TRIM(title)) = 'techfest 2026' AND LOWER(TRIM(venue)) = 'iit mumbai'`);
    } catch (_) {}

    const featuredRows = await this.prepare('SELECT id, title FROM events WHERE featured = 1 ORDER BY id ASC').all();
    if (featuredRows.length > 1) {
      const preferred = featuredRows.find(r => /techfest 2026.*iit bombay/i.test(r.title)) || featuredRows[0];
      await this.prepare('UPDATE events SET featured = 0 WHERE id != ?').run(preferred.id);
    }

    try { await this.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_events_single_featured ON events(featured) WHERE featured = 1'); } catch (_) {}
    try {
      await this.exec(`CREATE INDEX IF NOT EXISTS idx_events_category ON events(category); CREATE INDEX IF NOT EXISTS idx_events_city ON events(city); CREATE UNIQUE INDEX IF NOT EXISTS idx_registrations_ticket_code ON registrations(ticket_code); CREATE INDEX IF NOT EXISTS idx_registrations_user_id ON registrations(user_id); CREATE INDEX IF NOT EXISTS idx_registrations_email ON registrations(email);`);
    } catch (_) {}
  }

  async seedEvents() {
    const insert = this.prepare(`
      INSERT INTO events
      (id, title, category, icon, description, event_date, timing, venue, city, details, special_guests, age_limit, is_paid, price, featured, image_data, banner_image, custom_fields, status)
      VALUES (@id, @title, @category, @icon, @description, @event_date, @timing, @venue, @city, @details, @special_guests, @age_limit, @is_paid, @price, @featured, @image_data, @banner_image, @custom_fields, 'published')
    `);
    const existingRows = await this.prepare('SELECT id FROM events').all();
    const existingIds = new Set(existingRows.map(row => Number(row.id)));
    for (const item of seedEvents) {
      if (!existingIds.has(Number(item.id))) await insert.run(item);
    }
  }

  async backfillRegistrationSnapshots() {
    const rows = await this.prepare(`
      SELECT id, event_name, event_date, event_timing, event_city, event_venue, event_category, event_description
      FROM registrations
      WHERE event_name IS NOT NULL AND TRIM(event_name) <> ''
        AND (event_date IS NULL OR event_timing IS NULL OR event_city IS NULL OR event_venue IS NULL OR event_category IS NULL OR event_description IS NULL)
    `).all();
    for (const registration of rows) {
      const event = await this.prepare(`
        SELECT event_date, timing, city, venue, category, description FROM events
        WHERE LOWER(TRIM(title)) = LOWER(TRIM(?))
           OR LOWER(TRIM(title)) LIKE '%' || LOWER(TRIM(?)) || '%'
           OR LOWER(TRIM(?)) LIKE '%' || LOWER(TRIM(title)) || '%'
        ORDER BY CASE WHEN LOWER(TRIM(title)) = LOWER(TRIM(?)) THEN 0 ELSE 1 END, id ASC LIMIT 1
      `).get(registration.event_name, registration.event_name, registration.event_name, registration.event_name);
      if (event) {
        await this.prepare(`
          UPDATE registrations SET
            event_date = COALESCE(event_date, @eventDate), event_timing = COALESCE(event_timing, @eventTiming),
            event_city = COALESCE(event_city, @eventCity), event_venue = COALESCE(event_venue, @eventVenue),
            event_category = COALESCE(event_category, @eventCategory), event_description = COALESCE(event_description, @eventDescription)
          WHERE id = @id
        `).run({ id: registration.id, eventDate: event.event_date || null, eventTiming: event.timing || null, eventCity: event.city || null, eventVenue: event.venue || null, eventCategory: event.category || null, eventDescription: event.description || null });
      }
    }
  }
}

const seedEvents = [
  {
    id: 1,
    title: "TechFest 2026 — IIT Bombay",
    category: "college",
    icon: "🎓",
    description: "Asia's largest college science & technology festival featuring national hackathons, elite robotics combats, AI workshops, and drone racing.",
    event_date: "DEC 18 — DEC 20, 2026",
    timing: "09:00 AM onwards",
    venue: "IIT Bombay Campus, Powai",
    city: "Mumbai",
    details: "3-day high-energy tech carnival with 100,000+ attendees, global speaker keynotes, and RoboWars arena.",
    special_guests: "Dr. Rohan Sharma; Priya Kapoor; Arjun Mehta",
    age_limit: "16+",
    is_paid: 1,
    price: 19900, // ₹199
    featured: 1,
    image_data: "https://images.unsplash.com/photo-1518770660439-4636190af475?q=80&w=1200&auto=format&fit=crop",
    banner_image: "https://images.unsplash.com/photo-1504384308090-c894fdcc538d?q=80&w=1600&auto=format&fit=crop",
    custom_fields: JSON.stringify({
      index: "01",
      badge: "HEADLINE",
      status: "PASSES OPEN",
      tags: ["Hackathon", "Robotics", "AI Workshops", "IIT Bombay"],
      tiers: [
        { name: "Student Delegate Pass", price: 199, desc: "Access to all keynotes, competitive stages and exhibits." },
        { name: "VIP All-Access + Workshop", price: 499, desc: "Priority entry, reserved keynote seating & certificate workshop." }
      ]
    })
  },
  {
    id: 2,
    title: "Sunburn Arena Live — Pune",
    category: "concert",
    icon: "🎵",
    description: "India's premier electronic dance music spectacle featuring massive international DJ headliners, laser arena, and food zones.",
    event_date: "NOV 14, 2026",
    timing: "05:00 PM onwards",
    venue: "Mahalaxmi Lawns, Karve Nagar",
    city: "Pune",
    details: "High-octane live electronic music with world-class audio visuals, multiple stages, and afterparty.",
    special_guests: "Nucleya; Ritviz; DJ Snake; Lost Stories",
    age_limit: "18+",
    is_paid: 1,
    price: 149900, // ₹1499
    featured: 0,
    image_data: "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?q=80&w=1200&auto=format&fit=crop",
    banner_image: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?q=80&w=1600&auto=format&fit=crop",
    custom_fields: JSON.stringify({
      index: "02",
      badge: "CONCERT",
      status: "SELLING FAST",
      tags: ["EDM", "Live DJ", "Festival", "Pune Nightlife"],
      tiers: [
        { name: "General Access (GA)", price: 1499, desc: "Standard arena entry to main dance floor." },
        { name: "VIP Deck + Fast Track", price: 2999, desc: "Elevated viewing deck, dedicated bars, and express entry." }
      ]
    })
  },
  {
    id: 3,
    title: "StartupConf India 2026 — Bangalore",
    category: "corporate",
    icon: "💼",
    description: "Network with 600+ startup founders, leading angel investors, VCs, and tech creators in India's Silicon Valley.",
    event_date: "NOV 28, 2026",
    timing: "09:00 AM onwards",
    venue: "Bangalore International Exhibition Centre",
    city: "Bangalore",
    details: "Live pitch competitions, keynotes by unicorn founders, and high-impact investor networking mixers.",
    special_guests: "Kunal Shah; Ritesh Agarwal; Falguni Nayar",
    age_limit: "18+",
    is_paid: 1,
    price: 99900, // ₹999
    featured: 0,
    image_data: "https://images.unsplash.com/photo-1515187029135-18ee286d815b?q=80&w=1200&auto=format&fit=crop",
    banner_image: "https://images.unsplash.com/photo-1511578314322-379afb476865?q=80&w=1600&auto=format&fit=crop",
    custom_fields: JSON.stringify({
      index: "03",
      badge: "CONFERENCE",
      status: "OPEN",
      tags: ["Venture Capital", "Founders", "Tech Networking", "Pitch Stage"],
      tiers: [
        { name: "Delegate Pass", price: 999, desc: "Access to all keynote panels, demo zones, and startup expo." },
        { name: "Founder & Investor VIP", price: 2499, desc: "Includes private VC speed-networking session and networking lunch." }
      ]
    })
  },
  {
    id: 4,
    title: "Comedy Nights Live — Mumbai",
    category: "concert",
    icon: "😂",
    description: "An evening of non-stop laughter featuring India's top stand-up comedians performing live in South Mumbai.",
    event_date: "NOV 07, 2026",
    timing: "07:30 PM onwards",
    venue: "The Royal Opera House, Girgaon",
    city: "Mumbai",
    details: "Unfiltered stand-up comedy showcase with crowd work, new specials, and surprise celebrity acts.",
    special_guests: "Zakir Khan; Abhishek Upmanyu; Anubhav Singh Bassi",
    age_limit: "16+",
    is_paid: 1,
    price: 79900, // ₹799
    featured: 0,
    image_data: "https://images.unsplash.com/photo-1514306191717-452ec28c7814?q=80&w=1200&auto=format&fit=crop",
    banner_image: "https://images.unsplash.com/photo-1585699324551-f6c309eedeca?q=80&w=1600&auto=format&fit=crop",
    custom_fields: JSON.stringify({
      index: "04",
      badge: "STANDUP COMEDY",
      status: "SELLING FAST",
      tags: ["Comedy", "Standup Live", "Mumbai Nightlife", "Unfiltered"],
      tiers: [
        { name: "Silver Balcony", price: 799, desc: "Standard seating in balcony section." },
        { name: "Gold Front Row", price: 1499, desc: "Premium ground floor front rows near the stage." }
      ]
    })
  },
  {
    id: 5,
    title: "Food Fiesta Nashik — Grape & Culinary Carnival",
    category: "general",
    icon: "🍕",
    description: "Maharashtra's premier food & wine festival with 150+ gourmet stalls, vineyard tastings, and live acoustic music.",
    event_date: "DEC 05 — DEC 06, 2026",
    timing: "11:00 AM to 10:00 PM",
    venue: "Sula Estate Grounds, Gangapur Dam",
    city: "Nashik",
    details: "Family and youth culinary festival featuring artisanal food trucks, live chef masterclasses, and local music.",
    special_guests: "Chef Sanjeev Kapoor; Indie Acoustic Bands",
    age_limit: "All ages",
    is_paid: 0,
    price: 0,
    featured: 0,
    image_data: "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?q=80&w=1200&auto=format&fit=crop",
    banner_image: "https://images.unsplash.com/photo-1544025162-d76694265947?q=80&w=1600&auto=format&fit=crop",
    custom_fields: JSON.stringify({
      index: "05",
      badge: "FOOD FEST",
      status: "FREE ENTRY",
      tags: ["Food Stalls", "Wine Tasting", "Family Friendly", "Nashik"],
      tiers: [
        { name: "Free General RSVP", price: 0, desc: "Free entry to food village, stage area, and flea market." },
        { name: "Gourmet Tasting Pass", price: 499, desc: "Includes 5 complimentary chef dishes and vineyard tasting." }
      ]
    })
  },
  {
    id: 6,
    title: "Kala Utsav 2026 — Delhi Cultural Carnival",
    category: "college",
    icon: "🎨",
    description: "National cultural celebration bringing together classical fusion music, street theatre, contemporary dance, and art installations.",
    event_date: "DEC 12 — DEC 14, 2026",
    timing: "10:00 AM onwards",
    venue: "Delhi University North Campus Grounds",
    city: "Delhi",
    details: "Inter-college youth festival with band battles, fashion showcases, graffiti exhibitions, and food streets.",
    special_guests: "Indian Ocean; Raghu Dixit Project; DU Cultural Council",
    age_limit: "All ages",
    is_paid: 0,
    price: 0,
    featured: 0,
    image_data: "https://images.unsplash.com/photo-1509198397868-475647b2a1e5?q=80&w=1200&auto=format&fit=crop",
    banner_image: "https://images.unsplash.com/photo-1513694203232-719a280e022f?q=80&w=1600&auto=format&fit=crop",
    custom_fields: JSON.stringify({
      index: "06",
      badge: "CULTURAL FEST",
      status: "FREE RSVP",
      tags: ["Music", "Dance", "Theatre", "Delhi University"],
      tiers: [
        { name: "Free Delegate RSVP", price: 0, desc: "Open entry for students and visitors to all cultural arenas." }
      ]
    })
  },
  {
    id: 7,
    title: "HR & Tech Leadership Summit — Hyderabad",
    category: "corporate",
    icon: "🤝",
    description: "Annual leadership conference addressing the future of workplace AI, talent management, and tech leadership.",
    event_date: "JAN 09, 2027",
    timing: "09:30 AM to 06:00 PM",
    venue: "Hyderabad International Convention Centre (HICC)",
    city: "Hyderabad",
    details: "Panel discussions, networking lunches, and enterprise tech exhibits with 500+ leaders.",
    special_guests: "CHROs & VPs from Microsoft, Google India & TCS",
    age_limit: "18+",
    is_paid: 1,
    price: 129900, // ₹1299
    featured: 0,
    image_data: "https://images.unsplash.com/photo-1511578314322-379afb476865?q=80&w=1200&auto=format&fit=crop",
    banner_image: "https://images.unsplash.com/photo-1542744173-8e7e53415bb0?q=80&w=1600&auto=format&fit=crop",
    custom_fields: JSON.stringify({
      index: "07",
      badge: "LEADERSHIP",
      status: "PASSES OPEN",
      tags: ["Leadership", "HR Tech", "Enterprise", "Hyderabad"],
      tiers: [
        { name: "Executive Delegate", price: 1299, desc: "Full summit access + executive lunch." }
      ]
    })
  },
  {
    id: 8,
    title: "Rock Unplugged — Bangalore Indie Music",
    category: "concert",
    icon: "🎸",
    description: "An intimate live acoustic and rock evening showcasing Bangalore's top independent songwriters and bands.",
    event_date: "JAN 17, 2027",
    timing: "07:00 PM onwards",
    venue: "Fandom at Gilly's Redefined, Koramangala",
    city: "Bangalore",
    details: "Live rock and indie sets in a cozy acoustic club atmosphere with signature craft beers.",
    special_guests: "Thermal and a Quarter; Pineapple Express; When Chai Met Toast",
    age_limit: "18+",
    is_paid: 1,
    price: 59900, // ₹599
    featured: 0,
    image_data: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?q=80&w=1200&auto=format&fit=crop",
    banner_image: "https://images.unsplash.com/photo-1465847899084-d164df4dedc6?q=80&w=1600&auto=format&fit=crop",
    custom_fields: JSON.stringify({
      index: "08",
      badge: "INDIE ROCK",
      status: "SELLING FAST",
      tags: ["Live Band", "Indie Music", "Koramangala", "Craft Beer"],
      tiers: [
        { name: "Single Entry", price: 599, desc: "Standard entry with 1 beverage coupon." },
        { name: "Couple Pass", price: 999, desc: "Entry for 2 attendees with 2 beverage coupons." }
      ]
    })
  },
  {
    id: 9,
    title: "NH7 Weekender Festival — Pune",
    category: "concert",
    icon: "🎪",
    description: "The happiest music festival in India featuring over 40+ artists across 4 mega stages over two days.",
    event_date: "FEB 06 — FEB 07, 2027",
    timing: "03:00 PM onwards",
    venue: "Mahalakshmi Lawns, Pune",
    city: "Pune",
    details: "Multi-genre music festival featuring indie, hip-hop, electronic, and metal alongside food trucks and flea bazaars.",
    special_guests: "Divine; Prateek Kuhad; Bloodywood; Dualist Inquiry",
    age_limit: "All ages",
    is_paid: 1,
    price: 249900, // ₹2499
    featured: 0,
    image_data: "https://images.unsplash.com/photo-1459749411175-04bf5292ceea?q=80&w=1200&auto=format&fit=crop",
    banner_image: "https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?q=80&w=1600&auto=format&fit=crop",
    custom_fields: JSON.stringify({
      index: "09",
      badge: "MUSIC FESTIVAL",
      status: "EARLY BIRD",
      tags: ["Weekender", "Hip-hop", "Indie", "Pune Festival"],
      tiers: [
        { name: "Weekend Season Pass (Phase 1)", price: 2499, desc: "2-Day full festival access to all stages." },
        { name: "Under-21 Weekend Pass", price: 1799, desc: "Discounted season pass for attendees under 21 years." }
      ]
    })
  },
  {
    id: 10,
    title: "Goa Sunsplash — Reggae & Beach Carnival",
    category: "concert",
    icon: "🌴",
    description: "South Asia's premier reggae & sound system festival right by the beaches of North Goa.",
    event_date: "FEB 20 — FEB 21, 2027",
    timing: "01:00 PM to 10:00 PM",
    venue: "Riva Beach Resort, Mandrem Beach",
    city: "Goa",
    details: "Beachside custom hand-crafted sound system culture, live bands, yoga workshops, and artisan market.",
    special_guests: "Reggae Rajahs; Delhi Sultanate; BFR Sound System",
    age_limit: "All ages",
    is_paid: 1,
    price: 189900, // ₹1899
    featured: 0,
    image_data: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=1200&auto=format&fit=crop",
    banner_image: "https://images.unsplash.com/photo-1510414842594-a61c69b5ae57?q=80&w=1600&auto=format&fit=crop",
    custom_fields: JSON.stringify({
      index: "10",
      badge: "BEACH FEST",
      status: "PASSES OPEN",
      tags: ["Goa Beach", "Sound System", "Reggae", "Sunset Sessions"],
      tiers: [
        { name: "2-Day Festival Pass", price: 1899, desc: "Full weekend pass with beach arena access." }
      ]
    })
  },
  {
    id: 11,
    title: "AI & Machine Learning Bootcamp — Pune",
    category: "college",
    icon: "🤖",
    description: "Intensive hands-on weekend workshop building GenAI models, neural networks, and agentic workflows.",
    event_date: "MAR 06, 2027",
    timing: "10:00 AM to 05:00 PM",
    venue: "Pune Tech Hub, Viman Nagar",
    city: "Pune",
    details: "Practical coding labs led by Google & Meta researchers with project building and certification.",
    special_guests: "Senior AI Researchers & Industry Mentors",
    age_limit: "16+",
    is_paid: 1,
    price: 49900, // ₹499
    featured: 0,
    image_data: "https://images.unsplash.com/photo-1485827404703-89b55fcc595e?q=80&w=1200&auto=format&fit=crop",
    banner_image: "https://images.unsplash.com/photo-1531482615713-2afd69097998?q=80&w=1600&auto=format&fit=crop",
    custom_fields: JSON.stringify({
      index: "11",
      badge: "BOOTCAMP",
      status: "LIMITED SEATS",
      tags: ["AI", "Machine Learning", "Hands-on Lab", "Certification"],
      tiers: [
        { name: "Student Workshop Seat", price: 499, desc: "Includes lab access, code repos, lunch & certificate." }
      ]
    })
  },
  {
    id: 12,
    title: "Sufi & Qawwali Night — Delhi NCR",
    category: "concert",
    icon: "🪕",
    description: "A soul-stirring evening of traditional and modern Sufi music in a heritage open-air amphitheatre.",
    event_date: "MAR 20, 2027",
    timing: "07:00 PM onwards",
    venue: "Siri Fort Auditorium, August Kranti Marg",
    city: "Delhi",
    details: "Authentic live qawwali ensemble with harmonium, tabla, and poetry recitation.",
    special_guests: "Nizami Bandhu; Warsi Brothers",
    age_limit: "All ages",
    is_paid: 1,
    price: 69900, // ₹699
    featured: 0,
    image_data: "https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?q=80&w=1200&auto=format&fit=crop",
    banner_image: "https://images.unsplash.com/photo-1465847899084-d164df4dedc6?q=80&w=1600&auto=format&fit=crop",
    custom_fields: JSON.stringify({
      index: "12",
      badge: "SUFI NIGHT",
      status: "RSVP OPEN",
      tags: ["Sufi", "Qawwali", "Live Vocals", "Delhi Nightlife"],
      tiers: [
        { name: "Silver Tier", price: 699, desc: "Numbered auditorium seat." },
        { name: "Gold VIP", price: 1299, desc: "Front central seating zone." }
      ]
    })
  }
];


const db = new DatabaseAdapter();
db.ready = db.init().catch(err => { console.error('❌ EventSpark database initialization failed:', err); throw err; });

module.exports = db;
