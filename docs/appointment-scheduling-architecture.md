# Appointment scheduling architecture

Appointments are clinic-owned documents referencing a clinic patient and doctor. Creation and rescheduling verify the clinic is active; both records are active; the patient has an ACTIVE assignment to the selected doctor; the local date/time is valid in the clinic's IANA timezone; and the interval fits the doctor's configured weekly hours and does not fall on a configured day off. Appointment timestamps are stored as UTC instants and the clinic timezone used at booking is retained on the appointment.

## Local time and DST

The form submits a calendar date and wall-clock times. The server resolves those values using the Clinic timezone, never the browser timezone. A local time that is skipped or occurs twice during a daylight-saving transition is rejected with a prompt to choose another time. Appointments are limited to five-minute boundaries and same-day intervals up to 12 hours. Calendar and detail displays format stored UTC instants in the saved clinic timezone.

## Availability and conflict prevention

`DoctorAvailability` stores one weekly interval per working weekday plus date-specific days off, scoped to clinic and doctor. A missing availability record means the doctor cannot be booked.

Every booking reserves each five-minute interval in `AppointmentSlot` for both the doctor and patient. The reservation unique index is `{ clinic, resourceType, resourceId, slotAt }` for active rows. The appointment and all reservations are inserted in one MongoDB transaction. Consequently, concurrent overlapping requests contend on the same unique slot key; one transaction commits and the conflicting transaction aborts. A pre-insert overlap query is not used as the concurrency guard. Reschedule deactivates old reservations and inserts new ones in the same transaction. Cancellation, completion, and no-show release reservations transactionally while appointment records remain. MongoDB transactions require a replica-set-capable deployment.

All start/end boundaries must align to five-minute slots, so any intersecting intervals share a reservation key. Cancelled, completed, and no-show appointments do not hold future slots. An index deployment must be completed before enabling booking, because the unique reservation index is part of the correctness guarantee.

## Roles and state

OWNER and MANAGER manage availability and appointments. RECEPTIONIST can manage appointments but cannot change doctor availability. DOCTOR can read only appointments for their linked Doctor record. STAFF and inactive memberships are denied. Initial status is SCHEDULED. SCHEDULED can transition to CONFIRMED, COMPLETED, CANCELLED, or NO_SHOW; CONFIRMED can transition to COMPLETED, CANCELLED, or NO_SHOW. Terminal states cannot transition again. Rescheduling is limited to SCHEDULED and CONFIRMED.

## Numbering and indexes

Appointment numbers use the independent `appointmentNumber` counter key in `PatientSequence` and have the `AP-000001` format. Counter gaps are allowed. Indexes include clinic/number uniqueness, clinic/date and status/date queries, per-clinic doctor availability uniqueness, and active resource-slot uniqueness. Apply indexes using the guarded `npm run db:indexes` script; production index deployment must be reviewed and performed explicitly. The app never uses `syncIndexes()` or automatic index creation.
