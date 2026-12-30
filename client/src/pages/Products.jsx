import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { Package, AlertTriangle, XCircle, CheckCircle2, Plus, Search, Edit2, Trash2, History, SlidersHorizontal } from "lucide-react";
import api from "../api/api";
import ProductModal from "../components/ProductModal";
import { formatDateTime, formatMoney } from "../utils/format";

const EMPTY_PRODUCT_FORM = {
    name: "",
    sku: "",
    category: "",
    purchasePrice: "",
    sellingPrice: "",
    stockQuantity: "",
    unit: "piece",
    lowStockThreshold: "5",
    description: ""
};

const Products = () => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language === "hi" ? "hi" : "en";

    const [products, setProducts] = useState([]);
    const [showProductModal, setShowProductModal] = useState(false);
    const [editingProductId, setEditingProductId] = useState(null);
    const [productForm, setProductForm] = useState(EMPTY_PRODUCT_FORM);
    const [savingProduct, setSavingProduct] = useState(false);
    const [deletingId, setDeletingId] = useState(null);

    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [category, setCategory] = useState("All");
    const [stockFilter, setStockFilter] = useState("ALL");

    // Stock adjustment modal
    const [adjustTarget, setAdjustTarget] = useState(null);
    const [adjustQty, setAdjustQty] = useState("");
    const [adjustReason, setAdjustReason] = useState("");
    const [adjusting, setAdjusting] = useState(false);

    // Stock history modal
    const [historyTarget, setHistoryTarget] = useState(null);
    const [historyRows, setHistoryRows] = useState([]);

    const fetchProducts = async () => {
        try {
            const response = await api.get("/products");
            setProducts(response.data.products || []);
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to load products");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchProducts();
    }, []);

    const categories = useMemo(
        () => ["All", ...new Set(products.map((p) => p.category).filter(Boolean))],
        [products]
    );

    const filteredProducts = useMemo(() => {
        const q = search.trim().toLowerCase();
        return products.filter((p) => {
            const matchesSearch =
                !q ||
                p.name?.toLowerCase().includes(q) ||
                p.sku?.toLowerCase().includes(q) ||
                p.category?.toLowerCase().includes(q);
            const matchesCategory = category === "All" || p.category === category;
            const matchesStock =
                stockFilter === "ALL" ||
                (stockFilter === "LOW" && p.stockQuantity > 0 && p.stockQuantity <= p.lowStockThreshold) ||
                (stockFilter === "OUT" && p.stockQuantity <= 0);
            return matchesSearch && matchesCategory && matchesStock;
        });
    }, [products, search, category, stockFilter]);

    const lowStockProducts = products.filter(
        (p) => p.stockQuantity > 0 && p.stockQuantity <= p.lowStockThreshold
    ).length;
    const outOfStockProducts = products.filter((p) => p.stockQuantity <= 0).length;

    const getStockStatus = (p) => {
        if (p.stockQuantity <= 0) return { text: t("products.outOfStock"), className: "product-status out" };
        if (p.stockQuantity <= p.lowStockThreshold) return { text: t("products.lowStock"), className: "product-status low" };
        return { text: t("products.inStock"), className: "product-status good" };
    };

    const openAddModal = () => {
        setEditingProductId(null);
        setProductForm(EMPTY_PRODUCT_FORM);
        setShowProductModal(true);
    };

    const openEditModal = (p) => {
        setEditingProductId(p._id);
        setProductForm({
            name: p.name || "",
            sku: p.sku || "",
            category: p.category || "",
            purchasePrice: String(p.purchasePrice ?? ""),
            sellingPrice: String(p.sellingPrice ?? ""),
            stockQuantity: "",
            unit: p.unit || "piece",
            lowStockThreshold: String(p.lowStockThreshold ?? 5),
            description: p.description || ""
        });
        setShowProductModal(true);
    };

    const handleSaveProduct = async (e) => {
        e.preventDefault();
        setSavingProduct(true);
        const payload = {
            name: productForm.name.trim(),
            sku: productForm.sku?.trim() || "",
            category: productForm.category.trim(),
            purchasePrice: productForm.purchasePrice !== "" ? Number(productForm.purchasePrice) : 0,
            sellingPrice: Number(productForm.sellingPrice),
            stockQuantity: productForm.stockQuantity !== "" ? Number(productForm.stockQuantity) : 0,
            unit: productForm.unit,
            lowStockThreshold: Number(productForm.lowStockThreshold),
            description: productForm.description.trim()
        };

        try {
            if (editingProductId) {
                await api.put(`/products/${editingProductId}`, payload);
                toast.success("Product updated!");
            } else {
                await api.post("/products", payload);
                toast.success("Product added!");
            }
            setShowProductModal(false);
            setEditingProductId(null);
            await fetchProducts();
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to save product");
        } finally {
            setSavingProduct(false);
        }
    };

    const handleDelete = async (p) => {
        if (!window.confirm(t("products.confirmDelete"))) return;
        setDeletingId(p._id);
        try {
            await api.delete(`/products/${p._id}`);
            toast.success(`${p.name} removed`);
            await fetchProducts();
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to delete product");
        } finally {
            setDeletingId(null);
        }
    };

    const handleAdjustSubmit = async (e) => {
        e.preventDefault();
        const delta = Number(adjustQty);
        if (!Number.isFinite(delta) || delta === 0) {
            toast.error("Enter a non-zero quantity change");
            return;
        }
        setAdjusting(true);
        try {
            await api.post(`/products/${adjustTarget._id}/adjust-stock`, {
                quantityChange: delta,
                reason: adjustReason.trim()
            });
            toast.success("Stock adjusted!");
            setAdjustTarget(null);
            setAdjustQty("");
            setAdjustReason("");
            await fetchProducts();
        } catch (err) {
            toast.error(err.response?.data?.message || "Stock adjustment failed");
        } finally {
            setAdjusting(false);
        }
    };

    const openHistory = async (p) => {
        setHistoryTarget(p);
        setHistoryRows([]);
        try {
            const res = await api.get(`/products/${p._id}/stock-history`);
            setHistoryRows(res.data.transactions || []);
        } catch {
            toast.error("Failed to load stock history");
        }
    };

    if (loading) return <div className="dashboard-loading">{t("common.loading")}</div>;

    return (
        <div className="products-page">
            <div className="products-page-header">
                <div>
                    <p className="page-eyebrow">{t("products.eyebrow")}</p>
                    <h1>{t("products.title")}</h1>
                    <span>{t("products.subtitle")}</span>
                </div>
                <button className="primary-action" onClick={openAddModal}>
                    <Plus size={18} /> {t("products.addProduct").replace("+ ", "")}
                </button>
            </div>

            <div className="product-summary-grid">
                <div className="product-summary-card" onClick={() => setStockFilter("ALL")} style={{ cursor: "pointer" }}>
                    <div className="summary-icon"><Package size={20} /></div>
                    <div><span>{t("products.totalProducts")}</span><strong>{products.length}</strong></div>
                </div>
                <div className="product-summary-card" onClick={() => setStockFilter("LOW")} style={{ cursor: "pointer" }}>
                    <div className="summary-icon warning"><AlertTriangle size={20} /></div>
                    <div><span>{t("products.lowStock")}</span><strong>{lowStockProducts}</strong></div>
                </div>
                <div className="product-summary-card" onClick={() => setStockFilter("OUT")} style={{ cursor: "pointer" }}>
                    <div className="summary-icon danger"><XCircle size={20} /></div>
                    <div><span>{t("products.outOfStock")}</span><strong>{outOfStockProducts}</strong></div>
                </div>
                <div className="product-summary-card" onClick={() => setStockFilter("ALL")} style={{ cursor: "pointer" }}>
                    <div className="summary-icon success"><CheckCircle2 size={20} /></div>
                    <div><span>{t("products.available")}</span><strong>{products.length - outOfStockProducts}</strong></div>
                </div>
            </div>

            <div className="products-main-card">
                <div className="products-toolbar">
                    <div className="product-search">
                        <Search size={16} />
                        <input
                            type="text"
                            placeholder={t("products.searchPlaceholder")}
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </div>
                    <div className="product-filters">
                        <select value={category} onChange={(e) => setCategory(e.target.value)}>
                            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                        <select value={stockFilter} onChange={(e) => setStockFilter(e.target.value)}>
                            <option value="ALL">{t("common.all")}</option>
                            <option value="LOW">{t("products.lowStock")}</option>
                            <option value="OUT">{t("products.outOfStock")}</option>
                        </select>
                    </div>
                </div>

                <div className="products-table-wrapper">
                    <table className="products-table">
                        <thead>
                            <tr>
                                <th>{t("products.productName")}</th>
                                <th>{t("products.category")}</th>
                                <th>{t("products.purchasePrice")}</th>
                                <th>{t("products.sellingPrice")}</th>
                                <th>{t("products.margin")}</th>
                                <th>{t("products.stock")}</th>
                                <th>{t("common.status")}</th>
                                <th>{t("common.actions")}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredProducts.map((p) => {
                                const st = getStockStatus(p);
                                const margin = (p.sellingPrice || 0) - (p.purchasePrice || 0);
                                return (
                                    <tr key={p._id}>
                                        <td>
                                            <div className="product-name-cell">
                                                <div className="product-avatar">{p.name?.charAt(0).toUpperCase()}</div>
                                                <div>
                                                    <strong>{p.name}</strong>
                                                    <span>{p.sku || p.description || "-"}</span>
                                                </div>
                                            </div>
                                        </td>
                                        <td><span className="category-badge">{p.category}</span></td>
                                        <td>{formatMoney(p.purchasePrice)}</td>
                                        <td><strong>{formatMoney(p.sellingPrice)}</strong></td>
                                        <td className={margin >= 0 ? "payment-paid" : "payment-pending"}>
                                            {formatMoney(margin)}
                                        </td>
                                        <td>
                                            <strong>{p.stockQuantity}</strong> {t(`units.${p.unit}`, p.unit)}
                                        </td>
                                        <td><span className={st.className}><i></i>{st.text}</span></td>
                                        <td>
                                            <div className="product-actions">
                                                <button className="icon-action" title={t("products.adjustStock")} onClick={() => setAdjustTarget(p)}>
                                                    <SlidersHorizontal size={14} />
                                                </button>
                                                <button className="icon-action" title={t("products.stockHistory")} onClick={() => openHistory(p)}>
                                                    <History size={14} />
                                                </button>
                                                <button className="icon-action" title={t("common.edit")} onClick={() => openEditModal(p)}>
                                                    <Edit2 size={14} />
                                                </button>
                                                <button
                                                    className="icon-action delete"
                                                    title={t("common.delete")}
                                                    disabled={deletingId === p._id}
                                                    onClick={() => handleDelete(p)}
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

            <ProductModal
                visible={showProductModal}
                onClose={() => !savingProduct && setShowProductModal(false)}
                onSubmit={handleSaveProduct}
                productForm={productForm}
                handleChange={(e) => setProductForm({ ...productForm, [e.target.name]: e.target.value })}
                saving={savingProduct}
                mode={editingProductId ? "edit" : "add"}
            />

            {adjustTarget && (
                <div className="product-modal-overlay" onMouseDown={() => setAdjustTarget(null)}>
                    <div className="product-modal" onMouseDown={(e) => e.stopPropagation()}>
                        <div className="product-modal-header">
                            <div>
                                <h3>{t("products.adjustStock")}</h3>
                                <p>{adjustTarget.name} · Current: {adjustTarget.stockQuantity} {adjustTarget.unit}</p>
                            </div>
                            <button className="modal-close-button" onClick={() => setAdjustTarget(null)}>×</button>
                        </div>
                        <form onSubmit={handleAdjustSubmit}>
                            <div className="purchase-form-group">
                                <label>{t("products.adjustmentQty")} *</label>
                                <input
                                    type="number"
                                    step="0.001"
                                    value={adjustQty}
                                    onChange={(e) => setAdjustQty(e.target.value)}
                                    placeholder="e.g. +10 or -2"
                                    required
                                />
                            </div>
                            <div className="purchase-form-group">
                                <label>{t("products.adjustmentReason")}</label>
                                <input
                                    type="text"
                                    value={adjustReason}
                                    onChange={(e) => setAdjustReason(e.target.value)}
                                    placeholder="Damaged, recount, etc."
                                />
                            </div>
                            <div className="product-modal-actions">
                                <button type="button" className="modal-cancel-button" onClick={() => setAdjustTarget(null)}>
                                    {t("common.cancel")}
                                </button>
                                <button type="submit" className="purchase-submit-button" disabled={adjusting}>
                                    {adjusting ? t("common.saving") : t("common.save")}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {historyTarget && (
                <div className="product-modal-overlay" onMouseDown={() => setHistoryTarget(null)}>
                    <div className="product-modal" style={{ maxWidth: 680 }} onMouseDown={(e) => e.stopPropagation()}>
                        <div className="product-modal-header">
                            <div>
                                <h3>{t("products.stockHistory")}</h3>
                                <p>{historyTarget.name}</p>
                            </div>
                            <button className="modal-close-button" onClick={() => setHistoryTarget(null)}>×</button>
                        </div>
                        <div className="products-table-wrapper" style={{ maxHeight: 380, overflowY: "auto" }}>
                            <table className="products-table">
                                <thead>
                                    <tr>
                                        <th>{t("common.date")}</th>
                                        <th>Type</th>
                                        <th>Change</th>
                                        <th>Before → After</th>
                                        <th>{t("common.notes")}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {historyRows.length === 0 ? (
                                        <tr><td colSpan={5} style={{ textAlign: "center", padding: 20 }}>{t("common.noData")}</td></tr>
                                    ) : (
                                        historyRows.map((h) => (
                                            <tr key={h._id}>
                                                <td>{formatDateTime(h.createdAt, lang)}</td>
                                                <td><span className="category-badge">{h.type}</span></td>
                                                <td className={h.quantityChange >= 0 ? "payment-paid" : "payment-pending"}>
                                                    {h.quantityChange >= 0 ? `+${h.quantityChange}` : h.quantityChange}
                                                </td>
                                                <td>{h.stockBefore} → <strong>{h.stockAfter}</strong></td>
                                                <td>{h.note || "-"}</td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Products;
