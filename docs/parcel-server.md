# Parcels and extra offers: what the server still needs (found 2026-12-13)

A full run of every Taicang service in the preview showed choices the app asks for that `POST /api/orders` has no field for.
Nothing here is worked around in the app. The same is true on `main` and for SIP.

## Parcels (`type: express`)

1. **Needed by** (Today noon / Afternoon / Night / Tomorrow). Please accept and return a time, for example `deliver_by` (ms).
   The job card used to say "Deliver tonight" for every parcel; it now shows no time until this exists.
2. **Fragile**. Please accept and return `fragile: true`.
3. **Ground-floor lobby is fine** (runners of any gender can accept). Please accept and return `lobby_ok: true` and use it in
   the dorm gender check when a runner accepts.

## Extra offers

These are hidden with `extraOffer:false` in `utils/feature-flags.js`; set it to true once they work.

1. **Need it faster?** on the parcel form: an extra amount on top of the size price when posting, for example `extra_cents`.
   Until now the form showed ¥12.66 and the order was posted at ¥10.
2. **Add to your offer** on a waiting order: raise the price and pay the difference. Orders already have `raise_cents`.
3. **Tip your runner** on a task that has been taken. Orders already have `tip_cents`.
