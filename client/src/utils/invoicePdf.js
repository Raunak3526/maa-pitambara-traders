import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { normalizePhone } from "./format";

/**
 * Generates a high-resolution A4 PDF from a DOM element so Hindi Devanagari
 * matras/conjuncts render accurately (using browser font shaping + html2canvas).
 */
export const generatePdfBlobFromElement = async (element) => {
    if (!element) throw new Error("Printable element not found");

    if (document.fonts?.ready) {
        await document.fonts.ready;
    }

    const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
        logging: false
    });

    const imgData = canvas.toDataURL("image/png");
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 8;
    const usableWidth = pageWidth - margin * 2;
    const imgHeight = (canvas.height * usableWidth) / canvas.width;

    let heightLeft = imgHeight;
    let position = margin;

    pdf.addImage(imgData, "PNG", margin, position, usableWidth, imgHeight);
    heightLeft -= pageHeight - margin * 2;

    while (heightLeft > 0) {
        position = heightLeft - imgHeight + margin;
        pdf.addPage();
        pdf.addImage(imgData, "PNG", margin, position, usableWidth, imgHeight);
        heightLeft -= pageHeight - margin * 2;
    }

    return pdf.output("blob");
};

export const downloadPdfFromElement = async (element, filename = "invoice.pdf") => {
    const blob = await generatePdfBlobFromElement(element);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return blob;
};

export const buildInvoiceWhatsAppText = (invoice, lang = "en") => {
    const name = invoice.customerSnapshot?.name || (lang === "hi" ? "ग्राहक" : "Customer");
    const invNo = invoice.invoiceNumber || "";
    const total = Number(invoice.finalAmount || 0).toLocaleString("en-IN");
    const paid = Number(invoice.paidAmount || 0).toLocaleString("en-IN");
    const due = Number(invoice.remainingAmount || 0).toLocaleString("en-IN");

    if (lang === "hi") {
        return `प्रिय ${name},\n\nMAA PITAMBARA TRADERS में खरीदारी के लिए धन्यवाद!\n\nबिल नं.: ${invNo}\nकुल बिल: ₹${total}\nभुगतान प्राप्त: ₹${paid}\nबाकी उधार: ₹${due}\n\nपुनः पधारें!`;
    }
    return `Dear ${name},\n\nThank you for shopping at MAA PITAMBARA TRADERS!\n\nInvoice: ${invNo}\nTotal Bill: ₹${total}\nPaid: ₹${paid}\nRemaining Udhaar: ₹${due}\n\nVisit again!`;
};

export const openWhatsAppChat = (rawPhone, message) => {
    const phone = normalizePhone(rawPhone);
    const encoded = encodeURIComponent(message || "");
    const url = phone
        ? `https://wa.me/91${phone}?text=${encoded}`
        : `https://wa.me/?text=${encoded}`;
    window.open(url, "_blank", "noopener,noreferrer");
};

/**
 * Attempts Web Share API with actual PDF attachment when supported (mobile/modern browsers).
 * Falls back cleanly to downloading PDF + opening WhatsApp with prefilled text.
 * Returns { sharedWithFile: boolean } so UI can show an honest message.
 */
export const shareInvoicePdfOnWhatsApp = async ({ element, invoice, lang = "en" }) => {
    const filename = `${invoice.invoiceNumber || "MPT_Invoice"}.pdf`;
    const message = buildInvoiceWhatsAppText(invoice, lang);
    const blob = await generatePdfBlobFromElement(element);
    const file = new File([blob], filename, { type: "application/pdf" });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
            await navigator.share({
                title: `MAA PITAMBARA TRADERS - ${invoice.invoiceNumber}`,
                text: message,
                files: [file]
            });
            return { sharedWithFile: true, message };
        } catch (err) {
            if (err?.name === "AbortError") {
                return { sharedWithFile: false, aborted: true, message };
            }
        }
    }

    // Honest fallback: download PDF locally & open wa.me chat with prefilled message
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);

    openWhatsAppChat(invoice.customerSnapshot?.phone, message);
    return { sharedWithFile: false, message };
};
