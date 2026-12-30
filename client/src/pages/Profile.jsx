import { useTranslation } from "react-i18next";
import ProfilePanel from "../components/ProfilePanel";

const Profile = () => {
    const { t } = useTranslation();
    return (
        <div className="products-page">
            <div className="products-page-header">
                <div>
                    <p className="page-eyebrow">{t("profile.eyebrow")}</p>
                    <h1>{t("profile.title")}</h1>
                    <span>{t("profile.subtitle")}</span>
                </div>
            </div>
            <ProfilePanel />
        </div>
    );
};

export default Profile;
