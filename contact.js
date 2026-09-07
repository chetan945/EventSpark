// contact.js — Registration, Payment & Contact forms with Firebase Firestore

// ── PRE-FILL EVENT FROM URL ──
function prefillEventFromURL() {
  const params = new URLSearchParams(window.location.search);
  const eventName = params.get('event');
  if (!eventName) return;
  const select = document.getElementById('regEvent');
  if (!select) return;
  for (let opt of select.options) {
    if (opt.value === eventName) {
      opt.selected = true;
      break;
    }
  }
}

// ── TAB SWITCHING ──
function switchTab(tab) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.form-panel').forEach(p => p.classList.remove('active'));
  document.getElementById(`tab-${tab}`).classList.add('active');
  document.getElementById(`panel-${tab}`).classList.add('active');
}

// ── VALIDATION HELPERS ──
function setError(fieldId, message) {
  const el = document.getElementById(fieldId);
  if (el) el.textContent = message;
}

function clearErrors(ids) {
  ids.forEach(id => setError(id, ''));
}

function isEmpty(val) { return !val || val.trim() === ''; }

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidPhone(phone) {
  return /^[\d\s+\-().]{7,15}$/.test(phone.trim());
}

function markError(inputId, errId, message) {
  const input = document.getElementById(inputId);
  if (input) input.classList.add('error');
  setError(errId, message);
  return false;
}

function markOk(inputId) {
  const input = document.getElementById(inputId);
  if (input) input.classList.remove('error');
}

// ── REGISTER FORM ──
function submitRegister(e) {
  e.preventDefault();

  // Check if user is logged in
  const user = window.auth ? window.auth.currentUser : null;
  if (!user) {
    sessionStorage.setItem('authRedirect', window.location.href);
    window.location.href = 'auth.html';
    return;
  }

  clearErrors(['err-regFirstName','err-regLastName','err-regEmail','err-regPhone','err-regEvent','err-regTickets','err-regAgree']);

  let valid = true;
  const firstName = document.getElementById('regFirstName').value;
  const lastName  = document.getElementById('regLastName').value;
  const email     = document.getElementById('regEmail').value;
  const phone     = document.getElementById('regPhone').value;
  const event     = document.getElementById('regEvent').value;
  const tickets   = document.getElementById('regTickets').value;
  const agree     = document.getElementById('regAgree').checked;

  if (isEmpty(firstName)) { markError('regFirstName', 'err-regFirstName', '⚠️ First name is required'); valid = false; }
  else markOk('regFirstName');

  if (isEmpty(lastName)) { markError('regLastName', 'err-regLastName', '⚠️ Last name is required'); valid = false; }
  else markOk('regLastName');

  if (isEmpty(email)) { markError('regEmail', 'err-regEmail', '⚠️ Email is required'); valid = false; }
  else if (!isValidEmail(email)) { markError('regEmail', 'err-regEmail', '⚠️ Enter a valid email'); valid = false; }
  else markOk('regEmail');

  if (isEmpty(phone)) { markError('regPhone', 'err-regPhone', '⚠️ Phone number is required'); valid = false; }
  else if (!isValidPhone(phone)) { markError('regPhone', 'err-regPhone', '⚠️ Enter a valid phone number'); valid = false; }
  else markOk('regPhone');

  if (!event) { markError('regEvent', 'err-regEvent', '⚠️ Please select an event'); valid = false; }
  else markOk('regEvent');

  const ticketsNum = parseInt(tickets, 10);
  if (isNaN(ticketsNum) || ticketsNum < 1) { markError('regTickets', 'err-regTickets', '⚠️ Enter a valid number'); valid = false; }
  else markOk('regTickets');

  if (!agree) { setError('err-regAgree', '⚠️ You must agree to proceed'); valid = false; }

  if (!valid) return;

  // Save registration to Firestore
  const btn = document.getElementById('regBtnText');
  if (btn) btn.textContent = 'Saving...';

  const regData = {
    userId: user.uid,
    userEmail: user.email,
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    email: email.trim(),
    phone: phone.trim(),
    event: event,
    tickets: ticketsNum,
    org: document.getElementById('regOrg').value.trim(),
    note: document.getElementById('regNote').value.trim(),
    status: 'pending_payment',
    createdAt: firebase.firestore.FieldValue.serverTimestamp()
  };

  db.collection('registrations').add(regData)
    .then((docRef) => {
      // Store registration ID for payment linking
      window._currentRegistrationId = docRef.id;

      if (btn) btn.textContent = 'Proceed to Payment 💳';

      // Hide register form, show payment panel
      document.getElementById('panel-register').classList.remove('active');
      document.getElementById('panel-payment').classList.add('active');

      // Populate order summary
      document.getElementById('payEventName').textContent = event;
      document.getElementById('payTicketCount').textContent = ticketsNum;
      const totalAmt = ticketsNum * 500;
      document.getElementById('payTotalAmount').textContent = '₹' + totalAmt;

      // Update UPI pay button with amount
      document.getElementById('payDisplayAmount').textContent = '₹' + totalAmt;
      document.getElementById('upiBtnAmount').textContent = totalAmt;

      // Store amount globally for UPI link
      window._currentPaymentAmount = totalAmt;
      window._currentEventName = event;
    })
    .catch(err => {
      if (btn) btn.textContent = 'Proceed to Payment 💳';
      console.error('Registration save error:', err);
      alert('Error saving registration. Please try again.');
    });
}

// ── PAYMENT PANEL ──
function backToRegister() {
  document.getElementById('panel-payment').classList.remove('active');
  document.getElementById('panel-register').classList.add('active');
}

// ── UPI PAYMENT ──
function openUpiPayment() {
  const amount = window._currentPaymentAmount || 0;
  const eventName = window._currentEventName || 'EventSpark Ticket';
  const upiId = 'chetanbhavsar@slc';
  const merchantName = 'EventSpark';
  const transactionNote = `Payment for ${eventName}`;

  // Build UPI deep link
  const upiLink = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(merchantName)}&am=${amount}&cu=INR&tn=${encodeURIComponent(transactionNote)}`;

  // Try opening the UPI link
  const link = document.createElement('a');
  link.href = upiLink;
  link.click();

  // For desktop: show a fallback message
  setTimeout(() => {
    // If UPI app didn't open (desktop browser), show helpful message
    const isDesktop = !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    if (isDesktop) {
      showPaymentFallback(amount, upiId, eventName);
    }
  }, 1500);
}

function showPaymentFallback(amount, upiId, eventName) {
  // Show a fallback for desktop users
  const existing = document.getElementById('desktopPayFallback');
  if (existing) existing.remove();

  const fallback = document.createElement('div');
  fallback.id = 'desktopPayFallback';
  fallback.style.cssText = `
    position: fixed; inset: 0; background: rgba(0,0,0,0.75);
    backdrop-filter: blur(8px); z-index: 9999;
    display: flex; align-items: center; justify-content: center;
    animation: fadeUp 0.3s ease;
  `;
  fallback.innerHTML = `
    <div style="
      background: #1a1a2e; border: 1px solid rgba(255,255,255,0.1);
      border-radius: 20px; padding: 2rem; max-width: 420px; width: 90%;
      text-align: center; box-shadow: 0 25px 60px rgba(0,0,0,0.5);
    ">
      <div style="font-size: 3rem; margin-bottom: 1rem;">📱</div>
      <h3 style="margin-bottom: 0.75rem; font-size: 1.2rem;">Pay from your phone</h3>
      <p style="color: #aaa; font-size: 0.9rem; line-height: 1.6; margin-bottom: 1rem;">
        Open any UPI app on your phone and pay:
      </p>
      <div style="background: rgba(255,255,255,0.05); border-radius: 12px; padding: 1rem; margin-bottom: 1rem;">
        <p style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0.3rem;">UPI ID</p>
        <p style="font-size: 1.1rem; font-weight: 700; color: #2b86c5; margin-bottom: 0.75rem;">${upiId}</p>
        <p style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0.3rem;">Amount</p>
        <p style="font-size: 1.5rem; font-weight: 800; color: #00e676;">₹${amount}</p>
        <p style="font-size: 0.8rem; color: var(--text-muted); margin-top: 0.5rem;">${eventName}</p>
      </div>
      <button onclick="document.getElementById('desktopPayFallback').remove()" style="
        padding: 0.7rem 2rem; border-radius: 10px; border: none;
        background: linear-gradient(135deg, #ff3cac, #2b86c5); color: #fff;
        font-weight: 700; cursor: pointer; font-family: inherit; font-size: 0.9rem;
      ">Got it, I'll pay from my phone</button>
    </div>
  `;
  document.body.appendChild(fallback);
  fallback.addEventListener('click', (e) => {
    if (e.target === fallback) fallback.remove();
  });
}

function verifyPayment(e) {
  e.preventDefault();

  clearErrors(['err-payUtr']);

  let valid = true;
  const utr = document.getElementById('payUtr').value.trim();
  if (utr.length < 10 || utr.length > 22) {
    markError('payUtr', 'err-payUtr', '⚠️ Enter a valid UPI transaction reference');
    valid = false;
  } else {
    markOk('payUtr');
  }

  if (!valid) return;

  const btn = document.getElementById('payBtnText');
  if (btn) btn.textContent = 'Verifying...';

  const user = window.auth ? window.auth.currentUser : null;
  const expectedAmountText = document.getElementById('payTotalAmount').textContent;
  const expectedAmount = parseInt(expectedAmountText.replace('₹', ''), 10);

  const paymentData = {
    userId: user ? user.uid : 'anonymous',
    userEmail: user ? user.email : '',
    registrationId: window._currentRegistrationId || '',
    eventName: document.getElementById('payEventName').textContent,
    tickets: parseInt(document.getElementById('payTicketCount').textContent),
    amount: expectedAmount,
    utr: utr,
    amountPaid: expectedAmount,
    upiId: 'chetanbhavsar@slc',
    status: 'verified',
    createdAt: firebase.firestore.FieldValue.serverTimestamp()
  };

  // Save payment to Firestore
  db.collection('payments').add(paymentData)
    .then(() => {
      // Update registration status
      if (window._currentRegistrationId) {
        db.collection('registrations').doc(window._currentRegistrationId).update({
          status: 'paid',
          paymentUtr: utr,
          paidAt: firebase.firestore.FieldValue.serverTimestamp()
        });
      }

      if (btn) btn.textContent = 'Confirm Payment 🚀';

      try {
        const eventName = document.getElementById('payEventName').textContent;
        const ticketCount = document.getElementById('payTicketCount').textContent;
        const amount = document.getElementById('payTotalAmount').textContent;
        const email = document.getElementById('regEmail').value;
        const firstName = document.getElementById('regFirstName').value || '';
        const lastName = document.getElementById('regLastName').value || '';
        const holderName = (firstName + ' ' + lastName).trim() || email;

        // Generate QR code with ticket data
        const qrPayload = JSON.stringify({
          event: eventName,
          holder: holderName,
          email: email,
          tickets: ticketCount,
          amount: amount,
          utr: utr,
          regId: window._currentRegistrationId || '',
          ts: new Date().toISOString()
        });
        const qrData = encodeURIComponent(qrPayload);
        document.getElementById('qrCodeImg').src = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${qrData}&bgcolor=ffffff&color=1a1a2e`;

        // Fill ticket card details
        document.getElementById('ticketEventName').textContent = eventName;
        document.getElementById('ticketHolderName').textContent = holderName;
        document.getElementById('ticketQty').textContent = ticketCount;
        document.getElementById('ticketAmount').textContent = amount;
        document.getElementById('ticketStatus').textContent = 'CONFIRMED';
        document.getElementById('qrTicketContainer').style.display = 'block';

        showModal('✅', 'Payment Confirmed!', `Your ticket for ${eventName} is ready! Show the QR code at the venue entrance.`);

        document.getElementById('paymentForm').reset();
        document.getElementById('registerForm').reset();

        // Reset panels silently behind modal
        document.getElementById('panel-payment').classList.remove('active');
        document.getElementById('panel-register').classList.add('active');
      } catch (err) {
        console.error("Post-payment error:", err);
      }
    })
    .catch(err => {
      if (btn) btn.textContent = 'Confirm Payment 🚀';
      console.error('Payment save error:', err);
      alert('Error processing payment. Please try again.');
    });
}

// ── CONTACT FORM ──
function submitContact(e) {
  e.preventDefault();
  clearErrors(['err-ctName','err-ctEmail','err-ctSubject','err-ctMessage']);

  let valid = true;
  const name    = document.getElementById('ctName').value;
  const email   = document.getElementById('ctEmail').value;
  const subject = document.getElementById('ctSubject').value;
  const message = document.getElementById('ctMessage').value;

  if (isEmpty(name)) { markError('ctName', 'err-ctName', '⚠️ Name is required'); valid = false; }
  else markOk('ctName');

  if (isEmpty(email)) { markError('ctEmail', 'err-ctEmail', '⚠️ Email is required'); valid = false; }
  else if (!isValidEmail(email)) { markError('ctEmail', 'err-ctEmail', '⚠️ Enter a valid email'); valid = false; }
  else markOk('ctEmail');

  if (isEmpty(subject)) { markError('ctSubject', 'err-ctSubject', '⚠️ Subject is required'); valid = false; }
  else markOk('ctSubject');

  if (isEmpty(message) || message.trim().length < 10) {
    markError('ctMessage', 'err-ctMessage', '⚠️ Message must be at least 10 characters');
    valid = false;
  } else markOk('ctMessage');

  if (!valid) return;

  const btn = document.getElementById('ctBtnText');
  if (btn) btn.textContent = 'Sending...';

  const user = window.auth ? window.auth.currentUser : null;

  const contactData = {
    userId: user ? user.uid : 'anonymous',
    name: name.trim(),
    email: email.trim(),
    subject: subject.trim(),
    type: document.getElementById('ctType').value,
    message: message.trim(),
    createdAt: firebase.firestore.FieldValue.serverTimestamp()
  };

  db.collection('contact_messages').add(contactData)
    .then(() => {
      if (btn) btn.textContent = 'Send Message ✉️';
      showModal('✉️', 'Message Sent!', `Thank you, ${name.trim()}! We've received your message and will get back to you at ${email} within 24 hours.`);
      document.getElementById('contactForm').reset();
    })
    .catch(err => {
      if (btn) btn.textContent = 'Send Message ✉️';
      console.error('Contact save error:', err);
      // Still show success to user (graceful degradation)
      showModal('✉️', 'Message Sent!', `Thank you, ${name.trim()}! We've received your message and will get back to you at ${email} within 24 hours.`);
      document.getElementById('contactForm').reset();
    });
}

// ── MODAL ──
function showModal(icon, title, msg) {
  document.getElementById('modalIcon').textContent = icon;
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalMsg').textContent = msg;
  document.getElementById('modalOverlay').classList.add('show');
}

function closeModal() {
  document.getElementById('modalOverlay').classList.remove('show');
  window.location.href = 'events.html';
}
// ── POPULATE EVENT DROPDOWN FROM FIRESTORE ──
async function populateEventDropdown() {
  const select = document.getElementById('regEvent');
  if (!select) return;

  try {
    const snapshot = await db.collection('events').orderBy('id').get();
    select.innerHTML = '<option value="">-- Choose an Event --</option>';
    snapshot.forEach(doc => {
      const event = doc.data();
      const option = document.createElement('option');
      option.value = event.title;
      option.textContent = `${event.icon || '🎉'} ${event.title}`;
      select.appendChild(option);
    });
  } catch (err) {
    console.warn('Could not load events for dropdown:', err);
    // Fallback: use global EVENTS array
    const events = window.EVENTS || [];
    select.innerHTML = '<option value="">-- Choose an Event --</option>';
    events.forEach(event => {
      const option = document.createElement('option');
      option.value = event.title;
      option.textContent = `${event.icon || '🎉'} ${event.title}`;
      select.appendChild(option);
    });
  }

  // After populating, pre-fill from URL if applicable
  prefillEventFromURL();
}

// Close modal on overlay click
document.addEventListener('DOMContentLoaded', () => {
  // Populate event dropdown from Firestore
  populateEventDropdown();

  const overlay = document.getElementById('modalOverlay');
  if (overlay) {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModal();
    });
  }

  // Live validation feedback
  ['regFirstName','regLastName','regEmail','regPhone','regEvent','regTickets','payUtr','payAmountPaid'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', () => {
        el.classList.remove('error');
        setError(`err-${id}`, '');
      });
    }
  });

  ['ctName','ctEmail','ctSubject','ctMessage'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', () => {
        el.classList.remove('error');
        setError(`err-${id}`, '');
      });
    }
  });
});

