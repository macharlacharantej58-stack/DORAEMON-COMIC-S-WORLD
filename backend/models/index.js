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
  passwordHash: { type: String, select: false },
  googleId: { type: String, sparse: true, unique: true },
  avatarUrl: String,
  role: { type: String, enum: ["user", "admin"], default: "user", index: true },
  isActive: { type: Boolean, default: true, index: true },
  accessPaid: { type: Boolean, default: false, index: true },
  accessPaymentId: { type: Schema.Types.ObjectId, ref: "Payment" },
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

const bookSchema = new Schema({
  title: { type: String, required: true, trim: true, index: true },
  description: String,
  author: String,
  category: { type: String, index: true },
  language: { type: String, default: "English" },
  style: String,
  coverUrl: String,
  originalPdfUrl: String,
  sourcePdfName: String,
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
  user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  purpose: { type: String, enum: ["platform_access", "book_purchase"], required: true, index: true },
  book: { type: Schema.Types.ObjectId, ref: "Book" },
  amount: { type: Number, required: true, min: 1 },
  currency: { type: String, default: "INR" },
  razorpayOrderId: { type: String, required: true, unique: true },
  razorpayPaymentId: { type: String, sparse: true, unique: true },
  razorpaySignature: String,
  status: { type: String, enum: ["created", "paid", "failed", "cancelled"], default: "created", index: true },
  failureReason: String,
  verifiedAt: Date,
}, timestamps);

const purchaseSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  book: { type: Schema.Types.ObjectId, ref: "Book", required: true, index: true },
  payment: { type: Schema.Types.ObjectId, ref: "Payment", required: true },
  amount: { type: Number, required: true },
  status: { type: String, enum: ["active", "refunded"], default: "active" },
}, timestamps);
purchaseSchema.index({ user: 1, book: 1 }, { unique: true });

const jobSchema = new Schema({
  book: { type: Schema.Types.ObjectId, ref: "Book", required: true, index: true },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  status: { type: String, enum: ["queued", "extracting", "analyzing", "generating_characters", "generating_panels", "rendering", "completed", "failed"], default: "queued", index: true },
  progress: { type: Number, default: 0, min: 0, max: 100 },
  stage: String,
  sourceTextLength: Number,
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
export const Purchase = mongoose.model("Purchase", purchaseSchema);
export const AIConversionJob = mongoose.model("AIConversionJob", jobSchema);
export const VideoGenerationJob = mongoose.model("VideoGenerationJob", videoGenerationJobSchema);
export const ReadingProgress = mongoose.model("ReadingProgress", readingProgressSchema);
export const Favorite = mongoose.model("Favorite", favoriteSchema);
export const Bookmark = mongoose.model("Bookmark", bookmarkSchema);
export const PlatformSettings = mongoose.model("PlatformSettings", settingsSchema);

