# Production Handover Checklist (`logiclabz`)

## 1. Important ICICI Credentials Finding (Verified 2026-12-18)
The credentials currently configured (`MID: 100000000010121`, `AGG ID: 100000000010120`, `Key: 4ba26940-061a-4e20-ab49-3afca698e38d`) were tested directly against ICICI's APIs:
- **ICICI UAT (`https://pgpayuat.icicibank.com/tsp/pg/api/...`)**: **All 3 APIs succeed** (`initiateSale` returns `R1000` + `redirectURI`/`tranCtx`; `generateQR` returns `returnCode: 200` + `upiQR`; `STATUS` returns `P0030`).
- **ICICI LIVE (`https://pgpay.icicibank.com/pg/api/...`)**: Currently returns `responseCode: 039 (BadRequest. Internal processing failure)` on `initiateSale`, and `generateQR` times out from local — meaning these keys are active on **UAT** and either **LIVE Merchant Dashboard keys** are needed or ICICI must activate/whitelist the MID + production server IP/callback domain on `pgpay.icicibank.com`.

Currently `logic-be/.env` is set to `ICICI_ENV=UAT` and `ICICI_SIMULATE_FALLBACK=false` so real ICICI UAT checkout & QR work immediately for verification.

---

## 2. Backend Setup (`logic-be`) on Production Server
1. Copy `logic-be/.env.production` to `.env` on the production server (note: `.env` and `.env.production` are gitignored).
2. Replace the placeholders in `.env`:
   - `APP_URL=https://<your-backend-domain>`
   - `DB_CONNECTION`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`
   - `ICICI_ENV=LIVE`
   - `ICICI_LIVE_MERCHANT_ID`, `ICICI_LIVE_AGGREGATOR_ID`, `ICICI_LIVE_SECRET_KEY` (from ICICI Production Merchant Dashboard, or confirm with ICICI if `100000000010121` / `100000000010120` is activated on LIVE once domain/IP is whitelisted)
   - `ICICI_RETURN_URL=https://<your-backend-domain>/api/v1/payment/callback`
   - `ICICI_FRONTEND_CALLBACK_URL=https://<your-frontend-domain>/payment/callback`
   - Keep `ICICI_SIMULATE_FALLBACK=false` and `APP_DEBUG=false`.
3. Run on the backend server:
   ```bash
   composer install --no-dev --optimize-autoloader
   php artisan migrate --force
   php artisan db:seed --force   # only on a fresh DB to seed product catalog
   php artisan config:cache
   php artisan route:cache
   php artisan view:cache
   ```

---

## 3. Frontend Setup (`logic-FE`) on Production Server
1. Copy `logic-FE/.env.example` to `.env.production` (or set in hosting environment) and set:
   ```env
   NEXT_PUBLIC_API_URL=https://<your-backend-domain>
   ```
2. Build and start:
   ```bash
   npm ci
   npm run build
   npm run start
   ```

---

## 4. ICICI Bank Production Onboarding Checks
- Confirm **Payment Advice / Webhook URL** mapped at ICICI: `https://<your-backend-domain>/api/v1/payment/webhook`
- Confirm **Return URL** mapped at ICICI: `https://<your-backend-domain>/api/v1/payment/callback`
- Confirm server outbound HTTPS IP whitelisting (if required by ICICI) for both `pgpay.icicibank.com/pg/api/v2/initiateSale`, `pgpay.icicibank.com/pg/api/command`, and `pgpay.icicibank.com/pg/api/generateQR`.
