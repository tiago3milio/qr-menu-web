const ORDER_EVENT = "qr-order-change";
const CART_EVENT = "qr-cart-change";

export type StoredCartLine = {
  itemId: string;
  name: string;
  price: string | number;
  quantity: number;
  notes: string;
  imageUrl?: string | null;
  soldOut?: boolean;
  availability?: "in" | "low" | "out";
  isVegan?: boolean;
  isGlutenFree?: boolean;
};

export type StoredCartDraft = {
  lines: StoredCartLine[];
  tableNumber: string;
  notes: string;
};

function orderKey(slug: string) {
  return `qr-order:${slug}`;
}

function cartKey(slug: string) {
  return `qr-cart:${slug}`;
}

function canUseStorage() {
  return typeof window !== "undefined";
}

/** Token público do pedido: localStorage para sobreviver a fechar o browser. */
export function readOrderToken(slug: string) {
  if (!canUseStorage()) return null;
  const key = orderKey(slug);
  const fromLocal = window.localStorage.getItem(key);
  if (fromLocal) return fromLocal;
  const legacy = window.sessionStorage.getItem(key);
  if (legacy) {
    window.localStorage.setItem(key, legacy);
    window.sessionStorage.removeItem(key);
    return legacy;
  }
  return null;
}

export function writeOrderToken(slug: string, token: string | null) {
  if (!canUseStorage()) return;
  const key = orderKey(slug);
  if (token) window.localStorage.setItem(key, token);
  else window.localStorage.removeItem(key);
  window.sessionStorage.removeItem(key);
  window.dispatchEvent(new Event(ORDER_EVENT));
}

export function subscribeOrderToken(onStoreChange: () => void) {
  if (!canUseStorage()) return () => undefined;
  window.addEventListener(ORDER_EVENT, onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener(ORDER_EVENT, onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

/** Carrinho antes de enviar: sessionStorage, só nesta sessão do separador. */
export function readCartDraft(slug: string): StoredCartDraft | null {
  if (!canUseStorage()) return null;
  try {
    const raw = window.sessionStorage.getItem(cartKey(slug));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredCartDraft;
    if (!parsed || !Array.isArray(parsed.lines)) return null;
    return {
      lines: parsed.lines.filter((line) => line && typeof line.itemId === "string" && line.quantity > 0),
      tableNumber: typeof parsed.tableNumber === "string" ? parsed.tableNumber : "",
      notes: typeof parsed.notes === "string" ? parsed.notes : "",
    };
  } catch {
    return null;
  }
}

export function writeCartDraft(slug: string, draft: StoredCartDraft | null) {
  if (!canUseStorage()) return;
  const key = cartKey(slug);
  if (!draft || draft.lines.length === 0) {
    window.sessionStorage.removeItem(key);
  } else {
    window.sessionStorage.setItem(
      key,
      JSON.stringify({
        lines: draft.lines.map((line) => ({
          itemId: line.itemId,
          name: line.name,
          price: line.price,
          quantity: line.quantity,
          notes: line.notes,
          imageUrl: line.imageUrl ?? null,
          soldOut: line.soldOut ?? false,
          availability: line.availability ?? "in",
          isVegan: line.isVegan ?? false,
          isGlutenFree: line.isGlutenFree ?? false,
        })),
        tableNumber: draft.tableNumber,
        notes: draft.notes,
      }),
    );
  }
  window.dispatchEvent(new Event(CART_EVENT));
}

export function clearCartDraft(slug: string) {
  writeCartDraft(slug, null);
}
