import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { Search, Download, Printer, MessageCircle, Eye, Plus, X } from "lucide-react";
import api from "../api/api";
import InvoicePreview from "../components/InvoicePreview";
import { formatDateTime, formatMoney } from "../utils/format";
import { downloadPdfFromElement, shareInvoicePdfOnWhatsApp } from "../utils/invoicePdf";

const Invoices = () => {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const { t, i18n } = useTranslation();
    const lang = i18n.language === "hi" ? "hi" : "en";
    const previewRef = useRef(null);

    const [invoices, setInvoices] = useState([]);
    const [shopSettings, setShopSettings] = useState(null);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [typeFilter, setTypeFilter] = useState("ALL");
    const [statusFilter, setStatusFilter] = useState("ALL");

    const [selectedInvoice, setSelectedInvoice] = useState(null);
    const [exporting, setExporting] = useState(false);

    const fetchInvoices = async () => {
        try {
            const params = new URLSearchParams();
            if (search.trim()) params.set("search", search.trim());
            if (typeFilter !== "ALL") params.set("saleType", typeFilter);
            if (statusFilter !== "ALL") params.set("paymentStatus", statusFilter);

            const [invRes, setRes] = await Promise.all([
                api.get(`/invoices?${params.toString()}`),
                api.get("/settings")
            ]);
            const list = invRes.data.invoices || [];
            setInvoices(list);
            setShopSettings(setRes.data.settings || null);

            const viewId = searchParams.get("view");
            if (viewId) {
                const found = list.find((i) => i._id === viewId);
                if (found) setSelectedInvoice(found);
            }
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to fetch invoices");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchInvoices();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [typeFilter, statusFilter]);

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        fetchInvoices();
    };

    const handleDownload = async () => {
        if (!previewRef.current || !selectedInvoice) return;
        setExporting(true);
        try {
            await downloadPdfFromElement(previewRef.current, `${selectedInvoice.invoiceNumber}.pdf`);
            toast.success("PDF downloaded");
        } catch {
            toast.error("Failed to generate PDF");
        } finally {
            setExporting(false);
        }
    };

    const handleWhatsApp = async () => {
        if (!previewRef.current || !selectedInvoice) return;
        setExporting(true);
        try {
            const res = await shareInvoicePdfOnWhatsApp({
                element: previewRef.current,
                invoice: selectedInvoice,
                lang
            });
            if (!res.aborted && !res.sharedWithFile) {
                toast(t("billing.whatsappPdfHint"), { duration: 5000 });
            }
            if (!res.aborted) {
                await api.post("/communications/whatsapp", {
                    customerId: selectedInvoice.customer?._id || selectedInvoice.customer || null,
                    phone: selectedInvoice.customerSnapshot?.phone || "",
                    messageType: "INVOICE",
                    language: lang,
                    message: res.message,
                    relatedInvoice: selectedInvoice._id
                });
            }
        } catch {
            toast.error("Failed to share invoice");
        } finally {
            setExporting(false);
        }
    };

    if (loading) return <div className="dashboard-loading">{t("common.loading")}</div>;

    return (
        <div className="products-page">
            <div className="products-page-header no-print">
                <div>
                    <p className="page-eyebrow">{t("billing.eyebrow")}</p>
                    <h1>{t("nav.invoices")}</h1>
                    <span>{t("billing.subtitle")}</span>
                </div>
                <button className="primary-action" onClick={() => navigate("/admin/billing")}>
                    <Plus size={16} /> {t("nav.billing")}
                </button>
            </div>

            {selectedInvoice ? (
                <div className="products-main-card">
                    <div className="products-toolbar no-print">
                        <h3>{selectedInvoice.invoiceNumber}</h3>
                        <div className="header-btn-group">
                            <button className="primary-action" onClick={handleDownload} disabled={exporting}>
                                <Download size={15} /> {t("common.downloadPdf")}
                            </button>
                            <button className="secondary-action" onClick={() => window.print()}>
                                <Printer size={15} /> {t("billing.printInvoice")}
                            </button>
                            <button className="secondary-action whatsapp-btn" onClick={handleWhatsApp} disabled={exporting}>
                                <MessageCircle size={15} /> {t("common.shareWhatsapp")}
                            </button>
                            <button className="secondary-action" onClick={() => setSelectedInvoice(null)}>
                                <X size={15} /> {t("common.close")}
                            </button>
                        </div>
                    </div>
                    <div className="invoice-preview-wrap">
                        <InvoicePreview ref={previewRef} invoice={selectedInvoice} shopSettings={shopSettings} />
                    </div>
                </div>
            ) : (
                <div className="products-main-card">
                    <div className="products-toolbar">
                        <form className="product-search" onSubmit={handleSearchSubmit}>
                            <Search size={16} />
                            <input
                                type="text"
                                placeholder="Invoice #, customer, mobile..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </form>
                        <div className="product-filters">
                            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                                <option value="ALL">{t("common.all")}</option>
                                <option value="REGULAR">Regular Bills</option>
                                <option value="QUICK_SALE">Quick Sale</option>
                                <option value="MANUAL_AMOUNT">{t("quickSale.manualBadge")}</option>
                            </select>
                            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                <option value="ALL">{t("common.all")}</option>
                                <option value="PAID">{t("paymentStatus.PAID")}</option>
                                <option value="PARTIAL">{t("paymentStatus.PARTIAL")}</option>
                                <option value="UNPAID">{t("paymentStatus.UNPAID")}</option>
                            </select>
                        </div>
                    </div>

                    <div className="products-table-wrapper">
                        <table className="products-table">
                            <thead>
                                <tr>
                                    <th>{t("billing.invoiceNumber")}</th>
                                    <th>{t("customers.customer")}</th>
                                    <th>{t("common.date")}</th>
                                    <th>{t("quickSale.createdBy")}</th>
                                    <th>{t("common.total")}</th>
                                    <th>{t("common.paid")}</th>
                                    <th>{t("common.remaining")}</th>
                                    <th>{t("common.status")}</th>
                                    <th>{t("common.actions")}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {invoices.length === 0 ? (
                                    <tr><td colSpan={9} style={{ textAlign: "center", padding: 28 }}>{t("common.noData")}</td></tr>
                                ) : (
                                    invoices.map((inv) => (
                                        <tr key={inv._id}>
                                            <td>
                                                <strong>{inv.invoiceNumber}</strong>
                                                {inv.saleType === "QUICK_SALE" && (
                                                    <span className="category-badge" style={{ marginLeft: 6 }}>Quick</span>
                                                )}
                                                {inv.saleType === "MANUAL_AMOUNT" && (
                                                    <span className="badge-unitemized" style={{ marginLeft: 6 }}>
                                                        {t("quickSale.manualBadge")}
                                                    </span>
                                                )}
                                            </td>
                                            <td>
                                                <strong>{inv.customerSnapshot?.name || t("common.walkIn")}</strong>
                                                {inv.customerSnapshot?.phone && (
                                                    <div className="tiny-sub">{inv.customerSnapshot.phone}</div>
                                                )}
                                            </td>
                                            <td>{formatDateTime(inv.invoiceDate, lang)}</td>
                                            <td>{inv.createdBy?.name || "-"}</td>
                                            <td><strong>{formatMoney(inv.finalAmount)}</strong></td>
                                            <td className="payment-paid">{formatMoney(inv.paidAmount)}</td>
                                            <td className={inv.remainingAmount > 0 ? "payment-pending" : ""}>
                                                {formatMoney(inv.remainingAmount)}
                                            </td>
                                            <td>
                                                <span className={`product-status ${inv.paymentStatus === "PAID" ? "good" : inv.paymentStatus === "PARTIAL" ? "low" : "out"}`}>
                                                    <i></i>{t(`paymentStatus.${inv.paymentStatus}`, inv.paymentStatus)}
                                                </span>
                                            </td>
                                            <td>
                                                <button
                                                    className="table-pill-btn primary"
                                                    onClick={() => setSelectedInvoice(inv)}
                                                >
                                                    <Eye size={14} /> {t("common.view")}
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Invoices;
