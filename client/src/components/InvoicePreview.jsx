import { forwardRef } from "react";
import { useTranslation } from "react-i18next";
import { formatDateTime, formatMoney } from "../utils/format";
import { formatLineQtyDisplay } from "../utils/units";

const InvoicePreview = forwardRef(({ invoice, shopSettings }, ref) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language === "hi" ? "hi" : "en";

    if (!invoice) return null;

    const shop = {
        shopName: shopSettings?.shopName || invoice.shopSnapshot?.shopName || "MAA PITAMBARA TRADERS",
        shopNameHi: shopSettings?.shopNameHi || invoice.shopSnapshot?.shopNameHi || "माँ पीताम्बरा ट्रेडर्स",
        address: shopSettings?.address || invoice.shopSnapshot?.address || "",
        phone: shopSettings?.phone || invoice.shopSnapshot?.phone || "",
        gstin: shopSettings?.gstin || invoice.shopSnapshot?.gstin || "",
        logoUrl: shopSettings?.logoUrl || invoice.shopSnapshot?.logoUrl || "",
        upiId: shopSettings?.upiId || invoice.shopSnapshot?.upiId || "",
        footer:
            lang === "hi"
                ? shopSettings?.invoiceFooterHi ||
                  "माँ पीताम्बरा ट्रेडर्स में खरीदारी के लिए धन्यवाद! फिर से पधारें।"
                : shopSettings?.invoiceFooter ||
                  "Thank you for shopping at MAA PITAMBARA TRADERS! Visit again."
    };

    const customer = invoice.customerSnapshot || {};
    const status = invoice.paymentStatus || "PAID";
    const statusLabel =
        status === "PAID"
            ? t("paymentStatus.PAID")
            : status === "PARTIAL"
              ? t("paymentStatus.PARTIAL")
              : t("paymentStatus.UNPAID");

    const statusColor =
        status === "PAID" ? "#15803d" : status === "PARTIAL" ? "#b45309" : "#b91c1c";
    const statusBg =
        status === "PAID" ? "#dcfce7" : status === "PARTIAL" ? "#fef3c7" : "#fee2e2";

    return (
        <div
            ref={ref}
            className="mpt-invoice-sheet"
            style={{
                background: "#ffffff",
                color: "#0f172a",
                padding: "28px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontFamily: "'Inter', 'Noto Sans Devanagari', Arial, sans-serif",
                maxWidth: "800px",
                margin: "0 auto",
                lineHeight: 1.45
            }}
        >
            {/* Shop Header */}
            <div
                style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    borderBottom: "3px solid #1e3a8a",
                    paddingBottom: "16px",
                    marginBottom: "18px",
                    gap: "16px",
                    flexWrap: "wrap"
                }}
            >
                <div style={{ display: "flex", gap: "14px", alignItems: "center" }}>
                    <img
                        src={shop.logoUrl || "/mpt-logo.jpeg"}
                        alt="MAA PITAMBARA TRADERS"
                        style={{
                            width: "56px",
                            height: "56px",
                            objectFit: "cover",
                            borderRadius: "8px",
                            border: "1px solid #e2e8f0",
                            flexShrink: 0
                        }}
                    />
                    <div>
                        <h1
                            style={{
                                fontSize: "22px",
                                fontWeight: 800,
                                color: "#1e3a8a",
                                margin: 0,
                                letterSpacing: "0.02em"
                            }}
                        >
                            {shop.shopName}
                        </h1>
                        {lang === "hi" && (
                            <div style={{ fontSize: "15px", fontWeight: 700, color: "#334155" }}>
                                {shop.shopNameHi}
                            </div>
                        )}
                        {shop.address && (
                            <div style={{ fontSize: "12.5px", color: "#475569", marginTop: "2px" }}>
                                {shop.address}
                            </div>
                        )}
                        <div style={{ fontSize: "12.5px", color: "#475569" }}>
                            {shop.phone ? `${lang === "hi" ? "फोन" : "Phone"}: ${shop.phone}` : ""}
                            {shop.phone && shop.gstin ? " · " : ""}
                            {shop.gstin ? `GSTIN: ${shop.gstin}` : ""}
                        </div>
                    </div>
                </div>

                <div className="invoice-header-meta" style={{ textAlign: "right" }}>
                    <div
                        style={{
                            fontSize: "11px",
                            fontWeight: 700,
                            letterSpacing: "0.08em",
                            color: "#64748b",
                            textTransform: "uppercase"
                        }}
                    >
                        {invoice.saleType === "QUICK_SALE" || invoice.saleType === "MANUAL_AMOUNT"
                            ? lang === "hi"
                                ? "काउंटर रसीद / QUICK SALE"
                                : "COUNTER RECEIPT"
                            : lang === "hi"
                              ? "टैक्स / बिक्री बिल"
                              : "SALES INVOICE"}
                    </div>
                    <div style={{ fontSize: "17px", fontWeight: 800, color: "#0f172a" }}>
                        {invoice.invoiceNumber}
                    </div>
                    <div style={{ fontSize: "12px", color: "#475569" }}>
                        {formatDateTime(invoice.invoiceDate || invoice.createdAt, lang)}
                    </div>
                    <span
                        style={{
                            display: "inline-block",
                            marginTop: "6px",
                            padding: "3px 10px",
                            borderRadius: "999px",
                            fontSize: "11px",
                            fontWeight: 700,
                            color: statusColor,
                            background: statusBg
                        }}
                    >
                        {statusLabel}
                    </span>
                </div>
            </div>

            {/* Customer Details */}
            <div
                style={{
                    background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    borderRadius: "8px",
                    padding: "12px 16px",
                    marginBottom: "18px",
                    display: "flex",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: "10px"
                }}
            >
                <div>
                    <div
                        style={{
                            fontSize: "11px",
                            fontWeight: 700,
                            color: "#64748b",
                            textTransform: "uppercase"
                        }}
                    >
                        {t("billing.customerDetails")}
                    </div>
                    <div style={{ fontSize: "15px", fontWeight: 700, color: "#0f172a" }}>
                        {invoice.saleType === "QUICK_SALE" || invoice.saleType === "MANUAL_AMOUNT"
                            ? t("common.walkIn")
                            : customer.name || t("common.walkIn")}
                    </div>
                    {customer.phone && (
                        <div style={{ fontSize: "12.5px", color: "#334155" }}>
                            {lang === "hi" ? "मोबाइल" : "Mobile"}: +91 {customer.phone}
                        </div>
                    )}
                    {(customer.address || customer.landmark) && (
                        <div style={{ fontSize: "12.5px", color: "#475569" }}>
                            {[customer.address, customer.landmark].filter(Boolean).join(", ")}
                        </div>
                    )}
                </div>
                {shop.upiId && (
                    <div className="invoice-header-meta" style={{ textAlign: "right" }}>
                        <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b" }}>
                            UPI ID
                        </div>
                        <div style={{ fontSize: "13px", fontWeight: 600, color: "#1e3a8a" }}>
                            {shop.upiId}
                        </div>
                    </div>
                )}
            </div>

            {/* Items Table */}
            <div className="invoice-table-scroll">
            <table
                style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    marginBottom: "18px",
                    fontSize: "13px"
                }}
            >
                <thead>
                    <tr style={{ background: "#1e3a8a", color: "#ffffff" }}>
                        <th style={{ padding: "9px 10px", textAlign: "left" }}>#</th>
                        <th style={{ padding: "9px 10px", textAlign: "left" }}>
                            {t("billing.product")}
                        </th>
                        <th style={{ padding: "9px 10px", textAlign: "right" }}>
                            {t("billing.qty")}
                        </th>
                        <th style={{ padding: "9px 10px", textAlign: "right" }}>
                            {t("billing.price")}
                        </th>
                        <th style={{ padding: "9px 10px", textAlign: "right" }}>
                            {t("billing.lineTotal")}
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {(invoice.items || []).map((item, idx) => (
                        <tr
                            key={idx}
                            style={{
                                borderBottom: "1px solid #e2e8f0",
                                background: idx % 2 === 1 ? "#f8fafc" : "#ffffff"
                            }}
                        >
                            <td style={{ padding: "9px 10px", color: "#64748b" }}>{idx + 1}</td>
                            <td style={{ padding: "9px 10px", fontWeight: 600 }}>{item.name}</td>
                            <td style={{ padding: "9px 10px", textAlign: "right" }}>
                                {formatLineQtyDisplay(item, t)}
                            </td>
                            <td style={{ padding: "9px 10px", textAlign: "right" }}>
                                {item.isManual ? "-" : `${formatMoney(item.unitPrice)}/${t(`units.${item.unit}`, item.unit)}`}
                            </td>
                            <td style={{ padding: "9px 10px", textAlign: "right", fontWeight: 700 }}>
                                {formatMoney(item.lineTotal)}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
            </div>

            {/* Payment Summary */}
            <div
                style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: "20px",
                    flexWrap: "wrap"
                }}
            >
                <div style={{ flex: 1, minWidth: "220px" }}>
                    {(invoice.initialPaymentBreakdown || []).length > 0 && (
                        <div
                            style={{
                                background: "#f8fafc",
                                border: "1px solid #e2e8f0",
                                borderRadius: "6px",
                                padding: "10px 12px",
                                fontSize: "12.5px"
                            }}
                        >
                            <div
                                style={{
                                    fontWeight: 700,
                                    marginBottom: "6px",
                                    color: "#334155"
                                }}
                            >
                                {lang === "hi" ? "भुगतान माध्यम विवरण" : "Payment Breakdown"}
                            </div>
                            {invoice.initialPaymentBreakdown.map((split, i) => (
                                <div
                                    key={i}
                                    style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        padding: "2px 0",
                                        color: "#475569"
                                    }}
                                >
                                    <span>
                                        {t(`paymentMethods.${split.method}`, split.method)}
                                        {split.referenceId ? ` (${split.referenceId})` : ""}
                                    </span>
                                    <strong>{formatMoney(split.amount)}</strong>
                                </div>
                            ))}
                        </div>
                    )}
                    {invoice.notes && (
                        <div style={{ fontSize: "12px", color: "#475569", marginTop: "8px" }}>
                            <strong>{t("common.notes")}:</strong> {invoice.notes}
                        </div>
                    )}
                </div>

                <div className="invoice-totals-box" style={{ width: "260px", fontSize: "13px" }}>
                    <div
                        style={{
                            display: "flex",
                            justifyContent: "space-between",
                            padding: "5px 0"
                        }}
                    >
                        <span style={{ color: "#475569" }}>{t("common.subtotal")}</span>
                        <strong>{formatMoney(invoice.subtotal)}</strong>
                    </div>
                    {Number(invoice.discount) > 0 && (
                        <div
                            style={{
                                display: "flex",
                                justifyContent: "space-between",
                                padding: "5px 0",
                                color: "#dc2626"
                            }}
                        >
                            <span>{t("common.discount")}</span>
                            <strong>− {formatMoney(invoice.discount)}</strong>
                        </div>
                    )}
                    <div
                        style={{
                            display: "flex",
                            justifyContent: "space-between",
                            padding: "8px 0",
                            borderTop: "2px solid #0f172a",
                            borderBottom: "1px solid #cbd5e1",
                            fontSize: "16px",
                            fontWeight: 800,
                            color: "#1e3a8a"
                        }}
                    >
                        <span>{t("common.finalAmount")}</span>
                        <span>{formatMoney(invoice.finalAmount)}</span>
                    </div>
                    <div
                        style={{
                            display: "flex",
                            justifyContent: "space-between",
                            padding: "6px 0",
                            color: "#15803d",
                            fontWeight: 700
                        }}
                    >
                        <span>{t("common.paid")}</span>
                        <span>{formatMoney(invoice.paidAmount)}</span>
                    </div>
                    <div
                        style={{
                            display: "flex",
                            justifyContent: "space-between",
                            padding: "6px 10px",
                            borderRadius: "6px",
                            background: invoice.remainingAmount > 0 ? "#fef2f2" : "#f0fdf4",
                            color: invoice.remainingAmount > 0 ? "#b91c1c" : "#15803d",
                            fontWeight: 800
                        }}
                    >
                        <span>{t("common.remaining")}</span>
                        <span>{formatMoney(invoice.remainingAmount)}</span>
                    </div>
                </div>
            </div>

            {/* Footer */}
            <div
                style={{
                    marginTop: "24px",
                    paddingTop: "12px",
                    borderTop: "1px dashed #cbd5e1",
                    textAlign: "center",
                    fontSize: "12px",
                    color: "#64748b"
                }}
            >
                <div style={{ fontWeight: 600, color: "#334155" }}>{shop.footer}</div>
                <div style={{ marginTop: "3px", fontSize: "11px" }}>
                    {lang === "hi"
                        ? "यह कंप्यूटर जनित बिल है · MAA PITAMBARA TRADERS"
                        : "Computer generated invoice · MAA PITAMBARA TRADERS"}
                </div>
            </div>
        </div>
    );
});

InvoicePreview.displayName = "InvoicePreview";

export default InvoicePreview;
