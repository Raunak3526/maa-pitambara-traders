import dns from "node:dns";
import mongoose from "mongoose";

const isSrvDnsError = (error) => {
    return (
        error?.syscall === "querySrv" ||
        (typeof error?.message === "string" && error.message.includes("querySrv"))
    );
};

const connectDB = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        console.log("MongoDB connected successfully");
    } catch (error) {
        if (isSrvDnsError(error)) {
            try {
                console.warn(
                    "Default DNS failed for SRV lookup. Retrying with 8.8.8.8 / 1.1.1.1..."
                );
                dns.setServers(["8.8.8.8", "1.1.1.1"]);
                await mongoose.connect(process.env.MONGO_URI);
                console.log("MongoDB connected successfully");
                return;
            } catch (retryError) {
                console.error("MongoDB connection failed:", retryError.message);
                process.exit(1);
            }
        }

        console.error("MongoDB connection failed:", error.message);
        process.exit(1);
    }
};

export default connectDB;