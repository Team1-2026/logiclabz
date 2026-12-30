"use client";

import "@/styles/App.css";
import { BrowserRouter, StaticRouter, Routes, Route, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { ThemeProvider } from "@/context/ThemeContext";
import { AuthProvider } from "@/context/AuthContext";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Seo from "@/components/Seo";
import Home from "@/views/Home";
import Services from "@/views/Services";
import Products from "@/views/Products";
import Certifications from "@/views/Certifications";
import CertificationDetail from "@/views/CertificationDetail";
import Portfolio from "@/views/Portfolio";
import About from "@/views/About";
import Contact from "@/views/Contact";
import TopLevelTeam from "@/views/TopLevelTeam";
import Terms from "@/views/Terms";
import Privacy from "@/views/Privacy";
import PaymentCallback from "@/views/PaymentCallback";
import CustomerLogin from "@/views/CustomerLogin";
import CustomerPortal from "@/views/CustomerPortal";

const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);
  return null;
};

const RouterWrapper = ({ initialPath, children }) =>
  typeof window === "undefined" ? (
    <StaticRouter location={initialPath}>{children}</StaticRouter>
  ) : (
    <BrowserRouter>{children}</BrowserRouter>
  );

function App({ initialPath = "/" }) {
  return (
    <ThemeProvider>
      <AuthProvider>
        <div className="App relative min-h-screen bg-background text-foreground">
          <RouterWrapper initialPath={initialPath}>
            <Seo />
            <ScrollToTop />
            <Navbar />
            <main>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/services" element={<Services />} />
                <Route path="/products" element={<Products />} />
                <Route path="/certifications" element={<Certifications />} />
                <Route path="/certifications/:slug" element={<CertificationDetail />} />
                <Route path="/portfolio" element={<Portfolio />} />
                <Route path="/about" element={<About />} />
                <Route path="/top-level-team" element={<TopLevelTeam />} />
                <Route path="/marketing-team" element={<TopLevelTeam />} />
                <Route path="/contact" element={<Contact />} />
                <Route path="/terms" element={<Terms />} />
                <Route path="/privacy" element={<Privacy />} />
                <Route path="/payment/callback" element={<PaymentCallback />} />
                <Route path="/login" element={<CustomerLogin />} />
                <Route path="/portal" element={<CustomerPortal />} />
                <Route path="*" element={<Home />} />
              </Routes>
            </main>
            <Footer />
          </RouterWrapper>
        </div>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;