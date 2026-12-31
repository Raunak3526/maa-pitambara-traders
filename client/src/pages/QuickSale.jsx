import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { Zap, Search, Trash2, Printer, Download, Plus, Minus, IndianRupee, ShoppingBag } from "lucide-react";
import api from "../api/api";
import InvoicePreview from "../components/InvoicePreview";
import {
    formatDateTime,
    formatMoney,
    generateIdempotencyKey,
    PAYMENT_METHOD_OPTIONS
} from "../utils/format";
import {
    convertToBaseUnit,
    formatLineQtyDisplay,
    getCompatibleSaleUnits,
    getQuickQtyPresets
} from "../utils/units";
import { downloadPdfFromElement } from "../utils/invoicePdf";

const QuickSale = () => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language === "hi" ? "hi" : "en";
    const receiptRef = useRef(null);

    // Mode A = "detailed" (existing), Mode B = "amount" (Quick Amount Sale / केवल राशि से बिक्री)
    const [saleMode, setSaleMode] = useState("detailed");

    const [products, setProducts] = useState([]);
    const [recentQuick, setRecentQuick] = useState([]);
    const [shopSettings, setShopSettings] = useState(null);
    const [loading, setLoading] = useState(true);

    // Mode A state
    const [search, setSearch] = useState("");
    const [cart, setCart] = useState([]);
    const [method, setMethod] = useState("CASH");
    const [useSplit, setUseSplit] = useState(false);
    const [splits, setSplits] = useState([
        { method: "CASH", amount: "", referenceId: "" },
        { method: "UPI", amount: "", referenceId: "" }
    ]);
    const [referenceId, setReferenceId] = useState("");
    const [saving, setSaving] = useState(false);
    const [idempKey, setIdempKey] = useState(() => generateIdempotencyKey("qs"));

    // Mode B (Quick Amount Sale) state
    const [manualAmount, setManualAmount] = useState("");
    const [manualDescription, setManualDescription] = useState("");
    const [manualMethod, setManualMethod] = useState("CASH");
    const [manualRef, setManualRef] = useState("");
    const [manualCost, setManualCost] = useState("");
    const [manualIdempKey, setManualIdempKey] = useState(() => generateIdempotencyKey("ms"));

    const [lastReceipt, setLastReceipt] = useState(null);

    const loadData = async () => {
        try {
            const [pRes, iRes, sRes] = await Promise.all([
                api.get("/products"),
                api.get("/invoices?saleType=QUICK_SALE,MANUAL_AMOUNT"),
                api.get("/settings")
            ]);
            setProducts(pRes.data.products || []);
            setRecentQuick((iRes.data.invoices || []).slice(0, 15));
            setShopSettings(sRes.data.settings || null);
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to load quick sale data");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    const filteredProducts = useMemo(() => {
        const q = search.trim().toLowerCase();
        return products.filter(
            (p) =>
                !q ||
                p.name?.toLowerCase().includes(q) ||
                p.sku?.toLowerCase().includes(q) ||
                p.category?.toLowerCase().includes(q)
        );
    }, [products, search]);

    const getLineBaseQty = (item) =>
        convertToBaseUnit(item.quantity, item.saleUnit || item.unit, item.unit);

    const addItem = (product) => {
        if (product.stockQuantity <= 0) {
            toast.error(t("validation.insufficientStock"));
            return;
        }
        setCart((prev) => {
            const found = prev.find((i) => i.productId === product._id);
            if (found) {
                const nextBase = Math.min(product.stockQuantity, getLineBaseQty(found) + 1);
                return prev.map((i) =>
                    i.productId === product._id
                        ? { ...i, quantity: nextBase, saleUnit: product.unit }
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

    const adjustQty = (productId, delta) => {
        setCart((prev) =>
            prev
                .map((i) => {
                    if (i.productId !== productId) return i;
                    const maxInUnit = convertToBaseUnit(i.maxStock, i.unit, i.saleUnit || i.unit);
                    const next = Math.min(maxInUnit, Math.max(0, Number(i.quantity) + delta));
                    return { ...i, quantity: next };
                })
                .filter((i) => i.quantity > 0)
        );
    };

    const changeSaleUnit = (productId, nextUnit) => {
        setCart((prev) =>
            prev.map((item) => {
                if (item.productId !== productId) return item;
                const maxInNext = convertToBaseUnit(item.maxStock, item.unit, nextUnit);
                const curBase = getLineBaseQty(item);
                const converted = curBase > 0 ? convertToBaseUnit(curBase, item.unit, nextUnit) : 1;
                return {
                    ...item,
                    saleUnit: nextUnit,
                    quantity: Math.min(maxInNext, converted)
                };
            })
        );
    };

    const totalAmount = useMemo(
        () =>
            Math.round(
                cart.reduce((sum, i) => sum + getLineBaseQty(i) * i.unitPrice, 0) * 100
            ) / 100,
        [cart]
    );

    const handleSaveQuickSale = async () => {
        if (cart.length === 0) {
            toast.error(t("validation.addOneItem"));
            return;
        }

        let payments;
        if (useSplit) {
            payments = splits
                .filter((s) => Number(s.amount) > 0)
                .map((s) => ({
                    method: s.method,
                    amount: Number(s.amount),
                    referenceId: s.referenceId?.trim() || ""
                }));
            const splitSum =
                Math.round(payments.reduce((a, b) => a + b.amount, 0) * 100) / 100;
            if (Math.abs(splitSum - totalAmount) > 0.01) {
                toast.error(t("validation.quickSaleFullPay"));
                return;
            }
        } else {
            payments = [{ method, amount: totalAmount, referenceId: referenceId.trim() }];
        }

        setSaving(true);
        try {
            const res = await api.post("/invoices", {
                saleType: "QUICK_SALE",
                items: cart.map((i) => ({
                    productId: i.productId,
                    quantity: i.quantity,
                    saleUnit: i.saleUnit || i.unit,
                    unitPrice: i.unitPrice
                })),
                discount: 0,
                payments,
                idempotencyKey: idempKey
            });
            toast.success(t("quickSale.saleSaved"));
            setLastReceipt(res.data.invoice);
            setCart([]);
            setReferenceId("");
            setUseSplit(false);
            setSplits([
                { method: "CASH", amount: "", referenceId: "" },
                { method: "UPI", amount: "", referenceId: "" }
            ]);
            setIdempKey(generateIdempotencyKey("qs"));
            await loadData();
        } catch (err) {
            toast.error(err.response?.data?.message || "Quick sale failed");
        } finally {
            setSaving(false);
        }
    };

    const handleSaveManualSale = async (e) => {
        e.preventDefault();
        const amt = Number(manualAmount);
        if (!Number.isFinite(amt) || amt <= 0) {
            toast.error(t("validation.positiveAmount"));
            return;
        }
        if (manualCost !== "" && (Number.isNaN(Number(manualCost)) || Number(manualCost) < 0)) {
            toast.error(t("validation.positiveAmount"));
            return;
        }

        setSaving(true);
        try {
            const res = await api.post("/invoices/manual-sale", {
                amount: amt,
                description: manualDescription.trim(),
                paymentMethod: manualMethod,
                referenceId: manualRef.trim(),
                costAmount: manualCost !== "" ? Number(manualCost) : undefined,
                idempotencyKey: manualIdempKey
            });
            toast.success(t("quickSale.manualSaved"));
            setLastReceipt(res.data.invoice);
            setManualAmount("");
            setManualDescription("");
            setManualRef("");
            setManualCost("");
            setManualMethod("CASH");
            setManualIdempKey(generateIdempotencyKey("ms"));
            await loadData();
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to save manual sale");
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return <div className="dashboard-loading">{t("common.loading")}</div>;
    }

    return (
        <div className="products-page">
            <div className="products-page-header">
                <div>
                    <p className="page-eyebrow">{t("quickSale.eyebrow")}</p>
                    <h1>
                        <Zap size={26} style={{ verticalAlign: "middle", marginRight: 6, color: "#f59e0b" }} />
                        {t("quickSale.title")}
                    </h1>
                    <span>{t("quickSale.noCustomerRequired")}</span>
                </div>
            </div>

            {/* Mode Switcher: Mode A (Detailed Sale) vs Mode B (Quick Amount Sale) */}
            <div className="quick-mode-switch no-print">
                <button
                    type="button"
                    className={`quick-mode-btn ${saleMode === "detailed" ? "active" : ""}`}
                    onClick={() => setSaleMode("detailed")}
                >
                    <ShoppingBag size={16} />
                    {t("quickSale.modeDetailed")}
                </button>
                <button
                    type="button"
                    className={`quick-mode-btn ${saleMode === "amount" ? "active" : ""}`}
                    onClick={() => setSaleMode("amount")}
                >
                    <IndianRupee size={16} />
                    {t("quickSale.modeAmount")}
                </button>
            </div>

            {saleMode === "amount" ? (
                <div className="products-main-card" style={{ maxWidth: 640 }}>
                    <div className="products-toolbar">
                        <div>
                            <h3>{t("quickSale.manualTitle")}</h3>
                            <p>{t("quickSale.manualSubtitle")}</p>
                        </div>
                    </div>

                    <form className="card-body-pad" onSubmit={handleSaveManualSale}>
                        <div className="purchase-form-group">
                            <label>{t("quickSale.manualAmountLabel")} *</label>
                            <input
                                type="number"
                                min="0.01"
                                step="0.01"
                                placeholder={t("quickSale.manualAmountPlaceholder")}
                                value={manualAmount}
                                onChange={(e) => setManualAmount(e.target.value)}
                                style={{ fontSize: 22, fontWeight: 700, padding: "12px 14px" }}
                                autoFocus
                                required
                            />
                        </div>

                        <div className="purchase-form-group">
                            <label>{t("quickSale.manualDescLabel")}</label>
                            <input
                                type="text"
                                placeholder={t("quickSale.manualDescPlaceholder")}
                                value={manualDescription}
                                onChange={(e) => setManualDescription(e.target.value)}
                                maxLength={160}
                            />
                        </div>

                        <div className="purchase-form-group">
                            <label>{t("quickSale.paymentMode")}</label>
                            <div className="quick-method-pills">
                                {PAYMENT_METHOD_OPTIONS.map((m) => (
                                    <button
                                        key={m}
                                        type="button"
                                        className={`tab-pill ${manualMethod === m ? "active" : ""}`}
                                        onClick={() => setManualMethod(m)}
                                    >
                                        {t(`paymentMethods.${m}`)}
                                    </button>
                                ))}
                            </div>
                            {manualMethod !== "CASH" && (
                                <input
                                    type="text"
                                    className="quick-ref-input"
                                    placeholder={t("payments.refPlaceholder")}
                                    value={manualRef}
                                    onChange={(e) => setManualRef(e.target.value)}
                                />
                            )}
                        </div>

                        <div className="purchase-form-group">
                            <label>{t("quickSale.manualCostLabel")}</label>
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                placeholder={t("quickSale.manualCostPlaceholder")}
                                value={manualCost}
                                onChange={(e) => setManualCost(e.target.value)}
                            />
                            <small style={{ color: "#64748b", marginTop: 4, display: "block" }}>
                                {t("quickSale.manualCostHint")}
                            </small>
                        </div>

                        <button
                            type="submit"
                            className="purchase-submit-button"
                            disabled={saving || !manualAmount}
                        >
                            {saving
                                ? t("common.saving")
                                : `${t("quickSale.manualSaveBtn")}${manualAmount ? ` · ${formatMoney(manualAmount)}` : ""}`}
                        </button>
                    </form>
                </div>
            ) : (
                <div className="billing-grid">
                    <div className="products-main-card">
                        <div className="products-toolbar">
                            <div className="product-search" style={{ width: "100%", maxWidth: "420px" }}>
                                <Search size={16} />
                                <input
                                    type="text"
                                    placeholder={t("quickSale.searchProducts")}
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    autoFocus
                                />
                            </div>
                        </div>

                        <div className="pos-product-grid pos-grid-pad">
                            {filteredProducts.map((p) => (
                                <button
                                    key={p._id}
                                    type="button"
                                    className={`pos-product-card ${p.stockQuantity <= 0 ? "disabled" : ""}`}
                                    onClick={() => addItem(p)}
                                    disabled={p.stockQuantity <= 0}
                                >
                                    <div className="pos-prod-name">{p.name}</div>
                                    <div className="pos-prod-meta">
                                        <span>{p.category}</span>
                                        <span>{p.stockQuantity} {t(`units.${p.unit}`, p.unit)}</span>
                                    </div>
                                    <div className="pos-prod-price">
                                        {formatMoney(p.sellingPrice)} / {t(`units.${p.unit}`, p.unit)}
                                    </div>
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="products-main-card billing-cart-card billing-cart-pad">
                        <h3>{t("quickSale.cartTitle")}</h3>

                        {cart.length === 0 ? (
                            <div className="cart-empty">{t("quickSale.emptyCart")}</div>
                        ) : (
                            <div className="quick-cart-list">
                                {cart.map((item) => {
                                    const compatibleUnits = getCompatibleSaleUnits(item.unit);
                                    const presets = getQuickQtyPresets(item.unit);
                                    const baseQty = getLineBaseQty(item);
                                    const lineTotal = Math.round(baseQty * item.unitPrice * 100) / 100;
                                    const stepVal =
                                        item.saleUnit === "gram" || item.saleUnit === "ml" ? 50 : 1;

                                    return (
                                        <div className="quick-cart-item" key={item.productId}>
                                            <div className="quick-cart-info">
                                                <strong>{item.name}</strong>
                                                <span>
                                                    {formatMoney(item.unitPrice)} / {t(`units.${item.unit}`, item.unit)}
                                                </span>
                                            </div>
                                            <div className="unit-inline-group">
                                                <div className="qty-stepper">
                                                    <button type="button" onClick={() => adjustQty(item.productId, -stepVal)}>
                                                        <Minus size={14} />
                                                    </button>
                                                    <input
                                                        type="number"
                                                        min="0.001"
                                                        step="any"
                                                        value={item.quantity}
                                                        onChange={(e) => {
                                                            const maxInUnit = convertToBaseUnit(item.maxStock, item.unit, item.saleUnit || item.unit);
                                                            const v = Math.min(maxInUnit, Math.max(0.001, Number(e.target.value) || 0));
                                                            setCart((prev) =>
                                                                prev.map((c) =>
                                                                    c.productId === item.productId ? { ...c, quantity: v } : c
                                                                )
                                                            );
                                                        }}
                                                    />
                                                    <button type="button" onClick={() => adjustQty(item.productId, stepVal)}>
                                                        <Plus size={14} />
                                                    </button>
                                                </div>
                                                {compatibleUnits.length > 1 && (
                                                    <select
                                                        className="unit-inline-select"
                                                        value={item.saleUnit || item.unit}
                                                        onChange={(e) => changeSaleUnit(item.productId, e.target.value)}
                                                    >
                                                        {compatibleUnits.map((u) => (
                                                            <option key={u} value={u}>{t(`units.${u}`, u)}</option>
                                                        ))}
                                                    </select>
                                                )}
                                            </div>
                                            <strong>{formatMoney(lineTotal)}</strong>
                                            <button
                                                type="button"
                                                className="icon-action delete"
                                                onClick={() => adjustQty(item.productId, -999999)}
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                            {presets.length > 0 && (
                                                <div className="quick-unit-chips quick-cart-chips-row">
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
                                                    {item.saleUnit !== item.unit && (
                                                        <span className="tiny-sub" style={{ alignSelf: "center", marginLeft: 4 }}>
                                                            = {baseQty} {t(`units.${item.unit}`, item.unit)}
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        <div className="sale-estimate-box" style={{ marginTop: 14 }}>
                            <span>{t("common.total")}</span>
                            <strong style={{ fontSize: 22 }}>{formatMoney(totalAmount)}</strong>
                        </div>

                        <div className="quick-pay-mode-row">
                            <label>
                                <input
                                    type="checkbox"
                                    checked={useSplit}
                                    onChange={(e) => setUseSplit(e.target.checked)}
                                />{" "}
                                {t("quickSale.splitPayment")}
                            </label>
                        </div>

                        {!useSplit ? (
                            <div className="quick-method-pills">
                                {PAYMENT_METHOD_OPTIONS.map((m) => (
                                    <button
                                        key={m}
                                        type="button"
                                        className={`tab-pill ${method === m ? "active" : ""}`}
                                        onClick={() => setMethod(m)}
                                    >
                                        {t(`paymentMethods.${m}`)}
                                    </button>
                                ))}
                                {method !== "CASH" && (
                                    <input
                                        type="text"
                                        className="quick-ref-input"
                                        placeholder={t("payments.refPlaceholder")}
                                        value={referenceId}
                                        onChange={(e) => setReferenceId(e.target.value)}
                                    />
                                )}
                            </div>
                        ) : (
                            <div className="split-pay-section">
                                {splits.map((s, idx) => (
                                    <div className="split-pay-row" key={idx}>
                                        <select
                                            value={s.method}
                                            onChange={(e) =>
                                                setSplits((prev) =>
                                                    prev.map((x, i) =>
                                                        i === idx ? { ...x, method: e.target.value } : x
                                                    )
                                                )
                                            }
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
                                            value={s.amount}
                                            onChange={(e) =>
                                                setSplits((prev) =>
                                                    prev.map((x, i) =>
                                                        i === idx ? { ...x, amount: e.target.value } : x
                                                    )
                                                )
                                            }
                                        />
                                    </div>
                                ))}
                            </div>
                        )}

                        <button
                            type="button"
                            className="purchase-submit-button"
                            style={{ marginTop: 14 }}
                            onClick={handleSaveQuickSale}
                            disabled={saving || cart.length === 0}
                        >
                            {saving ? t("common.saving") : `${t("quickSale.completeSale")} · ${formatMoney(totalAmount)}`}
                        </button>
                    </div>
                </div>
            )}

            {lastReceipt && (
                <div className="products-main-card" style={{ marginTop: 22 }}>
                    <div className="products-toolbar no-print">
                        <h3>{lastReceipt.invoiceNumber} — {t("quickSale.saleSaved")}</h3>
                        <div className="header-btn-group">
                            <button
                                className="primary-action"
                                onClick={() =>
                                    downloadPdfFromElement(receiptRef.current, `${lastReceipt.invoiceNumber}.pdf`)
                                }
                            >
                                <Download size={15} /> {t("common.downloadPdf")}
                            </button>
                            <button className="secondary-action" onClick={() => window.print()}>
                                <Printer size={15} /> {t("quickSale.printReceipt")}
                            </button>
                        </div>
                    </div>
                    <div className="invoice-preview-wrap">
                        <InvoicePreview ref={receiptRef} invoice={lastReceipt} shopSettings={shopSettings} />
                    </div>
                </div>
            )}

            <div className="products-main-card" style={{ marginTop: 22 }}>
                <div className="products-toolbar">
                    <h3>{t("quickSale.recentQuickSales")}</h3>
                </div>
                <div className="products-table-wrapper">
                    <table className="products-table">
                        <thead>
                            <tr>
                                <th>{t("billing.invoiceNumber")}</th>
                                <th>{t("common.date")}</th>
                                <th>{t("billing.product")}</th>
                                <th>{t("payments.method")}</th>
                                <th>{t("quickSale.createdBy")}</th>
                                <th>{t("common.total")}</th>
                                <th>{t("common.actions")}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {recentQuick.length === 0 ? (
                                <tr><td colSpan={7} style={{ textAlign: "center", padding: 24 }}>{t("common.noData")}</td></tr>
                            ) : (
                                recentQuick.map((inv) => (
                                    <tr key={inv._id}>
                                        <td>
                                            <strong>{inv.invoiceNumber}</strong>
                                            {inv.saleType === "MANUAL_AMOUNT" && (
                                                <span className="badge-unitemized" style={{ marginLeft: 6 }}>
                                                    {t("quickSale.manualBadge")}
                                                </span>
                                            )}
                                        </td>
                                        <td>{formatDateTime(inv.invoiceDate, lang)}</td>
                                        <td>
                                            {inv.items
                                                .map((i) =>
                                                    i.isManual
                                                        ? i.name
                                                        : `${i.name} × ${formatLineQtyDisplay(i, t)}`
                                                )
                                                .join(", ")}
                                        </td>
                                        <td>
                                            {(inv.initialPaymentBreakdown || [])
                                                .map((s) => `${t(`paymentMethods.${s.method}`, s.method)} ${formatMoney(s.amount)}`)
                                                .join(" + ")}
                                        </td>
                                        <td>{inv.createdBy?.name || "-"}</td>
                                        <td><strong>{formatMoney(inv.finalAmount)}</strong></td>
                                        <td>
                                            <button className="table-pill-btn" onClick={() => setLastReceipt(inv)}>
                                                {t("common.view")}
                                            </button>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default QuickSale;
