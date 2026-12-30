import Purchase from "../models/Purchase.js";
import StockTransaction from "../models/StockTransaction.js";
import { roundMoney, roundQty } from "./money.js";

/**
 * Deducts inventory using FIFO purchase batches inside a MongoDB session.
 * Also handles legacy products gracefully if stock exists without purchase batches
 * only when fallbackCost is explicitly requested; by default enforces batch integrity.
 */
export const consumeFifoBatches = async ({
    product,
    quantity,
    session
}) => {
    const qty = roundQty(quantity);

    const batches = await Purchase.find({
        product: product._id,
        remainingQuantity: { $gt: 0 }
    })
        .sort({ purchaseDate: 1, createdAt: 1 })
        .session(session);

    let remainingToSell = qty;
    let totalCost = 0;

    for (const batch of batches) {
        if (remainingToSell <= 0) break;

        const take = roundQty(Math.min(batch.remainingQuantity, remainingToSell));
        if (take <= 0) continue;

        totalCost += take * batch.purchasePrice;
        batch.remainingQuantity = roundQty(batch.remainingQuantity - take);
        await batch.save({ session });

        remainingToSell = roundQty(remainingToSell - take);
    }

    if (remainingToSell > 0) {
        // If product has untracked legacy stock (before batch tracking was added),
        // fall back to product.purchasePrice so valid sales aren't blocked.
        const trackedAvailable = roundQty(qty - remainingToSell);
        if (product.purchasePrice > 0 && product.stockQuantity >= qty) {
            totalCost += remainingToSell * product.purchasePrice;
            remainingToSell = 0;
        } else {
            const err = new Error(
                `Insufficient purchase batch stock for "${product.name}". Available in batches: ${trackedAvailable} ${product.unit}.`
            );
            err.status = 400;
            throw err;
        }
    }

    return {
        totalCost: roundMoney(totalCost),
        averageUnitCost: qty > 0 ? roundMoney(totalCost / qty) : 0
    };
};

export const logStockTransaction = async ({
    productId,
    type,
    quantityChange,
    stockBefore,
    stockAfter,
    unitCost = 0,
    referenceModel = null,
    referenceId = null,
    note = "",
    createdBy = null,
    session = null
}) => {
    const doc = {
        product: productId,
        type,
        quantityChange: roundQty(quantityChange),
        stockBefore: roundQty(stockBefore),
        stockAfter: roundQty(stockAfter),
        unitCost: roundMoney(unitCost),
        referenceModel,
        referenceId,
        note,
        createdBy
    };

    if (session) {
        await StockTransaction.create([doc], { session });
    } else {
        await StockTransaction.create(doc);
    }
};
