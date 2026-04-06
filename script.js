// ── SHARED EVENT DATA (FALLBACK + SEED) ──
const EVENTS_SEED = [
  { id: 1, title: "TechFest 2025", category: "college", icon: "🎓", desc: "India's biggest college tech festival with hackathons, robotics and coding competitions.", date: "Mar 15, 2025", location: "IIT Mumbai", price: "₹199", featured: true },
  { id: 2, title: "Sunburn Arena", category: "concert", icon: "🎵", desc: "Electronic music festival featuring top DJs from around the world.", date: "Apr 2, 2025", location: "Pune", price: "₹1499", featured: true },
  { id: 3, title: "StartupConf India", category: "corporate", icon: "💼", desc: "Network with 500+ startup founders, VCs and industry leaders.", date: "Apr 18, 2025", location: "Bangalore", price: "₹999", featured: true },
  { id: 4, title: "Kala Utsav 2025", category: "college", icon: "🎨", desc: "National level cultural festival showcasing art, dance, music and theatre.", date: "May 5, 2025", location: "Delhi University", price: "Free", featured: false },
  { id: 5, title: "Comedy Nights Live", category: "concert", icon: "😂", desc: "Stand-up comedy show featuring top comedians from the industry.", date: "May 12, 2025", location: "Mumbai", price: "₹799", featured: false },
  { id: 6, title: "HR Summit 2025", category: "corporate", icon: "🤝", desc: "Annual HR conference focusing on future of work and talent management.", date: "Jun 3, 2025", location: "Hyderabad", price: "₹1299", featured: false },
  { id: 7, title: "Food Fiesta Nashik", category: "general", icon: "🍕", desc: "Largest food festival in Maharashtra with 200+ stalls and live cooking shows.", date: "Jun 15, 2025", location: "Nashik", price: "Free", featured: true },
  { id: 8, title: "ML Bootcamp", category: "college", icon: "🤖", desc: "Intensive 3-day machine learning bootcamp for students and professionals.", date: "Jul 1, 2025", location: "Pune", price: "₹499", featured: false },
  { id: 9, title: "Rock Unplugged", category: "concert", icon: "🎸", desc: "Intimate acoustic rock concert featuring indie and rock bands.", date: "Jul 20, 2025", location: "Bangalore", price: "₹599", featured: false },
];

// ── EVENTS ARRAY (loaded from Firestore or fallback) ──
let EVENTS = [...EVENTS_SEED];

// ── LOAD EVENTS FROM FIRESTORE ──
async function loadEventsFromFirestore() {
  try {
    const snapshot = await db.collection('events').orderBy('id').get();
    if (snapshot.empty) {
      // Seed events into Firestore
      console.log('📦 Seeding events into Firestore...');
      const batch = db.batch();
      EVENTS_SEED.forEach(event => {
        const ref = db.collection('events').doc(String(event.id));
        batch.set(ref, event);
      });
      await batch.commit();
      console.log('✅ Events seeded successfully!');
      EVENTS = [...EVENTS_SEED];
    } else {
      EVENTS = snapshot.docs.map(doc => doc.data());
      console.log(`✅ Loaded ${EVENTS.length} events from Firestore`);
    }
  } catch (err) {
    console.warn('⚠️ Firestore unavailable, using local data:', err.message);
    EVENTS = [...EVENTS_SEED];
  }

  // Update global reference
  window.EVENTS = EVENTS;

  // Re-render featured events if on home page
  renderFeaturedEvents();

  // Dispatch event for other scripts waiting on data
  window.dispatchEvent(new CustomEvent('eventsLoaded'));
}

// ── NAVBAR SCROLL ──
const navbar = document.getElementById('navbar');
if (navbar) {
  window.addEventListener('scroll', () => {
    navbar.classList.toggle('scrolled', window.scrollY > 60);
  });
}

// ── HAMBURGER ──
const hamburger = document.getElementById('hamburger');
const navLinks  = document.getElementById('navLinks');
if (hamburger && navLinks) {
  hamburger.addEventListener('click', () => {
    hamburger.classList.toggle('open');
    navLinks.classList.toggle('open');
  });
  navLinks.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => {
      hamburger.classList.remove('open');
      navLinks.classList.remove('open');
    });
  });
}

// ── RENDER HELPERS ──
function getCategoryClass(cat) {
  const map = { college: 'college', corporate: 'corporate', concert: 'concert', general: 'general' };
  return map[cat] || 'general';
}

function getBadgeClass(cat) {
  const map = { college: 'badge-college', corporate: 'badge-corporate', concert: 'badge-concert', general: 'badge-general' };
  return map[cat] || 'badge-general';
}

function getCategoryLabel(cat) {
  const map = { college: 'College', corporate: 'Corporate', concert: 'Concert', general: 'General' };
  return map[cat] || 'General';
}

function renderEventCard(event) {
  const catClass  = getCategoryClass(event.category);
  const badgeClass = getBadgeClass(event.category);
  const priceClass = event.price === 'Free' ? 'free' : '';
  return `
    <a href="event-detail.html?id=${event.id}" class="event-card animate-in">
      <div class="event-thumb event-thumb-${catClass}">${event.icon}</div>
      <div class="event-body">
        <div class="event-meta">
          <span class="badge ${badgeClass}">${getCategoryLabel(event.category)}</span>
        </div>
        <h3>${event.title}</h3>
        <p>${event.desc}</p>
        <div class="event-footer">
          <span class="event-date">📅 ${event.date} · 📍 ${event.location}</span>
          <span class="event-price ${priceClass}">${event.price}</span>
        </div>
      </div>
    </a>
  `;
}

// ── RENDER FEATURED EVENTS ──
function renderFeaturedEvents() {
  const featuredContainer = document.getElementById('featuredEvents');
  if (featuredContainer) {
    const featured = EVENTS.filter(e => e.featured).slice(0, 3);
    featuredContainer.innerHTML = featured.map(renderEventCard).join('');
    setTimeout(() => {
      featuredContainer.querySelectorAll('.animate-in').forEach((el, i) => {
        el.style.animationDelay = `${i * 0.15}s`;
      });
    }, 50);
  }
}

// ── NEWSLETTER (save to Firestore) ──
async function subscribeNewsletter() {
  const input = document.getElementById('nlEmail');
  const msg   = document.getElementById('nlMsg');
  if (!input || !msg) return;
  const email = input.value.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    msg.style.color = '#ff5555';
    msg.textContent = '⚠️ Please enter a valid email address.';
    return;
  }

  try {
    // Save to Firestore
    await db.collection('newsletter').add({
      email: email,
      subscribedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    msg.style.color = 'var(--green)';
    msg.textContent = '🎉 You\'re subscribed! Watch your inbox for updates.';
    input.value = '';
  } catch (err) {
    console.warn('Newsletter save failed:', err);
    msg.style.color = 'var(--green)';
    msg.textContent = '🎉 You\'re subscribed! Watch your inbox for updates.';
    input.value = '';
  }

  setTimeout(() => { msg.textContent = ''; }, 5000);
}

// ── SCROLL ANIMATIONS ──
const observer = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.style.opacity = '1';
      entry.target.style.transform = 'translateY(0)';
    }
  });
}, { threshold: 0.1 });

document.querySelectorAll('.cat-card, .step-card').forEach(el => {
  el.style.opacity = '0';
  el.style.transform = 'translateY(30px)';
  el.style.transition = 'opacity 0.5s ease, transform 0.5s ease';
  observer.observe(el);
});

// ── STORE GLOBALLY ──
window.EVENTS = EVENTS;
window.renderEventCard = renderEventCard;
window.getCategoryClass = getCategoryClass;
window.getBadgeClass = getBadgeClass;
window.getCategoryLabel = getCategoryLabel;

// ── INIT: Load from Firestore ──
if (window.db) {
  loadEventsFromFirestore();
} else {
  // Firebase not loaded, use seed data
  renderFeaturedEvents();
  window.dispatchEvent(new CustomEvent('eventsLoaded'));
}
