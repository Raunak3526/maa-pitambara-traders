import Counter from "../models/Counter.js";

export const getNextInvoiceNumber = async (prefix = "MPT", session = null) => {
    const year = new Date().getFullYear();
    const key = `invoice_${year}`;

    const options = {
        new: true,
        upsert: true,
        setDefaultsOnInsert: true
    };
    if (session) options.session = session;

    const counter = await Counter.findOneAndUpdate(
        { key },
        { $inc: { seq: 1 } },
        options
    );

    const padded = String(counter.seq).padStart(4, "0");
    return `${prefix}-${year}-${padded}`;
};
