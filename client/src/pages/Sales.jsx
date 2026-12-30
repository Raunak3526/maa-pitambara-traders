import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import api from "../api/api";
import { convertToBaseUnit, getCompatibleSaleUnits } from "../utils/units";

const Sales = () => {
    const { t } = useTranslation();
    const [sales, setSales] = useState([]);
    const [customers, setCustomers] = useState([]);
    const [products, setProducts] = useState([]);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [statusFilter, setStatusFilter] = useState("ALL");

    const [formData, setFormData] = useState({
        customerId: "",
        productId: "",
        quantity: "1",
        saleUnit: "",
        sellingPrice: "",
        paidAmount: "",
        notes: ""
    });

    const fetchData = async () => {
        try {
            const [salesRes, customersRes, productsRes] = await Promise.all([
                api.get("/sales"),
                api.get("/customers"),
                api.get("/products")
            ]);

            setSales(salesRes.data.sales);
            setCustomers(customersRes.data.customers);
            setProducts(productsRes.data.products);
        } catch (err) {
            console.error("Failed to fetch sales data:", err);
            setError(
                err.response?.data?.message || "Failed to load sales data"
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        let active = true;
        Promise.all([
            api.get("/sales"),
            api.get("/customers"),
            api.get("/products")
        ])
            .then(([salesRes, customersRes, productsRes]) => {
                if (!active) return;
                setSales(salesRes.data.sales);
                setCustomers(customersRes.data.customers);
                setProducts(productsRes.data.products);
            })
            .catch((err) => {
                if (!active) return;
                console.error("Failed to fetch sales data:", err);
                setError(
                    err.response?.data?.message || "Failed to load sales data"
                );
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, []);

    const selectedProduct = useMemo(
        () => products.find((p) => p._id === formData.productId),
        [products, formData.productId]
    );

    const estimatedTotal = useMemo(() => {
        const rawQty = Number(formData.quantity) || 0;
        const baseQty = selectedProduct
            ? convertToBaseUnit(rawQty, formData.saleUnit || selectedProduct.unit, selectedProduct.unit)
            : rawQty;
        const price = Number(formData.sellingPrice) || 0;
        return Math.round(baseQty * price * 100) / 100;
    }, [formData.quantity, formData.saleUnit, formData.sellingPrice, selectedProduct]);

    const filteredSales = useMemo(() => {
        if (statusFilter === "ALL") return sales;
        return sales.filter((sale) => sale.paymentStatus === statusFilter);
    }, [sales, statusFilter]);

    const totalRevenue = useMemo(
        () => sales.reduce((sum, s) => sum + (s.totalAmount || 0), 0),
        [sales]
    );

    const totalProfit = useMemo(
        () => sales.reduce((sum, s) => sum + (s.profit || 0), 0),
        [sales]
    );

    const totalOutstanding = useMemo(
        () => sales.reduce((sum, s) => sum + (s.remainingAmount || 0), 0),
        [sales]
    );

    const handleChange = (e) => {
        const { name, value } = e.target;
        setError("");
        setSuccess("");

        if (name === "productId") {
            const product = products.find((p) => p._id === value);
            const nextPrice = product ? String(product.sellingPrice) : "";
            const nextTotal = product
                ? Math.round((Number(formData.quantity) || 1) * product.sellingPrice * 100) / 100
                : 0;

            setFormData((prev) => ({
                ...prev,
                productId: value,
                saleUnit: product ? product.unit : "",
                sellingPrice: nextPrice,
                paidAmount: product ? String(nextTotal) : ""
            }));
            return;
        }

        setFormData((prev) => ({
            ...prev,
            [name]: value
        }));
    };

    const setFullPaid = () => {
        setFormData((prev) => ({
            ...prev,
            paidAmount: String(estimatedTotal)
        }));
    };

    const setCreditSale = () => {
        setFormData((prev) => ({
            ...prev,
            paidAmount: "0"
        }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");
        setSuccess("");
        setSaving(true);

        try {
            await api.post("/sales", {
                customerId: formData.customerId,
                productId: formData.productId,
                quantity: Number(formData.quantity),
                saleUnit: formData.saleUnit || selectedProduct?.unit,
                sellingPrice: Number(formData.sellingPrice),
                paidAmount:
                    formData.paidAmount === ""
                        ? 0
                        : Number(formData.paidAmount),
                notes: formData.notes.trim()
            });

            setSuccess("Sale recorded successfully (FIFO cost & stock updated).");
            setFormData({
                customerId: "",
                productId: "",
                quantity: "1",
                saleUnit: "",
                sellingPrice: "",
                paidAmount: "",
                notes: ""
            });
            await fetchData();
        } catch (err) {
            console.error("Failed to create sale:", err);
            setError(
                err.response?.data?.message || "Failed to record sale"
            );
        } finally {
            setSaving(false);
        }
    };

    const formatMoney = (amount) =>
        `₹${Number(amount || 0).toLocaleString("en-IN")}`;

    const formatDate = (date) =>
        new Date(date).toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        });

    const getStatusBadgeClass = (status) => {
        if (status === "PAID") return "product-status good";
        if (status === "PARTIAL") return "product-status low";
        return "product-status out";
    };

    if (loading) {
        return <div className="dashboard-loading">Loading sales...</div>;
    }

    return (
        <div className="purchases-page">
            <div className="purchases-page-header">
                <div>
                    <p className="page-eyebrow">{t("nav.sales")}</p>
                    <h1>{t("nav.sales")}</h1>
                    <span>{t("billing.subtitle")}</span>
                </div>
            </div>

            {error && <div className="error-message">{error}</div>}
            {success && <div className="success-message">{success}</div>}

            <div className="product-summary-grid">
                <div className="product-summary-card">
                    <div className="summary-icon">🧾</div>
                    <div>
                        <span>Total Sales</span>
                        <strong>{sales.length}</strong>
                    </div>
                </div>

                <div className="product-summary-card">
                    <div className="summary-icon">₹</div>
                    <div>
                        <span>Total Revenue</span>
                        <strong>{formatMoney(totalRevenue)}</strong>
                    </div>
                </div>

                <div className="product-summary-card">
                    <div className="summary-icon success">↑</div>
                    <div>
                        <span>Total Profit</span>
                        <strong>{formatMoney(totalProfit)}</strong>
                    </div>
                </div>

                <div className="product-summary-card">
                    <div className="summary-icon danger">!</div>
                    <div>
                        <span>Outstanding Udhaar</span>
                        <strong>{formatMoney(totalOutstanding)}</strong>
                    </div>
                </div>
            </div>

            <div className="purchase-layout">
                <div className="purchase-form-card">
                    <div className="purchase-card-header">
                        <div>
                            <h3>Record New Sale</h3>
                            <p>Deducts stock automatically from oldest purchase batches</p>
                        </div>
                    </div>

                    <form onSubmit={handleSubmit}>
                        <div className="purchase-form-group">
                            <label>Customer</label>
                            <select
                                name="customerId"
                                value={formData.customerId}
                                onChange={handleChange}
                                required
                            >
                                <option value="">Select customer</option>
                                {customers.map((customer) => (
                                    <option
                                        key={customer._id}
                                        value={customer._id}
                                    >
                                        {customer.name} ({customer.phone})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="purchase-form-group">
                            <label>Product</label>
                            <select
                                name="productId"
                                value={formData.productId}
                                onChange={handleChange}
                                required
                            >
                                <option value="">Select product</option>
                                {products.map((product) => (
                                    <option
                                        key={product._id}
                                        value={product._id}
                                        disabled={product.stockQuantity <= 0}
                                    >
                                        {product.name} — {product.stockQuantity}{" "}
                                        {product.unit} left
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="purchase-form-row">
                            <div className="purchase-form-group">
                                <label>Quantity</label>
                                <div className="unit-inline-group">
                                    <input
                                        type="number"
                                        name="quantity"
                                        value={formData.quantity}
                                        onChange={handleChange}
                                        min="0.001"
                                        step="any"
                                        required
                                    />
                                    {selectedProduct && getCompatibleSaleUnits(selectedProduct.unit).length > 1 && (
                                        <select
                                            name="saleUnit"
                                            className="unit-inline-select"
                                            value={formData.saleUnit || selectedProduct.unit}
                                            onChange={handleChange}
                                        >
                                            {getCompatibleSaleUnits(selectedProduct.unit).map((u) => (
                                                <option key={u} value={u}>
                                                    {t(`units.${u}`, u)}
                                                </option>
                                            ))}
                                        </select>
                                    )}
                                </div>
                            </div>

                            <div className="purchase-form-group">
                                <label>Unit Price (₹)</label>
                                <input
                                    type="number"
                                    name="sellingPrice"
                                    value={formData.sellingPrice}
                                    onChange={handleChange}
                                    placeholder="₹0.00"
                                    min="0"
                                    step="0.01"
                                    required
                                />
                            </div>
                        </div>

                        <div className="sale-estimate-box">
                            <span>Total Amount</span>
                            <strong>{formatMoney(estimatedTotal)}</strong>
                        </div>

                        <div className="purchase-form-group">
                            <div className="purchase-product-label-row">
                                <label>Paid Amount (₹)</label>
                                <div className="quick-pay-links">
                                    <button
                                        type="button"
                                        className="add-product-button"
                                        onClick={setFullPaid}
                                    >
                                        Full Paid
                                    </button>
                                    <button
                                        type="button"
                                        className="add-product-button"
                                        onClick={setCreditSale}
                                    >
                                        Credit (₹0)
                                    </button>
                                </div>
                            </div>
                            <input
                                type="number"
                                name="paidAmount"
                                value={formData.paidAmount}
                                onChange={handleChange}
                                placeholder="₹0.00"
                                min="0"
                                max={estimatedTotal || undefined}
                                step="0.01"
                            />
                        </div>

                        <div className="purchase-form-group">
                            <label>Notes</label>
                            <textarea
                                name="notes"
                                value={formData.notes}
                                onChange={handleChange}
                                placeholder="Optional sale notes..."
                                rows="2"
                            />
                        </div>

                        <button
                            type="submit"
                            className="purchase-submit-button"
                            disabled={saving || customers.length === 0}
                        >
                            {saving ? "Recording..." : "Record Sale"}
                        </button>
                    </form>
                </div>

                <div className="purchase-history-card">
                    <div className="products-toolbar">
                        <div>
                            <h3>Sales History</h3>
                            <p>
                                {filteredSales.length} sale
                                {filteredSales.length !== 1 ? "s" : ""} shown
                            </p>
                        </div>

                        <div className="product-filters">
                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                            >
                                <option value="ALL">All Statuses</option>
                                <option value="PAID">Paid</option>
                                <option value="PARTIAL">Partial</option>
                                <option value="CREDIT">Credit</option>
                            </select>
                        </div>
                    </div>

                    {filteredSales.length === 0 ? (
                        <div className="purchase-empty">
                            <div>🧾</div>
                            <h3>No sales recorded</h3>
                            <p>Sales you record will appear here with profit details.</p>
                        </div>
                    ) : (
                        <div className="purchase-table-wrapper">
                            <table className="purchase-table">
                                <thead>
                                    <tr>
                                        <th>CUSTOMER</th>
                                        <th>PRODUCT</th>
                                        <th>QTY</th>
                                        <th>TOTAL</th>
                                        <th>DUE</th>
                                        <th>PROFIT</th>
                                        <th>STATUS</th>
                                        <th>{t("quickSale.createdBy").toUpperCase()}</th>
                                        <th>DATE</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredSales.map((sale) => (
                                        <tr key={sale._id}>
                                            <td>
                                                <strong>
                                                    {sale.customer?.name || t("common.walkIn")}
                                                </strong>
                                            </td>
                                            <td>
                                                {sale.isUnitemized ? (
                                                    <span>
                                                        {sale.description || "Counter Sale"}{" "}
                                                        <span className="badge-unitemized">{t("quickSale.manualBadge")}</span>
                                                    </span>
                                                ) : (
                                                    sale.product?.name || "Unknown"
                                                )}
                                            </td>
                                            <td>
                                                {sale.isUnitemized
                                                    ? "-"
                                                    : sale.displayQuantity && sale.displayUnit && sale.displayUnit !== sale.product?.unit
                                                      ? `${sale.displayQuantity} ${t(`units.${sale.displayUnit}`, sale.displayUnit)} (${sale.quantity} ${t(`units.${sale.product?.unit}`, sale.product?.unit)})`
                                                      : `${sale.quantity} ${t(`units.${sale.product?.unit}`, sale.product?.unit || "")}`}
                                            </td>
                                            <td>
                                                <strong>{formatMoney(sale.totalAmount)}</strong>
                                            </td>
                                            <td>
                                                {sale.remainingAmount > 0 ? (
                                                    <span className="payment-pending">
                                                        {formatMoney(sale.remainingAmount)}
                                                    </span>
                                                ) : (
                                                    "₹0"
                                                )}
                                            </td>
                                            <td className="payment-paid">
                                                {sale.isUnitemized && !sale.costKnown ? "—" : formatMoney(sale.profit)}
                                            </td>
                                            <td>
                                                <span
                                                    className={getStatusBadgeClass(
                                                        sale.paymentStatus
                                                    )}
                                                >
                                                    <i></i>
                                                    {sale.paymentStatus}
                                                </span>
                                            </td>
                                            <td>{sale.createdBy?.name || "-"}</td>
                                            <td>{formatDate(sale.createdAt)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Sales;
