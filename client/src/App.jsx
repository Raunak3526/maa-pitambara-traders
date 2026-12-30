import { Navigate, Route, Routes } from "react-router-dom";
import Login from "./pages/Login";
import Register from "./pages/Register";
import AdminDashboard from "./pages/AdminDashboard";
import AdminLayout from "./components/AdminLayout";
import { useAuth } from "./context/AuthContext";
import Products from "./pages/Products";
import Purchases from "./pages/Purchases";
import Sales from "./pages/Sales";
import Billing from "./pages/Billing";
import QuickSale from "./pages/QuickSale";
import Invoices from "./pages/Invoices";
import Customers from "./pages/Customers";
import CustomerProfile from "./pages/CustomerProfile";
import Payments from "./pages/Payments";
import Expenses from "./pages/Expenses";
import Analytics from "./pages/Analytics";
import Reports from "./pages/Reports";
import ShopSettings from "./pages/ShopSettings";
import Chat from "./pages/Chat";
import Notifications from "./pages/Notifications";
import CustomerDashboard from "./pages/CustomerDashboard";
import Admins from "./pages/Admins";
import ActivityLogs from "./pages/ActivityLogs";
import Profile from "./pages/Profile";

const ProtectedRoute = ({ children, role }) => {
    const { user, loading } = useAuth();

    if (loading) {
        return <div className="dashboard-loading">Loading...</div>;
    }

    if (!user) {
        return <Navigate to="/login" replace />;
    }

    if (role && user.role !== role) {
        return <Navigate to="/" replace />;
    }

    return children;
};

const Home = () => {
    const { user, loading } = useAuth();

    if (loading) {
        return <div className="dashboard-loading">Loading...</div>;
    }

    if (!user) {
        return <Navigate to="/login" replace />;
    }

    if (user.role === "ADMIN") {
        return <Navigate to="/admin" replace />;
    }

    return <Navigate to="/customer" replace />;
};

const App = () => {
    return (
        <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />

            <Route
                path="/admin"
                element={
                    <ProtectedRoute role="ADMIN">
                        <AdminLayout />
                    </ProtectedRoute>
                }
            >
                <Route index element={<AdminDashboard />} />
                <Route path="quick-sale" element={<QuickSale />} />
                <Route path="billing" element={<Billing />} />
                <Route path="invoices" element={<Invoices />} />
                <Route path="products" element={<Products />} />
                <Route path="purchases" element={<Purchases />} />
                <Route path="sales" element={<Sales />} />
                <Route path="customers" element={<Customers />} />
                <Route path="customers/:id" element={<CustomerProfile />} />
                <Route path="payments" element={<Payments />} />
                <Route path="expenses" element={<Expenses />} />
                <Route path="analytics" element={<Analytics />} />
                <Route path="reports" element={<Reports />} />
                <Route path="chat" element={<Chat />} />
                <Route path="notifications" element={<Notifications />} />
                <Route path="admins" element={<Admins />} />
                <Route path="activity-logs" element={<ActivityLogs />} />
                <Route path="profile" element={<Profile />} />
                <Route path="settings" element={<ShopSettings />} />
            </Route>

            <Route
                path="/customer"
                element={
                    <ProtectedRoute role="CUSTOMER">
                        <CustomerDashboard />
                    </ProtectedRoute>
                }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
    );
};

export default App;
