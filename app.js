const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
let csrfToken = '';
let currentUser = null;
let doctors = [];
let selectedDoctor = null;
let toastTimer;
let reportConversation = [];
let reportContext = null;
let nearbyMap = null;
let nearbyMarkers = null;
let nearbyDoctorMarkers = [];

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

async function request(url, options = {}, retryCsrf = true) {
  const headers = new Headers(options.headers || {});
  if (options.body && !(options.body instanceof Blob)) headers.set('Content-Type', 'application/json');
  if (['POST', 'PATCH', 'DELETE'].includes((options.method || 'GET').toUpperCase())) headers.set('X-CSRF-Token', csrfToken);
  const response = await fetch(url, { ...options, headers, credentials: 'same-origin' });
  const payload = response.status === 204 ? {} : await response.json().catch(() => ({}));
  if (!response.ok) {
    if (retryCsrf && response.status === 403 && payload.error === 'Security token expired. Refresh the page and try again.') {
      await refreshCsrf();
      return request(url, options, false);
    }
    throw new Error(payload.error || `Request failed (${response.status}).`);
  }
  return payload;
}

async function refreshCsrf() {
  const payload = await request('/api/csrf');
  csrfToken = payload.csrf_token;
}

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3500);
}

function setAuthMessage(message = '', isError = true) {
  const element = $('#auth-message');
  element.textContent = message;
  element.classList.toggle('error', isError && Boolean(message));
  element.classList.toggle('success', !isError && Boolean(message));
}

function setAuthMode(mode) {
  const signup = mode === 'signup';
  $('#signin-tab').classList.toggle('active', !signup);
  $('#signup-tab').classList.toggle('active', signup);
  $('#signin-form').classList.toggle('hidden', signup);
  $('#signup-form').classList.toggle('hidden', !signup);
  setAuthMessage('');
}

function showApp(user) {
  currentUser = user;
  $('#auth-screen').classList.add('hidden');
  $('#app-shell').classList.remove('hidden');
  $('#user-name').textContent = user.name;
  $('#user-role').textContent = user.role === 'doctor_pending' ? 'Clinician · pending approval' : user.role === 'doctor' ? 'Clinician' : user.role === 'admin' ? 'Administrator' : 'Patient';
  $('#user-avatar').textContent = user.name.trim().charAt(0).toUpperCase();
  $('#welcome-title').innerHTML = `Welcome, <span>${escapeHtml(user.name.split(' ')[0])}.</span>`;
  $$('.patient-only').forEach((item) => item.classList.toggle('hidden', user.role !== 'patient'));
  $$('.doctor-only').forEach((item) => item.classList.toggle('hidden', user.role !== 'doctor'));
  $$('.admin-only').forEach((item) => item.classList.toggle('hidden', user.role !== 'admin'));
  const banner = $('#account-banner');
  if (user.role === 'doctor_pending') {
    banner.textContent = 'Your clinician account is awaiting administrator approval. You can sign in, but the directory and clinician tools unlock after approval.';
    banner.classList.remove('hidden');
  } else {
    banner.classList.add('hidden');
  }
  if (user.role === 'doctor' && user.profile) populateDoctorProfile(user.profile);
  showView(user.role === 'doctor' ? 'doctor' : user.role === 'admin' ? 'admin' : 'overview');
  refreshWorkspace().catch((error) => showToast(error.message));
}

function doctorName(name) {
  return /^dr\.?\s/i.test(name) ? name : `Dr. ${name}`;
}

function doctorMarkup(doctor, compact = false) {
  const name = escapeHtml(doctorName(doctor.name));
  const initials = escapeHtml(doctor.name.split(/\s+/).map((part) => part[0] || '').join('').slice(0, 2).toUpperCase());
  return `<article class="${compact ? 'provider-row' : 'provider-card'}"><div class="provider-avatar">${initials}</div><div class="provider-info"><strong>${name}</strong><span>${escapeHtml(doctor.specialty)} · ${escapeHtml(doctor.clinic)}</span><span>${escapeHtml(doctor.city)}</span>${doctor.bio ? `<p>${escapeHtml(doctor.bio)}</p>` : ''}</div><div class="provider-meta">${currentUser?.role === 'patient' ? `<button data-book="${escapeHtml(doctor.id)}">Request a visit</button>` : ''}</div></article>`;
}

function renderDoctors() {
  const query = ($('#provider-search').value || '').trim().toLowerCase();
  const matches = doctors.filter((doctor) => {
    const text = `${doctor.name} ${doctor.specialty} ${doctor.clinic} ${doctor.city}`.toLowerCase();
    return text.includes(query);
  });
  $('#all-providers').innerHTML = matches.length ? matches.map((doctor) => doctorMarkup(doctor)).join('')
    : '<div class="no-results">No approved CarePath profiles match your directory search.</div>';
  $('#overview-providers').innerHTML = doctors.slice(0, 3).map((doctor) => doctorMarkup(doctor, true)).join('') || '<p class="muted">No approved clinician profiles yet. Clinician accounts need approval before they appear here.</p>';
  $('#provider-total').textContent = String(doctors.length);
}

function dateLabel(value) {
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return value;
  return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function appointmentMarkup(appointment, doctorView = false) {
  const person = doctorView ? appointment.patient_name : doctorName(appointment.doctor_name);
  const statusClass = `status-${appointment.status}`;
  const action = doctorView && appointment.status === 'requested'
    ? `<div class="appointment-actions"><button class="confirm-appointment" data-status-set="confirmed" data-appointment="${escapeHtml(appointment.id)}">Confirm</button><button class="cancel-appointment" data-status-set="cancelled" data-appointment="${escapeHtml(appointment.id)}">Decline</button></div>`
    : (!doctorView && appointment.status !== 'cancelled' ? `<button class="cancel-appointment" data-cancel="${escapeHtml(appointment.id)}">Cancel request</button>` : '');
  return `<article class="appointment-card"><div class="date-tile">▦</div><div class="provider-info"><strong>${escapeHtml(person)}</strong><span>${escapeHtml(appointment.specialty)} · ${escapeHtml(appointment.clinic)}</span><span>${escapeHtml(dateLabel(appointment.starts_at))}</span></div><span class="status-chip ${statusClass}">${escapeHtml(appointment.status)}</span>${action}</article>`;
}

async function loadAppointments() {
  const { appointments } = await request('/api/appointments');
  const active = appointments.filter((item) => item.status !== 'cancelled');
  $('#appointment-count').textContent = String(active.length);
  $('#doctor-appointment-count').textContent = String(active.length);
  $('#upcoming-total').textContent = String(active.length);
  $('#appointments-list').innerHTML = appointments.map((item) => appointmentMarkup(item, currentUser.role === 'doctor')).join('');
  $('#empty-appointments').classList.toggle('hidden', appointments.length > 0);
  $('#doctor-appointments').innerHTML = currentUser.role === 'doctor'
    ? (appointments.length ? appointments.map((item) => appointmentMarkup(item, true)).join('') : '<p class="muted">No visit requests yet.</p>')
    : '';
  $('#overview-appointments').innerHTML = active.length
    ? active.slice(0, 3).map((item) => `<article class="compact-row"><strong>${escapeHtml(currentUser.role === 'doctor' ? item.patient_name : doctorName(item.doctor_name))}</strong><span>${escapeHtml(dateLabel(item.starts_at))}</span><em class="status-chip status-${escapeHtml(item.status)}">${escapeHtml(item.status)}</em></article>`).join('')
    : '<p class="muted">No active appointment requests.</p>';
}

async function refreshWorkspace() {
  if (currentUser.role === 'doctor_pending') return;
  if (currentUser.role === 'admin') {
    await refreshAdmin();
    return;
  } else if (currentUser.role === 'doctor') {
    const { user } = await request('/api/doctor/profile');
    if (user.profile) populateDoctorProfile(user.profile);
  } else {
    const response = await request('/api/doctors');
    doctors = response.doctors;
    renderDoctors();
  }
  await loadAppointments();
}

async function refreshAdmin() {
  const { counts, pending_doctors = [], doctors: activeDoctors = [], appointments = [] } = await request('/api/admin/overview');
  $('#admin-patient-count').textContent = String(counts.patients);
  $('#admin-doctor-count').textContent = String(counts.doctors);
  $('#admin-pending-count').textContent = String(counts.pending);
  $('#admin-appointment-count').textContent = String(counts.appointments);
  $('#admin-pending-list').innerHTML = pending_doctors.length
    ? pending_doctors.map((doctor) => `<article class="admin-review-row"><div class="provider-info"><strong>${escapeHtml(doctor.name)}</strong><span>${escapeHtml(doctor.email)} · ${escapeHtml(doctor.specialty)}</span><span>${escapeHtml(doctor.clinic)} · ${escapeHtml(doctor.city)}</span></div><button class="confirm-appointment" data-approve="${escapeHtml(doctor.id)}">Approve clinician</button></article>`).join('')
    : '<p class="muted">No clinician applications are waiting for approval.</p>';
  $('#admin-doctor-list').innerHTML = activeDoctors.map((doctor) => `<article class="provider-card"><div class="provider-avatar">${escapeHtml(doctor.name.split(/\s+/).map((part) => part[0] || '').join('').slice(0, 2).toUpperCase())}</div><div class="provider-info"><strong>${escapeHtml(doctor.name)}</strong><span>${escapeHtml(doctor.specialty)} · ${escapeHtml(doctor.clinic)}</span><span>${escapeHtml(doctor.email)}</span></div></article>`).join('') || '<p class="muted">No clinician accounts in the directory.</p>';
  $('#admin-appointments').innerHTML = appointments.length
    ? appointments.map((item) => `<article class="appointment-card"><div class="date-tile">▦</div><div class="provider-info"><strong>${escapeHtml(item.patient_name)} · ${escapeHtml(item.patient_email)}</strong><span>With ${escapeHtml(item.doctor_name)} (${escapeHtml(item.doctor_email)})</span><span>${escapeHtml(item.specialty)} · ${escapeHtml(item.clinic)}</span><span>${escapeHtml(dateLabel(item.starts_at))}</span></div><span class="status-chip status-${escapeHtml(item.status)}">${escapeHtml(item.status)}</span>${item.status === 'requested' ? `<div class="appointment-actions"><button class="confirm-appointment" data-status-set="confirmed" data-appointment="${escapeHtml(item.id)}">Confirm</button><button class="cancel-appointment" data-status-set="cancelled" data-appointment="${escapeHtml(item.id)}">Decline</button></div>` : ''}</article>`).join('')
    : '<p class="muted">No appointment requests yet.</p>';
}

function populateDoctorProfile(profile) {
  const form = $('#doctor-profile-form');
  for (const key of ['specialty', 'clinic', 'city', 'bio']) form.elements[key].value = profile[key] || '';
}

function showView(name) {
  if (name === 'doctor' && currentUser?.role !== 'doctor') return;
  if (name === 'admin' && currentUser?.role !== 'admin') return;
  if (['products', 'reports', 'providers'].includes(name) && currentUser?.role !== 'patient') return;
  $$('.view').forEach((view) => view.classList.toggle('active', view.id === `${name}-view`));
  $$('.nav-item').forEach((item) => item.classList.toggle('active', item.dataset.view === name));
  const labels = { overview: 'Overview', providers: 'Find care', appointments: 'Appointments', products: 'Product guide', reports: 'Report explainer', doctor: 'Clinician dashboard', admin: 'Admin dashboard' };
  $('#current-section').textContent = labels[name] || 'Overview';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openBooking(doctorId) {
  selectedDoctor = doctors.find((doctor) => doctor.id === doctorId);
  if (!selectedDoctor) return;
  $('#booking-title').textContent = `Request a visit with ${doctorName(selectedDoctor.name)}`;
  $('#booking-provider').textContent = `${selectedDoctor.specialty} · ${selectedDoctor.clinic}, ${selectedDoctor.city}`;
  const local = new Date(Date.now() + 24 * 60 * 60 * 1000);
  local.setMinutes(0, 0, 0);
  const pad = (value) => String(value).padStart(2, '0');
  $('#visit-time').min = `${local.getFullYear()}-${pad(local.getMonth() + 1)}-${pad(local.getDate())}T${pad(local.getHours())}:${pad(local.getMinutes())}`;
  $('#visit-time').value = $('#visit-time').min;
  $('#booking-dialog').showModal();
}

async function explainReport() {
  const text = $('#report-text').value.trim();
  if (!$('#report-consent').checked) throw new Error('Please review the consent before sending report text to Gemini.');
  const result = $('#report-result');
  result.classList.remove('hidden');
  result.textContent = 'Preparing explanation…';
  const response = await request('/api/reports/explain', { method: 'POST', body: JSON.stringify({ text, consent: true }) });
  reportContext = { text, explanation: response.explanation };
  reportConversation = [];
  result.innerHTML = `<h2>Plain-language explanation</h2><div class="prose">${escapeHtml(response.explanation).replace(/\n/g, '<br>')}</div><section class="report-guidance"><h3>Questions for your clinician</h3><ul>${response.questions.map((item) => `<li><button type="button" class="question-chip" data-report-question="${escapeHtml(item)}">${escapeHtml(item)}</button></li>`).join('')}</ul><h3>Precautions and next steps</h3><ul>${response.precautions.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul></section><p class="muted">AI can miss context or make mistakes. These are general pointers, not personal medical instructions; confirm decisions with your clinician.</p><section class="report-chat"><h3>Ask about this report</h3><p class="muted">Follow-up questions use this report and explanation as context. The chat is held in this page only and is sent to Gemini when you ask.</p><div id="report-chat-messages" class="chat-messages" aria-live="polite"></div><form id="report-chat-form" class="stack-form"><label for="report-chat-input">Your question</label><textarea id="report-chat-input" maxlength="1200" required placeholder="What does this term mean in my report?"></textarea><button class="button button-dark" type="submit">Ask follow-up</button></form></section>`;
}

function prescriptionMarkup(response) {
  const medicines = response.medicines.map((medicine) => {
    const query = encodeURIComponent(`${medicine.name} ${medicine.strength}`.trim());
    const url = `https://www.1mg.com/search/all?name=${query}`;
    return `<article class="recommendation"><strong>${escapeHtml(medicine.name)}${medicine.strength && medicine.strength !== 'unclear in prescription' ? ` · ${escapeHtml(medicine.strength)}` : ''}</strong><p>${escapeHtml(medicine.instructions)}</p><a class="button button-light pharmacy-link" href="${url}" target="_blank" rel="noopener noreferrer">Search this medicine on Tata 1mg ↗</a></article>`;
  }).join('');
  return `<section class="panel result-panel"><h2>Prescription summary</h2><p>${escapeHtml(response.summary)}</p>${medicines || '<p>No medicine names could be read with confidence. Check the original with your pharmacist.</p>'}<p class="muted">${escapeHtml(response.note)}</p><p class="muted">The pharmacy link is a search shortcut only. It does not confirm the exact product, stock, suitability, prescription acceptance, or price. Check the original prescription and consult your pharmacist before ordering. Do not substitute medicines based on this summary.</p></section>`;
}

function renderReportChat() {
  const target = $('#report-chat-messages');
  if (!target) return;
  target.innerHTML = reportConversation.map((message) => `<p class="chat-message chat-${message.role}"><strong>${message.role === 'user' ? 'You' : 'CarePath AI'}</strong><br>${escapeHtml(message.content).replace(/\n/g, '<br>')}</p>`).join('');
  target.scrollTop = target.scrollHeight;
}

async function extractUploadedDocument(file, useGemini = false) {
  if (!file) throw new Error('Choose a document first.');
  if (file.size > 12 * 1024 * 1024) throw new Error('This file is larger than 12 MB.');
  const headers = { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) };
  if (useGemini) headers['X-AI-Consent'] = 'true';
  return request(useGemini ? '/api/reports/extract-ai' : '/api/reports/extract', {
    method: 'POST',
    headers,
    body: file,
  });
}

$('#signin-tab').addEventListener('click', () => setAuthMode('signin'));
$('#signup-tab').addEventListener('click', () => setAuthMode('signup'));
$('#signup-role').addEventListener('change', (event) => $('#doctor-signup-fields').classList.toggle('hidden', event.target.value !== 'doctor'));

$('#signin-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  setAuthMessage('Signing in…', false);
  const data = Object.fromEntries(new FormData(event.currentTarget));
  try {
    const result = await request('/api/auth/login', { method: 'POST', body: JSON.stringify(data) });
    showApp(result.user);
  } catch (error) { setAuthMessage(error.message); }
});

$('#signup-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  setAuthMessage('Creating account…', false);
  const data = Object.fromEntries(new FormData(event.currentTarget));
  try {
    const result = await request('/api/auth/signup', { method: 'POST', body: JSON.stringify(data) });
    showApp(result.user);
  } catch (error) { setAuthMessage(error.message); }
});

$('#logout-button').addEventListener('click', async () => {
  try { await request('/api/auth/logout', { method: 'POST', body: '{}' }); } catch { /* local UI still returns to sign in */ }
  currentUser = null;
  $('#app-shell').classList.add('hidden');
  $('#auth-screen').classList.remove('hidden');
  await refreshCsrf();
});

document.addEventListener('click', (event) => {
  const nav = event.target.closest('[data-view]');
  if (nav) showView(nav.dataset.view);
  const go = event.target.closest('[data-go]');
  if (go) showView(go.dataset.go);
  const book = event.target.closest('[data-book]');
  if (book) openBooking(book.dataset.book);
  const cancel = event.target.closest('[data-cancel]');
  if (cancel) request(`/api/appointments/${encodeURIComponent(cancel.dataset.cancel)}`, { method: 'DELETE' }).then(() => refreshWorkspace()).then(() => showToast('Appointment request cancelled.')).catch((error) => showToast(error.message));
  const updateStatus = event.target.closest('[data-status-set]');
  if (updateStatus) {
    const appointmentCard = updateStatus.closest('.appointment-card');
    const actionButtons = appointmentCard ? [...appointmentCard.querySelectorAll('[data-status-set]')] : [updateStatus];
    actionButtons.forEach((button) => { button.disabled = true; });
    request(`/api/appointments/${encodeURIComponent(updateStatus.dataset.appointment)}`, { method: 'PATCH', body: JSON.stringify({ status: updateStatus.dataset.statusSet }) })
      .then(async () => { await refreshWorkspace(); showToast(updateStatus.dataset.statusSet === 'cancelled' ? 'Visit request declined.' : 'Visit request confirmed.'); })
      .catch((error) => { actionButtons.forEach((button) => { button.disabled = false; }); showToast(error.message); });
  }
  const approveDoctor = event.target.closest('[data-approve]');
  if (approveDoctor) request(`/api/admin/doctors/${encodeURIComponent(approveDoctor.dataset.approve)}/approve`, { method: 'PATCH', body: JSON.stringify({}) }).then(() => refreshAdmin()).then(() => showToast('Clinician profile approved.')).catch((error) => showToast(error.message));
});

$('#refresh-admin').addEventListener('click', () => refreshAdmin().catch((error) => showToast(error.message)));

$('#provider-search').addEventListener('input', renderDoctors);
function googleMapsNavigationUrl(provider) {
  if (!Number.isFinite(provider.latitude) || !Number.isFinite(provider.longitude)) return '';
  const params = new URLSearchParams({
    api: '1',
    destination: `${provider.latitude},${provider.longitude}`,
    dir_action: 'navigate',
  });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

function initializeNearbyMap(latitude, longitude, radiusKm, providers) {
  const mapElement = $('#nearby-map');
  if (!window.L) {
    mapElement.classList.add('hidden');
    return false;
  }
  mapElement.classList.remove('hidden');
  if (!nearbyMap) {
    nearbyMap = L.map(mapElement).setView([latitude, longitude], 11);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>',
    }).addTo(nearbyMap);
    nearbyMarkers = L.layerGroup().addTo(nearbyMap);
  }
  nearbyMarkers.clearLayers();
  nearbyDoctorMarkers = [];
  const zoom = radiusKm <= 1000 ? 14 : radiusKm <= 2000 ? 13 : radiusKm <= 5000 ? 12 : 11;
  nearbyMap.setView([latitude, longitude], zoom);
  L.circleMarker([latitude, longitude], { radius: 8, color: '#fff', weight: 2, fillColor: '#286b56', fillOpacity: 1 })
    .bindPopup('Your location (not saved by CarePath)')
    .addTo(nearbyMarkers);
  providers.forEach((provider, index) => {
    if (!Number.isFinite(provider.latitude) || !Number.isFinite(provider.longitude)) {
      nearbyDoctorMarkers.push(null);
      return;
    }
    const distanceLabel = provider.distance_km == null ? 'Distance unavailable' : `${escapeHtml(provider.distance_km)} km away`;
    const directionsUrl = googleMapsNavigationUrl(provider);
    const safeDirectionsUrl = directionsUrl ? escapeHtml(directionsUrl) : '';
    const addressLink = provider.address && directionsUrl
      ? `<br><a href="${safeDirectionsUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(provider.address)} ↗</a>`
      : provider.address ? `<br>${escapeHtml(provider.address)}` : '';
    const directionsLink = directionsUrl ? `<br><a href="${safeDirectionsUrl}" target="_blank" rel="noopener noreferrer">Start route in Google Maps ↗</a>` : '';
    const popup = `<strong>${escapeHtml(provider.name)}</strong><br>${distanceLabel}${addressLink}${directionsLink}`;
    const icon = L.divIcon({
      className: 'carepath-map-pin-icon',
      html: `<span class="carepath-map-pin"><i>${index + 1}</i></span>`,
      iconSize: [32, 40],
      iconAnchor: [16, 36],
      popupAnchor: [0, -34],
    });
    const marker = L.marker([provider.latitude, provider.longitude], { icon, title: provider.name, alt: provider.name, keyboard: true })
      .bindPopup(popup)
      .addTo(nearbyMarkers);
    nearbyDoctorMarkers.push(marker);
  });
  const locatedProviders = providers.filter((provider) => Number.isFinite(provider.latitude) && Number.isFinite(provider.longitude));
  if (locatedProviders.length) {
    const points = [[latitude, longitude], ...locatedProviders.map((provider) => [provider.latitude, provider.longitude])];
    nearbyMap.fitBounds(points, { padding: [24, 24], maxZoom: 13 });
  }
  setTimeout(() => nearbyMap.invalidateSize(), 0);
  return true;
}

let nearbySearchState = null;

function renderNearbyDoctors() {
  const target = $('#nearby-results');
  const state = nearbySearchState;
  if (!state || !state.providers.length) {
    const keywords = state?.keywords || '';
    const radiusM = state?.radiusM || 0;
    const radiusLabel = radiusM >= 1000 ? `${radiusM / 1000} km` : `${radiusM} m`;
    target.innerHTML = `<p class="no-results">Mappls found no results for “${escapeHtml(keywords)}” within ${radiusLabel}. Try another search phrase or a larger radius.</p>`;
    return;
  }
  const { providers, keywords, totalHits, hasMore, radiusM } = state;
  const total = Number(totalHits) || providers.length;
  const heading = hasMore ? `Showing the nearest ${providers.length} of ${total} results` : `${providers.length} result${providers.length === 1 ? '' : 's'}`;
  const loadMore = hasMore ? '<button class="button button-light nearby-load-more" type="button" data-nearby-next>Load more results</button>' : '';
  target.innerHTML = `<p class="nearby-result-count">${heading} for “${escapeHtml(keywords)}”, nearest first. Numbered map pins match this list.</p>${providers.map((provider, index) => {
    const phone = provider.phone ? `<a href="tel:${escapeHtml(provider.phone.replace(/[^+\d]/g, ''))}">${escapeHtml(provider.phone)}</a>` : '';
    const directionsUrl = googleMapsNavigationUrl(provider);
    const safeDirectionsUrl = directionsUrl ? escapeHtml(directionsUrl) : '';
    const address = provider.address && directionsUrl
      ? `<a class="nearby-address-link" href="${safeDirectionsUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(provider.address)} ↗</a>`
      : provider.address ? `<span>${escapeHtml(provider.address)}</span>` : '';
    const directions = directionsUrl ? `<a class="nearby-directions-link" href="${safeDirectionsUrl}" target="_blank" rel="noopener noreferrer">Start route in Google Maps ↗</a>` : '';
    return `<article class="nearby-provider-card" data-nearby-index="${index}" tabindex="0"><span class="nearby-rank">${index + 1}</span><div class="nearby-provider-info"><strong>${escapeHtml(provider.name)}</strong><span>${provider.distance_km == null ? 'Distance unavailable' : `${escapeHtml(provider.distance_km)} km away`}</span>${address}${phone}${directions}</div></article>`;
  }).join('')}${loadMore}`;
}

$('#nearby-location-button').addEventListener('click', () => {
  const status = $('#nearby-location-status');
  const button = $('#nearby-location-button');
  const specialty = $('#nearby-specialty').value;
  const keywords = specialty === 'custom' ? $('#nearby-query').value.trim() : specialty;
  if (keywords.length < 2) {
    status.textContent = specialty === 'custom'
      ? 'Enter at least 2 characters for your custom doctor or specialty search.'
      : 'Choose a specialty from the dropdown, or select “Other / doctor name” to search by name.';
    (specialty === 'custom' ? $('#nearby-query') : $('#nearby-specialty')).focus();
    return;
  }
  if (!window.isSecureContext || !navigator.geolocation) {
    status.textContent = 'Location access is unavailable here. Open CarePath on localhost or over HTTPS, and check your browser settings.';
    return;
  }
  button.disabled = true;
  nearbySearchState = null;
  $('#nearby-results').innerHTML = '';
  $('#nearby-map').classList.add('hidden');
  status.textContent = 'Waiting for your browser’s location permission…';
  navigator.geolocation.getCurrentPosition(async (position) => {
    const latitude = position.coords.latitude;
    const longitude = position.coords.longitude;
    const radiusM = Number($('#nearby-radius').value);
    status.textContent = `Searching Mappls for “${keywords}”…`;
    try {
      const response = await request('/api/nearby-doctors', {
        method: 'POST',
        body: JSON.stringify({ latitude, longitude, radius_m: radiusM, keywords }),
      });
      nearbySearchState = {
        latitude, longitude, radiusM, keywords,
        providers: response.providers,
        totalHits: response.total_hits,
        hasMore: response.has_more,
        nextPage: response.next_page,
      };
      renderNearbyDoctors();
      const mapReady = initializeNearbyMap(latitude, longitude, radiusM, response.providers);
      status.textContent = mapReady
        ? `Showing ${response.count}${response.has_more ? ` of ${response.total_hits}` : ''} Mappls result${response.count === 1 ? '' : 's'} within ${radiusM >= 1000 ? `${radiusM / 1000} km` : `${radiusM} m`}, nearest first.`
        : `Showing ${response.count} listings. The map library did not load, but the sorted list is available.`;
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  }, (error) => {
    const messages = {
      1: 'Location permission was denied. You can allow it in your browser’s site settings and try again.',
      2: 'Your location could not be determined. Check device location settings and try again.',
      3: 'The location request timed out. Try again when your device has a clearer location signal.',
    };
    status.textContent = messages[error.code] || 'Could not access your location. Check your browser settings and try again.';
    button.disabled = false;
  }, { enableHighAccuracy: false, maximumAge: 300000, timeout: 15000 });
});

$('#nearby-specialty').addEventListener('change', (event) => {
  const customSearch = event.target.value === 'custom';
  $('#nearby-custom-search-label').classList.toggle('hidden', !customSearch);
  if (customSearch) $('#nearby-query').focus();
});

$('#nearby-results').addEventListener('click', async (event) => {
  const button = event.target.closest('[data-nearby-next]');
  if (!button) {
    if (event.target.closest('a')) return;
    const card = event.target.closest('[data-nearby-index]');
    if (card && nearbySearchState) {
      const index = Number(card.dataset.nearbyIndex);
      const marker = nearbyDoctorMarkers[index];
      if (marker && nearbyMap) {
        nearbyMap.setView(marker.getLatLng(), Math.max(nearbyMap.getZoom(), 15));
        marker.openPopup();
      }
    }
    return;
  }
  if (!nearbySearchState || !nearbySearchState.hasMore) return;
  const status = $('#nearby-location-status');
  const state = nearbySearchState;
  button.disabled = true;
  button.textContent = 'Loading…';
  status.textContent = 'Loading more nearby Mappls results…';
  try {
    const response = await request('/api/nearby-doctors', {
      method: 'POST',
      body: JSON.stringify({
        latitude: state.latitude,
        longitude: state.longitude,
        radius_m: state.radiusM,
        keywords: state.keywords,
        page_start: state.nextPage,
      }),
    });
    state.providers.push(...response.providers);
    state.providers.sort((a, b) => (a.distance_km ?? Infinity) - (b.distance_km ?? Infinity));
    state.totalHits = response.total_hits;
    state.hasMore = response.has_more;
    state.nextPage = response.next_page;
    renderNearbyDoctors();
    initializeNearbyMap(state.latitude, state.longitude, state.radiusM, state.providers);
    status.textContent = state.hasMore
      ? `Showing ${state.providers.length} of ${state.totalHits} Mappls results, nearest first. Load more to continue.`
      : `Loaded all ${state.providers.length} Mappls results within ${state.radiusM >= 1000 ? `${state.radiusM / 1000} km` : `${state.radiusM} m`}.`;
  } catch (error) {
    status.textContent = error.message;
    renderNearbyDoctors();
  }
});
$('#close-booking').addEventListener('click', () => $('#booking-dialog').close());
$('#booking-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!selectedDoctor) return;
  try {
    await request('/api/appointments', { method: 'POST', body: JSON.stringify({ doctor_id: selectedDoctor.id, starts_at: $('#visit-time').value }) });
    $('#booking-dialog').close();
    await refreshWorkspace();
    showView('appointments');
    showToast('Appointment request sent to the clinician dashboard.');
  } catch (error) { showToast(error.message); }
});

$('#product-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const results = $('#product-results');
  results.innerHTML = '<section class="panel">Looking for general shopping suggestions…</section>';
  try {
    const response = await request('/api/ai/product-recommendations', { method: 'POST', body: JSON.stringify({ needs: $('#product-needs').value, consent: $('#product-consent').checked }) });
    results.innerHTML = `<section class="panel result-panel"><h2>Suggestions to consider</h2>${response.items.map((item) => `<article class="recommendation"><strong>${escapeHtml(item.name)}</strong><span>${escapeHtml(item.category)}</span><p>${escapeHtml(item.reason)}</p></article>`).join('') || '<p>No catalogue items were a suitable match.</p>'}<p class="muted">${escapeHtml(response.note)}</p><p class="muted">These are general shopping ideas, not medical advice. Check suitability with a clinician or pharmacist.</p></section>`;
  } catch (error) { results.innerHTML = `<section class="panel error-panel">${escapeHtml(error.message)}</section>`; }
});

$('#extract-prescription').addEventListener('click', async () => {
  const file = $('#prescription-file').files[0];
  const button = $('#extract-prescription');
  $('#prescription-text').value = '';
  $('#prescription-consent').checked = false;
  $('#prescription-results').innerHTML = '';
  button.disabled = true;
  button.textContent = 'Reading document…';
  try {
    const response = await extractUploadedDocument(file, $('#prescription-ai-read').checked);
    $('#prescription-text').value = response.text;
    $('#prescription-consent').checked = false;
    showToast(`Read ${response.characters.toLocaleString()} characters from ${response.file_type}${response.provider ? ` with ${response.provider}` : ' locally'}. Review before sending.`);
  } catch (error) { showToast(error.message); }
  finally { button.disabled = false; button.textContent = 'Upload and read prescription'; }
});

$('#summarize-prescription').addEventListener('click', async () => {
  const text = $('#prescription-text').value.trim();
  if (!$('#prescription-consent').checked) return showToast('Review the consent before sending prescription text to Gemini.');
  const results = $('#prescription-results');
  results.innerHTML = '<section class="panel">Reading the prescription text…</section>';
  try {
    const response = await request('/api/ai/prescription-summary', { method: 'POST', body: JSON.stringify({ text, consent: true }) });
    results.innerHTML = prescriptionMarkup(response);
  } catch (error) { results.innerHTML = `<section class="panel error-panel">${escapeHtml(error.message)}</section>`; }
});

$('#extract-report').addEventListener('click', async () => {
  const file = $('#report-file').files[0];
  const button = $('#extract-report');
  $('#report-text').value = '';
  $('#report-consent').checked = false;
  $('#report-result').classList.add('hidden');
  reportConversation = [];
  reportContext = null;
  button.disabled = true;
  button.textContent = 'Reading document…';
  try {
    const response = await extractUploadedDocument(file, $('#report-ai-read').checked);
    $('#report-text').value = response.text;
    $('#report-consent').checked = false;
    showToast(`Extracted ${response.characters.toLocaleString()} characters from ${response.file_type}${response.provider ? ` with ${response.provider}` : ' locally'}. Review before sharing.`);
  } catch (error) { showToast(error.message); }
  finally { button.disabled = false; button.textContent = 'Upload and extract text'; }
});

$('#explain-report').addEventListener('click', () => explainReport().catch((error) => showToast(error.message)));

$('#report-result').addEventListener('click', (event) => {
  const question = event.target.closest('[data-report-question]');
  if (question) {
    const input = $('#report-chat-input');
    if (input) { input.value = question.dataset.reportQuestion; input.focus(); }
  }
});

$('#report-result').addEventListener('submit', async (event) => {
  if (event.target.id !== 'report-chat-form') return;
  event.preventDefault();
  if (!reportContext) return showToast('Explain a report first to start a contextual chat.');
  if (!$('#report-consent').checked) return showToast('Consent is required to send the report context and question to Gemini.');
  const input = $('#report-chat-input');
  const question = input.value.trim();
  if (!question) return;
  reportConversation.push({ role: 'user', content: question });
  const sendButton = event.target.querySelector('button[type="submit"]');
  sendButton.disabled = true;
  input.disabled = true;
  renderReportChat();
  try {
    const response = await request('/api/reports/chat', { method: 'POST', body: JSON.stringify({ report_text: reportContext.text, explanation: reportContext.explanation, messages: reportConversation, consent: true }) });
    reportConversation.push({ role: 'assistant', content: response.answer });
    input.value = '';
  } catch (error) {
    reportConversation.pop();
    showToast(error.message);
  } finally {
    sendButton.disabled = false;
    input.disabled = false;
    renderReportChat();
  }
});

$('#doctor-profile-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const formData = Object.fromEntries(new FormData(event.currentTarget));
  try {
    const response = await request('/api/doctor/profile', { method: 'PATCH', body: JSON.stringify(formData) });
    populateDoctorProfile(response.profile);
    showToast('Directory profile saved.');
  } catch (error) { showToast(error.message); }
});

async function initialize() {
  await refreshCsrf();
  const { user } = await request('/api/me');
  if (user) showApp(user);
  const status = await request('/api/status');
  const aiEnabled = Boolean(status.ai_available);
  $$('.ai-status').forEach((item) => { item.textContent = aiEnabled ? `${status.ai_provider} is available (${status.ai_model}).` : 'AI explanations are currently unavailable. Document text extraction still works locally.'; });
  $('#product-form button[type="submit"]').disabled = !aiEnabled;
  $('#summarize-prescription').disabled = !aiEnabled;
  $('#explain-report').disabled = !aiEnabled;
  $('#prescription-ai-read').disabled = !aiEnabled;
  $('#report-ai-read').disabled = !aiEnabled;
}

initialize().catch((error) => {
  setAuthMessage(`Could not connect to CarePath: ${error.message}. Start server.py and open its local address.`);
});
