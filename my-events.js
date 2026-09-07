// my-events.js — Fetch and display user's registered events with QR tickets

(function() {
  // Wait for auth to be ready
  auth.onAuthStateChanged(async (user) => {
    if (!user) {
      // Not logged in — show login prompt
      document.getElementById('loginPrompt').style.display = 'block';
      document.getElementById('eventsLoading').style.display = 'none';
      return;
    }

    // Show loading
    document.getElementById('loginPrompt').style.display = 'none';
    document.getElementById('eventsLoading').style.display = 'block';

    try {
      // Fetch registrations for this user (no orderBy to avoid composite index requirement)
      const regSnap = await db.collection('registrations')
        .where('userId', '==', user.uid)
        .get();

      const registrations = regSnap.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));

      // Sort client-side (newest first)
      registrations.sort((a, b) => {
        const ta = a.createdAt ? a.createdAt.toDate().getTime() : 0;
        const tb = b.createdAt ? b.createdAt.toDate().getTime() : 0;
        return tb - ta;
      });

      // Also fetch payments for this user to link UTRs
      let payments = [];
      try {
        const paySnap = await db.collection('payments')
          .where('userId', '==', user.uid)
          .get();
        payments = paySnap.docs.map(doc => doc.data());
      } catch (e) {
        console.warn('Could not load payments:', e);
      }

      document.getElementById('eventsLoading').style.display = 'none';

      if (registrations.length === 0) {
        document.getElementById('noEvents').style.display = 'block';
        return;
      }

      // Render ticket cards
      const ticketList = document.getElementById('ticketList');
      ticketList.innerHTML = registrations.map((reg, index) => {
        const holderName = ((reg.firstName || '') + ' ' + (reg.lastName || '')).trim() || reg.email || 'Guest';
        const eventName = reg.event || 'Unknown Event';
        const tickets = reg.tickets || 1;
        const amount = tickets * 500;
        const status = reg.status || 'pending_payment';
        const utr = reg.paymentUtr || '';
        const createdAt = reg.createdAt
          ? reg.createdAt.toDate().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
          : 'N/A';

        // QR data
        const qrPayload = JSON.stringify({
          event: eventName,
          holder: holderName,
          email: reg.email || '',
          tickets: tickets,
          amount: '₹' + amount,
          utr: utr,
          regId: reg.id,
          ts: reg.createdAt ? reg.createdAt.toDate().toISOString() : ''
        });
        const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(qrPayload)}&bgcolor=ffffff&color=1a1a2e`;

        // Status label mapping
        const statusLabels = {
          'paid': 'Paid ✅',
          'confirmed': 'Confirmed ✅',
          'pending_payment': 'Pending Payment',
          'cancelled': 'Cancelled'
        };
        const statusDisplay = statusLabels[status] || status;

        return `
          <div class="ticket-card" style="animation-delay: ${index * 0.1}s">
            <div class="ticket-card-inner">
              <div class="ticket-info">
                <h3>🎉 ${escapeHTML(eventName)}</h3>
                <div class="ticket-meta">
                  <span>👤 ${escapeHTML(holderName)}</span>
                  <span>🎫 ${tickets} Ticket${tickets > 1 ? 's' : ''}</span>
                  <span>💰 ₹${amount}</span>
                  <span>📅 ${createdAt}</span>
                </div>
                <span class="ticket-status status-${status}">${statusDisplay}</span>
              </div>
              <div class="ticket-qr">
                <img src="${qrUrl}" alt="QR Ticket for ${escapeHTML(eventName)}" loading="lazy" />
                <p>Scan at venue</p>
              </div>
            </div>
            <div class="ticket-footer">
              <span>📧 ${escapeHTML(reg.email || '')}</span>
              <span class="ticket-id">#${reg.id.slice(0, 8).toUpperCase()}</span>
            </div>
          </div>
        `;
      }).join('');

    } catch (err) {
      console.error('Error loading registrations:', err);
      document.getElementById('eventsLoading').style.display = 'none';
      document.getElementById('noEvents').style.display = 'block';
      document.getElementById('noEvents').innerHTML = `
        <div class="no-events-icon">⚠️</div>
        <h3>Could Not Load Events</h3>
        <p>There was an error loading your registrations. Please try again later.</p>
        <a href="events.html" class="btn btn-primary" style="text-decoration:none;">Browse Events →</a>
      `;
    }
  });

  function escapeHTML(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
})();
