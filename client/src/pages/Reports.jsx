import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { Download, Printer, FileSpreadsheet } from "lucide-react";
import api from "../api/api";
import { formatMoney } from "../utils/format";
import { downloadPdfFromElement } from "../utils/invoicePdf";

const REPORT_TYPES = [
    "daily_sales",
    "monthly_sales",
    "profit_loss",
    "cash_collection",
    "online_collection",
    "customer_udhaar",
    "product_sales",
    "inventory",
    "expenses"
];

const Reports = () => {
    const { t } = useTranslation();
    const printRef = useRef(null);

    const [type, setType] = useState("daily_sales");
    const [preset, setPreset] = useState("thisMonth");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");

    const [report, setReport] = useState(null);
    const [loading, setLoading] = useState(false);
    const [exporting, setExporting] = useState(false);

    const loadReport = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams({ type, preset });
            if (preset === "custom") {
                if (startDate) params.set("startDate", startDate);
                if (endDate) params.set("endDate", endDate);
            }
            const res = await api.get(`/reports?${params.toString()}`);
            setReport(res.data.report);
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to generate report");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadReport();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [type, preset]);

    const handleExportExcel = async () => {
        setExporting(true);
        try {
            const params = new URLSearchParams({ type, preset });
            if (preset === "custom") {
                if (startDate) params.set("startDate", startDate);
                if (endDate) params.set("endDate", endDate);
            }
            const res = await api.get(`/reports/export/excel?${params.toString()}`, {
                responseType: "blob"
            });
            const url = URL.createObjectURL(res.data);
            const a = document.createElement("a");
            a.href = url;
            a.download = `MPT_${type}_${new Date().toISOString().slice(0, 10)}.xlsx`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 5000);
            toast.success("Excel report downloaded!");
        } catch {
            toast.error("Excel export failed");
        } finally {
            setExporting(false);
        }
    };

    const handleExportPdf = async () => {
        if (!printRef.current) return;
        setExporting(true);
        try {
            await downloadPdfFromElement(
                printRef.current,
                `MPT_${type}_${new Date().toISOString().slice(0, 10)}.pdf`
            );
            toast.success("PDF report downloaded!");
        } catch {
            toast.error("PDF export failed");
        } finally {
            setExporting(false);
        }
    };

    return (
        <div className="products-page">
            <div className="products-page-header no-print">
                <div>
                    <p className="page-eyebrow">{t("reports.eyebrow")}</p>
                    <h1>{t("reports.title")}</h1>
                    <span>{t("reports.subtitle")}</span>
                </div>
                <div className="header-btn-group">
                    <button className="primary-action" onClick={handleExportPdf} disabled={exporting || !report}>
                        <Download size={16} /> {t("common.downloadPdf")}
                    </button>
                    <button className="secondary-action" onClick={handleExportExcel} disabled={exporting || !report}>
                        <FileSpreadsheet size={16} /> {t("common.downloadExcel")}
                    </button>
                    <button className="secondary-action" onClick={() => window.print()} disabled={!report}>
                        <Printer size={16} /> {t("common.print")}
                    </button>
                </div>
            </div>

            <div className="products-main-card no-print" style={{ marginBottom: 18 }}>
                <div className="report-filter-grid">
                    <div className="purchase-form-group" style={{ margin: 0 }}>
                        <label>{t("reports.selectReport")}</label>
                        <select value={type} onChange={(e) => setType(e.target.value)}>
                            {REPORT_TYPES.map((rt) => (
                                <option key={rt} value={rt}>
                                    {t(`reports.types.${rt}`)}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="purchase-form-group" style={{ margin: 0 }}>
                        <label>{t("common.date")}</label>
                        <select value={preset} onChange={(e) => setPreset(e.target.value)}>
                            <option value="today">{t("ranges.today")}</option>
                            <option value="yesterday">{t("ranges.yesterday")}</option>
                            <option value="last7">{t("ranges.last7")}</option>
                            <option value="last30">{t("ranges.last30")}</option>
                            <option value="thisMonth">{t("ranges.thisMonth")}</option>
                            <option value="prevMonth">{t("ranges.prevMonth")}</option>
                            <option value="thisYear">{t("ranges.thisYear")}</option>
                            <option value="all">{t("ranges.all")}</option>
                            <option value="custom">{t("ranges.custom")}</option>
                        </select>
                    </div>
                    {preset === "custom" && (
                        <>
                            <div className="purchase-form-group" style={{ margin: 0 }}>
                                <label>{t("ranges.from")}</label>
                                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                            </div>
                            <div className="purchase-form-group" style={{ margin: 0 }}>
                                <label>{t("ranges.to")}</label>
                                <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                            </div>
                            <button className="primary-action" style={{ alignSelf: "flex-end" }} onClick={loadReport}>
                                {t("reports.generate")}
                            </button>
                        </>
                    )}
                </div>
            </div>

            <div className="products-main-card" ref={printRef} style={{ background: "#fff", color: "#0f172a" }}>
                {loading ? (
                    <div className="dashboard-loading">{t("common.loading")}</div>
                ) : report ? (
                    <div style={{ padding: 8 }}>
                        <div style={{ borderBottom: "2px solid #1e3a8a", paddingBottom: 12, marginBottom: 14 }}>
                            <h2 style={{ color: "#1e3a8a", margin: 0 }}>{t("brand.name")}</h2>
                            <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>
                                {t(`reports.types.${type}`, report.title)}
                            </div>
                            <div style={{ fontSize: 12.5, color: "#475569" }}>
                                {new Date(report.range.start).toLocaleDateString("en-IN")} —{" "}
                                {new Date(report.range.end).toLocaleDateString("en-IN")} · {report.rows.length} {t("reports.rowsCount")}
                            </div>
                        </div>

                        {report.totals && (
                            <div className="report-totals-strip">
                                {Object.entries(report.totals).map(([k, v]) => (
                                    <div key={k} className="report-total-pill">
                                        <span>{k.replace(/([A-Z])/g, " $1").trim()}</span>
                                        <strong>
                                            {k.toLowerCase().includes("count") || k.toLowerCase().includes("totalproducts")
                                                ? v
                                                : formatMoney(v)}
                                        </strong>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="products-table-wrapper">
                            <table className="products-table">
                                <thead>
                                    <tr>
                                        {report.columns.map((c) => (
                                            <th key={c.key}>{c.label}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {report.rows.length === 0 ? (
                                        <tr>
                                            <td colSpan={report.columns.length} style={{ textAlign: "center", padding: 24 }}>
                                                {t("common.noData")}
                                            </td>
                                        </tr>
                                    ) : (
                                        report.rows.map((row, idx) => (
                                            <tr key={idx}>
                                                {report.columns.map((c) => (
                                                    <td key={c.key}>{row[c.key] ?? "-"}</td>
                                                ))}
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                ) : null}
            </div>
        </div>
    );
};

export default Reports;
