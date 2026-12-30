import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { ClipboardList, Search, RotateCcw } from "lucide-react";
import api from "../api/api";
import { formatDate } from "../utils/format";

const ActivityLogs = () => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language === "hi" ? "hi" : "en";

    const [logs, setLogs] = useState([]);
    const [filterOptions, setFilterOptions] = useState({
        admins: [],
        actions: [],
        modules: []
    });
    const [loading, setLoading] = useState(true);

    const [adminId, setAdminId] = useState("");
    const [action, setAction] = useState("");
    const [moduleName, setModuleName] = useState("");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [search, setSearch] = useState("");

    const fetchLogs = async (overrides = {}) => {
        try {
            const params = new URLSearchParams();
            const qAdmin = overrides.adminId !== undefined ? overrides.adminId : adminId;
            const qAction = overrides.action !== undefined ? overrides.action : action;
            const qModule = overrides.moduleName !== undefined ? overrides.moduleName : moduleName;
            const qStart = overrides.startDate !== undefined ? overrides.startDate : startDate;
            const qEnd = overrides.endDate !== undefined ? overrides.endDate : endDate;
            const qSearch = overrides.search !== undefined ? overrides.search : search;

            if (qAdmin) params.set("adminId", qAdmin);
            if (qAction) params.set("action", qAction);
            if (qModule) params.set("module", qModule);
            if (qStart) params.set("startDate", qStart);
            if (qEnd) params.set("endDate", qEnd);
            if (qSearch.trim()) params.set("search", qSearch.trim());

            const res = await api.get(`/admins/activity-logs?${params.toString()}`);
            setLogs(res.data.logs || []);
            if (res.data.filters) setFilterOptions(res.data.filters);
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to load activity history");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        let active = true;
        api.get("/admins/activity-logs")
            .then((res) => {
                if (!active) return;
                setLogs(res.data.logs || []);
                if (res.data.filters) setFilterOptions(res.data.filters);
            })
            .catch((err) => {
                if (active) {
                    toast.error(err.response?.data?.message || "Failed to load activity history");
                }
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, []);

    const handleReset = () => {
        setAdminId("");
        setAction("");
        setModuleName("");
        setStartDate("");
        setEndDate("");
        setSearch("");
        fetchLogs({ adminId: "", action: "", moduleName: "", startDate: "", endDate: "", search: "" });
    };

    const formatTime = (date) =>
        new Date(date).toLocaleTimeString(lang === "hi" ? "hi-IN" : "en-IN", {
            hour: "2-digit",
            minute: "2-digit"
        });

    if (loading) return <div className="dashboard-loading">{t("common.loading")}</div>;

    return (
        <div className="products-page">
            <div className="products-page-header">
                <div>
                    <p className="page-eyebrow">{t("activityLogs.eyebrow")}</p>
                    <h1>
                        <ClipboardList size={24} style={{ verticalAlign: "middle", marginRight: 6, color: "#2563eb" }} />
                        {t("activityLogs.title")}
                    </h1>
                    <span>{t("activityLogs.subtitle")}</span>
                </div>
            </div>

            <div className="products-main-card">
                <div className="products-toolbar" style={{ flexWrap: "wrap", gap: 10 }}>
                    <div className="product-search">
                        <Search size={16} />
                        <input
                            type="text"
                            placeholder={t("activityLogs.searchPlaceholder")}
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && fetchLogs()}
                        />
                    </div>

                    <div className="product-filters" style={{ flexWrap: "wrap" }}>
                        <select value={adminId} onChange={(e) => setAdminId(e.target.value)}>
                            <option value="">{t("activityLogs.filterAdmin")}</option>
                            {filterOptions.admins.map((a) => (
                                <option key={a._id} value={a._id}>
                                    {a.name} ({a.adminId || "ADM-001"})
                                </option>
                            ))}
                        </select>

                        <select value={moduleName} onChange={(e) => setModuleName(e.target.value)}>
                            <option value="">{t("activityLogs.filterModule")}</option>
                            {filterOptions.modules.map((m) => (
                                <option key={m} value={m}>{m}</option>
                            ))}
                        </select>

                        <select value={action} onChange={(e) => setAction(e.target.value)}>
                            <option value="">{t("activityLogs.filterAction")}</option>
                            {filterOptions.actions.map((a) => (
                                <option key={a} value={a}>{a.replace(/_/g, " ")}</option>
                            ))}
                        </select>

                        <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                        <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />

                        <button type="button" className="primary-action" onClick={() => fetchLogs()}>
                            {t("common.filter")}
                        </button>
                        <button type="button" className="secondary-action" onClick={handleReset}>
                            <RotateCcw size={14} /> {t("activityLogs.resetFilters")}
                        </button>
                    </div>
                </div>

                <div style={{ fontSize: 12.5, color: "#64748b", marginBottom: 10 }}>
                    {logs.length} {t("activityLogs.totalEntries")}
                </div>

                <div className="products-table-wrapper">
                    <table className="products-table">
                        <thead>
                            <tr>
                                <th>{t("activityLogs.colAdmin")}</th>
                                <th>{t("activityLogs.colAction")}</th>
                                <th>{t("activityLogs.colModule")}</th>
                                <th>{t("activityLogs.colDescription")}</th>
                                <th>{t("activityLogs.colDate")}</th>
                                <th>{t("activityLogs.colTime")}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {logs.length === 0 ? (
                                <tr>
                                    <td colSpan={6} style={{ textAlign: "center", padding: 24 }}>
                                        {t("common.noData")}
                                    </td>
                                </tr>
                            ) : (
                                logs.map((log) => (
                                    <tr key={log._id}>
                                        <td>
                                            <strong>{log.actorName}</strong>
                                            {log.actor?.adminId && (
                                                <div className="tiny-sub">{log.actor.adminId}</div>
                                            )}
                                        </td>
                                        <td>
                                            <span className="category-badge">
                                                {String(log.action || "").replace(/_/g, " ")}
                                            </span>
                                        </td>
                                        <td>{log.module}</td>
                                        <td>{log.description}</td>
                                        <td>{formatDate(log.createdAt, lang)}</td>
                                        <td>{formatTime(log.createdAt)}</td>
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

export default ActivityLogs;
