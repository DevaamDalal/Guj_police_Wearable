import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import Login from "./pages/Login";
import ResetPassword from "./pages/ResetPassword";
import ForgotPassword from "./pages/ForgotPassword";
import Dashboard from "./pages/Dashboard";
import SubdistrictDashboard from "./pages/SubdistrictDashboard";
import DistrictOverview from "./pages/DistrictOverview";
import Personnel from "./pages/Personnel";
import Management from "./pages/Management";
import LiveMap from "./pages/LiveMap";
import OfficerDirectoryPage from "./pages/OfficerDirectoryPage";
import OfficerDetailPage from "./pages/OfficerDetailPage";
import Alerts from "./pages/Alerts";
import NotFound from "./pages/NotFound";
import StatsDashboard from "./pages/StatsDashboard";
import AnalyticsDashboard from "./pages/AnalyticsDashboard";
import CompleteSignup from "./pages/CompleteSignup";
import Profile from "./pages/Profile";
import AlertMonitor from "@/components/alerts/AlertMonitor";
import { isStationScoped, isSuperAdmin, isDivisionHead } from "@/types/auth";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

/** Super-admin-only routes (RA-0001). */
const AdminRoute = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated, user } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (!isSuperAdmin(user?.role)) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
};

/** Elevated management routes: Super admin & Division heads. */
const ManagerRoute = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated, user } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (!isSuperAdmin(user?.role) && !isDivisionHead(user?.role)) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
};

const AppRoutes = () => {
  const { isAuthenticated, user } = useAuth();
  const isSubdistrict = isStationScoped(user?.role);

  return (
    <>
    {/* Polls the alert feed for the whole session, not just on alert pages. */}
    {isAuthenticated && <AlertMonitor />}
    <Routes>
      <Route path="/login" element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <Login />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/complete-signup" element={<CompleteSignup />} />
      <Route path="/" element={<Navigate to={isAuthenticated ? "/dashboard" : "/login"} replace />} />
      <Route path="/dashboard" element={<ProtectedRoute>{isSubdistrict ? <SubdistrictDashboard /> : <Dashboard />}</ProtectedRoute>} />
      <Route path="/district-overview" element={<ProtectedRoute><DistrictOverview /></ProtectedRoute>} />
      <Route path="/personnel" element={<ProtectedRoute><Personnel /></ProtectedRoute>} />
      <Route path="/transfer" element={<ProtectedRoute><Management /></ProtectedRoute>} />
      <Route path="/management" element={<Navigate to="/transfer" replace />} />
      <Route path="/live-map" element={<AdminRoute><LiveMap /></AdminRoute>} />
      <Route path="/officers" element={<ProtectedRoute><OfficerDirectoryPage /></ProtectedRoute>} />
        <Route path="/officer/:id" element={<ProtectedRoute><OfficerDetailPage /></ProtectedRoute>} />
      <Route path="/alerts" element={<ProtectedRoute><Alerts /></ProtectedRoute>} />
      <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
      <Route path="/analytics" element={<ManagerRoute><AnalyticsDashboard /></ManagerRoute>} />
      <Route path="/stats" element={<Navigate to="/analytics" replace />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
    </>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
