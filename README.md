# Doraemon Comic & World

A production-oriented MERN platform for secure comic publishing, AI-assisted PDF conversion, verified Cashfree entry payments, Razorpay book purchases, and interactive 3D reading.

## Commands

```bash
npm install
npm run dev
npm run build
npm test
```

Frontend: `http://localhost:5173`  
Backend: `http://localhost:5000`

## Environment

Copy `backend/.env.example` and `frontend/.env.example` to `.env` files. For the backend, use `backend/.env`; `dotenv/config` loads it when the backend workspace starts. Never commit `.env` files. Configure production secrets in the hosting provider's environment settings.

Required production variables:

- `MONGODB_URI`: MongoDB Atlas connection string.
- `JWT_SECRET`: long random signing secret.
- `ADMIN_SETUP_TOKEN`: long random token used only for the first admin.
- `CLIENT_URL`: comma-separated exact frontend origins, such as `http://localhost:5173,http://127.0.0.1:5173`. The API also allows this project's immutable Vercel deployment URLs.
- `GOOGLE_CLIENT_ID`: Google OAuth web client ID.
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` for individual book purchases.
- `CASHFREE_WEBHOOK_SECRET`, `CASHFREE_CLIENT_ID`, and `CASHFREE_CLIENT_SECRET` for signed webhook processing and server-side payment verification; `CASHFREE_PLATFORM_LINK_ID` must be the exact merchant link ID.
- `CASHFREE_ENVIRONMENT=production` selects the live Cashfree API. Production also requires `CASHFREE_WEBHOOK_VALIDATED=true`; startup fails rather than silently accepting webhooks without processing them.
- `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, and `EMAIL_FROM` for account email verification and password-reset messages. `SMTP_PORT` defaults to `587`.
- `OPENAI_API_KEY` and optional model names.
- `OPENAI_STORYBOOK_MODEL` and `OPENAI_OCR_MODEL` are optional overrides for storybook analysis and scanned-PDF OCR. Both fall back to `OPENAI_MODEL`.
- `PDF_MAX_MB`, `PDF_MAX_PAGES`, and `AI_MAX_GENERATION_UNITS` cap PDF uploads and processing.
- `STORAGE_PROVIDER=cloudinary` plus Cloudinary credentials for durable generated-panel storage.
- `VIDEO_PROVIDER=replicate`, `REPLICATE_API_TOKEN`, and `REPLICATE_VIDEO_MODEL` for real image-to-video generation.
- `REPLICATE_VIDEO_IMAGE_INPUT_KEY`, `REPLICATE_VIDEO_PROMPT_INPUT_KEY`, and optional `REPLICATE_VIDEO_INPUT_OVERRIDES` for provider model input compatibility.

## MongoDB Atlas

1. Create a database user and allow the backend deployment IP (or `0.0.0.0/0` only when operationally necessary).
2. Create a cluster and copy the SRV URI.
3. Set `MONGODB_URI` in the backend environment.
4. The application creates indexes and collections automatically.

Use the exact URI generated for your Atlas cluster. A placeholder hostname such as `CLUSTER.mongodb.net` cannot resolve and will prevent the backend from starting. URL-encode reserved characters in the database username and password.

If startup reports `bad auth`, reset or verify the database user under Atlas **Security → Database Access** (this is separate from your Atlas website login), update `MONGODB_URI` with that user's current credentials, and keep `authSource=admin` for the standard Atlas seed-list URI. Never put a real URI in `.env.example` or commit it.

## Google OAuth

Create a Google OAuth Web application. Add the frontend origin and `http://localhost:5000/api/auth/google/callback` as authorized origins/redirects. Set `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID`. The backend verifies Google ID tokens server-side.

## Cashfree platform entry

The welcome screen uses the fixed ₹1 payment link `https://payments.cashfree.com/links/pbes4uq3gpr0_e9H4`. Configure the Cashfree Payment Link Event and Payment Gateway `FAILED`/`USER_DROPPED` events to `https://YOUR_API/api/payments/cashfree/webhook`. Payment success is accepted only from the verified Payment Link Event. Set `CASHFREE_PLATFORM_LINK_ID` to the exact merchant `link_id` in Cashfree's event payload (not `cf_link_id` or the hosted URL path), and set `CASHFREE_WEBHOOK_SECRET` to the Cashfree PG secret key.

The backend verifies Cashfree's Base64 HMAC-SHA256 signature over the exact raw request body prefixed by `x-webhook-timestamp`, requires a documented `x-webhook-version`, and validates INR 1.00 amounts and the configured merchant link ID. It accepts JSON and URL-encoded form bodies while verifying the original bytes. A complete `SUCCESS` Payment Link event is the only event that activates a pass. Partial payments remain pending; failed Gateway attempts are recorded as failed, user-dropped attempts as cancelled, and cancelled/expired Payment Link events are acknowledged as link lifecycle events (Cashfree supplies no order for those events, so they are not associated with a user payment).

Timestamps must be no more than 24 hours old or five minutes in the future. This covers Cashfree's documented 24-hour webhook resend window. For webhook versions `2025-01-01` and later, `x-idempotency-key` is required; older versions use a digest of the exact raw body. Processed event receipts, Cashfree payment IDs, and already-paid order IDs prevent duplicate activation. A duplicate with a previously processed idempotency key is acknowledged without running payment activation again.

`CASHFREE_WEBHOOK_VALIDATED` defaults to `false` for local development. In this mode, signed webhook deliveries are acknowledged as validation-only and do not write payment records or activate passes. Before going live, test webhook signatures and payment statuses in Cashfree sandbox, then enable processing for production. Production webhook success is additionally checked against Cashfree's Payment Link orders, Get Order, and Get Payments APIs. Verified users can recover a previously successful payment from Cashfree by matching the exact email on their verified account; recovery does not trust browser redirects or claim another user's payment.

Password users can sign in without invalidating existing sessions, but must verify ownership of their account email before a Cashfree payment can be recovered or AI processing can be used. Google sign-in marks the email verified only after the backend validates Google's verified ID-token claim. Configure SMTP so the application can send expiring verification links.

Platform pass duration is configurable in **Admin → Platform settings** (default: 365 days, maximum: 3,650 days). Verified payments store their Cashfree order ID, transaction ID, amount, user, status, and pass expiry.

Set the Cashfree payment link's return URL to `https://YOUR_FRONTEND/payment/return`. The return page asks the backend to reconcile the signed-in user's payment with Cashfree; browser query parameters and checkout redirects never grant access. Storybook access checks also refresh the user's entitlement from the backend.

## Razorpay

Create a Razorpay account and use test keys for development. Configure the webhook to `https://YOUR_API/api/payments/webhook` with `payment.failed`. Set all three Razorpay variables. The backend continues to verify book-purchase checkout signatures and never trusts frontend payment success. Platform entry is handled only through Cashfree.

## OpenAI

Set `OPENAI_API_KEY`. The converter uses a text model to produce a structured comic script and an image model for panel artwork. If credentials are absent, jobs fail explicitly and never report completion.

### Private PDF storybooks

Signed-in readers can access the dashboard and existing private storybooks without purchasing platform access. Uploading a PDF and optional AI assistance/illustrations still require platform access and a configured OpenAI API key. The upload API verifies the PDF signature, records the user's rights confirmation, keeps the original PDF outside static web hosting, and stores extracted pages privately in MongoDB. OCR is attempted when text extraction is sparse; if the provider reports a truncated OCR response, generation fails rather than publishing an incomplete transcription. PDF uploads and provider-side AI processing are asynchronous and can fail if the service restarts during a job; retry failed jobs from **My storybooks**.

Set `PDF_MAX_MB`, `PDF_MAX_PAGES`, and `AI_MAX_GENERATION_UNITS` in the backend environment to set hard ceilings. Admin settings may lower these ceilings, not exceed them. `OPENAI_STORYBOOK_MODEL` and `OPENAI_OCR_MODEL` can override `OPENAI_MODEL` when the selected account/model supports the Responses API and PDF input.

New private PDFs are uploaded server-to-server to Cloudinary as authenticated raw assets. The application stores only the Cloudinary public ID in MongoDB, generates short-lived signed download URLs for backend use, and never returns those URLs to the browser. Production startup requires the existing Cloudinary credentials; local disk fallback is limited to non-production environments.

Before deploying this storage change, migrate existing local PDF originals while their files are still available:

```bash
npm run migrate:private-pdfs --workspace backend
```

Run the command in an environment that can access both the existing `uploads` directory and the production MongoDB/Cloudinary credentials. It updates each book record before deleting its local copy. Confirm the command reports all intended PDFs migrated before restarting or replacing an ephemeral host. Configure Atlas Network Access, database users, and `MONGODB_URI` independently. AI image generation requires the existing configured storage provider and is optional.

## Cinematic video generation

The AI Video Studio uses Replicate's image-to-video prediction API. Configure:

```text
VIDEO_PROVIDER=replicate
REPLICATE_API_TOKEN=r8_...
REPLICATE_VIDEO_MODEL=minimax/video-01-live
REPLICATE_VIDEO_IMAGE_INPUT_KEY=first_frame_image
REPLICATE_VIDEO_PROMPT_INPUT_KEY=prompt
REPLICATE_VIDEO_INPUT_OVERRIDES={"prompt_optimizer":true}
```

The configured [official Replicate model](https://replicate.com/minimax/video-01-live/api) requires `prompt` and `first_frame_image`; `prompt_optimizer` is optional and defaults to true. The older `image`, `duration`, and `aspect_ratio` fields are not in this model's input schema. The backend creates a prediction with the model endpoint, stores its ID, polls Replicate, and records the output only after provider status becomes `succeeded`. Cloudinary persists completed videos so the preview and authenticated download remain available after Replicate's output URL expires. Missing or invalid credentials produce clear backend errors; API credentials are server-side only.

Cloudinary is required for uploaded character/comic images because provider APIs need a public HTTPS URL. Local `/uploads/...` image paths are rejected with an actionable configuration error instead of being sent to Replicate. Replicate API errors and connectivity failures are returned with their provider detail, without exposing the API token. Character consistency instructions can be entered as text in the studio; saved character references can also be selected. Upload WebVTT subtitles through the studio for native subtitle playback.

## Admin bootstrap

Open `/admin/setup`, enter `ADMIN_SETUP_TOKEN`, and create the first administrator. The endpoint is disabled after one admin exists. New registrations always receive the `user` role.

## Deployment

- **Vercel:** import the repository, use `vercel.json`, set `VITE_API_URL` to the Render API URL, and set `VITE_GOOGLE_CLIENT_ID`.
- **Render:** use `render.yaml`, set the MongoDB URI, comma-separated client origins, OAuth, Cashfree API/webhook credentials, Razorpay, OpenAI, Cloudinary, Replicate, and SMTP secrets. Render must run the backend from `backend`; `CASHFREE_WEBHOOK_VALIDATED` and `CASHFREE_ENVIRONMENT` are preconfigured for live processing.
- Configure Razorpay's webhook URL and Cashfree's Payment Link Event webhook after deployment.
- Use HTTPS for production and add the deployed frontend origin to Google OAuth and `CLIENT_URL`.

## Asset policy

The included 3D mascot and character profiles are original placeholders. Supply only licensed artwork, audio, and GLB/GLTF models. Dashboard background audio uses the user-supplied `frontend/public/assets/background-song.mp3`; browsers may require a user interaction before playback.
