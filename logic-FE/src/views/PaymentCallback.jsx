import React, { useEffect, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  XCircle,
  Printer,
  ArrowRight,
  Loader2,
  ArrowLeft,
} from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { printTaxInvoice } from "@/lib/printInvoice";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export default function PaymentCallback() {
  const { theme } = useTheme();
  const { setSession } = useAuth();
  const isDark = theme === "dark";
  const [searchParams] = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [success, setSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [details, setDetails] = useState(null);

  useEffect(() => {
    let active = true;

    const processCallback = async () => {
      const status = (searchParams.get("status") || "").toUpperCase();
      const merchantTxnNo = searchParams.get("merchantTxnNo") || searchParams.get("order_number");
      const orderId = searchParams.get("order_id");
      const txnid = searchParams.get("txnid") || `ICICI_${Date.now()}`;
      const isSimulated = searchParams.get("is_simulated") || "0";
      const bankMessage = searchParams.get("message");

      if (status !== "SUCCESS" && status !== "PAID" && isSimulated !== "1") {
        await Promise.resolve();
        if (!active) return;
        setSuccess(false);
        setErrorMessage(bankMessage || "The transaction was not successful or was cancelled by the user.");
        setLoading(false);
        return;
      }

      try {
        const payload = {
          status: status || "SUCCESS",
          merchantTxnNo: merchantTxnNo || undefined,
          order_id: orderId || undefined,
          txnid: txnid,
          is_simulated: isSimulated,
        };

        const res = await fetch(`${API_BASE_URL}/api/v1/payment/callback`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify(payload),
        });

        const data = await res.json();
        if (!active) return;

        if (res.ok && (data.success || data.order)) {
          if (data.token && data.user) {
            setSession(data.token, data.user);
          }

          setDetails({
            orderNumber: data.order?.order_number || merchantTxnNo || `ORD-${Date.now()}`,
            invoiceNumber:
              data.order?.invoice?.invoice_number ||
              `INV-${new Date().getFullYear()}-000${data.order?.id || "1"}`,
            subtotalAmount: data.order?.invoice?.amount ?? data.order?.subtotal_amount,
            taxAmount: data.order?.invoice?.tax_amount ?? data.order?.tax_amount,
            totalAmount: data.order?.total_amount || searchParams.get("amount") || "0",
            paidAt: data.order?.invoice?.paid_at || data.order?.updated_at,
            paymentMethod: data.order?.invoice?.payment_method || "ICICI Bank Payment Gateway",
            transactionId: data.order?.invoice?.payment_gateway_id || txnid,
            items: data.order?.items || [],
            customer: data.user || {
              name: data.admin_notification?.customer_profile?.business_name,
              company_name: data.admin_notification?.customer_profile?.company_name,
              email: data.admin_notification?.customer_profile?.contact_email,
              phone: data.admin_notification?.customer_profile?.phone,
              gstin: data.admin_notification?.customer_profile?.gstin,
            },
            companyName: data.admin_notification?.customer_profile?.company_name || "Enterprise Client",
            instanceUrl: `https://${(data.admin_notification?.customer_profile?.company_name || "client").toLowerCase().replace(/[^a-z0-9]/g, "")}.erplogic.com`,
          });
          setSuccess(true);
        } else {
          setSuccess(false);
          setErrorMessage(data.message || "Failed to confirm payment status with the server.");
        }
      } catch (err) {
        console.error("Callback verification failed:", err);
        if (!active) return;
        setSuccess(false);
        setErrorMessage("Could not verify payment status with the server. Please check My Products or contact support.");
      } finally {
        if (active) setLoading(false);
      }
    };

    processCallback();
    return () => {
      active = false;
    };
  }, [searchParams, setSession]);

  return (
    <div className="min-h-screen pt-32 pb-24 px-4 sm:px-6 flex items-center justify-center">
      <div className="w-full max-w-2xl">
        {loading ? (
          <div
            className={`p-10 rounded-3xl border text-center ${
              isDark ? "bg-[#0B0F19] border-white/10" : "bg-white border-slate-200"
            } shadow-2xl`}
          >
            <Loader2 className="w-12 h-12 text-[#007AFF] animate-spin mx-auto mb-4" />
            <h2 className="text-xl font-bold tracking-tight">Verifying Payment & Provisioning License...</h2>
            <p className="text-xs text-slate-400 mt-2">
              Communicating with ICICI Bank gateway and generating your tenant environment. Please do not close this window.
            </p>
          </div>
        ) : success ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className={`p-8 sm:p-10 rounded-3xl border shadow-2xl ${
              isDark ? "bg-[#0B0F19] border-white/10 text-white" : "bg-white border-slate-200 text-slate-900"
            }`}
          >
            {/* Header */}
            <div className="text-center">
              <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 grid place-items-center mx-auto mb-4 shadow-lg shadow-emerald-500/10">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <span className="text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
                Payment Captured & Verified
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-3">
                Software License Provisioned!
              </h2>
              <p className="text-xs text-slate-400 mt-2 max-w-md mx-auto">
                Thank you for choosing LogicLabz. Your enterprise software subscription is now active.
              </p>
            </div>

            {/* Order & Invoice Details */}
            <div
              className={`mt-6 p-5 rounded-2xl border ${
                isDark ? "bg-[#131C31] border-white/5" : "bg-slate-50 border-slate-200"
              } space-y-3`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Order Reference:</span>
                <span className="font-mono font-semibold">{details?.orderNumber}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Tax Invoice Number:</span>
                <span className="font-mono font-semibold text-[#007AFF]">{details?.invoiceNumber}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Amount Paid (Incl. 18% GST):</span>
                <span className="font-bold text-emerald-400">
                  ₹{Number(details?.totalAmount).toLocaleString("en-IN")}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Gateway Status:</span>
                <span className="font-semibold text-emerald-400">ICICI PG Captured (Success)</span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="mt-8 flex flex-col sm:flex-row items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  printTaxInvoice({
                    invoiceNumber: details?.invoiceNumber,
                    orderNumber: details?.orderNumber,
                    status: "PAID",
                    paidAt: details?.paidAt,
                    paymentMethod: details?.paymentMethod,
                    transactionId: details?.transactionId,
                    subtotal: details?.subtotalAmount,
                    taxAmount: details?.taxAmount,
                    totalAmount: details?.totalAmount,
                    items: details?.items || [],
                    customer: details?.customer || {},
                  })
                }
                className="w-full sm:w-1/2 py-3.5 rounded-xl border border-white/10 hover:bg-white/5 text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Printer className="w-4 h-4 text-slate-400" /> Print Tax Receipt
              </button>
              <Link
                to="/portal"
                className="w-full sm:w-1/2 py-3.5 rounded-xl bg-[#007AFF] hover:bg-[#0066D9] text-white text-xs font-bold flex items-center justify-center gap-2 brand-glow transition"
              >
                View My Products <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </motion.div>
        ) : (
          <div
            className={`p-8 sm:p-10 rounded-3xl border shadow-2xl ${
              isDark ? "bg-[#0B0F19] border-white/10 text-white" : "bg-white border-slate-200 text-slate-900"
            } text-center`}
          >
            <div className="w-16 h-16 rounded-2xl bg-red-500/15 text-red-400 border border-red-500/30 grid place-items-center mx-auto mb-4">
              <XCircle className="w-9 h-9" />
            </div>
            <h2 className="text-2xl font-bold tracking-tight">Payment Unsuccessful</h2>
            <p className="text-xs text-slate-400 mt-2 max-w-md mx-auto">
              {errorMessage || "We were unable to process your payment. No charges were deducted."}
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <Link
                to="/products"
                className="px-6 py-3 rounded-xl bg-[#007AFF] hover:bg-[#0066D9] text-white text-xs font-bold inline-flex items-center gap-2 transition"
              >
                <ArrowLeft className="w-4 h-4" /> Return to Products
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
