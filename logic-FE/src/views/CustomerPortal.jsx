import React, { useEffect, useState, useCallback } from "react";
import { useNavigate, Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Package,
  ShieldCheck,
  Receipt,
  ExternalLink,
  LogOut,
  Clock,
  CheckCircle2,
  Server,
  Globe,
  ShoppingBag,
  Loader2,
  RefreshCw,
  Printer,
  Calendar,
  Layers,
  QrCode,
} from "lucide-react";
import { toast, Toaster } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { printTaxInvoice } from "@/lib/printInvoice";
import UpiQrCode from "@/components/UpiQrCode";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export default function CustomerPortal() {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const navigate = useNavigate();
  const { user, token, loading: authLoading, isAuthenticated, logout } = useAuth();

  const [tab, setTab] = useState("products"); // 'products' | 'infra' | 'invoices'
  const [fetching, setFetching] = useState(true);

  const [metrics, setMetrics] = useState({
    active_services: 0,
    expiring_domains: 0,
    pending_setup_tickets: 0,
    active_demos: 0,
  });
  const [softwareLicenses, setSoftwareLicenses] = useState([]);
  const [hostingServers, setHostingServers] = useState([]);
  const [domains, setDomains] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [activeQrInvoiceId, setActiveQrInvoiceId] = useState(null);
  const [qrLoadingId, setQrLoadingId] = useState(null);
  const [verifyingOrderId, setVerifyingOrderId] = useState(null);

  const loadPortalData = useCallback(async (showSpinner = true) => {
    if (!token) return;
    if (showSpinner) setFetching(true);
    try {
      const headers = {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      };

      const [dashRes, svcRes, invRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/v1/customer/dashboard`, { headers }),
        fetch(`${API_BASE_URL}/api/v1/customer/services`, { headers }),
        fetch(`${API_BASE_URL}/api/v1/customer/invoices`, { headers }),
      ]);

      if (dashRes.status === 401 || svcRes.status === 401) {
        logout();
        navigate("/login?redirect=/portal", { replace: true });
        return;
      }

      if (dashRes.ok) {
        const dashData = await dashRes.json();
        if (dashData.metrics) setMetrics(dashData.metrics);
      }
      if (svcRes.ok) {
        const svcData = await svcRes.json();
        setSoftwareLicenses(svcData.software_licenses || []);
        setHostingServers(svcData.hosting_and_servers || []);
        setDomains(svcData.domains || []);
      }
      if (invRes.ok) {
        const invData = await invRes.json();
        setInvoices(invData.invoices || []);
      }
    } catch (err) {
      console.error("Failed to load customer portal:", err);
      toast.error("Could not load your portal data. Ensure backend server is running.");
    } finally {
      setFetching(false);
    }
  }, [token, logout, navigate]);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      navigate("/login?redirect=/portal", { replace: true });
      return;
    }
    if (!authLoading && isAuthenticated) {
      let active = true;
      Promise.resolve().then(() => {
        if (active) loadPortalData(false);
      });
      return () => {
        active = false;
      };
    }
  }, [authLoading, isAuthenticated, navigate, loadPortalData]);

  const handleLogout = () => {
    logout();
    toast.success("Signed out successfully.");
    navigate("/login");
  };

  const handleToggleOrGenerateQr = async (inv, forceRefresh = false) => {
    if (!forceRefresh && inv.qr_code_data && activeQrInvoiceId === inv.id) {
      setActiveQrInvoiceId(null);
      return;
    }
    if (!forceRefresh && inv.qr_code_data) {
      setActiveQrInvoiceId(inv.id);
      return;
    }

    setQrLoadingId(inv.id);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/invoices/generate-qr`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          invoice_id: inv.id,
          order_id: inv.order_id,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Could not generate UPI QR.");
      }

      setInvoices((prev) =>
        prev.map((item) =>
          item.id === inv.id
            ? {
                ...item,
                qr_code_data: data.upi_qr,
                qr_expires_at: data.expires_at,
              }
            : item
        )
      );
      setActiveQrInvoiceId(inv.id);
      toast.success("UPI Payment QR generated!");
    } catch (err) {
      toast.error(err.message || "Failed to generate QR.");
    } finally {
      setQrLoadingId(null);
    }
  };

  const handleVerifyInvoicePayment = async (inv) => {
    if (!inv.order_id) return;
    setVerifyingOrderId(inv.order_id);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/v1/orders/${inv.order_id}/verify-payment`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({}),
        }
      );
      const data = await res.json();
      if (data.success && data.status === "paid") {
        toast.success("Payment confirmed! Product license activated.");
        setActiveQrInvoiceId(null);
        loadPortalData(true);
      } else {
        toast.info(data.message || "Payment is still pending confirmation.");
      }
    } catch (err) {
      toast.error(err.message || "Could not check payment status.");
    } finally {
      setVerifyingOrderId(null);
    }
  };

  const formatDate = (iso) => {
    if (!iso) return "—";
    return new Date(iso).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const formatINR = (val) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(Number(val) || 0);

  if (authLoading || !isAuthenticated) {
    return (
      <div className="min-h-screen pt-36 flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-[#007AFF] animate-spin" />
      </div>
    );
  }

  return (
    <div data-testid="customer-portal-page" className="min-h-screen pt-28 pb-24">
      <section className="max-w-7xl mx-auto px-6 sm:px-10 space-y-8">
        {/* Top Welcome & Account Banner */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className={`rounded-3xl border p-6 sm:p-8 ${
            isDark
              ? "bg-gradient-to-br from-[#007AFF]/15 via-[#0a1628]/90 to-[#050a14] border-white/10"
              : "bg-white border-slate-200"
          }`}
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#007AFF]/30 bg-[#007AFF]/10 text-[#007AFF] text-[11px] font-bold uppercase tracking-wider mb-3">
                <ShieldCheck className="w-3.5 h-3.5" /> Verified Customer Portal
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                Welcome, {user?.name || "Customer"}
              </h1>
              <p className="text-sm text-slate-400 mt-1">
                {user?.company_name ? `${user.company_name} • ` : ""}
                {user?.email}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => loadPortalData(true)}
                disabled={fetching}
                className="px-3.5 py-3 rounded-2xl border border-white/10 hover:bg-white/5 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                title="Refresh Portal"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${fetching ? "animate-spin" : ""}`} />
                Refresh
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="px-3.5 py-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </div>
          </div>

          {/* Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-7 pt-6 border-t border-white/10">
            <div className="p-4 rounded-2xl bg-black/25 border border-white/5">
              <span className="text-[11px] text-slate-400">Purchased Products</span>
              <div className="text-2xl font-bold text-[#007AFF] mt-1">
                {softwareLicenses.length}
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-black/25 border border-white/5">
              <span className="text-[11px] text-slate-400">Active Services</span>
              <div className="text-2xl font-bold text-emerald-400 mt-1">
                {metrics.active_services}
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-black/25 border border-white/5">
              <span className="text-[11px] text-slate-400">Pending Setup</span>
              <div className="text-2xl font-bold text-amber-400 mt-1">
                {metrics.pending_setup_tickets}
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-black/25 border border-white/5">
              <span className="text-[11px] text-slate-400">Paid Invoices</span>
              <div className="text-2xl font-bold text-white mt-1">
                {invoices.filter((inv) => inv.status === "paid").length}
              </div>
            </div>
          </div>
        </motion.div>

        {/* Navigation Tabs & Buy CTA */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 p-1 rounded-2xl bg-[#0a1628] border border-white/10">
            <button
              type="button"
              onClick={() => setTab("products")}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
                tab === "products"
                  ? "bg-[#007AFF] text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Package className="w-3.5 h-3.5" /> My Products ({softwareLicenses.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("infra")}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
                tab === "infra"
                  ? "bg-[#007AFF] text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Server className="w-3.5 h-3.5" /> Cloud & Domains (
              {hostingServers.length + domains.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("invoices")}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
                tab === "invoices"
                  ? "bg-[#007AFF] text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Receipt className="w-3.5 h-3.5" /> Invoices ({invoices.length})
            </button>
          </div>

          <Link
            to="/products"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#007AFF] hover:bg-[#0066D9] text-white text-xs font-bold brand-glow transition"
          >
            <ShoppingBag className="w-3.5 h-3.5" /> Buy Another Product
          </Link>
        </div>

        {/* Content Area */}
        {fetching ? (
          <div className="py-20 text-center text-slate-400">
            <Loader2 className="w-8 h-8 text-[#007AFF] animate-spin mx-auto mb-3" />
            <p className="text-sm">Loading your licensed products...</p>
          </div>
        ) : (
          <>
            {/* Tab 1: My Products & Software Licenses */}
            {tab === "products" && (
              <div>
                {softwareLicenses.length === 0 ? (
                  <div className="rounded-3xl border border-white/10 bg-[#0a1628]/70 p-12 text-center">
                    <div className="w-14 h-14 rounded-2xl bg-[#007AFF]/15 text-[#007AFF] grid place-items-center mx-auto mb-4">
                      <Package className="w-7 h-7" />
                    </div>
                    <h3 className="text-xl font-bold">No Purchased Products Yet</h3>
                    <p className="text-sm text-slate-400 mt-2 max-w-md mx-auto">
                      Once you purchase Logic ERP, Fuel Management Suite, or any enterprise solution, your active software licenses and modules will appear here.
                    </p>
                    <Link
                      to="/products"
                      className="mt-6 inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#007AFF] hover:bg-[#0066D9] text-white text-xs font-bold brand-glow transition"
                    >
                      <ShoppingBag className="w-4 h-4" /> Browse Products & Pricing
                    </Link>
                  </div>
                ) : (
                  <div className="grid md:grid-cols-2 gap-5">
                    {softwareLicenses.map((svc) => {
                      const isActive = svc.status === "active";
                      const modules = Array.isArray(svc.modules_json)
                        ? svc.modules_json
                        : [];

                      return (
                        <div
                          key={svc.id}
                          className="rounded-3xl border border-white/10 bg-[#0a1628]/80 p-6 sm:p-7 flex flex-col justify-between space-y-5 hover:border-[#007AFF]/40 transition"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-[#007AFF]">
                                  {svc.product?.category || "Enterprise Software"}
                                </span>
                                <h3 className="text-xl font-bold mt-1">{svc.service_name}</h3>
                              </div>

                              <span
                                className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-full border shrink-0 ${
                                  isActive
                                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                                    : "bg-amber-500/10 border-amber-500/30 text-amber-400"
                                }`}
                              >
                                {isActive ? (
                                  <>
                                    <CheckCircle2 className="w-3.5 h-3.5" /> Active License
                                  </>
                                ) : (
                                  <>
                                    <Clock className="w-3.5 h-3.5" /> Provisioning Setup
                                  </>
                                )}
                              </span>
                            </div>

                            {/* Domain / Instance Details */}
                            <div className="mt-4 p-3.5 rounded-2xl bg-black/30 border border-white/5 space-y-2 text-xs">
                              <div className="flex items-center justify-between">
                                <span className="text-slate-400">Instance Domain:</span>
                                <span className="font-mono font-semibold text-white">
                                  {svc.domain_name || "Assigned on setup"}
                                </span>
                              </div>
                              <div className="flex items-center justify-between">
                                <span className="text-slate-400 flex items-center gap-1">
                                  <Calendar className="w-3.5 h-3.5" /> Valid Until:
                                </span>
                                <span className="font-semibold text-emerald-400">
                                  {formatDate(svc.expiry_date)}
                                </span>
                              </div>
                            </div>

                            {/* Modules / Scope */}
                            <div className="mt-4">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5 mb-2">
                                <Layers className="w-3.5 h-3.5 text-[#007AFF]" />{" "}
                                {modules.length > 0
                                  ? `Licensed Modules (${modules.length})`
                                  : "Turnkey All-Inclusive Suite"}
                              </span>
                              {modules.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                  {modules.map((m) => (
                                    <span
                                      key={m}
                                      className="px-2.5 py-1 rounded-lg bg-[#007AFF]/15 border border-[#007AFF]/25 text-[#007AFF] text-[11px] font-bold"
                                    >
                                      ✓ {m}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-xs text-slate-400">
                                  All core in-house operational modules are included in this license.
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="pt-4 border-t border-white/10 flex items-center justify-between gap-3">
                            {svc.instance_url ? (
                              <a
                                href={svc.instance_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#007AFF] hover:underline"
                              >
                                Launch Instance <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            ) : (
                              <span className="text-xs text-slate-400">
                                Instance setup in progress
                              </span>
                            )}
                            <Link
                              to="/contact"
                              className="text-xs font-semibold text-slate-400 hover:text-white transition"
                            >
                              Request Support →
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Tab 2: Hosting & Domains */}
            {tab === "infra" && (
              <div>
                {hostingServers.length + domains.length === 0 ? (
                  <div className="rounded-3xl border border-white/10 bg-[#0a1628]/70 p-12 text-center">
                    <Globe className="w-10 h-10 text-slate-500 mx-auto mb-3" />
                    <h3 className="text-lg font-bold">No Cloud Hosting or Domains</h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Infrastructure add-ons (Managed Domains & Cloud Servers) purchased during checkout appear here.
                    </p>
                  </div>
                ) : (
                  <div className="grid md:grid-cols-2 gap-5">
                    {[...hostingServers, ...domains].map((svc) => (
                      <div
                        key={svc.id}
                        className="rounded-3xl border border-white/10 bg-[#0a1628]/80 p-6 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            {svc.service_type === "domain" ? (
                              <Globe className="w-5 h-5 text-[#007AFF]" />
                            ) : (
                              <Server className="w-5 h-5 text-[#007AFF]" />
                            )}
                            <h3 className="font-bold text-base">{svc.service_name}</h3>
                          </div>
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400">
                            {svc.status === "active" ? "Active" : "Provisioning"}
                          </span>
                        </div>
                        <div className="text-xs text-slate-300 font-mono">
                          {svc.domain_name}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Renewal Date: {formatDate(svc.expiry_date)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Tab 3: Invoices */}
            {tab === "invoices" && (
              <div>
                {invoices.length === 0 ? (
                  <div className="rounded-3xl border border-white/10 bg-[#0a1628]/70 p-12 text-center">
                    <Receipt className="w-10 h-10 text-slate-500 mx-auto mb-3" />
                    <h3 className="text-lg font-bold">No Invoices Found</h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Official GST tax invoices for your completed purchases will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {invoices.map((inv) => {
                      const isPaid = inv.status === "paid";
                      const isQrOpen = activeQrInvoiceId === inv.id;

                      return (
                        <div
                          key={inv.id}
                          className="rounded-2xl border border-white/10 bg-[#0a1628]/80 p-5 sm:p-6 space-y-4"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2.5 flex-wrap">
                                <span className="font-mono font-bold text-sm text-[#007AFF]">
                                  {inv.invoice_number}
                                </span>
                                <span
                                  className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                                    isPaid
                                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                                      : "bg-amber-500/10 border-amber-500/30 text-amber-400"
                                  }`}
                                >
                                  {inv.status}
                                </span>
                                {inv.order?.order_number && (
                                  <span className="text-xs text-slate-400 font-mono">
                                    Order: {inv.order.order_number}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-400">
                                {isPaid ? (
                                  <>
                                    Paid on {formatDate(inv.paid_at || inv.created_at)} via{" "}
                                    {inv.payment_method || "ICICI Payment Gateway"}
                                  </>
                                ) : (
                                  <>
                                    Generated on {formatDate(inv.created_at)} • Awaiting UPI / Gateway Payment
                                  </>
                                )}
                              </p>
                              {inv.order?.items?.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 pt-2">
                                  {inv.order.items.map((it) => (
                                    <span
                                      key={it.id}
                                      className="text-[10px] px-2 py-0.5 rounded bg-white/5 border border-white/10 text-slate-300"
                                    >
                                      {it.item_name}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center sm:flex-col sm:items-end justify-between gap-2 shrink-0">
                              <div className="text-right">
                                <div
                                  className={`text-lg font-bold ${
                                    isPaid ? "text-emerald-400" : "text-amber-400"
                                  }`}
                                >
                                  {formatINR(inv.total_amount)}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  Incl. GST ({formatINR(inv.tax_amount)})
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                {!isPaid && (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleOrGenerateQr(inv)}
                                    disabled={qrLoadingId === inv.id}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#007AFF] hover:bg-[#0066D9] text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                                  >
                                    {qrLoadingId === inv.id ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <QrCode className="w-3.5 h-3.5" />
                                    )}
                                    {isQrOpen ? "Hide QR" : "Scan & Pay QR"}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    printTaxInvoice({
                                      invoiceNumber: inv.invoice_number,
                                      orderNumber: inv.order?.order_number,
                                      status: inv.status,
                                      paidAt: inv.paid_at || inv.created_at,
                                      paymentMethod: inv.payment_method,
                                      transactionId: inv.payment_gateway_id,
                                      subtotal: inv.amount,
                                      taxAmount: inv.tax_amount,
                                      totalAmount: inv.total_amount,
                                      qrCodeData: inv.qr_code_data,
                                      items: inv.order?.items || [],
                                      customer: user || {},
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 hover:bg-white/10 text-xs font-semibold transition cursor-pointer"
                                >
                                  <Printer className="w-3.5 h-3.5" /> Print
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Expandable Live UPI Payment QR Panel for Unpaid Invoices */}
                          {!isPaid && isQrOpen && inv.qr_code_data && (
                            <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center gap-5 bg-black/25 rounded-2xl p-4">
                              <UpiQrCode value={inv.qr_code_data} size={150} />
                              <div className="flex-1 text-center sm:text-left space-y-2">
                                <div className="text-xs font-bold text-[#007AFF] uppercase tracking-wider">
                                  Scan to Pay Exact Invoice Amount
                                </div>
                                <div className="text-xl font-extrabold text-white">
                                  {formatINR(inv.total_amount)}
                                </div>
                                <p className="text-xs text-slate-400">
                                  Scan with GPay, PhonePe, Paytm, or any UPI app. Order Ref:{" "}
                                  <span className="font-mono text-slate-200">
                                    {inv.order?.order_number || inv.invoice_number}
                                  </span>
                                </p>
                                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                                  <a
                                    href={inv.qr_code_data}
                                    className="px-3.5 py-2 rounded-xl border border-[#007AFF]/40 bg-[#007AFF]/10 hover:bg-[#007AFF]/20 text-[#007AFF] text-xs font-bold inline-flex items-center gap-1.5 transition"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" /> Open UPI App
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleOrGenerateQr(inv, true)}
                                    disabled={qrLoadingId === inv.id}
                                    className="px-3.5 py-2 rounded-xl border border-white/10 hover:bg-white/10 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
                                  >
                                    <RefreshCw
                                      className={`w-3.5 h-3.5 ${
                                        qrLoadingId === inv.id ? "animate-spin" : ""
                                      }`}
                                    />
                                    Refresh QR
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleVerifyInvoicePayment(inv)}
                                    disabled={verifyingOrderId === inv.order_id}
                                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                                  >
                                    {verifyingOrderId === inv.order_id ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                    )}
                                    Check Payment Status
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </section>

      <Toaster position="top-right" theme={isDark ? "dark" : "light"} />
    </div>
  );
}
