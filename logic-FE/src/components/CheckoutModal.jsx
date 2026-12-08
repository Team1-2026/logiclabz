import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  ShieldCheck,
  CheckCircle2,
  CreditCard,
  Printer,
  ArrowRight,
  Loader2,
  Server,
  Globe,
  CheckSquare,
  Square,
  Layers,
  Fuel,
  QrCode,
  RefreshCw,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { printTaxInvoice } from "@/lib/printInvoice";
import UpiQrCode from "@/components/UpiQrCode";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

// Fallback module schema for Logic ERP if API is unreachable
const DEFAULT_ERP_MODULES = [
  {
    code: "ACCOUNTING",
    name: "Accounting & GST Ledger",
    description: "Complete financial ledger, journal entries, balance sheet & GST filing export",
    price: 2500,
    is_mandatory: false,
  },
  {
    code: "INVENTORY",
    name: "Inventory & Multi-Warehouse",
    description: "Real-time stock alerts, inter-branch transfers & barcode tracking",
    price: 2000,
    is_mandatory: false,
  },
  {
    code: "PURCHASES",
    name: "Purchases & Vendor POs",
    description: "Purchase requisition, GRN (Goods Receipt Note) and vendor payables",
    price: 2500,
    is_mandatory: false,
  },
  {
    code: "SALES_POS",
    name: "Point of Sale (POS) & Billing",
    description: "Fast checkout billing, receipt thermal printing and retail barcode scan",
    price: 1500,
    is_mandatory: false,
  },
  {
    code: "HR_PAYROLL",
    name: "HR & Payroll Management",
    description: "Staff attendance, leave tracking, automated salary slips and PF/ESI calculations",
    price: 2500,
    is_mandatory: false,
  },
  {
    code: "CRM_LEADS",
    name: "CRM & Lead Automation",
    description: "Omnichannel lead capture (Meta, Google, WhatsApp), pipeline stages & sales routing",
    price: 2000,
    is_mandatory: false,
  },
  {
    code: "BATCH_EXPIRY",
    name: "Batch Management & Expiry Tracking",
    description: "Production batch number tracking, expiry date alerts and lot control",
    price: 1500,
    is_mandatory: false,
  },
];

export default function CheckoutModal({ product, isOpen, onClose }) {
  const { theme } = useTheme();
  const { user, token, isAuthenticated, setSession } = useAuth();
  const navigate = useNavigate();
  const isDark = theme === "dark";

  const [step, setStep] = useState("config"); // 'config' | 'qr' | 'success'
  const [loading, setLoading] = useState(false);
  const [paymentMode, setPaymentMode] = useState("icici_pg"); // 'icici_pg' | 'upi_qr'
  const [qrInfo, setQrInfo] = useState(null);
  const [verifyingQr, setVerifyingQr] = useState(false);
  const [refreshingQr, setRefreshingQr] = useState(false);

  // Modular vs Standalone Detection
  const isModular =
    product?.type === "modular" ||
    product?.slug === "logic-erp" ||
    product?.slug === "enterprise-erp" ||
    (Array.isArray(product?.modules_schema) && product.modules_schema.length > 0);

  const availableModules =
    Array.isArray(product?.modules_schema) && product.modules_schema.length > 0
      ? product.modules_schema
      : isModular
      ? DEFAULT_ERP_MODULES
      : [];

  // Module Selection State (default to first 3 modules)
  const [selectedModules, setSelectedModules] = useState([
    "ACCOUNTING",
    "INVENTORY",
    "SALES_POS",
  ]);

  // User Tier / User Count Selection
  const [userTier, setUserTier] = useState("starter"); // 'starter' (5) | 'growth' (15) | 'enterprise' (50)
  const [userCount, setUserCount] = useState(5);

  // Form Fields
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [gstin, setGstin] = useState("");
  const [portalPassword, setPortalPassword] = useState("");
  const [customerNotes] = useState("");

  // Add-ons
  const [includeDomain, setIncludeDomain] = useState(false);
  const [includeHosting, setIncludeHosting] = useState(false);

  // Order Result
  const [orderData, setOrderData] = useState(null);
  const [provisionedInfo, setProvisionedInfo] = useState(null);

  // Reset when a different product is opened
  const productSlug = product?.slug;
  useEffect(() => {
    if (!productSlug) return;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      if (isModular) {
        setSelectedModules(["ACCOUNTING", "INVENTORY", "SALES_POS"]);
      } else {
        setSelectedModules([]);
      }
      setUserTier("starter");
      setUserCount(5);
      setPaymentMode("icici_pg");
      setQrInfo(null);
      setStep("config");
    });
    return () => {
      active = false;
    };
  }, [productSlug, isModular]);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setName((prev) => prev || user.name || "");
      setEmail((prev) => prev || user.email || "");
      setPhone((prev) => prev || user.phone || "");
      setCompanyName((prev) => prev || user.company_name || "");
      setGstin((prev) => prev || user.gstin || "");
    });
    return () => {
      active = false;
    };
  }, [isAuthenticated, user, isOpen]);

  if (!isOpen || !product) return null;

  // Calculation logic
  const basePrice = Number(product.base_price) || 15000;
  const setupCharge = Number(product.setup_charge) || (product.slug === "logic-erp" ? 5000 : 2500);

  // Module pricing calculation
  const modulesPrice = isModular
    ? availableModules
        .filter((m) => selectedModules.includes(m.code))
        .reduce((sum, m) => sum + (Number(m.price) || 0), 0)
    : 0;

  // User seat tier pricing
  let userTierPrice = 0;
  if (userTier === "growth") userTierPrice = 3000;
  else if (userTier === "enterprise") userTierPrice = 8000;
  else if (userCount > 5) userTierPrice = (userCount - 5) * 600;

  const domainPrice = includeDomain ? 999 : 0;
  const hostingPrice = includeHosting ? 8000 : 0;

  const subtotal =
    basePrice + setupCharge + modulesPrice + userTierPrice + domainPrice + hostingPrice;
  const taxAmount = Math.round(subtotal * 0.18);
  const totalAmount = subtotal + taxAmount;

  const formatINR = (val) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(val);

  const toggleModule = (code) => {
    setSelectedModules((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const selectAllModules = () => {
    setSelectedModules(availableModules.map((m) => m.code));
  };

  const clearAllModules = () => {
    setSelectedModules([]);
  };

  const handleSubmitOrder = async (e) => {
    e.preventDefault();

    if (!name.trim() || !email.trim() || !phone.trim()) {
      toast.error("Please fill in your Full Name, Work Email, and Phone number.");
      return;
    }

    setLoading(true);

    try {
      const checkoutPayload = {
        customer: {
          name: name.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          company_name: companyName.trim() || `${name}'s Organization`,
          gstin: gstin.trim().toUpperCase(),
          ...(portalPassword.trim() ? { password: portalPassword.trim() } : {}),
        },
        items: [
          {
            slug: product.slug,
            product_id: product.id,
            selected_modules: isModular ? selectedModules : [],
            user_tier: userTier,
            user_count: userCount,
          },
        ],
        domain_addon: {
          selected: includeDomain,
          name: `${(companyName || "mycompany").toLowerCase().replace(/[^a-z0-9]/g, "")}.com`,
        },
        hosting_addon: {
          selected: includeHosting,
        },
        payment_mode: paymentMode,
        customer_notes: customerNotes,
      };

      const requestHeaders = {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };

      const initiateRes = await fetch(`${API_BASE_URL}/api/v1/checkout/initiate`, {
        method: "POST",
        headers: requestHeaders,
        body: JSON.stringify(checkoutPayload),
      });

      if (!initiateRes.ok) {
        const errorData = await initiateRes.json().catch(() => ({}));
        throw new Error(errorData.message || "Failed to initiate checkout");
      }

      const initiateData = await initiateRes.json();
      setOrderData(initiateData.order);

      const companySlug = (companyName || name).toLowerCase().replace(/[^a-z0-9]/g, "");
      const instanceDomain = `${companySlug}.${product.slug === "logic-erp" ? "erplogic.com" : "cloudlogic.com"}`;
      const generatedInvoiceNo =
        initiateData.invoice?.invoice_number ||
        `INV-${new Date().getFullYear()}-000${initiateData.order.id}`;

      if (paymentMode === "upi_qr") {
        const upiQr = initiateData.qr?.upi_qr || initiateData.invoice?.qr_code_data;
        if (!upiQr) {
          throw new Error(initiateData.qr?.message || "Could not generate UPI QR code.");
        }
        setProvisionedInfo({
          instanceUrl: `https://${instanceDomain}`,
          invoiceNumber: generatedInvoiceNo,
        });
        setQrInfo({
          upi_qr: upiQr,
          expires_at: initiateData.qr?.expires_at || initiateData.invoice?.qr_expires_at,
          is_simulated: initiateData.qr?.is_simulated === true,
        });
        setStep("qr");
        toast.success("UPI Payment QR generated for your invoice!");
        return;
      }

      // Complete payment via sandbox simulation or live ICICI redirect
      const isSimulated = initiateData.payment?.is_simulated === true;

      if (isSimulated) {
        const callbackPayload = {
          status: "SUCCESS",
          order_id: initiateData.order.id,
          order_number: initiateData.order.order_number,
          txnid: `ICICI_${Date.now()}`,
          is_simulated: "1",
        };

        const callbackRes = await fetch(`${API_BASE_URL}/api/v1/payment/callback`, {
          method: "POST",
          headers: requestHeaders,
          body: JSON.stringify(callbackPayload),
        });

        const callbackData = await callbackRes.json();

        if (callbackData.token && callbackData.user) {
          setSession(callbackData.token, callbackData.user);
        }

        setProvisionedInfo({
          instanceUrl: `https://${instanceDomain}`,
          invoiceNumber:
            callbackData.order?.invoice?.invoice_number || generatedInvoiceNo,
        });

        setStep("success");
        toast.success("Payment verified! Subscription activated successfully.");
      } else if (initiateData.payment?.redirect_url) {
        window.location.href = initiateData.payment.redirect_url;
      } else {
        throw new Error(
          initiateData.payment?.message ||
            "Unable to initiate payment with ICICI Bank Gateway."
        );
      }
    } catch (err) {
      console.error("Checkout error:", err);
      toast.error(err.message || "Checkout could not be completed.");
    } finally {
      setLoading(false);
    }
  };

  const handleRefreshQr = async () => {
    if (!orderData?.id) return;
    setRefreshingQr(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/invoices/generate-qr`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ order_id: orderData.id }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to refresh QR");
      }
      setQrInfo({
        upi_qr: data.upi_qr,
        expires_at: data.expires_at,
        is_simulated: data.is_simulated === true,
      });
      toast.success("QR code refreshed!");
    } catch (err) {
      toast.error(err.message || "Unable to refresh QR code.");
    } finally {
      setRefreshingQr(false);
    }
  };

  const handleVerifyQrPayment = async () => {
    if (!orderData?.id) return;
    setVerifyingQr(true);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/v1/orders/${orderData.id}/verify-payment`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            is_simulated: qrInfo?.is_simulated ? "1" : "0",
          }),
        }
      );
      const data = await res.json();
      if (data.success && data.status === "paid") {
        if (data.token && data.user) {
          setSession(data.token, data.user);
        }
        setStep("success");
        toast.success("UPI payment confirmed! Subscription activated.");
      } else {
        toast.info(
          data.message ||
            "Payment not confirmed yet. Complete the UPI payment and click Verify again."
        );
      }
    } catch (err) {
      toast.error(err.message || "Failed to verify payment status.");
    } finally {
      setVerifyingQr(false);
    }
  };

  const handlePrintModalInvoice = (qrData = null, invoiceStatus = "PAID") => {
    const lineItems = [
      { item_name: `${product.title} (Base Annual License)`, unit_price: basePrice },
    ];
    if (setupCharge > 0) {
      lineItems.push({
        item_name: `${product.title} (One-Time Setup & Onboarding Fee)`,
        unit_price: setupCharge,
      });
    }
    if (isModular) {
      availableModules
        .filter((m) => selectedModules.includes(m.code))
        .forEach((m) => {
          lineItems.push({ item_name: `Module: ${m.name}`, unit_price: m.price });
        });
    }
    if (userTierPrice > 0) {
      lineItems.push({
        item_name: `Active User Seat Pack (Up to ${userCount} users)`,
        unit_price: userTierPrice,
      });
    }
    if (includeDomain) {
      lineItems.push({ item_name: "Managed Custom Domain Setup", unit_price: domainPrice });
    }
    if (includeHosting) {
      lineItems.push({
        item_name: "Dedicated High-Speed Cloud Server",
        unit_price: hostingPrice,
      });
    }

    printTaxInvoice({
      invoiceNumber: provisionedInfo?.invoiceNumber,
      orderNumber: orderData?.order_number,
      status: invoiceStatus,
      paymentMethod: paymentMode === "upi_qr" ? "ICICI UPI QR" : "ICICI Bank Payment Gateway",
      subtotal: orderData?.subtotal ?? subtotal,
      taxAmount: orderData?.tax ?? taxAmount,
      totalAmount: orderData?.total ?? totalAmount,
      qrCodeData: qrData,
      items: lineItems,
      customer: {
        name,
        company_name: companyName,
        email,
        phone,
        gstin,
      },
    });
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/80 backdrop-blur-md transition-opacity"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 20 }}
          transition={{ duration: 0.25 }}
          className={`relative w-full max-w-3xl rounded-3xl border shadow-2xl overflow-hidden z-10 my-6 ${
            isDark
              ? "bg-[#0B0F19] border-white/10 text-white"
              : "bg-white border-slate-200 text-slate-900"
          }`}
        >
          {/* Header Bar */}
          <div
            className={`flex items-center justify-between px-6 sm:px-8 py-5 border-b ${
              isDark ? "border-white/10 bg-[#0F172A]/80" : "border-slate-100 bg-slate-50"
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#007AFF]/15 text-[#007AFF] grid place-items-center font-bold">
                {isModular ? <Layers className="w-5 h-5" /> : <Fuel className="w-5 h-5" />}
              </div>
              <div>
                <h3 className="text-lg font-bold tracking-tight">
                  {step === "success"
                    ? "Order Confirmed & Provisioned!"
                    : `Configure & Purchase ${product.title}`}
                </h3>
                <div className="flex items-center gap-2 mt-0.5">
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                      isModular
                        ? "text-[#007AFF] border-[#007AFF]/30 bg-[#007AFF]/10"
                        : "text-emerald-400 border-emerald-500/30 bg-emerald-500/10"
                    }`}
                  >
                    {isModular ? "Modular Software Architecture" : "Turnkey In-House Standalone Suite"}
                  </span>
                </div>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-2 rounded-full hover:bg-slate-500/15 text-slate-400 hover:text-white transition"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Modal Body */}
          <div className="p-6 sm:p-8 max-h-[82vh] overflow-y-auto space-y-7">
            {step === "config" && (
              <form onSubmit={handleSubmitOrder} className="space-y-7">
                {/* 1. Base Product & Architecture Banner */}
                <div
                  className={`p-5 rounded-2xl border ${
                    isDark ? "bg-[#131C31] border-white/5" : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <div className="flex items-start justify-between flex-wrap gap-3">
                    <div>
                      <h4 className={`text-base font-bold ${isDark ? "text-white" : "text-slate-900"}`}>{product.title}</h4>
                      <p className="text-xs text-slate-400 mt-1 max-w-lg leading-relaxed">
                        {product.description}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-xl font-bold text-[#007AFF]">
                        {formatINR(basePrice)}
                      </div>
                      <div className="text-[11px] text-slate-400">Base Annual License</div>
                    </div>
                  </div>
                </div>

                {/* 2. Modular vs In-House Configurator */}
                {isModular ? (
                  <div>
                    <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          1. Select Modules (Custom Modular Pricing)
                        </h4>
                        <p className="text-[11px] text-slate-400">
                          Choose only the specific departmental modules your organization requires.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={selectAllModules}
                          className="text-[11px] font-semibold text-[#007AFF] hover:underline"
                        >
                          Select All
                        </button>
                        <span className="text-slate-600">•</span>
                        <button
                          type="button"
                          onClick={clearAllModules}
                          className="text-[11px] font-semibold text-slate-400 hover:text-white"
                        >
                          Deselect All
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {availableModules.map((mod) => {
                        const isChecked = selectedModules.includes(mod.code);
                        return (
                          <div
                            key={mod.code}
                            onClick={() => toggleModule(mod.code)}
                            className={`p-3.5 rounded-xl border cursor-pointer transition flex items-start gap-3 select-none ${
                              isChecked
                                ? "border-[#007AFF] bg-[#007AFF]/10 shadow-sm"
                                : isDark
                                ? "border-white/5 bg-[#131C31]/50 hover:border-white/15"
                                : "border-slate-200 bg-white hover:border-slate-300"
                            }`}
                          >
                            <div className="mt-0.5 text-[#007AFF]">
                              {isChecked ? (
                                <CheckSquare className="w-4 h-4 text-[#007AFF]" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-500" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-1">
                                <span className={`text-xs font-bold truncate ${isDark ? "text-white" : "text-slate-900"}`}>
                                  {mod.name}
                                </span>
                                <span className="text-xs font-bold text-amber-400 shrink-0">
                                  +{formatINR(mod.price)}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                                {mod.description}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  /* Standalone In-House Project Banner (Pump Management Suite) */
                  <div
                    className={`p-5 rounded-2xl border ${
                      isDark
                        ? "bg-emerald-950/20 border-emerald-500/30"
                        : "bg-emerald-50 border-emerald-200"
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 grid place-items-center shrink-0 mt-0.5">
                        <CheckCircle2 className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-emerald-400">
                          In-House Turnkey Suite — All Modules Included
                        </h4>
                        <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                          This is an in-house operating system designed as a complete, all-inclusive deployment. No separate modular picking is required.
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300">
                            ✓ Multi-Nozzle Fuel Sales (HSD, MS, XP, XG)
                          </span>
                          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300">
                            ✓ Daily Opening & Closing Meter Readings
                          </span>
                          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300">
                            ✓ UPI, Card & Cash Reconciliation
                          </span>
                          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300">
                            ✓ Underground Tank Dip Density Tracking
                          </span>
                          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300">
                            ✓ Cashier Shift Handover & Shortage Settlement
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 3. User Seat / User Tier Selection */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                    2. Select Active User Seats
                  </h4>
                  <p className="text-[11px] text-slate-400 mb-3">
                    Choose the licensed team size for concurrent operator and staff logins.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* Starter */}
                    <div
                      onClick={() => {
                        setUserTier("starter");
                        setUserCount(5);
                      }}
                      className={`p-4 rounded-2xl border cursor-pointer transition select-none ${
                        userTier === "starter"
                          ? "border-[#007AFF] bg-[#007AFF]/10 ring-1 ring-[#007AFF]"
                          : isDark
                          ? "border-white/5 bg-[#131C31]/50 hover:border-white/20"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className={`flex items-center justify-between text-xs font-bold mb-1 ${isDark ? "text-white" : "text-slate-900"}`}>
                        <span>Starter Pack</span>
                        <span className="text-[#007AFF]">Included</span>
                      </div>
                      <div className={`text-lg font-bold ${isDark ? "text-white" : "text-slate-900"}`}>1–5 Users</div>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Included in standard base annual license.
                      </p>
                    </div>

                    {/* Growth */}
                    <div
                      onClick={() => {
                        setUserTier("growth");
                        setUserCount(15);
                      }}
                      className={`p-4 rounded-2xl border cursor-pointer transition select-none ${
                        userTier === "growth"
                          ? "border-[#007AFF] bg-[#007AFF]/10 ring-1 ring-[#007AFF]"
                          : isDark
                          ? "border-white/5 bg-[#131C31]/50 hover:border-white/20"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className={`flex items-center justify-between text-xs font-bold mb-1 ${isDark ? "text-white" : "text-slate-900"}`}>
                        <span>Growth Pack</span>
                        <span className="text-amber-400">+ ₹3,000 / yr</span>
                      </div>
                      <div className={`text-lg font-bold ${isDark ? "text-white" : "text-slate-900"}`}>Up to 15 Users</div>
                      <p className="text-[11px] text-slate-400 mt-1">
                        For growing departmental teams & operators.
                      </p>
                    </div>

                    {/* Enterprise */}
                    <div
                      onClick={() => {
                        setUserTier("enterprise");
                        setUserCount(50);
                      }}
                      className={`p-4 rounded-2xl border cursor-pointer transition select-none ${
                        userTier === "enterprise"
                          ? "border-[#007AFF] bg-[#007AFF]/10 ring-1 ring-[#007AFF]"
                          : isDark
                          ? "border-white/5 bg-[#131C31]/50 hover:border-white/20"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className={`flex items-center justify-between text-xs font-bold mb-1 ${isDark ? "text-white" : "text-slate-900"}`}>
                        <span>Enterprise Pack</span>
                        <span className="text-amber-400">+ ₹8,000 / yr</span>
                      </div>
                      <div className={`text-lg font-bold ${isDark ? "text-white" : "text-slate-900"}`}>Up to 50 Users</div>
                      <p className="text-[11px] text-slate-400 mt-1">
                        High concurrency, multi-location & multi-shift.
                      </p>
                    </div>
                  </div>
                </div>

                {/* 4. Contact & Organization Details */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                    3. Contact & Business Registration
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-300">
                        Full Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Dan Govas"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-sm transition outline-none ${
                          isDark
                            ? "bg-[#131C31] border-white/10 text-white focus:border-[#007AFF]"
                            : "bg-white border-slate-200 text-slate-900 focus:border-[#007AFF]"
                        }`}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-300">
                        Work Email Address <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="email"
                        required
                        placeholder="client@organization.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-sm transition outline-none ${
                          isDark
                            ? "bg-[#131C31] border-white/10 text-white focus:border-[#007AFF]"
                            : "bg-white border-slate-200 text-slate-900 focus:border-[#007AFF]"
                        }`}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-300">
                        Phone / WhatsApp <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="+91 98765 43210"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-sm transition outline-none ${
                          isDark
                            ? "bg-[#131C31] border-white/10 text-white focus:border-[#007AFF]"
                            : "bg-white border-slate-200 text-slate-900 focus:border-[#007AFF]"
                        }`}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-300">
                        Company / Organization
                      </label>
                      <input
                        type="text"
                        placeholder="Logic Enterprises Ltd"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-sm transition outline-none ${
                          isDark
                            ? "bg-[#131C31] border-white/10 text-white focus:border-[#007AFF]"
                            : "bg-white border-slate-200 text-slate-900 focus:border-[#007AFF]"
                        }`}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold mb-1 text-slate-300">
                        GSTIN (Optional — for Official Tax Invoicing)
                      </label>
                      <input
                        type="text"
                        placeholder="32AAAAA0000A1Z5"
                        value={gstin}
                        onChange={(e) => setGstin(e.target.value.toUpperCase())}
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-sm transition outline-none uppercase font-mono ${
                          isDark
                            ? "bg-[#131C31] border-white/10 text-white focus:border-[#007AFF]"
                            : "bg-white border-slate-200 text-slate-900 focus:border-[#007AFF]"
                        }`}
                      />
                    </div>

                    {!isAuthenticated && (
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold mb-1 text-slate-300">
                          Portal Account Password (Optional — create password to log in &amp; view your products)
                        </label>
                        <input
                          type="password"
                          minLength={6}
                          placeholder="Create password (min. 6 characters)"
                          value={portalPassword}
                          onChange={(e) => setPortalPassword(e.target.value)}
                          className={`w-full px-3.5 py-2.5 rounded-xl border text-sm transition outline-none ${
                            isDark
                              ? "bg-[#131C31] border-white/10 text-white focus:border-[#007AFF]"
                              : "bg-white border-slate-200 text-slate-900 focus:border-[#007AFF]"
                          }`}
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* 5. Cloud Infrastructure Add-ons */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                    4. Infrastructure Add-Ons (Optional)
                  </h4>
                  <div className="space-y-2.5">
                    <label
                      className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition ${
                        includeDomain
                          ? "border-[#007AFF] bg-[#007AFF]/10"
                          : isDark
                          ? "border-white/5 bg-[#131C31]/60 hover:border-white/20"
                          : "border-slate-200 bg-slate-50 hover:border-slate-300"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={includeDomain}
                        onChange={(e) => setIncludeDomain(e.target.checked)}
                        className="mt-1 rounded text-[#007AFF] focus:ring-[#007AFF]"
                      />
                      <div className="flex-1">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="flex items-center gap-1.5">
                            <Globe className="w-3.5 h-3.5 text-[#007AFF]" /> Managed Custom Domain Setup
                          </span>
                          <span>+ ₹999 / yr</span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Enterprise DNS, WHOIS privacy, and automated SSL certificate.
                        </p>
                      </div>
                    </label>

                    <label
                      className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition ${
                        includeHosting
                          ? "border-[#007AFF] bg-[#007AFF]/10"
                          : isDark
                          ? "border-white/5 bg-[#131C31]/60 hover:border-white/20"
                          : "border-slate-200 bg-slate-50 hover:border-slate-300"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={includeHosting}
                        onChange={(e) => setIncludeHosting(e.target.checked)}
                        className="mt-1 rounded text-[#007AFF] focus:ring-[#007AFF]"
                      />
                      <div className="flex-1">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="flex items-center gap-1.5">
                            <Server className="w-3.5 h-3.5 text-[#007AFF]" /> Dedicated High-Speed Cloud Server
                          </span>
                          <span>+ ₹8,000 / yr</span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          NVMe isolated cloud environment, automated nightly backups, 99.99% uptime SLA.
                        </p>
                      </div>
                    </label>
                  </div>
                </div>

                {/* 6. Dynamic Itemized Price Breakdown */}
                <div
                  className={`p-4 rounded-2xl border space-y-2 text-xs ${
                    isDark ? "bg-[#0F172A] border-white/10" : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <div className="flex justify-between text-slate-400">
                    <span>Base Annual License:</span>
                    <span className={`font-semibold ${isDark ? "text-white" : "text-slate-900"}`}>{formatINR(basePrice)}</span>
                  </div>

                  {isModular && selectedModules.length > 0 && (
                    <div className="flex justify-between text-slate-400">
                      <span>Selected Modules ({selectedModules.length} active):</span>
                      <span className="font-semibold text-amber-400">+{formatINR(modulesPrice)}</span>
                    </div>
                  )}

                  {userTierPrice > 0 && (
                    <div className="flex justify-between text-slate-400">
                      <span>User Seat Pack ({userCount} users):</span>
                      <span className="font-semibold text-amber-400">+{formatINR(userTierPrice)}</span>
                    </div>
                  )}

                  <div className="flex justify-between text-slate-400">
                    <span>One-Time Setup & Onboarding Fee:</span>
                    <span className={`font-semibold ${isDark ? "text-white" : "text-slate-900"}`}>{formatINR(setupCharge)}</span>
                  </div>

                  {includeDomain && (
                    <div className="flex justify-between text-slate-400">
                      <span>Managed Domain:</span>
                      <span className={`font-semibold ${isDark ? "text-white" : "text-slate-900"}`}>+ ₹999</span>
                    </div>
                  )}

                  {includeHosting && (
                    <div className="flex justify-between text-slate-400">
                      <span>Managed Cloud Hosting:</span>
                      <span className={`font-semibold ${isDark ? "text-white" : "text-slate-900"}`}>+ ₹8,000</span>
                    </div>
                  )}

                  <div className="flex justify-between text-slate-400 border-t border-white/5 pt-2">
                    <span>Subtotal:</span>
                    <span className={`font-semibold ${isDark ? "text-white" : "text-slate-900"}`}>{formatINR(subtotal)}</span>
                  </div>

                  <div className="flex justify-between text-slate-400">
                    <span>Applicable GST (18%):</span>
                    <span className={`font-semibold ${isDark ? "text-white" : "text-slate-900"}`}>{formatINR(taxAmount)}</span>
                  </div>

                  <div className="flex justify-between text-sm font-bold border-t border-white/10 pt-2 text-[#007AFF]">
                    <span>Total Amount Payable:</span>
                    <span className="text-base">{formatINR(totalAmount)}</span>
                  </div>
                </div>

                {/* 7. Payment Mode Selector */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                    5. Choose Payment Method
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setPaymentMode("icici_pg")}
                      className={`p-3.5 rounded-2xl border text-left transition cursor-pointer flex items-start gap-3 ${
                        paymentMode === "icici_pg"
                          ? "border-[#007AFF] bg-[#007AFF]/10 ring-1 ring-[#007AFF]"
                          : isDark
                          ? "border-white/5 bg-[#131C31]/50 hover:border-white/20"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <CreditCard className="w-4 h-4 text-[#007AFF] mt-0.5 shrink-0" />
                      <div>
                        <div className="text-xs font-bold">ICICI Bank Gateway</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Cards, NetBanking &amp; UPI Checkout
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentMode("upi_qr")}
                      className={`p-3.5 rounded-2xl border text-left transition cursor-pointer flex items-start gap-3 ${
                        paymentMode === "upi_qr"
                          ? "border-[#007AFF] bg-[#007AFF]/10 ring-1 ring-[#007AFF]"
                          : isDark
                          ? "border-white/5 bg-[#131C31]/50 hover:border-white/20"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <QrCode className="w-4 h-4 text-[#007AFF] mt-0.5 shrink-0" />
                      <div>
                        <div className="text-xs font-bold">Scan UPI Payment QR</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Auto-generates invoice QR for {formatINR(totalAmount)}
                        </div>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Submit CTA */}
                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-4 px-6 rounded-2xl bg-[#007AFF] hover:bg-[#0066D9] text-white font-bold text-sm tracking-wide brand-glow flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        {paymentMode === "upi_qr"
                          ? "Generating Invoice & UPI QR Code..."
                          : "Initiating Payment Gateway Session..."}
                      </>
                    ) : paymentMode === "upi_qr" ? (
                      <>
                        <QrCode className="w-4 h-4" />
                        Generate Invoice &amp; UPI QR ({formatINR(totalAmount)})
                      </>
                    ) : (
                      <>
                        <CreditCard className="w-4 h-4" />
                        Pay with ICICI Bank Gateway ({formatINR(totalAmount)})
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-center gap-2 text-[11px] text-slate-400 mt-3 text-center">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    <span>256-Bit SSL Encrypted • Instant License Provisioning • Official GST Invoice</span>
                  </div>
                </div>
              </form>
            )}

            {/* Dynamic UPI QR Payment Screen */}
            {step === "qr" && qrInfo && (
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                className="text-center py-2 space-y-5"
              >
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/30">
                    Awaiting UPI Payment
                  </span>
                  <h3 className="text-2xl font-bold mt-2">Scan QR Code to Pay</h3>
                  <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                    Scan with Google Pay, PhonePe, Paytm, or any UPI app. The exact invoice amount is pre-locked.
                  </p>
                </div>

                <div className="flex flex-col items-center justify-center">
                  <UpiQrCode value={qrInfo.upi_qr} size={196} />
                  <div className="mt-4 text-2xl font-extrabold text-[#007AFF]">
                    {formatINR(orderData?.total || totalAmount)}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-400 font-mono">
                    <span>Order: {orderData?.order_number}</span>
                    <span>•</span>
                    <span>Invoice: {provisionedInfo?.invoiceNumber}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <a
                    href={qrInfo.upi_qr}
                    className="px-4 py-2.5 rounded-xl border border-[#007AFF]/40 bg-[#007AFF]/10 hover:bg-[#007AFF]/20 text-[#007AFF] text-xs font-bold inline-flex items-center gap-1.5 transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Open in UPI App
                  </a>
                  <button
                    type="button"
                    onClick={handleRefreshQr}
                    disabled={refreshingQr}
                    className="px-4 py-2.5 rounded-xl border border-white/15 hover:bg-white/5 text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshingQr ? "animate-spin" : ""}`} />
                    Refresh QR
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePrintModalInvoice(qrInfo.upi_qr, "UNPAID")}
                    className="px-4 py-2.5 rounded-xl border border-white/15 hover:bg-white/5 text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print Invoice with QR
                  </button>
                </div>

                <div className="pt-2 max-w-md mx-auto">
                  <button
                    type="button"
                    onClick={handleVerifyQrPayment}
                    disabled={verifyingQr}
                    className="w-full py-3.5 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
                  >
                    {verifyingQr ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Confirming Payment with Bank...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" /> I Have Completed UPI Payment
                      </>
                    )}
                  </button>
                </div>
              </motion.div>
            )}

            {/* Success Celebration Screen */}
            {step === "success" && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="text-center py-4 space-y-6"
              >
                <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-400 grid place-items-center mx-auto ring-8 ring-emerald-500/10">
                  <CheckCircle2 className="w-8 h-8" />
                </div>

                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20">
                    Payment Verified & Provisioned
                  </span>
                  <h3 className="text-2xl font-bold mt-2">Welcome to LogicLabz Enterprise!</h3>
                  <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                    Your software license and cloud instance have been successfully provisioned.
                  </p>
                </div>

                {/* Order & Provisioning Details */}
                <div
                  className={`p-5 rounded-2xl border text-left space-y-4 ${
                    isDark ? "bg-[#131C31] border-white/10" : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase">Order Number</span>
                      <span className={`font-mono font-bold ${isDark ? "text-white" : "text-slate-900"}`}>{orderData?.order_number}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase">Invoice Number</span>
                      <span className={`font-mono font-bold ${isDark ? "text-white" : "text-slate-900"}`}>{provisionedInfo?.invoiceNumber}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase">Total Amount Paid</span>
                      <span className="font-bold text-emerald-400">{formatINR(orderData?.total || totalAmount)}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase">Licensed Team Seats</span>
                      <span className={`font-bold ${isDark ? "text-white" : "text-slate-900"}`}>{userCount} Users Active</span>
                    </div>
                  </div>

                  {isModular && selectedModules.length > 0 && (
                    <div className="pt-2 border-t border-white/5">
                      <span className="text-slate-400 block text-[10px] uppercase mb-1">
                        Active Licensed Modules
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedModules.map((m) => (
                          <span
                            key={m}
                            className="px-2 py-0.5 rounded bg-[#007AFF]/15 text-[#007AFF] text-[10px] font-bold"
                          >
                            ✓ {m}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => handlePrintModalInvoice()}
                    className="flex-1 py-3 px-4 rounded-xl border border-white/15 hover:bg-white/5 text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Printer className="w-4 h-4" /> Print / Save Tax Invoice
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      navigate("/portal");
                    }}
                    className="flex-1 py-3 px-4 rounded-xl bg-[#007AFF] hover:bg-[#0066D9] text-white text-xs font-bold flex items-center justify-center gap-2 brand-glow transition cursor-pointer"
                  >
                    View My Products <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
