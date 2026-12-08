import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { QrCode, Loader2 } from "lucide-react";

/**
 * Renders a crisp scannable UPI Payment QR image from a upi://pay?... payload.
 */
export default function UpiQrCode({ value, size = 180, className = "" }) {
  const [dataUrl, setDataUrl] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    if (!value) {
      Promise.resolve().then(() => {
        if (active) {
          setDataUrl("");
          setFailed(false);
        }
      });
      return () => {
        active = false;
      };
    }

    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 2,
      color: {
        dark: "#0f172a",
        light: "#ffffff",
      },
      errorCorrectionLevel: "M",
    })
      .then((url) => {
        if (active) {
          setDataUrl(url);
          setFailed(false);
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
    };
  }, [value, size]);

  if (!value || failed) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-2xl bg-white/5 border border-white/10 grid place-items-center text-slate-400 ${className}`}
      >
        <QrCode className="w-10 h-10 opacity-40" />
      </div>
    );
  }

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-2xl bg-white grid place-items-center ${className}`}
      >
        <Loader2 className="w-6 h-6 text-[#007AFF] animate-spin" />
      </div>
    );
  }

  return (
    <div
      className={`inline-block p-2.5 rounded-2xl bg-white shadow-lg border border-slate-200 ${className}`}
    >
      <img
        src={dataUrl}
        alt="UPI Payment QR Code"
        width={size}
        height={size}
        className="block rounded-lg"
      />
    </div>
  );
}
