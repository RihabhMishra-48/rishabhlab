import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { AppLayout } from './components/layout/AppLayout';
import { ProtectedRoute } from './components/layout/ProtectedRoute';

// Eager public landing pages for instant first paint
import { HomePage } from './pages/public/HomePage';
import { FeaturesPage } from './pages/public/FeaturesPage';
import { PricingPage } from './pages/public/PricingPage';
import { AboutPage } from './pages/public/AboutPage';

// Auth pages (eager for fast redirect)
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';

// Route-level code splitting for heavy workspaces
const OnboardingPage = lazy(() => import('./pages/onboarding/OnboardingPage').then((m) => ({ default: m.OnboardingPage })));
const StudentDashboard = lazy(() => import('./pages/dashboard/StudentDashboard').then((m) => ({ default: m.StudentDashboard })));
const RoadmapPage = lazy(() => import('./pages/roadmap/RoadmapPage').then((m) => ({ default: m.RoadmapPage })));
const DailyMissionPage = lazy(() => import('./pages/mission/DailyMissionPage').then((m) => ({ default: m.DailyMissionPage })));
const LearnCatalogPage = lazy(() => import('./pages/learn/LearnCatalogPage').then((m) => ({ default: m.LearnCatalogPage })));
const LessonDetailPage = lazy(() => import('./pages/learn/LessonDetailPage').then((m) => ({ default: m.LessonDetailPage })));
const ProblemListPage = lazy(() => import('./pages/practice/ProblemListPage').then((m) => ({ default: m.ProblemListPage })));
const ProblemWorkspacePage = lazy(() => import('./pages/practice/ProblemWorkspacePage').then((m) => ({ default: m.ProblemWorkspacePage })));
const DebuggingLabPage = lazy(() => import('./pages/practice/DebuggingLabPage').then((m) => ({ default: m.DebuggingLabPage })));
const ProjectsCatalogPage = lazy(() => import('./pages/projects/ProjectsCatalogPage').then((m) => ({ default: m.ProjectsCatalogPage })));
const ProjectWorkspacePage = lazy(() => import('./pages/projects/ProjectWorkspacePage').then((m) => ({ default: m.ProjectWorkspacePage })));
const HackathonModePage = lazy(() => import('./pages/hackathon/HackathonModePage').then((m) => ({ default: m.HackathonModePage })));
const MentorshipPage = lazy(() => import('./pages/mentorship/MentorshipPage').then((m) => ({ default: m.MentorshipPage })));
const WeeklyReviewPage = lazy(() => import('./pages/weekly-review/WeeklyReviewPage').then((m) => ({ default: m.WeeklyReviewPage })));
const ProfilePage = lazy(() => import('./pages/profile/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const PublicPortfolioPage = lazy(() => import('./pages/profile/PublicPortfolioPage').then((m) => ({ default: m.PublicPortfolioPage })));
const CollegeDashboardPage = lazy(() => import('./pages/college/CollegeDashboardPage').then((m) => ({ default: m.CollegeDashboardPage })));
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })));
const MentorSessionsPage = lazy(() => import('./pages/mentor/MentorSessionsPage').then((m) => ({ default: m.MentorSessionsPage })));
const PythonHubPage = lazy(() => import('./pages/pycode/PythonHubPage').then((m) => ({ default: m.PythonHubPage })));

const RouteFallback = () => (
  <div className="min-h-[50vh] flex items-center justify-center bg-[#FAFAFA] dark:bg-[#181818]">
    <p className="text-xs font-medium text-neutral-600 dark:text-neutral-400">Loading workspace...</p>
  </div>
);

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            {/* Public Landing & Marketing */}
            <Route path="/" element={<HomePage />} />
            <Route path="/features" element={<FeaturesPage />} />
            <Route path="/pricing" element={<PricingPage />} />
            <Route path="/about" element={<AboutPage />} />

            {/* Auth Flow & Dedicated Portals */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/mentor/login" element={<LoginPage defaultPortal="mentor" />} />
            <Route path="/college/login" element={<LoginPage defaultPortal="college" />} />
            <Route path="/admin/login" element={<LoginPage defaultPortal="admin" />} />
            <Route path="/register" element={<RegisterPage />} />

            {/* Onboarding (requires authenticated user, but not yet onboarded) */}
            <Route
              path="/onboarding"
              element={
                <ProtectedRoute requireOnboarded={false}>
                  <OnboardingPage />
                </ProtectedRoute>
              }
            />

            {/* Public Proof of Work Showcase */}
            <Route path="/u/:username" element={<PublicPortfolioPage />} />

            {/* App Workspace Shell with Sidebar & Navbar */}
            <Route element={<AppLayout />}>
              {/* Open / Guest Accessible Hubs */}
              <Route path="/python-hub" element={<PythonHubPage />} />
              <Route path="/practice/python" element={<PythonHubPage />} />

              {/* Authenticated Workspace with ProtectedRoute */}
              <Route element={<ProtectedRoute />}>
                <Route path="/dashboard" element={<StudentDashboard />} />
                <Route path="/roadmap" element={<RoadmapPage />} />
                <Route path="/missions" element={<DailyMissionPage />} />
                <Route path="/learn" element={<LearnCatalogPage />} />
                <Route path="/learn/:track/:slug" element={<LessonDetailPage />} />
                <Route path="/practice" element={<ProblemListPage />} />
                <Route path="/practice/:slug" element={<ProblemWorkspacePage />} />
                <Route path="/debugging-lab" element={<DebuggingLabPage />} />
                <Route path="/projects" element={<ProjectsCatalogPage />} />
                <Route path="/projects/:slug" element={<ProjectWorkspacePage />} />
                <Route path="/hackathons" element={<HackathonModePage />} />
                <Route path="/hackathon" element={<HackathonModePage />} />
                <Route path="/competitions" element={<HackathonModePage />} />
                <Route path="/leaderboard" element={<HackathonModePage />} />
                <Route path="/mentorship" element={<MentorshipPage />} />
                <Route path="/weekly-review" element={<WeeklyReviewPage />} />
                <Route path="/profile" element={<ProfilePage />} />

                {/* Role-Specific Workspaces */}
                <Route path="/mentor" element={<Navigate to="/mentor/sessions" replace />} />
                <Route
                  path="/mentor/sessions"
                  element={
                    <ProtectedRoute allowedRoles={['mentor', 'super_admin', 'admin']}>
                      <MentorSessionsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/college"
                  element={
                    <ProtectedRoute allowedRoles={['college_admin', 'super_admin', 'admin']}>
                      <CollegeDashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute allowedRoles={['super_admin', 'admin']}>
                      <AdminDashboardPage />
                    </ProtectedRoute>
                  }
                />
              </Route>
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
