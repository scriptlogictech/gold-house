import PublicNav from "./pages/public/PublicNav";
import PublicMotion from "./pages/public/PublicMotion";

import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";

import Account from "./pages/public/Account";
import Home from "./pages/public/Home";
import Collections from "./pages/public/Collections";
import ProductDetails from "./pages/public/ProductDetails";
import Contact from "./pages/public/Contact";
import About from "./pages/public/About";
import Wishlist from "./pages/public/Wishlist";

import AdminLayout from "./components/layout/AdminLayout";
import ProtectedRoute from "./components/auth/ProtectedRoute";

import Dashboard from "./features/dashboard/Dashboard";
import Customers from "./pages/admin/Customers";
import Families from "./pages/admin/Families";
import Referrals from "./pages/admin/Referrals";
import Invoices from "./pages/admin/Invoices";
import Rewards from "./pages/admin/Rewards";
import Memberships from "./pages/admin/Memberships";
import Notifications from "./pages/admin/Notifications";
import Reports from "./pages/admin/Reports";
import Staff from "./pages/admin/Staff";
import Products from "./pages/admin/Products";


import { AuthProvider } from "./context/AuthContext";

function AppRoutes() {
  const {pathname}=useLocation();
  const publicPage=!pathname.startsWith("/admin") && (!pathname.startsWith("/customer") || pathname==="/customer/register");
  return (
    <>
    {publicPage && pathname!=="/" && <PublicNav/>}
    {!pathname.startsWith("/admin") && <PublicMotion key={pathname}/>}
    <Routes>
      {/* Public jewellery website */}
      <Route path="/" element={<Home />} />
      <Route path="/collections" element={<Collections />} />
      <Route path="/products/:id" element={<ProductDetails />} />
      <Route path="/contact" element={<Contact />} />
      <Route path="/about" element={<About />} />
      <Route
        path="/wishlist"
        element={<Wishlist />}
      />

      <Route path="/login" element={<Account loginPage />} />
      {["/admin/login","/customer/login","/customer/activate"].map(path=>
        <Route key={path} path={path} element={<Navigate to="/login" replace />} />
      )}
      <Route path="/customer/:section?" element={<Account />} />


      {/* All authenticated CRM routes */}
      <Route element={<ProtectedRoute />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route
            index
            element={<Navigate to="dashboard" replace />}
          />

          <Route path="dashboard" element={<Dashboard />} />
          <Route path="customers" element={<Customers />} />
          <Route path="products" element={<Products />} />
          <Route path="families" element={<Families />} />
          <Route path="referrals" element={<Referrals />} />
          <Route path="invoices" element={<Invoices />} />
          <Route path="rewards" element={<Rewards />} />
          <Route path="memberships" element={<Memberships />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="reports" element={<Reports />} />

          {/* Staff management is admin-only */}
          <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
            <Route path="staff" element={<Staff />} />
          </Route>
        </Route>
      </Route>

      <Route
        path="*"
        element={<Navigate to="/" replace />}
      />
    </Routes>
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
