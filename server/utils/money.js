export const roundMoney = (val) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return 0;
    return Math.round((n + Number.EPSILON) * 100) / 100;
};

export const roundQty = (val) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return 0;
    return Math.round((n + Number.EPSILON) * 1000) / 1000;
};

export const formatINR = (val) => {
    const amount = roundMoney(val);
    return `₹${amount.toLocaleString("en-IN", {
        minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
        maximumFractionDigits: 2
    })}`;
};

// India Standard Time offset: UTC+05:30 (330 minutes)
const IST_OFFSET_MS = 330 * 60 * 1000;

export const getISTDayBounds = (dateInput = new Date()) => {
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    const istTime = new Date(d.getTime() + IST_OFFSET_MS);
    const y = istTime.getUTCFullYear();
    const m = istTime.getUTCMonth();
    const day = istTime.getUTCDate();
    const startUtcMs = Date.UTC(y, m, day, 0, 0, 0, 0) - IST_OFFSET_MS;
    const endUtcMs = Date.UTC(y, m, day, 23, 59, 59, 999) - IST_OFFSET_MS;
    return {
        start: new Date(startUtcMs),
        end: new Date(endUtcMs),
        dateKey: `${y}-${String(m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
    };
};

export const resolveDateRange = (preset = "today", startDate, endDate) => {
    const now = new Date();
    const today = getISTDayBounds(now);
    const istNow = new Date(now.getTime() + IST_OFFSET_MS);
    const y = istNow.getUTCFullYear();
    const m = istNow.getUTCMonth();
    const d = istNow.getUTCDate();

    const makeISTDate = (year, month, day, end = false) =>
        new Date(
            Date.UTC(year, month, day, end ? 23 : 0, end ? 59 : 0, end ? 59 : 0, end ? 999 : 0) -
                IST_OFFSET_MS
        );

    switch (preset) {
        case "yesterday":
            return {
                start: makeISTDate(y, m, d - 1, false),
                end: makeISTDate(y, m, d - 1, true),
                preset: "yesterday"
            };
        case "last7":
            return {
                start: makeISTDate(y, m, d - 6, false),
                end: today.end,
                preset: "last7"
            };
        case "last30":
            return {
                start: makeISTDate(y, m, d - 29, false),
                end: today.end,
                preset: "last30"
            };
        case "thisMonth":
            return {
                start: makeISTDate(y, m, 1, false),
                end: today.end,
                preset: "thisMonth"
            };
        case "prevMonth":
            return {
                start: makeISTDate(y, m - 1, 1, false),
                end: makeISTDate(y, m, 0, true),
                preset: "prevMonth"
            };
        case "thisYear":
            return {
                start: makeISTDate(y, 0, 1, false),
                end: today.end,
                preset: "thisYear"
            };
        case "all":
            return {
                start: new Date("2000-01-01T00:00:00.000Z"),
                end: today.end,
                preset: "all"
            };
        case "custom": {
            if (startDate || endDate) {
                const parseDay = (str, isEnd) => {
                    if (!str) return isEnd ? today.end : makeISTDate(y, m, 1, false);
                    const parts = String(str).split("-").map(Number);
                    if (parts.length === 3 && parts.every(Number.isFinite)) {
                        return makeISTDate(parts[0], parts[1] - 1, parts[2], isEnd);
                    }
                    const fallback = new Date(str);
                    return Number.isNaN(fallback.getTime())
                        ? isEnd ? today.end : today.start
                        : fallback;
                };
                return {
                    start: parseDay(startDate, false),
                    end: parseDay(endDate, true),
                    preset: "custom"
                };
            }
            return { start: today.start, end: today.end, preset: "today" };
        }
        case "today":
        default:
            return { start: today.start, end: today.end, preset: "today" };
    }
};
