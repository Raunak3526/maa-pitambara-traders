import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import {
    Plus,
    Trash2,
    Download,
    Printer,
    MessageCircle,
    Search,
    Receipt,
    UserPlus
} from "lucide-react";
import api from "../api/api";
import InvoicePreview from "../components/InvoicePreview";
import {
    formatMoney,
    generateIdempotencyKey,
    PAYMENT_METHOD_OPTIONS
} from "../utils/format";
import {
    convertToBaseUnit,
    getCompatibleSaleUnits,
    getQuickQtyPresets
} from "../utils/units";
import {
    downloadPdfFromElement,
    shareInvoicePdfOnWhatsApp
} from "../utils/invoicePdf";

const Billing = () => {
    const navigate = useNavigate();
    const { t, i18n } = useTranslation();
    const lang = i18n.language === "hi" ? "hi" : "en";
    const invoiceRef = useRef(null);

    const [customers, setCustomers] = useState([]);
    const [products, setProducts] = useState([]);
    const [shopSettings, setShopSettings] = useState(null);
    const [loading, setLoading] = useState(true);

    const [customerId, setCustomerId] = useState("");
    const [productSearch, setProductSearch] = useState("");
    const [cart, setCart] = useState([]);
    const [discount, setDiscount] = useState("0");
    const [notes, setNotes] = useState("");
    const [splits, setSplits] = useState([{ method: "CASH", amount: "", referenceId: "" }]);
    const [submitting, setSubmitting] = useState(false);
    const [idempKey, setIdempKey] = useState(() => generateIdempotencyKey("inv"));

    const [createdInvoice, setCreatedInvoice] = useState(null);
    const [exportingPdf, setExportingPdf] = useState(false);

    const loadData = async () => {
        try {
            const [cRes, pRes, sRes] = await Promise.all([
                api.get("/customers"),
                api.get("/products"),
                api.get("/settings")
            ]);
            setCustomers(cRes.data.customers || []);
            setProducts(pRes.data.products || []);
            setShopSettings(sRes.data.settings || null);
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to load billing data");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    const filteredProducts = useMemo(() => {
        const q = productSearch.trim().toLowerCase();
        return products.filter(
            (p) =>
                !q ||
                p.name?.toLowerCase().includes(q) ||
                p.sku?.toLowerCase().includes(q) ||
                p.category?.toLowerCase().includes(q)
        );
    }, [products, productSearch]);

    const addToCart = (product) => {
        if (product.stockQuantity <= 0) {
            toast.error(t("validation.insufficientStock"));
            return;
        }
        setCart((prev) => {
            const existing = prev.find((i) => i.productId === product._id);
            if (existing) {
                const baseNext = convertToBaseUnit(existing.quantity, existing.saleUnit || existing.unit, product.unit) + 1;
                const capped = Math.min(product.stockQuantity, baseNext);
                return prev.map((i) =>
                    i.productId === product._id
                        ? { ...i, quantity: capped, saleUnit: product.unit }
                        : i
                );
            }
            return [
                ...prev,
                {
                    productId: product._id,
                    name: product.name,
                    unit: product.unit,
                    saleUnit: product.unit,
                    maxStock: product.stockQuantity,
                    quantity: 1,
                    unitPrice: product.sellingPrice
                }
            ];
        });
    };

    const updateCartItem = (productId, field, value) => {
        setCart((prev) =>
            prev.map((item) => {
                if (item.productId !== productId) return item;
                if (field === "quantity") {
                    const num = Math.max(0, Number(value));
                    const maxInSaleUnit = convertToBaseUnit(item.maxStock, item.unit, item.saleUnit || item.unit);
                    return { ...item, quantity: Math.min(maxInSaleUnit, num) };
                }
                if (field === "saleUnit") {
                    const nextUnit = value;
                    const maxInNext = convertToBaseUnit(item.maxStock, item.unit, nextUnit);
                    const curBase = convertToBaseUnit(item.quantity, item.saleUnit || item.unit, item.unit);
                    const converted = curBase > 0 ? convertToBaseUnit(curBase, item.unit, nextUnit) : 1;
                    return {
                        ...item,
                        saleUnit: nextUnit,
                        quantity: Math.min(maxInNext, converted)
                    };
                }
                return { ...item, unitPrice: Math.max(0, Number(value)) };
            })
        );
    };

    const removeCartItem = (productId) => {
        setCart((prev) => prev.filter((i) => i.productId !== productId));
    };

    const getLineBaseQty = (item) =>
        convertToBaseUnit(item.quantity, item.saleUnit || item.unit, item.unit);

    const subtotal = useMemo(
        () =>
            Math.round(
                cart.reduce(
                    (sum, i) =>
                        sum +
                        getLineBaseQty(i) * (Number(i.unitPrice) || 0),
                    0
                ) * 100
            ) / 100,
        [cart]
    );

    const discountVal = Math.max(0, Math.min(subtotal, Number(discount) || 0));
    const finalAmount = Math.max(0, Math.round((subtotal - discountVal) * 100) / 100);
    const totalPaid = useMemo(
        () =>
            Math.round(
                splits.reduce((sum, s) => sum + (Number(s.amount) || 0), 0) * 100
            ) / 100,
        [splits]
    );
    const remainingUdhaar = Math.max(0, Math.round((finalAmount - totalPaid) * 100) / 100);

    const updateSplit = (idx, field, value) => {
        setSplits((prev) =>
            prev.map((s, i) => (i === idx ? { ...s, [field]: value } : s))
        );
    };

    const addSplitRow = () => {
        setSplits((prev) => [...prev, { method: "UPI", amount: "", referenceId: "" }]);
    };

    const removeSplitRow = (idx) => {
        setSplits((prev) => (prev.length === 1 ? prev : prev.filter((_, i) => i !== idx)));
    };

    const fillFullPaid = () => {
        setSplits([{ method: splits[0]?.method || "CASH", amount: String(finalAmount), referenceId: splits[0]?.referenceId || "" }]);
    };

    const markFullUdhaar = () => {
        setSplits([{ method: "CASH", amount: "0", referenceId: "" }]);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!customerId) {
            toast.error(t("validation.selectCustomer"));
            return;
        }
        const validItems = cart.filter((i) => i.quantity > 0);
        if (validItems.length === 0) {
            toast.error(t("validation.addOneItem"));
            return;
        }
        if (totalPaid > finalAmount + 0.001) {
            toast.error(t("validation.overpaid"));
            return;
        }

        setSubmitting(true);
        try {
            const payload = {
                saleType: "REGULAR",
                customerId,
                items: validItems.map((i) => ({
                    productId: i.productId,
                    quantity: Number(i.quantity),
                    saleUnit: i.saleUnit || i.unit,
                    unitPrice: Number(i.unitPrice)
                })),
                discount: discountVal,
                payments: splits
                    .filter((s) => Number(s.amount) > 0)
                    .map((s) => ({
                        method: s.method,
                        amount: Number(s.amount),
                        referenceId: s.referenceId?.trim() || ""
                    })),
                notes: notes.trim(),
                idempotencyKey: idempKey
            };

            const res = await api.post("/invoices", payload);
            setCreatedInvoice(res.data.invoice);
            toast.success(t("billing.invoiceGenerated"));
            await loadData();
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to generate invoice");
        } finally {
            setSubmitting(false);
        }
    };

    const resetForNewBill = () => {
        setCreatedInvoice(null);
        setCart([]);
        setCustomerId("");
        setDiscount("0");
        setNotes("");
        setSplits([{ method: "CASH", amount: "", referenceId: "" }]);
        setIdempKey(generateIdempotencyKey("inv"));
    };

    const handleDownloadPdf = async () => {
        if (!invoiceRef.current || !createdInvoice) return;
        setExportingPdf(true);
        try {
            await downloadPdfFromElement(
                invoiceRef.current,
                `${createdInvoice.invoiceNumber}.pdf`
            );
            toast.success("PDF downloaded!");
        } catch {
            toast.error("PDF generation failed");
        } finally {
            setExportingPdf(false);
        }
    };

    const handleWhatsAppShare = async () => {
        if (!invoiceRef.current || !createdInvoice) return;
        setExportingPdf(true);
        try {
            const result = await shareInvoicePdfOnWhatsApp({
                element: invoiceRef.current,
                invoice: createdInvoice,
                lang
            });
            if (result.aborted) return;
            if (!result.sharedWithFile) {
                toast(t("billing.whatsappPdfHint"), { duration: 5000 });
            }
            await api.post("/communications/whatsapp", {
                customerId: createdInvoice.customer?._id || createdInvoice.customer,
                phone: createdInvoice.customerSnapshot?.phone || "",
                messageType: "INVOICE",
                language: lang,
                message: result.message,
                relatedInvoice: createdInvoice._id
            });
        } catch {
            toast.error("Could not share invoice");
        } finally {
            setExportingPdf(false);
        }
    };

    if (loading) {
        return <div className="dashboard-loading">{t("common.loading")}</div>;
    }

    if (createdInvoice) {
        return (
            <div className="products-page">
                <div className="products-page-header no-print">
                    <div>
                        <p className="page-eyebrow">{t("billing.invoiceCreatedModal")}</p>
                        <h1>{createdInvoice.invoiceNumber}</h1>
                        <span>{t("billing.invoiceGenerated")}</span>
                    </div>
                    <div className="header-btn-group">
                        <button
                            className="primary-action"
                            onClick={handleDownloadPdf}
                            disabled={exportingPdf}
                        >
                            <Download size={16} /> {t("common.downloadPdf")}
                        </button>
                        <button className="secondary-action" onClick={() => window.print()}>
                            <Printer size={16} /> {t("billing.printInvoice")}
                        </button>
                        <button
                            className="secondary-action whatsapp-btn"
                            onClick={handleWhatsAppShare}
                            disabled={exportingPdf}
                        >
                            <MessageCircle size={16} /> {t("common.shareWhatsapp")}
                        </button>
                        <button className="secondary-action" onClick={resetForNewBill}>
                            <Plus size={16} /> {t("billing.newBill")}
                        </button>
                    </div>
                </div>

                <div className="invoice-preview-wrap">
                    <InvoicePreview
                        ref={invoiceRef}
                        invoice={createdInvoice}
                        shopSettings={shopSettings}
                    />
                </div>
            </div>
        );
    }

    return (
        <div className="products-page">
            <div className="products-page-header">
                <div>
                    <p className="page-eyebrow">{t("billing.eyebrow")}</p>
                    <h1>{t("billing.title")}</h1>
                    <span>{t("billing.subtitle")}</span>
                </div>
                <div className="header-btn-group">
                    <button
                        className="secondary-action"
                        onClick={() => navigate("/admin/customers")}
                    >
                        <UserPlus size={16} /> {t("billing.addCustomerQuick")}
                    </button>
                    <button
                        className="secondary-action"
                        onClick={() => navigate("/admin/invoices")}
                    >
                        <Receipt size={16} /> {t("billing.previousBills")}
                    </button>
                </div>
            </div>

            <div className="billing-grid">
                {/* Left: Product Picker */}
                <div className="products-main-card">
                    <div className="products-toolbar">
                        <h3>{t("billing.addProduct")}</h3>
                        <div className="product-search">
                            <Search size={16} />
                            <input
                                type="text"
                                placeholder={t("billing.searchProduct")}
                                value={productSearch}
                                onChange={(e) => setProductSearch(e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="pos-product-grid pos-grid-pad">
                        {filteredProducts.map((p) => {
                            const disabled = p.stockQuantity <= 0;
                            return (
                                <button
                                    key={p._id}
                                    type="button"
                                    className={`pos-product-card ${disabled ? "disabled" : ""}`}
                                    onClick={() => addToCart(p)}
                                    disabled={disabled}
                                >
                                    <div className="pos-prod-name">{p.name}</div>
                                    <div className="pos-prod-meta">
                                        <span>{p.category}</span>
                                        <span className={p.stockQuantity <= p.lowStockThreshold ? "low-txt" : ""}>
                                            {p.stockQuantity} {t(`units.${p.unit}`, p.unit)}
                                        </span>
                                    </div>
                                    <div className="pos-prod-price">{formatMoney(p.sellingPrice)}</div>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Right: Invoice Builder */}
                <form className="products-main-card billing-cart-card billing-cart-pad" onSubmit={handleSubmit}>
                    <div className="purchase-form-group">
                        <label>{t("billing.selectCustomer")} *</label>
                        <select
                            value={customerId}
                            onChange={(e) => setCustomerId(e.target.value)}
                            required
                        >
                            <option value="">{t("billing.chooseCustomer")}</option>
                            {customers.map((c) => (
                                <option key={c._id} value={c._id}>
                                    {c.name} ({c.phone})
                                    {c.totalOutstanding > 0 ? ` · Due ₹${c.totalOutstanding}` : ""}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="cart-table-wrap">
                        {cart.length === 0 ? (
                            <div className="cart-empty">{t("billing.emptyCart")}</div>
                        ) : (
                            <table className="products-table compact-table">
                                <thead>
                                    <tr>
                                        <th>{t("billing.product")}</th>
                                        <th>{t("billing.qty")}</th>
                                        <th>{t("billing.price")}</th>
                                        <th>{t("billing.lineTotal")}</th>
                                        <th></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {cart.map((item) => {
                                        const compatibleUnits = getCompatibleSaleUnits(item.unit);
                                        const presets = getQuickQtyPresets(item.unit);
                                        const baseQty = getLineBaseQty(item);
                                        const lineTotal = Math.round(baseQty * item.unitPrice * 100) / 100;
                                        return (
                                            <tr key={item.productId}>
                                                <td>
                                                    <strong>{item.name}</strong>
                                                    <div className="tiny-sub">
                                                        {t("products.stock")}: {item.maxStock} {t(`units.${item.unit}`, item.unit)}
                                                    </div>
                                                    {presets.length > 0 && (
                                                        <div className="quick-unit-chips">
                                                            {presets.map((pr) => (
                                                                <button
                                                                    key={pr.label}
                                                                    type="button"
                                                                    className={`unit-chip ${
                                                                        item.saleUnit === pr.unit && Number(item.quantity) === pr.qty
                                                                            ? "active"
                                                                            : ""
                                                                    }`}
                                                                    onClick={() => {
                                                                        const maxInPr = convertToBaseUnit(item.maxStock, item.unit, pr.unit);
                                                                        setCart((prev) =>
                                                                            prev.map((c) =>
                                                                                c.productId === item.productId
                                                                                    ? { ...c, saleUnit: pr.unit, quantity: Math.min(maxInPr, pr.qty) }
                                                                                    : c
                                                                            )
                                                                        );
                                                                    }}
                                                                >
                                                                    {pr.label}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    )}
                                                </td>
                                                <td>
                                                    <div className="unit-inline-group">
                                                        <input
                                                            type="number"
                                                            className="inline-num-input"
                                                            min="0.001"
                                                            step="any"
                                                            value={item.quantity}
                                                            onChange={(e) =>
                                                                updateCartItem(item.productId, "quantity", e.target.value)
                                                            }
                                                        />
                                                        {compatibleUnits.length > 1 ? (
                                                            <select
                                                                className="unit-inline-select"
                                                                value={item.saleUnit || item.unit}
                                                                onChange={(e) =>
                                                                    updateCartItem(item.productId, "saleUnit", e.target.value)
                                                                }
                                                            >
                                                                {compatibleUnits.map((u) => (
                                                                    <option key={u} value={u}>
                                                                        {t(`units.${u}`, u)}
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        ) : (
                                                            <span className="tiny-sub">{t(`units.${item.unit}`, item.unit)}</span>
                                                        )}
                                                    </div>
                                                    {item.saleUnit && item.saleUnit !== item.unit && (
                                                        <div className="tiny-sub">= {baseQty} {t(`units.${item.unit}`, item.unit)}</div>
                                                    )}
                                                </td>
                                                <td>
                                                    <input
                                                        type="number"
                                                        className="inline-num-input"
                                                        min="0"
                                                        step="0.01"
                                                        value={item.unitPrice}
                                                        onChange={(e) =>
                                                            updateCartItem(item.productId, "unitPrice", e.target.value)
                                                        }
                                                    />
                                                    <div className="tiny-sub">/{t(`units.${item.unit}`, item.unit)}</div>
                                                </td>
                                                <td>
                                                    <strong>{formatMoney(lineTotal)}</strong>
                                                </td>
                                                <td>
                                                    <button
                                                        type="button"
                                                        className="icon-action delete"
                                                        onClick={() => removeCartItem(item.productId)}
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        )}
                    </div>

                    <div className="bill-summary-box">
                        <div className="bill-sum-row">
                            <span>{t("common.subtotal")}</span>
                            <strong>{formatMoney(subtotal)}</strong>
                        </div>
                        <div className="bill-sum-row">
                            <span>{t("common.discount")} (₹)</span>
                            <input
                                type="number"
                                className="inline-num-input"
                                min="0"
                                max={subtotal}
                                step="0.01"
                                value={discount}
                                onChange={(e) => setDiscount(e.target.value)}
                            />
                        </div>
                        <div className="bill-sum-row final">
                            <span>{t("common.finalAmount")}</span>
                            <strong>{formatMoney(finalAmount)}</strong>
                        </div>
                    </div>

                    {/* Split Payments */}
                    <div className="split-pay-section">
                        <div className="split-pay-header">
                            <label>{t("billing.paymentDetails")}</label>
                            <div className="quick-pay-links">
                                <button type="button" className="table-pill-btn primary" onClick={fillFullPaid}>
                                    {t("billing.fillRemaining")}
                                </button>
                                <button type="button" className="table-pill-btn" onClick={markFullUdhaar}>
                                    {t("billing.markCredit")}
                                </button>
                            </div>
                        </div>

                        {splits.map((split, idx) => (
                            <div className="split-pay-row" key={idx}>
                                <select
                                    value={split.method}
                                    onChange={(e) => updateSplit(idx, "method", e.target.value)}
                                >
                                    {PAYMENT_METHOD_OPTIONS.map((m) => (
                                        <option key={m} value={m}>
                                            {t(`paymentMethods.${m}`)}
                                        </option>
                                    ))}
                                </select>
                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    placeholder="₹0"
                                    value={split.amount}
                                    onChange={(e) => updateSplit(idx, "amount", e.target.value)}
                                />
                                <input
                                    type="text"
                                    placeholder={t("payments.refPlaceholder")}
                                    value={split.referenceId}
                                    onChange={(e) => updateSplit(idx, "referenceId", e.target.value)}
                                />
                                {splits.length > 1 && (
                                    <button
                                        type="button"
                                        className="icon-action delete"
                                        onClick={() => removeSplitRow(idx)}
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                )}
                            </div>
                        ))}

                        <button type="button" className="table-pill-btn" onClick={addSplitRow}>
                            {t("billing.addPaymentRow")}
                        </button>

                        <div className="bill-status-strip">
                            <span className="payment-paid">
                                {t("common.paid")}: <strong>{formatMoney(totalPaid)}</strong>
                            </span>
                            <span className={remainingUdhaar > 0 ? "payment-pending" : "payment-paid"}>
                                {t("common.remaining")}: <strong>{formatMoney(remainingUdhaar)}</strong>
                            </span>
                        </div>
                    </div>

                    <div className="purchase-form-group">
                        <input
                            type="text"
                            placeholder={t("billing.billNotePlaceholder")}
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                        />
                    </div>

                    <button
                        type="submit"
                        className="purchase-submit-button"
                        disabled={submitting || cart.length === 0}
                    >
                        {submitting ? t("billing.generating") : t("billing.generateInvoice")}
                    </button>
                </form>
            </div>
        </div>
    );
};

export default Billing;
