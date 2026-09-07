// host.js - Handles the Host an Event form with Firebase Firestore

function submitHost(e) {
  e.preventDefault();

  // Check if user is logged in
  const user = window.auth ? window.auth.currentUser : null;
  if (!user) {
    sessionStorage.setItem('authRedirect', window.location.href);
    window.location.href = 'auth.html';
    return;
  }

  // Reset errors
  document.querySelectorAll('.field-error').forEach(el => el.textContent = '');
  document.querySelectorAll('.error').forEach(el => el.classList.remove('error'));

  const name = document.getElementById('hostName');
  const email = document.getElementById('hostEmail');
  const phone = document.getElementById('hostPhone');
  const eventName = document.getElementById('hostEventName');
  const city = document.getElementById('hostCity');
  const price = document.getElementById('hostPrice');
  const desc = document.getElementById('hostDesc');

  let isValid = true;

  if (!name.value.trim()) { setErr(name, 'err-hostName', 'Name is required'); isValid = false; }
  if (!email.value.trim() || !email.value.includes('@')) { setErr(email, 'err-hostEmail', 'Valid email is required'); isValid = false; }
  if (!phone.value.trim()) { setErr(phone, 'err-hostPhone', 'Phone number is required'); isValid = false; }
  if (!eventName.value.trim()) { setErr(eventName, 'err-hostEventName', 'Event name is required'); isValid = false; }
  if (!city.value.trim()) { setErr(city, 'err-hostCity', 'City is required'); isValid = false; }
  if (!price.value.trim()) { setErr(price, 'err-hostPrice', 'Price is required (enter "Free" if no fee)'); isValid = false; }
  if (!desc.value.trim()) { setErr(desc, 'err-hostDesc', 'Description is required'); isValid = false; }

  if (isValid) {
    const btnText = document.getElementById('hostBtnText');
    const ogText = btnText.textContent;
    btnText.textContent = 'Submitting...';

    const hostData = {
      userId: user.uid,
      userEmail: user.email,
      name: name.value.trim(),
      org: document.getElementById('hostOrg').value.trim(),
      email: email.value.trim(),
      phone: phone.value.trim(),
      eventName: eventName.value.trim(),
      category: document.getElementById('hostCategory').value,
      city: city.value.trim(),
      price: price.value.trim(),
      description: desc.value.trim(),
      status: 'pending',
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    };

    db.collection('host_requests').add(hostData)
      .then(() => {
        document.getElementById('hostForm').reset();
        document.getElementById('modalOverlay').classList.add('show');
        btnText.textContent = ogText;
      })
      .catch(err => {
        console.error('Host request save error:', err);
        btnText.textContent = ogText;
        document.getElementById('hostForm').reset();
        document.getElementById('modalOverlay').classList.add('show');
      });
  }
}

function setErr(el, errId, msg) {
  el.classList.add('error');
  document.getElementById(errId).textContent = msg;
}

function closeModal() {
  document.getElementById('modalOverlay').classList.remove('show');
  window.location.href = 'index.html';
}
