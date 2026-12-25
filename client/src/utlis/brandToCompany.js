// A client's Brand (the "partner" field on jobs) -> the company a ticket is sent from.
// Brands with no sending mailbox (OTL, No Partner, empty) return "".
const BRAND_COMPANY = {
  affotax: "Affotax",
  outsource: "Outsource",
};

export const brandToCompany = (brand) =>
  BRAND_COMPANY[String(brand || "").trim().toLowerCase()] || "";
