import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const { Schema } = mongoose;
const timestamps = { timestamps: true };

const loginSchema = new Schema({
  ip: String,
  userAgent: String,
  at: { type: Date, default: Date.now },
}, { _id: false });

const userSchema = new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  emailVerified: { type: Boolean, default: false, index: true },
  emailVerificationTokenHash: { type: String, select: false },
  emailVerificationExpires: { type: Date, select: false },
  passwordHash: { type: String, select: false },
  googleId: { type: String, sparse: true, unique: true },
  avatarUrl: String,
  role: { type: String, enum: ["user", "admin"], default: "user", index: true },
  isActive: { type: Boolean, default: true, index: true },
  accessPaid: { type: Boolean, default: false, index: true },
  accessPaymentId: { type: Schema.Types.ObjectId, ref: "Payment" },
  accessExpiresAt: Date,
  resetPasswordTokenHash: { type: String, select: false },
  resetPasswordExpires: { type: Date, select: false },
  loginHistory: { type: [loginSchema], default: [] },
}, timestamps);

userSchema.methods.comparePassword = function comparePassword(password) {
  return this.passwordHash ? bcrypt.compare(password, this.passwordHash) : false;
};

const characterSchema = new Schema({
  slug: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  description: String,
  personality: [String],
  abilities: [String],
  clothing: [String],
  facialFeatures: [String],
  voiceSettings: Schema.Types.Mixed,
  imageUrl: String,
  modelUrl: String,
  sourceName: String,
  sourceUrl: String,
  licenseNote: String,
  licenseStatus: { type: String, enum: ["licensed", "original", "placeholder"], default: "original" },
  animations: { type: [String], default: ["idle"] },
}, timestamps);

const comicPageSchema = new Schema({
  book: { type: Schema.Types.ObjectId, ref: "Book", required: true, index: true },
  pageNumber: { type: Number, required: true },
  imageUrl: { type: String, required: true },
  sceneDescription: String,
  dialogue: String,
  characterIds: [{ type: Schema.Types.ObjectId, ref: "Character" }],
  background: String,
  metadata: Schema.Types.Mixed,
}, timestamps);
comicPageSchema.index({ book: 1, pageNumber: 1 }, { unique: true });

const storyChapterSchema = new Schema({
  number: { type: Number, required: true },
  title: { type: String, required: true, maxlength: 160 },
  summary: { type: String, default: "", maxlength: 3000 },
  firstSourcePage: { type: Number, default: 1 },
  lastSourcePage: { type: Number, default: 1 },
  firstReaderPage: { type: Number, default: 1 },
  lastReaderPage: { type: Number, default: 1 },
}, { _id: false });

const storyCharacterSchema = new Schema({
  name: { type: String, required: true, maxlength: 100 },
  description: { type: String, default: "", maxlength: 1500 },
  personality: { type: String, default: "", maxlength: 1000 },
  role: { type: String, default: "", maxlength: 1000 },
  dialogues: { type: [{ type: String, maxlength: 500 }], default: [], validate: { validator: (items) => items.length <= 5, message: "A character can contain at most five dialogue samples" } },
}, { _id: false });

const bookSchema = new Schema({
  title: { type: String, required: true, trim: true, index: true },
  bookType: { type: String, enum: ["comic", "storybook"], default: "comic", index: true },
  isPrivate: { type: Boolean, default: false, index: true },
  description: String,
  summary: { type: String, default: "" },
  author: String,
  category: { type: String, index: true },
  language: { type: String, default: "English" },
  style: String,
  coverUrl: String,
  originalPdfUrl: { type: String, select: false },
  sourcePdfStorage: { type: String, enum: ["local", "cloudinary"], default: "local", select: false },
  sourcePdfPublicId: { type: String, select: false },
  sourcePdfName: String,
  sourcePdfSizeBytes: Number,
  sourcePdfHash: String,
  sourcePdfPageCount: Number,
  rightsConfirmed: { type: Boolean, default: false },
  chapters: {
    type: [storyChapterSchema],
    default: [],
    validate: { validator: (items) => items.length <= 100, message: "A storybook can contain at most 100 chapters" },
  },
  storyCharacters: {
    type: [storyCharacterSchema],
    default: [],
    validate: { validator: (items) => items.length <= 50, message: "A storybook can contain at most 50 characters" },
  },
  pageLimit: { type: Number, default: 20 },
  bookPrice: { type: Number, default: 0, min: 0 },
  platformFee: { type: Number, default: 0, min: 0 },
  discount: { type: Number, default: 0, min: 0, max: 100 },
  totalPrice: { type: Number, default: 0, min: 0 },
  status: { type: String, enum: ["draft", "processing", "published", "archived"], default: "draft", index: true },
  isAvailable: { type: Boolean, default: true },
  featured: { type: Boolean, default: false, index: true },
  trending: { type: Boolean, default: false, index: true },
  popular: { type: Boolean, default: false, index: true },
  generationJob: { type: Schema.Types.ObjectId, ref: "AIConversionJob" },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
}, timestamps);

const paymentSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: "User", required: function requiredForRazorpay() { return this.provider !== "cashfree"; }, index: true },
  provider: { type: String, enum: ["razorpay", "cashfree"], default: "razorpay", required: true },
  purpose: { type: String, enum: ["platform_access", "book_purchase"], required: true, index: true },
  book: { type: Schema.Types.ObjectId, ref: "Book" },
  amount: { type: Number, required: true, min: 1 },
  currency: { type: String, default: "INR" },
  razorpayOrderId: { type: String, required: true, unique: true },
  razorpayPaymentId: { type: String, sparse: true, unique: true },
  razorpaySignature: String,
  cashfreeOrderId: String,
  cashfreeTransactionId: { type: String, sparse: true, unique: true },
  cashfreeCustomerEmail: { type: String, lowercase: true, trim: true, index: true },
  status: { type: String, enum: ["created", "paid", "failed", "cancelled"], default: "created", index: true },
  failureReason: String,
  verifiedAt: Date,
  expiresAt: Date,
}, timestamps);

const cashfreeWebhookReceiptSchema = new Schema({
  idempotencyKeyHash: { type: String, required: true, unique: true },
  status: { type: String, enum: ["processing", "processed"], default: "processing", index: true },
  eventType: { type: String, required: true },
  paymentState: { type: String, enum: ["paid", "pending", "failed", "cancelled", "expired", "ignored"], default: "ignored" },
  receivedAt: { type: Date, default: Date.now },
  processedAt: Date,
}, timestamps);

const purchaseSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  book: { type: Schema.Types.ObjectId, ref: "Book", required: true, index: true },
  payment: { type: Schema.Types.ObjectId, ref: "Payment" },
  amount: { type: Number, required: true, min: 0 },
  source: { type: String, enum: ["payment", "admin"], default: "payment" },
  status: { type: String, enum: ["active", "refunded", "revoked"], default: "active" },
}, timestamps);
purchaseSchema.index({ user: 1, book: 1 }, { unique: true });

const jobSchema = new Schema({
  book: { type: Schema.Types.ObjectId, ref: "Book", required: true, index: true },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  kind: { type: String, enum: ["comic", "storybook"], default: "comic", index: true },
  status: { type: String, enum: ["queued", "extracting", "analyzing", "generating_characters", "generating_panels", "rendering", "completed", "failed"], default: "queued", index: true },
  progress: { type: Number, default: 0, min: 0, max: 100 },
  stage: String,
  sourceTextLength: Number,
  sourcePdfPages: Number,
  ocrUsed: { type: Boolean, default: false },
  inputTokens: { type: Number, default: 0 },
  outputTokens: { type: Number, default: 0 },
  estimatedUnits: Number,
  generationLimit: { type: Number, required: true },
  generatedPages: { type: Number, default: 0 },
  error: String,
  startedAt: Date,
  completedAt: Date,
}, timestamps);

const videoGenerationJobSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  title: { type: String, required: true, trim: true },
  sceneDescription: { type: String, required: true },
  animationStyle: { type: String, required: true },
  characterImageUrl: { type: String, required: true },
  comicPageUrl: String,
  sourcePdfUrl: String,
  sourcePdfName: String,
  characterReferences: [{ type: Schema.Types.ObjectId, ref: "Character" }],
  provider: { type: String, default: "replicate", index: true },
  providerModel: String,
  providerPredictionId: { type: String, index: true },
  status: { type: String, enum: ["queued", "processing", "succeeded", "failed", "cancelled"], default: "queued", index: true },
  progress: { type: Number, default: 0, min: 0, max: 100 },
  stage: { type: String, default: "Queued" },
  prompt: String,
  videoUrl: String,
  thumbnailUrl: String,
  subtitlesUrl: String,
  durationSeconds: Number,
  error: String,
  startedAt: Date,
  completedAt: Date,
}, timestamps);

const readingProgressSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  book: { type: Schema.Types.ObjectId, ref: "Book", required: true, index: true },
  currentPage: { type: Number, default: 1 },
  totalPages: { type: Number, default: 1 },
  progressPercent: { type: Number, default: 0 },
  lastReadAt: { type: Date, default: Date.now },
}, timestamps);
readingProgressSchema.index({ user: 1, book: 1 }, { unique: true });

const storyBookPageSchema = new Schema({
  book: { type: Schema.Types.ObjectId, ref: "Book", required: true, index: true },
  pageNumber: { type: Number, required: true },
  pageType: { type: String, enum: ["cover", "contents", "character", "story"], required: true },
  title: { type: String, default: "", maxlength: 200 },
  content: { type: String, default: "" },
  chapterNumber: { type: Number, default: 0 },
  sourcePageNumber: Number,
  illustrationUrl: String,
}, timestamps);
storyBookPageSchema.index({ book: 1, pageNumber: 1 }, { unique: true });
storyBookPageSchema.index({ book: 1, content: "text", title: "text" });

const favoriteSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true },
  book: { type: Schema.Types.ObjectId, ref: "Book", required: true },
}, timestamps);
favoriteSchema.index({ user: 1, book: 1 }, { unique: true });

const bookmarkSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true },
  book: { type: Schema.Types.ObjectId, ref: "Book", required: true },
  pageNumber: { type: Number, required: true },
  note: String,
}, timestamps);
bookmarkSchema.index({ user: 1, book: 1, pageNumber: 1 }, { unique: true });

const settingsSchema = new Schema({
  key: { type: String, required: true, unique: true, default: "platform" },
  platformAccessFee: { type: Number, default: 100, min: 1 },
  platformAccessDurationDays: { type: Number, default: 365, min: 1, max: 3650 },
  generationUnitLimit: { type: Number, default: 90000, min: 1, max: 90000 },
  generationUnitMeaning: { type: String, default: "One AI input/output token" },
  pdfMaxMb: { type: Number, default: 25 },
  pdfMaxPages: { type: Number, default: 500 },
  allowRegistration: { type: Boolean, default: true },
}, timestamps);

export const User = mongoose.model("User", userSchema);
export const Character = mongoose.model("Character", characterSchema);
export const ComicPage = mongoose.model("ComicPage", comicPageSchema);
export const Book = mongoose.model("Book", bookSchema);
export const Payment = mongoose.model("Payment", paymentSchema);
export const CashfreeWebhookReceipt = mongoose.model("CashfreeWebhookReceipt", cashfreeWebhookReceiptSchema);
export const Purchase = mongoose.model("Purchase", purchaseSchema);
export const AIConversionJob = mongoose.model("AIConversionJob", jobSchema);
export const StoryBookPage = mongoose.model("StoryBookPage", storyBookPageSchema);
export const VideoGenerationJob = mongoose.model("VideoGenerationJob", videoGenerationJobSchema);
export const ReadingProgress = mongoose.model("ReadingProgress", readingProgressSchema);
export const Favorite = mongoose.model("Favorite", favoriteSchema);
export const Bookmark = mongoose.model("Bookmark", bookmarkSchema);
export const PlatformSettings = mongoose.model("PlatformSettings", settingsSchema);

