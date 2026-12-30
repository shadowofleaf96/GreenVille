export const visuallyHidden = {
  border: 0,
  margin: -1,
  padding: 0,
  width: "1px",
  height: "1px",
  overflow: "hidden",
  position: "absolute",
  whiteSpace: "nowrap",
  clip: "rect(0 0 0 0)",
};

export function emptyRows(page, rowsPerPage, arrayLength) {
  return page ? Math.max(0, (1 + page) * rowsPerPage - arrayLength) : 0;
}

export function formatPaymentInfoSummary(paymentCredentials) {
  if (!paymentCredentials || typeof paymentCredentials !== "object") {
    return null;
  }

  const {
    paymentIntentId,
    cardBrand,
    cardLast4,
    expiryDate,
    cardCountry,
    funding,
    receiptUrl,
  } = paymentCredentials;

  const brandText = cardBrand ? String(cardBrand).toUpperCase() : "";
  const last4Text = cardLast4 ? `•••• ${cardLast4}` : "";
  const cardLabel = [brandText, last4Text].filter(Boolean).join(" ");
  const metaLabel = [expiryDate, cardCountry].filter(Boolean).join(" · ");

  if (!cardLabel && !metaLabel && !paymentIntentId) {
    return null;
  }

  return {
    cardLabel: cardLabel || "Stripe",
    metaLabel,
    paymentIntentId: paymentIntentId || null,
    cardBrand: cardBrand || null,
    cardLast4: cardLast4 || null,
    expiryDate: expiryDate || null,
    cardCountry: cardCountry || null,
    funding: funding || null,
    receiptUrl: receiptUrl || null,
  };
}

function getSortValue(item, orderBy) {
  if (orderBy === "ordererName") {
    const customer = item?.order?.customer || item?.order?.customer_id || {};
    return `${customer.first_name || ""} ${customer.last_name || ""}`.trim().toLowerCase();
  }
  if (orderBy === "paymentInfo") {
    const creds = item?.paymentCredentials || {};
    return `${creds.cardBrand || ""} ${creds.cardLast4 || ""} ${creds.paymentIntentId || ""}`.trim().toLowerCase();
  }
  return item?.[orderBy];
}

function descendingComparator(a, b, orderBy) {
  const aVal = getSortValue(a, orderBy);
  const bVal = getSortValue(b, orderBy);
  if (aVal === null || aVal === undefined) {
    return 1;
  }
  if (bVal === null || bVal === undefined) {
    return -1;
  }
  if (bVal < aVal) {
    return -1;
  }
  if (bVal > aVal) {
    return 1;
  }
  return 0;
}
export function getComparator(payment, orderBy) {
  return payment === "desc"
    ? (a, b) => descendingComparator(a, b, orderBy)
    : (a, b) => -descendingComparator(a, b, orderBy);
}

export function applyFilter({
  inputData,
  comparator,
  filterName,
  paymentMethodFilter,
  totalPriceFilter,
}) {
  const stabilizedThis = inputData.map((el, index) => [el, index]);

  stabilizedThis.sort((a, b) => {
    const payment = comparator(a[0], b[0]);
    if (payment !== 0) return payment;
    return a[1] - b[1];
  });

  inputData = stabilizedThis.map((el) => el[0]);
  if (filterName) {
    const query = filterName.toLowerCase();
    inputData = inputData.filter((payment) => {
      const customer =
        payment.order?.customer_id || payment.order?.customer || {};
      const firstNameMatch = (customer.first_name || "")
        .toLowerCase()
        .includes(query);
      const lastNameMatch = (customer.last_name || "")
        .toLowerCase()
        .includes(query);
      const creds = payment.paymentCredentials || {};
      const cardBrandMatch = (creds.cardBrand || "")
        .toLowerCase()
        .includes(query);
      const cardLast4Match = (creds.cardLast4 || "")
        .toLowerCase()
        .includes(query);
      const intentMatch = (creds.paymentIntentId || "")
        .toLowerCase()
        .includes(query);

      return (
        firstNameMatch ||
        lastNameMatch ||
        cardBrandMatch ||
        cardLast4Match ||
        intentMatch
      );
    });
  }

  if (paymentMethodFilter) {
    inputData = inputData.filter((payment) => {
      const MethodMatch = (payment.paymentMethod || "").includes(
        paymentMethodFilter,
      );
      return MethodMatch;
    });
  }

  if (totalPriceFilter) {
    inputData = inputData.filter((payment) => {
      const orderTotalPriceMatch = String(payment.amount ?? "")
        .toLowerCase()
        .includes(totalPriceFilter.toLowerCase());
      return orderTotalPriceMatch;
    });
  }

  return inputData;
}
