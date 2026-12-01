// Provisional AZAL reservation defaults selected by Muse (2026-11-25).
// This is a single display/config source while P2 schema work is frozen.
// Booking went live on the owner's word, 2026-12-01 11:27 Toronto (MUSE-REQUESTS #21). The server is the truth:
// times come from branch_hours and reservation_settings; reservation_settings.booking_enabled = false stops new
// bookings at once, and setting both switches below back to false hides the form again.
window.AZAL_RESERVATION_CONFIG = Object.freeze({
  timezone: "America/Toronto",
  openingDays: [0, 1, 2, 3, 4, 5, 6], // daily; editable through the future settings row
  openingTime: "11:00",
  closingTime: "21:00",
  durationMinutes: 60,
  slotIntervalMinutes: 30,
  totalSeats: 50,
  maxPartySize: 10,
  depositRequired: false,
  guestFields: Object.freeze(["name", "mobilePhone", "email", "partySize", "dateTime"]), // owner rule 07:48: table only, these and nothing else
  phoneRequired: true,
  notificationMethod: "email",
  notificationEmail: "order@azalrestaurant.com", // owner routing 2026-12-01 11:20: bookings go to the restaurant's order inbox; display only, the server uses reservation_settings.notify_email
  bookingEnabled: true,
  goLiveAuthorized: true
});
