import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { DashboardLayout, PublicLayout } from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";
import MusicPlayer from "./components/MusicPlayer";

const AdminDashboard = lazy(() => import("./pages/AdminPages").then((m) => ({ default: m.AdminDashboard })));
const AdminUpload = lazy(() => import("./pages/AdminPages").then((m) => ({ default: m.AdminUpload })));
const AdminBooks = lazy(() => import("./pages/AdminPages").then((m) => ({ default: m.AdminBooks })));
const AdminStoryBooks = lazy(() => import("./pages/AdminPages").then((m) => ({ default: m.AdminStoryBooks })));
const AdminUsers = lazy(() => import("./pages/AdminPages").then((m) => ({ default: m.AdminUsers })));
const AdminPayments = lazy(() => import("./pages/AdminPages").then((m) => ({ default: m.AdminPayments })));
const AdminSettings = lazy(() => import("./pages/AdminPages").then((m) => ({ default: m.AdminSettings })));
const AdminCharacters = lazy(() => import("./pages/AdminPages").then((m) => ({ default: m.AdminCharacters })));
const AdminComicPreview = lazy(() => import("./pages/AdminPages").then((m) => ({ default: m.AdminComicPreview })));
const VideoStudio = lazy(() => import("./pages/VideoStudio"));
const LoginPage = lazy(() => import("./pages/AuthPages").then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import("./pages/AuthPages").then((m) => ({ default: m.RegisterPage })));
const ForgotPasswordPage = lazy(() => import("./pages/AuthPages").then((m) => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import("./pages/AuthPages").then((m) => ({ default: m.ResetPasswordPage })));
const VerifyEmailPage = lazy(() => import("./pages/AuthPages").then((m) => ({ default: m.VerifyEmailPage })));
const AdminSetupPage = lazy(() => import("./pages/AuthPages").then((m) => ({ default: m.AdminSetupPage })));
const PaymentPage = lazy(() => import("./pages/PaymentPage"));
const HomePage = lazy(() => import("./pages/PublicPages").then((m) => ({ default: m.HomePage })));
const ExplorePage = lazy(() => import("./pages/PublicPages").then((m) => ({ default: m.ExplorePage })));
const WorldPage = lazy(() => import("./pages/PublicPages").then((m) => ({ default: m.WorldPage })));
const AboutPage = lazy(() => import("./pages/PublicPages").then((m) => ({ default: m.AboutPage })));
const ReaderPage = lazy(() => import("./pages/ReaderPage"));
const DashboardPage = lazy(() => import("./pages/UserPages").then((m) => ({ default: m.DashboardPage })));
const StoryBooksPage = lazy(() => import("./pages/StoryBooksPage"));
const StoryBookReaderPage = lazy(() => import("./pages/StoryBookReaderPage"));
const LibraryPage = lazy(() => import("./pages/UserPages").then((m) => ({ default: m.LibraryPage })));
const PaymentsPage = lazy(() => import("./pages/UserPages").then((m) => ({ default: m.PaymentsPage })));
const ProfilePage = lazy(() => import("./pages/UserPages").then((m) => ({ default: m.ProfilePage })));
const WishlistPage = lazy(() => import("./pages/UserPages").then((m) => ({ default: m.WishlistPage })));
const BookPage = lazy(() => import("./pages/UserPages").then((m) => ({ default: m.BookPage })));

function Loading() {
  return <div className="grid min-h-screen place-items-center bg-ice text-navy"><div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-200 border-t-royal" /></div>;
}

export default function App() {
  return (
    <Suspense fallback={<Loading />}>
      <MusicPlayer />
      <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<HomePage />} />
        <Route path="explore" element={<ExplorePage />} />
        <Route path="world" element={<WorldPage />} />
        <Route path="about" element={<AboutPage />} />
        <Route path="book/:id" element={<BookPage />} />
        <Route path="payment" element={<ProtectedRoute><PaymentPage /></ProtectedRoute>} />
        <Route path="payment/return" element={<ProtectedRoute><PaymentPage /></ProtectedRoute>} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="forgot-password" element={<ForgotPasswordPage />} />
        <Route path="reset-password" element={<ResetPasswordPage />} />
        <Route path="verify-email" element={<VerifyEmailPage />} />
        <Route path="admin/setup" element={<AdminSetupPage />} />
      </Route>
      <Route element={<ProtectedRoute role="user"><DashboardLayout /></ProtectedRoute>}>
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="storybooks" element={<StoryBooksPage />} />
        <Route path="library" element={<LibraryPage />} />
        <Route path="payments" element={<PaymentsPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="wishlist" element={<WishlistPage />} />
        <Route path="studio" element={<VideoStudio />} />
      </Route>
      <Route element={<ProtectedRoute role="admin"><DashboardLayout admin /></ProtectedRoute>}>
        <Route path="admin" element={<AdminDashboard />} />
        <Route path="admin/upload" element={<AdminUpload />} />
        <Route path="admin/books" element={<AdminBooks />} />
        <Route path="admin/storybooks" element={<AdminStoryBooks />} />
        <Route path="admin/books/:id/preview" element={<AdminComicPreview />} />
        <Route path="admin/characters" element={<AdminCharacters />} />
        <Route path="admin/videos" element={<VideoStudio />} />
        <Route path="admin/users" element={<AdminUsers />} />
        <Route path="admin/payments" element={<AdminPayments />} />
        <Route path="admin/settings" element={<AdminSettings />} />
      </Route>
      <Route path="reader/:id" element={<ProtectedRoute role="user" access><ReaderPage /></ProtectedRoute>} />
      <Route path="storybooks/:id/read" element={<ProtectedRoute role="user"><StoryBookReaderPage /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

