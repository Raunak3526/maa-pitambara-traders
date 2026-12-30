import { useTranslation } from "react-i18next";
import { UNIT_GROUPS } from "../utils/units";

const ProductModal = ({
    visible,
    onClose,
    onSubmit,
    productForm,
    handleChange,
    saving,
    mode = "add"
}) => {
    const { t } = useTranslation();
    if (!visible) return null;

    const isEdit = mode === "edit";

    return (
        <div className="product-modal-overlay" onMouseDown={onClose}>
            <div
                className="product-modal"
                onMouseDown={(e) => e.stopPropagation()}
            >
                <div className="product-modal-header">
                    <div>
                        <h3>
                            {isEdit ? t("products.editProduct") : t("products.addProduct").replace("+ ", "")}
                        </h3>
                        <p>{t("products.subtitle")}</p>
                    </div>
                    <button
                        type="button"
                        className="modal-close-button"
                        onClick={onClose}
                        aria-label="Close modal"
                    >
                        ×
                    </button>
                </div>

                <form onSubmit={onSubmit}>
                    <div className="purchase-form-row">
                        <div className="purchase-form-group">
                            <label>{t("products.productName")} *</label>
                            <input
                                type="text"
                                name="name"
                                value={productForm.name}
                                onChange={handleChange}
                                placeholder="e.g. Aashirvaad Atta"
                                required
                            />
                        </div>

                        <div className="purchase-form-group">
                            <label>{t("products.sku")}</label>
                            <input
                                type="text"
                                name="sku"
                                value={productForm.sku || ""}
                                onChange={handleChange}
                                placeholder="e.g. ATTA-5KG"
                            />
                        </div>
                    </div>

                    <div className="purchase-form-row">
                        <div className="purchase-form-group">
                            <label>{t("products.category")} *</label>
                            <input
                                type="text"
                                name="category"
                                value={productForm.category}
                                onChange={handleChange}
                                placeholder="e.g. Grocery"
                                required
                            />
                        </div>

                        <div className="purchase-form-group">
                            <label>{t("products.unit")} *</label>
                            <select
                                name="unit"
                                value={productForm.unit}
                                onChange={handleChange}
                            >
                                {UNIT_GROUPS.map((group) => (
                                    <optgroup key={group.labelKey} label={t(group.labelKey)}>
                                        {group.units.map((u) => (
                                            <option key={u.value} value={u.value}>
                                                {t(u.labelKey, u.value)}
                                            </option>
                                        ))}
                                    </optgroup>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="purchase-form-row">
                        <div className="purchase-form-group">
                            <label>{t("products.purchasePrice")} (₹)</label>
                            <input
                                type="number"
                                name="purchasePrice"
                                value={productForm.purchasePrice ?? ""}
                                onChange={handleChange}
                                placeholder="₹0.00"
                                min="0"
                                step="0.01"
                            />
                        </div>

                        <div className="purchase-form-group">
                            <label>{t("products.sellingPrice")} (₹) *</label>
                            <input
                                type="number"
                                name="sellingPrice"
                                value={productForm.sellingPrice}
                                onChange={handleChange}
                                placeholder="₹0.00"
                                min="0"
                                step="0.01"
                                required
                            />
                        </div>
                    </div>

                    <div className="purchase-form-row">
                        {!isEdit && (
                            <div className="purchase-form-group">
                                <label>{t("products.openingStock")}</label>
                                <input
                                    type="number"
                                    name="stockQuantity"
                                    value={productForm.stockQuantity ?? ""}
                                    onChange={handleChange}
                                    placeholder="0"
                                    min="0"
                                    step="0.001"
                                />
                            </div>
                        )}

                        <div className="purchase-form-group">
                            <label>{t("products.threshold")} *</label>
                            <input
                                type="number"
                                name="lowStockThreshold"
                                value={productForm.lowStockThreshold}
                                onChange={handleChange}
                                placeholder="e.g. 5"
                                min="0"
                                step="1"
                                required
                            />
                        </div>
                    </div>

                    <div className="purchase-form-group">
                        <label>{t("products.description")}</label>
                        <textarea
                            name="description"
                            value={productForm.description}
                            onChange={handleChange}
                            placeholder={t("common.optional")}
                            rows="2"
                        />
                    </div>

                    <div className="product-modal-actions">
                        <button
                            type="button"
                            className="modal-cancel-button"
                            onClick={onClose}
                            disabled={saving}
                        >
                            {t("common.cancel")}
                        </button>
                        <button
                            type="submit"
                            className="purchase-submit-button"
                            disabled={saving}
                        >
                            {saving ? t("common.saving") : t("common.save")}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default ProductModal;
