export function planLabel(plan: string) {
  return plan === "ESSENCIAL" ? "Mensal" : "Plano fora de venda";
}

export type OrderStatus = "PENDING" | "PREPARING" | "READY" | "DELIVERED";

export type Availability = "in" | "low" | "out";

export type MenuSuggestion = {
  kind: "PAIR" | "EXTRA";
  suggestedItemId?: string;
  itemId?: string;
  name?: string;
  price?: string | number;
  soldOut?: boolean;
};

export type MenuItem = {
  id: string;
  name: string;
  description: string | null;
  price: string | number;
  imageUrl: string | null;
  soldOut: boolean;
  isVegan: boolean;
  isGlutenFree: boolean;
  active?: boolean;
  stockCount?: number | null;
  availability?: Availability;
  suggestions?: MenuSuggestion[];
};

export type MenuCategory = {
  id: string;
  name: string;
  soldOut: boolean;
  active?: boolean;
  availableFrom?: string | null;
  availableUntil?: string | null;
  items: MenuItem[];
};

export type PublicMenu = {
  restaurant: {
    id: string;
    name: string;
    slug: string;
    logoUrl: string | null;
    primaryColor: string | null;
    accentColor: string | null;
    openingHours: string | null;
    timezone?: string | null;
    sharedCartEnabled?: boolean;
    smartCategoriesEnabled?: boolean;
  };
  ordering?: boolean;
  categories: MenuCategory[];
};

export type PublicOrder = {
  id: string;
  publicToken: string;
  status: OrderStatus;
  notes: string | null;
  totalAmount: string | number;
  createdAt: string;
  updatedAt: string;
  table: { number: number };
  items: { name: string; unitPrice: string | number; quantity: number; notes: string | null }[];
  review?: { atendimento: number } | null;
};

export type RestaurantProfile = {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  primaryColor: string | null;
  accentColor: string | null;
  openingHours: string | null;
  timezone?: string | null;
  suspended: boolean;
  sharedCartEnabled?: boolean;
  smartCategoriesEnabled?: boolean;
};

export type DiningTable = {
  id: string;
  number: number;
  qrToken: string;
  active: boolean;
};

export type TeamMember = {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "SUPER_ADMIN" | "KITCHEN";
  active: boolean;
};

export type KitchenOrder = {
  id: string;
  status: OrderStatus;
  notes: string | null;
  totalAmount: string | number;
  createdAt: string;
  updatedAt: string;
  table: { number: number };
  items: { name: string; quantity: number; unitPrice?: string | number; notes?: string | null }[];
};

export type PlatformSnapshot = {
  metrics: {
    activeRestaurants: number;
    suspendedRestaurants: number;
    archivedRestaurants: number;
    ordersToday: number;
    totalOrders: number;
    gmv: string;
    mrr: string;
  };
  restaurants: {
    id: string;
    name: string;
    slug: string;
    suspended: boolean;
    archivedAt: string | null;
    plan: "ESSENCIAL" | "PROFISSIONAL" | "REDE";
    subscriptionStatus: "NONE" | "INCOMPLETE" | "ACTIVE" | "PAST_DUE" | "CANCELED";
    planLocked: boolean;
    maxTables: number | null;
    sharedCartEnabled: boolean;
    smartCategoriesEnabled: boolean;
    timezone: string;
    createdAt: string;
    admin: { id: string; name: string; email: string } | null;
    _count: { tables: number; items: number; orders: number };
  }[];
};

export const NEXT_STATUS: Record<OrderStatus, OrderStatus | null> = {
  PENDING: "PREPARING",
  PREPARING: "READY",
  READY: "DELIVERED",
  DELIVERED: null,
};

export const STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING: "Em espera",
  PREPARING: "Em preparação",
  READY: "Pronto a servir",
  DELIVERED: "Entregue",
};
