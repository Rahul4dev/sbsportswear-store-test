import { lazy, Suspense } from "react";
import "bootstrap/dist/css/bootstrap.min.css";
import { BrowserRouter as Router, Routes, Route, useLocation } from "react-router-dom";
import NavBar from "./components/Navbar/Navbar";
import Footer from "./components/Footer/Footer";
import Loader from "./components/Loader/Loader";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "./typography.css";
import ProtectedRoute from "./components/ProtectedRoute";
const Home = lazy(() => import("./pages/Home"));
const Shop = lazy(() => import("./pages/Shop"));
const Cart = lazy(() => import("./pages/Cart"));
const Product = lazy(() => import("./pages/Product"));
const SignIn = lazy(() => import("./pages/SignIn"));
const Register = lazy(() => import("./pages/Register"));
const Admin = lazy(() => import("./pages/Admin"));
const Account = lazy(() => import("./pages/Account"));
const Checkout = lazy(() => import("./pages/Checkout"));
const Invoice = lazy(() => import("./pages/Invoice"));
const Password = lazy(() => import("./pages/Password"));
const ContentPage = lazy(() => import("./pages/ContentPage"));
const Resources = lazy(() => import("./pages/Resources"));
const HelpCenter = lazy(() => import("./pages/HelpCenter"));
function App() {
  return (
    <Suspense fallback={<Loader />}>
      <Router>
        <AppRoutes />
      </Router>
    </Suspense>
  );
}

function AppRoutes() {
  const location = useLocation();

  return (
    <>
      <ToastContainer
        position="top-right"
        autoClose={1000}
        hideProgressBar={false}
        newestOnTop={false}
        closeOnClick
        pauseOnFocusLoss
        draggable
        pauseOnHover
        theme="light"
      />
      {location.pathname !== "/admin" && <NavBar />}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/shop" element={<Shop />} />
        <Route path="/shop/:id" element={<Product />} />
        <Route path="/cart" element={<Cart />} />
        <Route path="/login" element={<SignIn />} />
        <Route path="/register" element={<Register />} />
        <Route path="/checkout" element={<ProtectedRoute><Checkout /></ProtectedRoute>} />
        <Route path="/account" element={<ProtectedRoute><Account /></ProtectedRoute>} />
        <Route path="/account/password" element={<ProtectedRoute><Password /></ProtectedRoute>} />
        <Route path="/account/invoices/:orderId" element={<ProtectedRoute><Invoice /></ProtectedRoute>} />
        <Route path="/admin" element={<ProtectedRoute admin><Admin /></ProtectedRoute>} />
        <Route path="/resources" element={<Resources />} />
        <Route path="/help" element={<HelpCenter />} />
        <Route path="/pages/:slug" element={<ContentPage />} />
      </Routes>
      {location.pathname !== "/admin" && <Footer />}
    </>
  );
}

export default App;
