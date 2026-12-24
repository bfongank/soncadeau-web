import { useEffect } from 'react';
import { BrowserRouter as Router, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import AdminLayout from './components/AdminLayout';
import Footer from './components/Footer';
import Navbar from './components/Navbar';
import PageTransition from './components/PageTransition';
import WhatsAppWidget from './components/WhatsAppWidget';
import { BrandProvider } from './contexts/BrandContext';
import { CurrencyProvider } from './contexts/CurrencyContext';
import { UserProvider } from './contexts/UserContext';
import NotFoundPage from './pages/404';
import AboutPage from './pages/AboutPage';
import AccountPage from './pages/AccountPage';
import CartPage from './pages/CartPage';
import CatalogPage from './pages/CatalogPage';
import CheckoutPage from './pages/CheckoutPage';
import ContactPage from './pages/ContactPage';
import FAQPage from './pages/FAQPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import OrderDetailsPage from './pages/OrderDetailsPage';
import OrdersPage from './pages/OrdersPage';
import ProductPage from './pages/ProductPage';
import RegisterPage from './pages/RegisterPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import PaymentPage from './pages/PaymentPage';
import WishlistPage from './pages/WishlistPage';
import AllCustomersPage from './pages/admin/AllCustomersPage';
import AllOrdersPage from './pages/admin/AllOrdersPage';
import AllProductsPage from './pages/admin/AllProductsPage';
import DashboardPage from './pages/admin/DashboardPage';
import PaymentsPage from './pages/admin/PaymentsPage';
import ReviewsPage from './pages/admin/ReviewsPage';
import GameScoresPage from './pages/admin/GameScoresPage';

const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

/** Anciennes adresses /category/:category → catalogue filtré. */
const CategoryRedirect = () => {
  const { category = '' } = useParams();
  return <Navigate to={`/products?category=${encodeURIComponent(category)}`} replace />;
};

function App() {
  return (
    <UserProvider>
      <CurrencyProvider>
       <BrandProvider>
        <Router>
          <ScrollToTop />
          <div className="flex min-h-screen flex-col">
            <Navbar />
            <main className="flex-grow">
             <PageTransition>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/products" element={<CatalogPage />} />
                <Route path="/categories" element={<CatalogPage />} />
                <Route path="/category/:category" element={<CategoryRedirect />} />
                <Route path="/product/:id" element={<ProductPage />} />
                <Route path="/cart" element={<CartPage />} />
                <Route path="/checkout" element={<CheckoutPage />} />
                <Route path="/thank-you" element={<Navigate to="/orders" replace />} />
                <Route path="/orders" element={<OrdersPage />} />
                <Route path="/orders/:id" element={<OrderDetailsPage />} />
                <Route path="/orders/:id/pay" element={<PaymentPage />} />
                <Route path="/wishlist" element={<WishlistPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="/account" element={<AccountPage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/faq" element={<FAQPage />} />
                <Route path="/admin" element={<AdminLayout />}>
                  <Route index element={<DashboardPage />} />
                  <Route path="products" element={<AllProductsPage />} />
                  <Route path="orders" element={<AllOrdersPage />} />
                  <Route path="orders/:id" element={<OrderDetailsPage admin />} />
                  <Route path="payments" element={<PaymentsPage />} />
                  <Route path="reviews" element={<ReviewsPage />} />
                  <Route path="game" element={<GameScoresPage />} />
                  <Route path="customers" element={<AllCustomersPage />} />
                </Route>
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
             </PageTransition>
            </main>
            <Footer />
            <WhatsAppWidget />
          </div>
        </Router>
       </BrandProvider>
      </CurrencyProvider>
    </UserProvider>
  );
}

export default App;
