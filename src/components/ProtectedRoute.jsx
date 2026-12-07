import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../app/AuthContext";

export default function ProtectedRoute({ children, admin = false }) {
  const { user, authLoading } = useAuth();
  const location = useLocation();
  if (authLoading) return <main className="account-page"><p>Loading your account...</p></main>;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (admin && user.role !== "admin") return <Navigate to="/account" replace />;
  if (!admin && user.role === "admin") return <Navigate to="/admin" replace />;
  return children;
}
