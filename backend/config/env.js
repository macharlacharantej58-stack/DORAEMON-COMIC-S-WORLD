import "dotenv/config";

function positiveInteger(value, fallback) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

const requiredInProduction = [
  "MONGODB_URI",
  "JWT_SECRET",
  "ADMIN_SETUP_TOKEN",
  "CLIENT_URL",
  "CASHFREE_WEBHOOK_SECRET",
  "CASHFREE_CLIENT_ID",
  "CASHFREE_CLIENT_SECRET",
  "CASHFREE_PLATFORM_LINK_ID",
  "CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET",
  "SMTP_HOST",
  "SMTP_USER",
  "SMTP_PASS",
  "EMAIL_FROM",
  "REPLICATE_API_TOKEN",
  "REPLICATE_VIDEO_MODEL",
];

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || "development",
  mongoUri: process.env.MONGODB_URI,
  clientUrl: process.env.CLIENT_URL || "http://localhost:5173",
  jwtSecret: process.env.JWT_SECRET || "development-only-change-me",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  adminSetupToken: process.env.ADMIN_SETUP_TOKEN || "development-admin-token",
  googleClientId: process.env.GOOGLE_CLIENT_ID,
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET,
  googleRedirectUri: process.env.GOOGLE_REDIRECT_URI,
  razorpayKeyId: process.env.RAZORPAY_KEY_ID,
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET,
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET,
  cashfreeWebhookSecret: process.env.CASHFREE_WEBHOOK_SECRET,
  cashfreeClientId: process.env.CASHFREE_CLIENT_ID,
  cashfreeClientSecret: process.env.CASHFREE_CLIENT_SECRET,
  cashfreeEnvironment: process.env.CASHFREE_ENVIRONMENT || "production",
  cashfreePlatformLinkId: process.env.CASHFREE_PLATFORM_LINK_ID,
  cashfreeWebhookValidated: process.env.CASHFREE_WEBHOOK_VALIDATED === "true",
  openaiKey: process.env.OPENAI_API_KEY,
  openaiModel: process.env.OPENAI_MODEL || "gpt-4o-mini",
  openaiStorybookModel: process.env.OPENAI_STORYBOOK_MODEL || process.env.OPENAI_MODEL || "gpt-4o-mini",
  openaiOcrModel: process.env.OPENAI_OCR_MODEL || process.env.OPENAI_MODEL || "gpt-4o-mini",
  openaiImageModel: process.env.OPENAI_IMAGE_MODEL || "gpt-image-1",
  storageProvider: process.env.STORAGE_PROVIDER || "local",
  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME,
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY,
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET,
  videoProvider: process.env.VIDEO_PROVIDER || "replicate",
  replicateApiToken: process.env.REPLICATE_API_TOKEN,
  replicateVideoModel: process.env.REPLICATE_VIDEO_MODEL || "minimax/video-01-live",
  replicateImageInputKey: process.env.REPLICATE_VIDEO_IMAGE_INPUT_KEY || "first_frame_image",
  replicatePromptInputKey: process.env.REPLICATE_VIDEO_PROMPT_INPUT_KEY || "prompt",
  replicateInputOverrides: process.env.REPLICATE_VIDEO_INPUT_OVERRIDES
    ? JSON.parse(process.env.REPLICATE_VIDEO_INPUT_OVERRIDES)
    : {},
  maxGenerationUnits: positiveInteger(process.env.AI_MAX_GENERATION_UNITS, 90000),
  pdfMaxMb: positiveInteger(process.env.PDF_MAX_MB, 25),
  pdfMaxPages: positiveInteger(process.env.PDF_MAX_PAGES, 500),
  smtp: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
  emailFrom: process.env.EMAIL_FROM || "Doraemon Comic & World <no-reply@example.com>",
};

export function validateEnvironment() {
  if (env.nodeEnv !== "production") return;
  const missing = requiredInProduction.filter((key) => !process.env[key]);
  if (missing.length) throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  if (!env.cashfreeWebhookValidated) throw new Error("CASHFREE_WEBHOOK_VALIDATED must be true in production to process verified payments");
  if (env.cashfreeEnvironment !== "production") throw new Error("CASHFREE_ENVIRONMENT must be production in production");
}

