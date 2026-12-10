# Doraemon Comic & World

A production-oriented MERN platform for secure comic publishing, AI-assisted PDF conversion, verified Razorpay payments, and interactive 3D reading.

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
- `CLIENT_URL`: exact frontend origin.
- `GOOGLE_CLIENT_ID`: Google OAuth web client ID.
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`.
- `OPENAI_API_KEY` and optional model names.
- `OPENAI_STORYBOOK_MODEL` and `OPENAI_OCR_MODEL` are optional overrides for storybook analysis and scanned-PDF OCR. Both fall back to `OPENAI_MODEL`.
- `PDF_MAX_MB`, `PDF_MAX_PAGES`, and `AI_MAX_GENERATION_UNITS` cap PDF uploads and processing.
- `STORAGE_PROVIDER=cloudinary` plus Cloudinary credentials for durable generated-panel storage.
- `VIDEO_PROVIDER=replicate`, `REPLICATE_API_TOKEN`, and `REPLICATE_VIDEO_MODEL` for real image-to-video generation.
- `REPLICATE_VIDEO_IMAGE_INPUT_KEY`, `REPLICATE_VIDEO_PROMPT_INPUT_KEY`, and optional `REPLICATE_VIDEO_INPUT_OVERRIDES` for provider model input compatibility.
- SMTP values for password reset email.

## MongoDB Atlas

1. Create a database user and allow the backend deployment IP (or `0.0.0.0/0` only when operationally necessary).
2. Create a cluster and copy the SRV URI.
3. Set `MONGODB_URI` in the backend environment.
4. The application creates indexes and collections automatically.

Use the exact URI generated for your Atlas cluster. A placeholder hostname such as `CLUSTER.mongodb.net` cannot resolve and will prevent the backend from starting. URL-encode reserved characters in the database username and password.

If startup reports `bad auth`, reset or verify the database user under Atlas **Security → Database Access** (this is separate from your Atlas website login), update `MONGODB_URI` with that user's current credentials, and keep `authSource=admin` for the standard Atlas seed-list URI. Never put a real URI in `.env.example` or commit it.

## Google OAuth

Create a Google OAuth Web application. Add the frontend origin and `http://localhost:5000/api/auth/google/callback` as authorized origins/redirects. Set `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID`. The backend verifies Google ID tokens server-side.

## Razorpay

Create a Razorpay account and use test keys for development. Configure the webhook to `https://YOUR_API/api/payments/webhook` with `payment.failed`. Set all three Razorpay variables. The backend verifies checkout signatures and never trusts frontend payment success. Razorpay's current minimum transaction rules must be checked before enabling live ₹1 transactions.

## OpenAI

Set `OPENAI_API_KEY`. The converter uses a text model to produce a structured comic script and an image model for panel artwork. If credentials are absent, jobs fail explicitly and never report completion.

### Private PDF storybooks

Signed-in readers can access the dashboard and existing private storybooks without purchasing platform access. Uploading a PDF and optional AI assistance/illustrations still require platform access and a configured OpenAI API key. The upload API verifies the PDF signature, records the user's rights confirmation, keeps the original PDF outside static web hosting, and stores extracted pages privately in MongoDB. OCR is attempted when text extraction is sparse; if the provider reports a truncated OCR response, generation fails rather than publishing an incomplete transcription. PDF uploads and provider-side AI processing are asynchronous and can fail if the service restarts during a job; retry failed jobs from **My storybooks**.

Set `PDF_MAX_MB`, `PDF_MAX_PAGES`, and `AI_MAX_GENERATION_UNITS` in the backend environment to set hard ceilings. Admin settings may lower these ceilings, not exceed them. `OPENAI_STORYBOOK_MODEL` and `OPENAI_OCR_MODEL` can override `OPENAI_MODEL` when the selected account/model supports the Responses API and PDF input.

Private PDFs are stored at `backend/uploads/private-pdfs` and are never exposed by the static frontend. Local disk is suitable only when the host preserves this directory; on ephemeral hosts such as Render, attach a persistent disk at the backend upload directory or implement private object storage before production use. Configure Atlas Network Access, database users, and `MONGODB_URI` independently. AI image generation requires the existing configured storage provider and is optional.

## Cinematic video generation

The AI Video Studio uses Replicate's image-to-video prediction API. Configure:

```text
VIDEO_PROVIDER=replicate
REPLICATE_API_TOKEN=r8_...
REPLICATE_VIDEO_MODEL=owner/model-name
REPLICATE_VIDEO_IMAGE_INPUT_KEY=image
REPLICATE_VIDEO_PROMPT_INPUT_KEY=prompt
REPLICATE_VIDEO_INPUT_OVERRIDES={"duration":5,"aspect_ratio":"16:9"}
```

`REPLICATE_VIDEO_MODEL` must be a model identifier available to your Replicate account. The backend creates a prediction, stores the provider prediction ID, polls the official prediction endpoint, and exposes the returned video URL only after provider status becomes `succeeded`. Missing credentials return a clear 503 response; the application never simulates a completed video.

Cloudinary is required for uploaded character/comic images because provider APIs need a public HTTPS URL. Upload WebVTT subtitles through the studio for native subtitle playback.

## Admin bootstrap

Open `/admin/setup`, enter `ADMIN_SETUP_TOKEN`, and create the first administrator. The endpoint is disabled after one admin exists. New registrations always receive the `user` role.

## Deployment

- **Vercel:** import the repository, use `vercel.json`, set `VITE_API_URL` to the Render API URL, and set `VITE_GOOGLE_CLIENT_ID`.
- **Render:** use `render.yaml`, set the MongoDB URI, client URL, OAuth, Razorpay, OpenAI, and SMTP secrets. Render must run the backend from `backend`.
- Configure Razorpay's webhook URL after deployment.
- Use HTTPS for both origins and add the deployed frontend origin to Google OAuth and CORS.

## Asset policy

The included 3D mascot and character profiles are original placeholders. Supply only licensed artwork, audio, and GLB/GLTF models. Dashboard background audio uses the user-supplied `frontend/public/assets/background-song.mp3`; browsers may require a user interaction before playback.
