import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import api from "../api/api";
import ProductModal from "../components/ProductModal";

const EMPTY_PRODUCT_FORM = {
    name: "",
    category: "",
    sellingPrice: "",
    unit: "piece",
    lowStockThreshold: "5",
    description: ""
};

const Purchases = () => {
    const { t } = useTranslation();
    const [products, setProducts] = useState([]);
    const [purchases, setPurchases] = useState([]);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [addingProduct, setAddingProduct] = useState(false);

    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const [showProductModal, setShowProductModal] = useState(false);

    const [formData, setFormData] = useState({
        product: "",
        quantity: "",
        purchasePrice: "",
        supplier: "",
        purchaseDate: "",
        notes: ""
    });

    const [productForm, setProductForm] = useState(EMPTY_PRODUCT_FORM);

    const fetchData = async () => {
        try {
            const [productsResponse, purchasesResponse] = await Promise.all([
                api.get("/products"),
                api.get("/purchases")
            ]);

            setProducts(productsResponse.data.products);
            setPurchases(purchasesResponse.data.purchases);
        } catch (err) {
            console.error("Failed to fetch purchase data:", err);
            setError(
                err.response?.data?.message || "Failed to load purchase data"
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        let active = true;
        Promise.all([api.get("/products"), api.get("/purchases")])
            .then(([productsResponse, purchasesResponse]) => {
                if (!active) return;
                setProducts(productsResponse.data.products);
                setPurchases(purchasesResponse.data.purchases);
            })
            .catch((err) => {
                if (!active) return;
                console.error("Failed to fetch purchase data:", err);
                setError(
                    err.response?.data?.message ||
                        "Failed to load purchase data"
                );
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, []);

    const handleChange = (e) => {
        setError("");
        setSuccess("");

        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        });
    };

    const handleProductChange = (e) => {
        setError("");

        setProductForm({
            ...productForm,
            [e.target.name]: e.target.value
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        setError("");
        setSuccess("");
        setSaving(true);

        try {
            await api.post("/purchases", {
                productId: formData.product,
                quantity: Number(formData.quantity),
                purchasePrice: Number(formData.purchasePrice),
                supplier: formData.supplier,
                purchaseDate: formData.purchaseDate || undefined,
                notes: formData.notes
            });

            setSuccess("Purchase recorded successfully.");

            setFormData({
                product: "",
                quantity: "",
                purchasePrice: "",
                supplier: "",
                purchaseDate: "",
                notes: ""
            });

            await fetchData();
        } catch (err) {
            console.error("Failed to record purchase:", err);
            setError(
                err.response?.data?.message || "Failed to record purchase"
            );
        } finally {
            setSaving(false);
        }
    };

    const handleAddProduct = async (e) => {
        e.preventDefault();

        setError("");
        setSuccess("");
        setAddingProduct(true);

        try {
            const response = await api.post("/products", {
                name: productForm.name.trim(),
                category: productForm.category.trim(),
                sellingPrice: Number(productForm.sellingPrice),
                unit: productForm.unit,
                lowStockThreshold: Number(productForm.lowStockThreshold),
                description: productForm.description.trim()
            });

            const newProduct = response.data.product;
            await fetchData();

            setFormData((current) => ({
                ...current,
                product: newProduct._id
            }));

            setProductForm(EMPTY_PRODUCT_FORM);
            setShowProductModal(false);

            setSuccess(
                `${newProduct.name} added successfully. Now enter purchase details.`
            );
        } catch (err) {
            console.error("Failed to add product:", err);
            setError(
                err.response?.data?.message || "Failed to add product"
            );
        } finally {
            setAddingProduct(false);
        }
    };

    const openProductModal = () => {
        setError("");
        setSuccess("");
        setShowProductModal(true);
    };

    const closeProductModal = () => {
        if (addingProduct) return;
        setShowProductModal(false);
    };

    const formatMoney = (amount) => {
        return `₹${Number(amount).toLocaleString("en-IN")}`;
    };

    const formatDate = (date) => {
        return new Date(date).toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        });
    };

    if (loading) {
        return (
            <div className="dashboard-loading">
                Loading purchases...
            </div>
        );
    }

    return (
        <div className="purchases-page">
            <div className="purchases-page-header">
                <div>
                    <p className="page-eyebrow">{t("purchases.eyebrow")}</p>
                    <h1>{t("purchases.title")}</h1>
                    <span>{t("purchases.subtitle")}</span>
                </div>
            </div>

            {error && <div className="error-message">{error}</div>}
            {success && <div className="success-message">{success}</div>}

            <div className="purchase-layout">
                <div className="purchase-form-card">
                    <div className="purchase-card-header">
                        <div>
                            <h3>Record Purchase</h3>
                            <p>Add new stock to your inventory</p>
                        </div>
                    </div>

                    <form onSubmit={handleSubmit}>
                        <div className="purchase-form-group">
                            <div className="purchase-product-label-row">
                                <label>Product</label>

                                <button
                                    type="button"
                                    className="add-product-button"
                                    onClick={openProductModal}
                                >
                                    + Add Product
                                </button>
                            </div>

                            <select
                                name="product"
                                value={formData.product}
                                onChange={handleChange}
                                required
                            >
                                <option value="">Select product</option>

                                {products.map((product) => (
                                    <option
                                        key={product._id}
                                        value={product._id}
                                    >
                                        {product.name} ({product.stockQuantity}{" "}
                                        {product.unit})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="purchase-form-row">
                            <div className="purchase-form-group">
                                <label>Quantity</label>

                                <input
                                    type="number"
                                    name="quantity"
                                    value={formData.quantity}
                                    onChange={handleChange}
                                    placeholder="Enter quantity"
                                    min="0.001"
                                    step="0.001"
                                    required
                                />
                            </div>

                            <div className="purchase-form-group">
                                <label>Purchase Price (per unit)</label>

                                <input
                                    type="number"
                                    name="purchasePrice"
                                    value={formData.purchasePrice}
                                    onChange={handleChange}
                                    placeholder="₹0.00"
                                    min="0"
                                    step="0.01"
                                    required
                                />
                            </div>
                        </div>

                        <div className="purchase-form-group">
                            <label>Supplier</label>

                            <input
                                type="text"
                                name="supplier"
                                value={formData.supplier}
                                onChange={handleChange}
                                placeholder="Supplier name"
                            />
                        </div>

                        <div className="purchase-form-group">
                            <label>Purchase Date</label>

                            <input
                                type="date"
                                name="purchaseDate"
                                value={formData.purchaseDate}
                                onChange={handleChange}
                            />
                        </div>

                        <div className="purchase-form-group">
                            <label>Notes</label>

                            <textarea
                                name="notes"
                                value={formData.notes}
                                onChange={handleChange}
                                placeholder="Optional notes..."
                                rows="3"
                            />
                        </div>

                        <button
                            type="submit"
                            className="purchase-submit-button"
                            disabled={saving}
                        >
                            {saving ? "Recording..." : "Record Purchase"}
                        </button>
                    </form>
                </div>

                <div className="purchase-history-card">
                    <div className="purchase-card-header">
                        <div>
                            <h3>Purchase History</h3>
                            <p>
                                {purchases.length} purchase
                                {purchases.length !== 1 ? "s" : ""} recorded
                            </p>
                        </div>
                    </div>

                    {purchases.length === 0 ? (
                        <div className="purchase-empty">
                            <div>📦</div>
                            <h3>No purchases yet</h3>
                            <p>Your purchase records will appear here.</p>
                        </div>
                    ) : (
                        <div className="purchase-table-wrapper">
                            <table className="purchase-table">
                                <thead>
                                    <tr>
                                        <th>PRODUCT</th>
                                        <th>QTY</th>
                                        <th>REMAINING</th>
                                        <th>UNIT PRICE</th>
                                        <th>SUPPLIER</th>
                                        <th>DATE</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {purchases.map((purchase) => (
                                        <tr key={purchase._id}>
                                            <td>
                                                <strong>
                                                    {purchase.product?.name ||
                                                        "Unknown Product"}
                                                </strong>
                                            </td>

                                            <td>
                                                {purchase.quantity}{" "}
                                                {purchase.product?.unit || ""}
                                            </td>

                                            <td>
                                                {purchase.remainingQuantity}{" "}
                                                {purchase.product?.unit || ""}
                                            </td>

                                            <td>
                                                <strong>
                                                    {formatMoney(
                                                        purchase.purchasePrice
                                                    )}
                                                </strong>
                                            </td>

                                            <td>{purchase.supplier || "-"}</td>

                                            <td>
                                                {formatDate(
                                                    purchase.purchaseDate ||
                                                        purchase.createdAt
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>

            <ProductModal
                visible={showProductModal}
                onClose={closeProductModal}
                onSubmit={handleAddProduct}
                productForm={productForm}
                handleChange={handleProductChange}
                saving={addingProduct}
                mode="add"
            />
        </div>
    );
};

export default Purchases;
