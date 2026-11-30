// What the shop does with the address Wix sends the buyer back to after checkout.

// Wix order IDs are letters, digits and dashes. Anything else is not an order, and must never become part of a page address.
const ORDER_ID = /^[A-Za-z0-9-]{8,64}$/;

export const orderIdFromReturn = (raw: string | null | undefined): string | null => {
  const id = raw?.trim();
  return id && ORDER_ID.test(id) ? id : null;
};

export const orderPath = (orderId: string) => `/orders/${orderId}`;
