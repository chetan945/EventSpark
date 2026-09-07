/**
 * EventSpark Curated Events Database
 * High-aesthetic luxury, avant-garde, and subculture events across global cultural capitals.
 */

const EVENT_CATEGORIES = [
  { id: "all", label: "ALL EXPERIENCES", count: 12 },
  { id: "electronic", label: "ELECTRONIC & CLUB", count: 4 },
  { id: "avant-garde", label: "AVANT-GARDE ARTS", count: 3 },
  { id: "cinema", label: "UNDERGROUND CINEMA", count: 2 },
  { id: "culinary", label: "CULINARY IMMERSION", count: 2 },
  { id: "architecture", label: "HIGH ARCHITECTURE", count: 1 }
];

const CITIES = [
  { id: "all", name: "ALL CITIES" },
  { id: "berlin", name: "BERLIN, GERMANY" },
  { id: "tokyo", name: "TOKYO, JAPAN" },
  { id: "london", name: "LONDON, UK" },
  { id: "brooklyn", name: "NEW YORK / BROOKLYN" },
  { id: "paris", name: "PARIS, FRANCE" },
  { id: "reykjavik", name: "REYKJAVIK, ICELAND" }
];

const EVENTS_DATA = [
  {
    id: "esp-01",
    index: "01",
    title: "MONOLITH: BRUTALIST SOUNDSCAPES",
    subtitle: "A 36-hour continuous spatial audio and light installation within an abandoned power station.",
    category: "electronic",
    categoryLabel: "ELECTRONIC & CLUB",
    date: "OCT 17 — OCT 19, 2026",
    doors: "22:00 CET",
    city: "berlin",
    cityName: "BERLIN",
    venue: "Kraftwerk Berlin, Köpenicker Str. 70",
    price: "€ 65",
    badge: "HEADLINE",
    status: "SELLING FAST",
    image: "https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?q=80&w=1200&auto=format&fit=crop",
    bannerImage: "https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?q=80&w=1600&auto=format&fit=crop",
    lineup: ["Marcel Dettmann", "Caterina Barbieri (Live)", "Barker b2b Kangding Ray", "Rrose"],
    description: "Step into the colossal concrete halls of Kraftwerk Berlin. Suspended laser structures and quadraphonic subterranean sub-bass resonate through 30-meter high industrial ceilings. An uncompromised convergence of physical architecture and acoustic transcendence.",
    tags: ["Spatial Audio", "Light Art", "Industrial", "Late Night"],
    tiers: [
      { name: "General Admission (Phase II)", price: 65, desc: "Full weekend access to all floor levels." },
      { name: "Mezzanine VIP + Fast Track", price: 120, desc: "Dedicated express entry, private bar, artist deck view." },
      { name: "Patron Experience", price: 240, desc: "Includes private acoustic tour, signed vinyl edition, backstage access." }
    ]
  },
  {
    id: "esp-02",
    index: "02",
    title: "NEO-SHIBUYA: CHROMATIC VOID",
    subtitle: "Generative AI audiovisual synthesis & hyper-dimensional holographic sensory labyrinth.",
    category: "avant-garde",
    categoryLabel: "AVANT-GARDE ARTS",
    date: "NOV 04, 2026",
    doors: "19:30 JST",
    city: "tokyo",
    cityName: "TOKYO",
    venue: "Warehouse TERRADA, Shinagawa",
    price: "¥ 8,800",
    badge: "EXCLUSIVE",
    status: "LIMITED SEATS",
    image: "https://images.unsplash.com/photo-1509198397868-475647b2a1e5?q=80&w=1200&auto=format&fit=crop",
    bannerImage: "https://images.unsplash.com/photo-1542051841857-5f90071e7989?q=80&w=1600&auto=format&fit=crop",
    lineup: ["Daito Manabe (Rhizomatiks)", "Arca (AV Set)", "Ryoji Ikeda Studio", "Kukangendai"],
    description: "An intoxicating intersection of Tokyo's cyberpunk pulse and avant-garde media architecture. Real-time quantum visual computing rendered across 400 square meters of transparent micro-LED scrims.",
    tags: ["Holographic", "Generative AI", "Cyberpunk", "Audiovisual"],
    tiers: [
      { name: "Standard Immersion", price: 58, desc: "Floor-level 360 sensory zone entry." },
      { name: "Synesthesia Pass", price: 95, desc: "Haptic sensory vest + priority gallery access." }
    ]
  },
  {
    id: "esp-03",
    index: "03",
    title: "MIDNIGHT 35MM: CELLULOID RESURRECTION",
    subtitle: "Curated midnight screening of unreleased 1970s Italian Giallo & French neo-noir archival prints.",
    category: "cinema",
    categoryLabel: "UNDERGROUND CINEMA",
    date: "NOV 13, 2026",
    doors: "23:45 EST",
    city: "brooklyn",
    cityName: "NEW YORK",
    venue: "The Invisible Vault, Greenpoint Brooklyn",
    price: "$ 35",
    badge: "RARE ARCHIVE",
    status: "RSVP OPEN",
    image: "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?q=80&w=1200&auto=format&fit=crop",
    bannerImage: "https://images.unsplash.com/photo-1536440136628-849c177e76a1?q=80&w=1600&auto=format&fit=crop",
    lineup: ["Director Nicolas Winding Refn (Q&A)", "Live Score by Disasterpeace", "Archival 35mm Projectionists Guild"],
    description: "Pure analog cinephilia in an intimate 120-seat subterranean vault. Fresh nitrate and acetate reel projections paired with bespoke natural wine pairings and live analog synthesizer soundtracks.",
    tags: ["35mm Film", "Analog Audio", "Director Q&A", "Secret Venue"],
    tiers: [
      { name: "Cinephile Seat", price: 35, desc: "Plush velvet seat + archival programme booklet." },
      { name: "Director's Box", price: 75, desc: "Front balcony seat + private pre-screening cocktail reception." }
    ]
  },
  {
    id: "esp-04",
    index: "04",
    title: "VOLCANIC TERROIR & OBSIDIAN TASTING",
    subtitle: "A 10-course multi-sensory feast inside a geothermal basalt chamber beneath the northern lights.",
    category: "culinary",
    categoryLabel: "CULINARY IMMERSION",
    date: "DEC 02 — DEC 03, 2026",
    doors: "18:00 GMT",
    city: "reykjavik",
    cityName: "REYKJAVIK",
    venue: "Raufarhólshellir Lava Tunnel",
    price: "€ 380",
    badge: "MICHELIN COLLAB",
    status: "INVITE ONLY",
    image: "https://images.unsplash.com/photo-1544025162-d76694265947?q=80&w=1200&auto=format&fit=crop",
    bannerImage: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?q=80&w=1600&auto=format&fit=crop",
    lineup: ["Chef Rasmus Munk (Alchemist)", "Sommelier Arvid Rosengren", "Sigur Rós Sound Design"],
    description: "Deep subterranean dining inside a 5,000-year-old volcanic lava tube illuminated solely by amber filament beacons. Foraged arctic lichen, fermented sea kelp, and volcanic smoked venison paired with rare biodynamic vintages.",
    tags: ["Cave Dining", "Experimental Tasting", "Nordic", "Aurora Borealis"],
    tiers: [
      { name: "Table of Eight Reservation", price: 380, desc: "10-Course tasting, bespoke wine pairing & snowcat transit." }
    ]
  },
  {
    id: "esp-05",
    index: "05",
    title: "SUBTERRANEAN KINETIC PAVILION",
    subtitle: "A brutalist architectural symposium & nocturnal light sculpture exhibition in London's docklands.",
    category: "architecture",
    categoryLabel: "HIGH ARCHITECTURE",
    date: "DEC 12, 2026",
    doors: "17:00 GMT",
    city: "london",
    cityName: "LONDON",
    venue: "Silvertown Quays Millennium Mills, E16",
    price: "£ 45",
    badge: "DESIGN TRIENNALE",
    status: "AVAILABLE",
    image: "https://images.unsplash.com/photo-1513694203232-719a280e022f?q=80&w=1200&auto=format&fit=crop",
    bannerImage: "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?q=80&w=1600&auto=format&fit=crop",
    lineup: ["David Chipperfield", "Studio Drift", "United Visual Artists (UVA)", "Floating Points (Ambient Keynote)"],
    description: "Examining the intersection of brutalist concrete resilience and futuristic kinetic facades. Features a massive 40-meter kinetic chandelier undulating synchronously with atmospheric barometric pressure.",
    tags: ["Brutalism", "Kinetic Sculpture", "Panel Talks", "Light Design"],
    tiers: [
      { name: "Day & Evening Delegate", price: 45, desc: "Symposium talks + evening light sculpture walkthrough." },
      { name: "Architectural Fellow Pass", price: 110, desc: "Private curator tour + hardbound design monograph." }
    ]
  },
  {
    id: "esp-06",
    index: "06",
    title: "AETHER: HYPER-MODULAR SOUND SYSTEM",
    subtitle: "Custom-built 100kW quad-horn analog sound system test featuring world-premiere dub-techno dubplates.",
    category: "electronic",
    categoryLabel: "ELECTRONIC & CLUB",
    date: "DEC 19, 2026",
    doors: "23:00 GMT",
    city: "london",
    cityName: "LONDON",
    venue: "FOLD London, Gillian House Stephenson St",
    price: "£ 28",
    badge: "ANALOG ONLY",
    status: "FEW REMAINING",
    image: "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?q=80&w=1200&auto=format&fit=crop",
    bannerImage: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?q=80&w=1600&auto=format&fit=crop",
    lineup: ["Shackleton (Live)", "Skee Mask", "Mala (Deep Medi)", "Anetha (Unannounced Dub Set)"],
    description: "Strict no-photos policy. Custom artisan birch horn-loaded sound stacks calibrated for physical low-end response down to 18Hz. No digital master compression.",
    tags: ["Custom Sound System", "No-Photo", "Dubplate Only", "Sub-Bass"],
    tiers: [
      { name: "Entry Tier 01", price: 28, desc: "Full entry before 01:00." },
      { name: "All-Night Anytime", price: 38, desc: "Priority queue & unconstrained entry anytime." }
    ]
  },
  {
    id: "esp-07",
    index: "07",
    title: "NOIR SACRAMENT: PARIS GOTHIC SESSIONS",
    subtitle: "Atmospheric dark ambient & contemporary chamber strings within a 13th-century deconsecrated cloister.",
    category: "avant-garde",
    categoryLabel: "AVANT-GARDE ARTS",
    date: "JAN 09, 2027",
    doors: "20:00 CET",
    city: "paris",
    cityName: "PARIS",
    venue: "Collège des Bernardins, 5th Arrondissement",
    price: "€ 55",
    badge: "ACOUSTIC MARVEL",
    status: "RSVP OPEN",
    image: "https://images.unsplash.com/photo-1465847899084-d164df4dedc6?q=80&w=1200&auto=format&fit=crop",
    bannerImage: "https://images.unsplash.com/photo-1548625361-195fe27173e6?q=80&w=1600&auto=format&fit=crop",
    lineup: ["A Winged Victory for the Sullen", "Colin Stetson", "Hildur Guðnadóttir (Guest Cello)"],
    description: "600 candlelights illuminate vaulted gothic stone arches as resonant cello overtones and microtonal saxophone reverberate for 8.5 seconds of natural acoustic decay.",
    tags: ["Chamber Strings", "Gothic Architecture", "Ambient", "Candlelight"],
    tiers: [
      { name: "Nave Seating", price: 55, desc: "Central stone nave acoustic row." },
      { name: "Apse Front Row", price: 90, desc: "Immediate proximity to string ensemble." }
    ]
  },
  {
    id: "esp-08",
    index: "08",
    title: "KRAFTWERK KLANG: ANALOG SYNTH MATRIX",
    subtitle: "Vintage Buchla, Moog System 55, and EMS Synthi live patch improvisation marathon.",
    category: "electronic",
    categoryLabel: "ELECTRONIC & CLUB",
    date: "JAN 23, 2027",
    doors: "21:00 CET",
    city: "berlin",
    cityName: "BERLIN",
    venue: "Funkhaus Berlin Studio 1, Nalepastraße",
    price: "€ 48",
    badge: "MODULAR SUMMIT",
    status: "AVAILABLE",
    image: "https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?q=80&w=1200&auto=format&fit=crop",
    bannerImage: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?q=80&w=1600&auto=format&fit=crop",
    lineup: ["Suzanne Ciani", "Kaitlyn Aurelia Smith", "Surgeon (Hardware Modular Set)", "Alessandro Cortini"],
    description: "Inside the world's largest acoustic recording studio complex built in 1951. Over 1,000 patch cables connecting four massive modular systems in real-time quadraphonic interplay.",
    tags: ["Modular Synthesizers", "Funkhaus", "Improvisation", "Hardware"],
    tiers: [
      { name: "Hall Pass", price: 48, desc: "Access to Studio 1 & Hardware Exhibition." },
      { name: "Synth Workshop & Pass", price: 130, desc: "Pre-show 3-hour masterclass with Buchla specialists." }
    ]
  },
  {
    id: "esp-09",
    index: "09",
    title: "CHROMATIC DARKNESS: SENSORY LABYRINTH",
    subtitle: "Total sensory deprivation dining followed by an ultrasonic acoustic performance.",
    category: "culinary",
    categoryLabel: "CULINARY IMMERSION",
    date: "FEB 06, 2027",
    doors: "19:00 JST",
    city: "tokyo",
    cityName: "TOKYO",
    venue: "Roppongi Secret Bunker, Minato City",
    price: "¥ 16,500",
    badge: "SENSORY EXPERIMENT",
    status: "FEW REMAINING",
    image: "https://images.unsplash.com/photo-1550966871-3ed3cdb5ed0c?q=80&w=1200&auto=format&fit=crop",
    bannerImage: "https://images.unsplash.com/photo-1504674900247-0877df9cc836?q=80&w=1600&auto=format&fit=crop",
    lineup: ["Chef Yoshihiro Narisawa", "Acoustic Scientist Dr. Kenjiro Suzuki", "Kankyo Ongaku Ensemble"],
    description: "Diners are guided through complete pitch darkness. Texture, temperature, umami, and spatial sound waves create an heightened synesthetic universe for your palate.",
    tags: ["Dark Dining", "Ultrasonic", "Omakase", "Tokyo Secret"],
    tiers: [
      { name: "Full Experience", price: 110, desc: "8 Course Darkness Course + Ultrasonic Session." }
    ]
  },
  {
    id: "esp-10",
    index: "10",
    title: "NEO-CYBERNETIC FILM SALON",
    subtitle: "Expanded 70mm restoration showcase of cyberpunk cinema with live score remixes.",
    category: "cinema",
    categoryLabel: "UNDERGROUND CINEMA",
    date: "FEB 20, 2027",
    doors: "21:30 CET",
    city: "paris",
    cityName: "PARIS",
    venue: "La Station - Gare des Mines, Aubervilliers",
    price: "€ 30",
    badge: "70MM SPECIAL",
    status: "AVAILABLE",
    image: "https://images.unsplash.com/photo-1574267432553-4b4628081c31?q=80&w=1200&auto=format&fit=crop",
    bannerImage: "https://images.unsplash.com/photo-1478720568477-152d9b164e26?q=80&w=1600&auto=format&fit=crop",
    lineup: ["Gaspar Noé (Curator)", "Kavinsky (Live Re-Score)", "The Hacker"],
    description: "An abandoned coal train depot converted into a laser-lit dystopian cinema palace. 70mm widescreen projections on oxidized steel walls.",
    tags: ["70mm", "Industrial", "Cyberpunk", "Live Score"],
    tiers: [
      { name: "Standard Entry", price: 30, desc: "Access to film screening & after-hours live set." }
    ]
  },
  {
    id: "esp-11",
    index: "11",
    title: "PULSE: SUB-FREQUENCY OCCULT",
    subtitle: "A ritualistic techno ceremony bridging experimental percussion and hypnotic rave aesthetics.",
    category: "electronic",
    categoryLabel: "ELECTRONIC & CLUB",
    date: "MAR 05, 2027",
    doors: "23:59 EST",
    city: "brooklyn",
    cityName: "NEW YORK",
    venue: "Basement NY, Maspeth Queens",
    price: "$ 40",
    badge: "HYPNOTIC",
    status: "SELLING FAST",
    image: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?q=80&w=1200&auto=format&fit=crop",
    bannerImage: "https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?q=80&w=1600&auto=format&fit=crop",
    lineup: ["Paula Temple (Hybrid Live)", "Ancient Methods", "Phase Fatale", "Silent Servant (Archive Tribute)"],
    description: "Down in the catacombs of Maspeth beneath the Knockdown Center. Concrete brick vaults, heavy fog, and uncompromising industrial techno.",
    tags: ["Dark Techno", "Subterranean", "Fog & Strobe", "Brooklyn"],
    tiers: [
      { name: "Tier 1 Entry", price: 40, desc: "Guaranteed entry all night." },
      { name: "Door Pass (VIP)", price: 65, desc: "Skip line & access to private brick bar room." }
    ]
  },
  {
    id: "esp-12",
    index: "12",
    title: "VOID CHRONICLES: BIOLUMINESCENT LAB",
    subtitle: "Living algae and fungal mycelium reactive light sculptures synchronized with micro-frequency sound.",
    category: "avant-garde",
    categoryLabel: "AVANT-GARDE ARTS",
    date: "MAR 19 — MAR 21, 2027",
    doors: "18:00 CET",
    city: "berlin",
    cityName: "BERLIN",
    venue: "St. Elisabeth-Kirche, Invalidenstraße",
    price: "€ 35",
    badge: "BIO-ART",
    status: "AVAILABLE",
    image: "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?q=80&w=1200&auto=format&fit=crop",
    bannerImage: "https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?q=80&w=1600&auto=format&fit=crop",
    lineup: ["Anicka Yi Studio", "Max Cooper (AV)", "Dr. Michael Levin (Keynote)"],
    description: "Living biological organisms emitting emerald and cyan luminescence in response to sound frequencies and human breath. A mesmerizing meditation on synthetic biology and consciousness.",
    tags: ["Bio-Art", "Mycelium", "Interactive", "Sacred Space"],
    tiers: [
      { name: "Exhibition Access", price: 35, desc: "Timed entry 90-minute immersion." },
      { name: "Symposium & Pass", price: 75, desc: "Includes scientific panel discussion and VIP catalog." }
    ]
  }
];

const CURATED_CITIES_INFO = [
  {
    city: "BERLIN",
    country: "GERMANY",
    eventsCount: "04 EVENTS",
    vibe: "INDUSTRIAL BRUTALISM & TECHNO RESISTANCE",
    temp: "14°C",
    utc: "UTC+1",
    img: "https://images.unsplash.com/photo-1560969184-10fe8719e047?q=80&w=800&auto=format&fit=crop"
  },
  {
    city: "TOKYO",
    country: "JAPAN",
    eventsCount: "03 EVENTS",
    vibe: "CYBERNETIC AVANT-GARDE & SENSORY LABS",
    temp: "19°C",
    utc: "UTC+9",
    img: "https://images.unsplash.com/photo-1503899036084-c55cdd92da26?q=80&w=800&auto=format&fit=crop"
  },
  {
    city: "LONDON",
    country: "UNITED KINGDOM",
    eventsCount: "02 EVENTS",
    vibe: "CUSTOM HORN SOUND SYSTEMS & HIGH ARCHITECTURE",
    temp: "16°C",
    utc: "UTC+0",
    img: "https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?q=80&w=800&auto=format&fit=crop"
  },
  {
    city: "NEW YORK",
    country: "UNITED STATES",
    eventsCount: "02 EVENTS",
    vibe: "ARCHIVAL CELLULOID & SUBTERRANEAN OCCULT",
    temp: "18°C",
    utc: "UTC-5",
    img: "https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?q=80&w=800&auto=format&fit=crop"
  },
  {
    city: "PARIS",
    country: "FRANCE",
    eventsCount: "02 EVENTS",
    vibe: "GOTHIC STONE RESONANCE & 70MM NOIR",
    temp: "15°C",
    utc: "UTC+1",
    img: "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?q=80&w=800&auto=format&fit=crop"
  },
  {
    city: "REYKJAVIK",
    country: "ICELAND",
    eventsCount: "01 EVENT",
    vibe: "LAVA TUBE FEASTS & SUB-ZERO AMBIENCE",
    temp: "6°C",
    utc: "UTC+0",
    img: "https://images.unsplash.com/photo-1509316975850-ff9c5deb0cd9?q=80&w=800&auto=format&fit=crop"
  }
];
