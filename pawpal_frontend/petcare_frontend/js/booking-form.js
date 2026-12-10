import { requireAuth } from './guard.js';
import { createBooking, getProvider, listPets } from './api.js';
import { validateBooking } from './validate.js';

// Spells the month out so this never reads as the ambiguous slash-separated
// date the slot list used to show (e.g. "12/11/2026" — December 11 in
// en-US order, but easy to misread as day/month).
function formatSlotLabel(date) {
  return date.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/**
 * Formats a Date as the local "YYYY-MM-DDTHH:mm" string a
 * datetime-local input expects for its .value — not the locale-dependent
 * format the browser renders when the user looks at the field (which,
 * on an et-EE machine, reads day.month instead of the slot list's
 * month/day, and made picking a date inside the slot by hand error-prone).
 */
function toDatetimeLocalValue(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// Availability slots can start/end mid-minute (e.g. "11:01:44"), but a
// datetime-local input is minute-precision — "11:01" means "11:01:00",
// which is *before* an 11:01:44 slot start and would fail the "inside the
// slot" check. Round the prefilled start up and end down so both land
// inside the slot once the seconds are gone.
function ceilToMinute(date) {
  const d = new Date(date);
  if (d.getSeconds() > 0 || d.getMilliseconds() > 0) d.setMinutes(d.getMinutes() + 1);
  d.setSeconds(0, 0);
  return d;
}
function floorToMinute(date) {
  const d = new Date(date);
  d.setSeconds(0, 0);
  return d;
}

async function load() {
  const user = await requireAuth();
  if (!user) return;
  const params = new URL(location.href).searchParams;
  const providerId = params.get('provider');
  const requestedServiceId = params.get('service');
  const form = document.querySelector('#booking-form');

  try {
    const [provider, pets] = await Promise.all([
      providerId ? getProvider(providerId) : { services: [], availability: [] },
      listPets(user.id),
    ]);

    form.elements.service_id.innerHTML = '<option value="">Choose a service</option>' +
      (provider.services ?? []).map((service) => `<option value="${service.id}" ${service.id === requestedServiceId ? 'selected' : ''}>${service.service_type} — €${service.price}</option>`).join('');

    form.elements.slot_id.innerHTML = '<option value="">Choose a slot</option>' +
      (provider.availability ?? []).map((slot) => `<option value="${slot.id}" data-start="${slot.start_time}" data-end="${slot.end_time}">${formatSlotLabel(new Date(slot.start_time))} — ${formatSlotLabel(new Date(slot.end_time))}</option>`).join('');

    document.querySelector('#pet-options').innerHTML =
      '<legend>Select at least one <span class="req">required</span></legend>' +
      pets.map((pet) => `<label style="display:flex;align-items:center;gap:8px;margin:8px 0"><input type="checkbox" name="pet_ids" value="${pet.id}"> ${pet.name} <span class="badge">${pet.animal_type}</span></label>`).join('');
  } catch (error) {
    document.querySelector('#form-error').textContent = error.message;
  }

  // Pre-fill start/end from the chosen slot so the user never has to
  // type a date that matches it by hand (see toDatetimeLocalValue above).
  form.elements.slot_id.addEventListener('change', () => {
    const slot = form.elements.slot_id.selectedOptions[0];
    if (!slot?.dataset.start) return;
    form.elements.start_time.value = toDatetimeLocalValue(ceilToMinute(slot.dataset.start));
    form.elements.end_time.value = toDatetimeLocalValue(floorToMinute(slot.dataset.end));
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const slot = form.elements.slot_id.selectedOptions[0];
    const input = {
      service_id: data.get('service_id'),
      start_time: data.get('start_time'),
      end_time: data.get('end_time'),
      pet_ids: data.getAll('pet_ids'),
    };
    const availability = slot?.dataset.start ? {
      start_time: slot.dataset.start,
      end_time: slot.dataset.end,
    } : null;
    const errors = validateBooking(input, { availability });

    form.querySelectorAll('[data-error-for]').forEach((node) => { node.textContent = ''; });
    Object.entries(errors).forEach(([field, message]) => {
      form.elements[field]?.setAttribute?.('aria-invalid', 'true');
      const error = form.querySelector(`[data-error-for="${field}"]`);
      if (error) error.textContent = message;
    });
    if (Object.keys(errors).length) return;
    if (!providerId) {
      document.querySelector('#form-error').textContent = 'A provider is required for this booking.';
      return;
    }
    try {
      const service = (await getProvider(providerId)).services.find((item) => item.id === input.service_id);
      await createBooking({
        service_id: input.service_id,
        owner_id: user.id,
        provider_id: providerId,
        start_time: input.start_time,
        end_time: input.end_time,
        pet_ids: input.pet_ids,
        agreed_price: service?.price ?? null,
      });
      location.replace('/pages/my-bookings.html');
    } catch (error) {
      document.querySelector('#form-error').textContent = error.message;
    }
  });
}
load();
