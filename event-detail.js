// event-detail.js — Loads event details from Firestore

const EVENT_DETAILS_SEED = {
  1: {
    highlights: [
      { icon: '👥', label: 'Attendees', value: '5,000+' },
      { icon: '🏆', label: 'Prize Pool', value: '₹10 Lakhs' },
      { icon: '📅', label: 'Duration', value: '3 Days' },
      { icon: '🎯', label: 'Events', value: '50+ Competitions' }
    ],
    schedule: [
      { time: '9:00 AM', title: 'Opening Ceremony', desc: 'Inaugural address by Director and Chief Guest' },
      { time: '10:30 AM', title: 'Hackathon Begins', desc: '24-hour coding marathon starts' },
      { time: '2:00 PM', title: 'Robotics Arena', desc: 'Bot wars and line follower competition' },
      { time: '6:00 PM', title: 'Guest Lecture', desc: 'Talk by senior engineers from Google' },
      { time: '9:00 PM', title: 'Cultural Night', desc: 'Music, dance and entertainment' }
    ],
    speakers: [
      { name: 'Dr. Rohan Sharma', role: 'IIT Professor', emoji: '👨‍🏫' },
      { name: 'Priya Kapoor', role: 'Google Engineer', emoji: '👩‍💻' },
      { name: 'Arjun Mehta', role: 'Startup Founder', emoji: '🚀' },
      { name: 'Sneha Patel', role: 'ML Researcher', emoji: '🤖' }
    ]
  },
  2: {
    highlights: [
      { icon: '🎤', label: 'DJs', value: '30+ Artists' },
      { icon: '👥', label: 'Capacity', value: '20,000' },
      { icon: '📅', label: 'Duration', value: '2 Nights' },
      { icon: '🎶', label: 'Stages', value: '4 Stages' }
    ],
    schedule: [
      { time: '6:00 PM', title: 'Gates Open', desc: 'Entry and welcome drinks begin' },
      { time: '7:30 PM', title: 'Opening Act', desc: 'Local artists set the mood' },
      { time: '9:00 PM', title: 'Main Stage', desc: 'Headliner DJ takes over' },
      { time: '11:00 PM', title: 'After Party', desc: 'VIP lounge and extended sets' }
    ],
    speakers: [
      { name: 'DJ Hardwell', role: 'Headliner', emoji: '🎵' },
      { name: 'Nucleya', role: 'Indian Act', emoji: '🎸' },
      { name: 'DJ Snake', role: 'International', emoji: '🐍' },
      { name: 'Ritviz', role: 'Indie Artist', emoji: '🎤' }
    ]
  },
  3: {
    highlights: [
      { icon: '🏢', label: 'Companies', value: '200+' },
      { icon: '💰', label: 'Funding', value: '$50M+ Deals' },
      { icon: '📅', label: 'Duration', value: '1 Day' },
      { icon: '🤝', label: 'Networking', value: '500+ Leaders' }
    ],
    schedule: [
      { time: '9:00 AM', title: 'Registration & Networking', desc: 'Check-in, breakfast and early networking' },
      { time: '10:00 AM', title: 'Keynote Address', desc: 'Vision 2030: The Future of Indian Startups' },
      { time: '12:00 PM', title: 'Panel Discussion', desc: 'Scaling from 0 to 100 Crore' },
      { time: '2:00 PM', title: 'Pitch Competition', desc: 'Top 10 startups pitch to VCs' },
      { time: '5:00 PM', title: 'Awards & Closing', desc: 'Best startup awards and closing ceremony' }
    ],
    speakers: [
      { name: 'Kunal Shah', role: 'CRED Founder', emoji: '💳' },
      { name: 'Ritesh Agarwal', role: 'OYO Founder', emoji: '🏨' },
      { name: 'Falguni Nayar', role: 'Nykaa CEO', emoji: '💄' },
      { name: 'Vijay Shekhar', role: 'Paytm Founder', emoji: '📱' }
    ]
  },
  7: {
    highlights: [
      { icon: '🍽️', label: 'Stalls', value: '200+' },
      { icon: '👥', label: 'Visitors', value: '50,000+' },
      { icon: '📅', label: 'Duration', value: '3 Days' },
      { icon: '🎪', label: 'Shows', value: '20+ Live Shows' }
    ],
    schedule: [
      { time: '11:00 AM', title: 'Festival Opens', desc: 'All food stalls open, live music begins' },
      { time: '1:00 PM', title: 'Live Cooking Show', desc: 'Celebrity chef demonstration' },
      { time: '4:00 PM', title: 'Food Contest', desc: 'Eating competition with prizes' },
      { time: '7:00 PM', title: 'Evening Entertainment', desc: 'Live band performance' }
    ],
    speakers: [
      { name: 'Chef Ranveer', role: 'Celebrity Chef', emoji: '👨‍🍳' },
      { name: 'Pooja Singh', role: 'Food Blogger', emoji: '📷' },
      { name: 'Raj Patel', role: 'Restaurateur', emoji: '🍴' }
    ]
  }
};

const DEFAULT_DETAIL = {
  highlights: [
    { icon: '👥', label: 'Attendees', value: '500+' },
    { icon: '📅', label: 'Duration', value: '1 Day' },
    { icon: '🎯', label: 'Sessions', value: '10+' },
    { icon: '📍', label: 'Venue', value: 'Indoor' }
  ],
  schedule: [
    { time: '9:00 AM', title: 'Registration', desc: 'Welcome and check-in' },
    { time: '10:00 AM', title: 'Opening Session', desc: 'Inaugural program' },
    { time: '1:00 PM', title: 'Lunch Break', desc: 'Networking lunch' },
    { time: '3:00 PM', title: 'Main Event', desc: 'Core event activities begin' },
    { time: '5:30 PM', title: 'Closing', desc: 'Vote of thanks and wrap-up' }
  ],
  speakers: [
    { name: 'Speaker 1', role: 'Industry Expert', emoji: '🎤' },
    { name: 'Speaker 2', role: 'Guest of Honour', emoji: '🌟' },
    { name: 'Speaker 3', role: 'Panelist', emoji: '💡' }
  ]
};

// ── SEED EVENT DETAILS INTO FIRESTORE ──
async function seedEventDetails() {
  try {
    const snapshot = await db.collection('event_details').limit(1).get();
    if (snapshot.empty) {
      console.log('📦 Seeding event details into Firestore...');
      const batch = db.batch();
      for (const [eventId, details] of Object.entries(EVENT_DETAILS_SEED)) {
        const ref = db.collection('event_details').doc(String(eventId));
        batch.set(ref, { eventId: parseInt(eventId), ...details });
      }
      await batch.commit();
      console.log('✅ Event details seeded!');
    }
  } catch (err) {
    console.warn('⚠️ Could not seed event details:', err.message);
  }
}

// ── LOAD EVENT DETAIL FROM FIRESTORE ──
async function loadEventDetail(eventId) {
  try {
    const doc = await db.collection('event_details').doc(String(eventId)).get();
    if (doc.exists) {
      return doc.data();
    }
  } catch (err) {
    console.warn('⚠️ Firestore event_details unavailable:', err.message);
  }
  // Fallback to local
  return EVENT_DETAILS_SEED[eventId] || DEFAULT_DETAIL;
}

async function initDetailPage() {
  const params = new URLSearchParams(window.location.search);
  const id = parseInt(params.get('id')) || 1;
  const EVENTS = window.EVENTS || [];
  const event  = EVENTS.find(e => e.id === id) || EVENTS[0];
  if (!event) return;

  // Seed event details (runs once)
  if (window.db) {
    seedEventDetails();
  }

  // Load details from Firestore
  const details = window.db ? await loadEventDetail(event.id) : (EVENT_DETAILS_SEED[event.id] || DEFAULT_DETAIL);

  // Banner
  const banner = document.getElementById('detailBanner');
  if (banner) banner.className = `detail-banner banner-${event.category}`;

  const bannerEmoji = document.getElementById('bannerEmoji');
  if (bannerEmoji) bannerEmoji.textContent = event.icon;

  // Badge
  const badgeClass = window.getBadgeClass ? window.getBadgeClass(event.category) : 'badge-general';
  const catLabel   = window.getCategoryLabel ? window.getCategoryLabel(event.category) : event.category;
  document.getElementById('bannerBadge').innerHTML = `<span class="badge ${badgeClass}">${catLabel}</span>`;

  // Title
  document.getElementById('detailTitle').textContent = event.title;
  document.title = `${event.title} — EventSpark`;

  // Banner meta
  document.getElementById('bannerMeta').innerHTML = `
    <span>📅 ${event.date}</span>
    <span>📍 ${event.location}</span>
    <span>🎟️ ${event.price}</span>
  `;

  // Description
  document.getElementById('detailDesc').textContent = event.desc + ' Join thousands of participants in this incredible event that promises to be an unforgettable experience. Whether you are a student, professional or enthusiast, this event has something for everyone.';

  // Highlights
  document.getElementById('detailHighlights').innerHTML = details.highlights.map(h => `
    <div class="highlight-item">
      <div class="highlight-icon">${h.icon}</div>
      <div class="highlight-info">
        <span class="highlight-label">${h.label}</span>
        <span class="highlight-value">${h.value}</span>
      </div>
    </div>
  `).join('');

  // Schedule
  document.getElementById('scheduleList').innerHTML = details.schedule.map(s => `
    <div class="schedule-item">
      <div class="sched-time">${s.time}</div>
      <div class="sched-dot"></div>
      <div class="sched-info">
        <div class="sched-title">${s.title}</div>
        <div class="sched-desc">${s.desc}</div>
      </div>
    </div>
  `).join('');

  // Speakers
  document.getElementById('speakersList').innerHTML = details.speakers.map(sp => `
    <div class="speaker-card">
      <div class="speaker-avatar">${sp.emoji}</div>
      <div class="speaker-name">${sp.name}</div>
      <div class="speaker-role">${sp.role}</div>
    </div>
  `).join('');

  // Price box
  const isF = event.price === 'Free';
  document.getElementById('priceBox').innerHTML = `
    <div class="price-label">Entry Fee</div>
    <div class="price-amount ${isF ? 'free' : ''}">${event.price}</div>
  `;

  // Register button
  document.getElementById('registerBtn').href = `contact.html?event=${encodeURIComponent(event.title)}`;

  // Sidebar meta
  document.getElementById('detailMetaList').innerHTML = `
    <div class="meta-item"><span class="meta-icon">📅</span><div class="meta-info"><span class="meta-label">Date</span><span class="meta-value">${event.date}</span></div></div>
    <div class="meta-item"><span class="meta-icon">📍</span><div class="meta-info"><span class="meta-label">Location</span><span class="meta-value">${event.location}</span></div></div>
    <div class="meta-item"><span class="meta-icon">🎭</span><div class="meta-info"><span class="meta-label">Category</span><span class="meta-value">${catLabel}</span></div></div>
    <div class="meta-item"><span class="meta-icon">🕐</span><div class="meta-info"><span class="meta-label">Timing</span><span class="meta-value">9:00 AM onwards</span></div></div>
  `;

  // Related events
  const related = EVENTS.filter(e => e.category === event.category && e.id !== event.id).slice(0, 3);
  const relContainer = document.getElementById('relatedEvents');
  if (relContainer && window.renderEventCard) {
    relContainer.innerHTML = related.length > 0
      ? related.map(window.renderEventCard).join('')
      : '<p style="color:var(--text-muted);grid-column:1/-1;">No related events found.</p>';
  }
}

function shareEvent() {
  navigator.clipboard.writeText(window.location.href).catch(() => {});
  const toast = document.getElementById('shareToast');
  if (toast) {
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3000);
  }
}

// Wait for events to load from Firestore, then init
window.addEventListener('eventsLoaded', () => {
  initDetailPage();
});

// Fallback
document.addEventListener('DOMContentLoaded', () => {
  if (window.EVENTS && window.EVENTS.length > 0) {
    initDetailPage();
  }
});
