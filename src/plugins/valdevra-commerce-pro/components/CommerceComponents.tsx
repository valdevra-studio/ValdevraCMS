import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Heart,
  Minus,
  Package,
  Plus,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
  X,
} from '@/src/valdevra/iconsReact';
import type {
  ValdevraBlockEditorProps,
  ValdevraBlockRenderProps,
  ValdevraPluginAPI,
  ValdevraSlotComponentProps,
} from '@cmsvaldevra/sdk';
import { navigateValdevra } from '@cmsvaldevra/sdk';
import type { CommerceProSettings } from '../settings';
import {
  buildDeterministicSku,
  computeCartTotals,
  formatMoney,
  generateOrderId,
  normalizeProductVariants,
  parseMoneyAmount,
  pickButtonTextColor,
  resolveCouponDiscountPercent,
  resolveEntryProductInfo,
  type CommerceAddToCartPayload,
  type CommerceCartItem,
  type CommerceOrderCustomer,
  type CommerceOrderRecord,
  type CommerceWishlistItem,
} from './helpers';

export type DrawerTab = 'bag' | 'checkout' | 'wishlist' | 'orders';

export interface CommerceRuntimeState {
  cart: CommerceCartItem[];
  wishlist: CommerceWishlistItem[];
  orders: CommerceOrderRecord[];
  appliedCoupon: string;
  drawerOpen: boolean;
  drawerTab: DrawerTab;
  lastOrder: CommerceOrderRecord | null;
  hydrated: boolean;
}

export interface CommerceController {
  getState: () => CommerceRuntimeState;
  subscribe: (listener: () => void) => () => void;
  hydrate: () => Promise<void>;
  bindWindowEvents: () => () => void;
  addItem: (payload: CommerceAddToCartPayload) => void;
  updateQty: (id: string, variant: string, delta: number) => void;
  removeItem: (id: string, variant: string) => void;
  clearCart: () => void;
  toggleWishlist: (item: CommerceWishlistItem) => void;
  isWishlisted: (id: string) => boolean;
  applyCoupon: (code: string) => { ok: boolean; message: string };
  clearCoupon: () => void;
  openDrawer: (tab?: DrawerTab) => void;
  closeDrawer: () => void;
  setDrawerTab: (tab: DrawerTab) => void;
  placeOrder: (customer: CommerceOrderCustomer) => CommerceOrderRecord | null;
  cycleOrderStatus: (orderId: string) => void;
  broadcastCartSummary: () => void;
}

const STORAGE_KEY_CART = 'commerce_cart_v1';
const STORAGE_KEY_WISHLIST = 'commerce_wishlist_v1';
const STORAGE_KEY_ORDERS = 'commerce_orders_v1';
const STORAGE_KEY_COUPON = 'commerce_coupon_v1';

export function createCommerceController(
  api: ValdevraPluginAPI,
  getSettings: () => CommerceProSettings
): CommerceController {
  let state: CommerceRuntimeState = {
    cart: [],
    wishlist: [],
    orders: [],
    appliedCoupon: '',
    drawerOpen: false,
    drawerTab: 'bag',
    lastOrder: null,
    hydrated: false,
  };

  const listeners = new Set<() => void>();

  const broadcastCartSummary = () => {
    if (typeof window === 'undefined') return;
    const cfg = getSettings();
    const totals = computeCartTotals(state.cart, cfg, state.appliedCoupon);
    window.dispatchEvent(
      new CustomEvent('valdevra:cart-updated', {
        detail: {
          count: totals.itemCount,
          subtotal: totals.subtotal,
          formattedSubtotal: formatMoney(totals.subtotal, cfg.currencySymbol),
          currencySymbol: cfg.currencySymbol,
          wishlistCount: state.wishlist.length,
        },
      })
    );
  };

  const emit = () => {
    broadcastCartSummary();
    for (const listener of listeners) {
      listener();
    }
  };

  const persistCart = () => {
    void api.storage.set(STORAGE_KEY_CART, state.cart).catch(() => {});
    void api.storage.set(STORAGE_KEY_COUPON, state.appliedCoupon).catch(() => {});
  };

  const persistWishlist = () => {
    void api.storage.set(STORAGE_KEY_WISHLIST, state.wishlist).catch(() => {});
  };

  const persistOrders = () => {
    void api.storage.set(STORAGE_KEY_ORDERS, state.orders).catch(() => {});
  };

  const addItem = (payload: CommerceAddToCartPayload) => {
    const cfg = getSettings();
    const price = parseMoneyAmount(payload.price, cfg.defaultProductPrice);
    const parsedOrig = parseMoneyAmount(payload.originalPrice, 0);
    const originalPrice = parsedOrig > price ? parsedOrig : undefined;
    const variant = (payload.variant || 'Standard Edition').trim() || 'Standard Edition';
    const qtyToAdd = Math.max(1, Math.min(25, Math.floor(payload.quantity ?? 1)));
    const sku = (payload.sku || buildDeterministicSku(payload.slug || payload.id)).trim();

    const existingIdx = state.cart.findIndex(
      (item) => item.id === payload.id && item.variant === variant
    );
    const nextCart = [...state.cart];
    if (existingIdx >= 0) {
      const current = nextCart[existingIdx]!;
      nextCart[existingIdx] = {
        ...current,
        price,
        ...(originalPrice ? { originalPrice } : {}),
        quantity: Math.min(99, current.quantity + qtyToAdd),
      };
    } else {
      nextCart.push({
        id: payload.id,
        title: payload.title,
        slug: payload.slug,
        price,
        ...(originalPrice ? { originalPrice } : {}),
        quantity: qtyToAdd,
        variant,
        ...(payload.image ? { image: payload.image } : {}),
        sku,
        ...(payload.couponHint ? { couponHint: payload.couponHint } : {}),
      });
    }

    state = {
      ...state,
      cart: nextCart,
      lastOrder: null,
      drawerOpen: payload.startCheckout || payload.openDrawer ? true : state.drawerOpen,
      drawerTab: payload.startCheckout
        ? 'checkout'
        : payload.openDrawer
          ? 'bag'
          : state.drawerTab,
    };
    persistCart();
    emit();

    api.ui.notify({
      title: 'Added to bag',
      description: `${qtyToAdd}× ${payload.title} (${variant}) · ${formatMoney(price, cfg.currencySymbol)}`,
      variant: 'success',
    });
  };

  const controller: CommerceController = {
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    hydrate: async () => {
      try {
        const [savedCart, savedWishlist, savedOrders, savedCoupon] = await Promise.all([
          api.storage.get<CommerceCartItem[]>(STORAGE_KEY_CART),
          api.storage.get<CommerceWishlistItem[]>(STORAGE_KEY_WISHLIST),
          api.storage.get<CommerceOrderRecord[]>(STORAGE_KEY_ORDERS),
          api.storage.get<string>(STORAGE_KEY_COUPON),
        ]);
        state = {
          ...state,
          cart: Array.isArray(savedCart) ? savedCart : [],
          wishlist: Array.isArray(savedWishlist) ? savedWishlist : [],
          orders: Array.isArray(savedOrders) ? savedOrders : [],
          appliedCoupon: typeof savedCoupon === 'string' ? savedCoupon : '',
          hydrated: true,
        };
        emit();
      } catch {
        state = { ...state, hydrated: true };
        emit();
      }
    },
    bindWindowEvents: () => {
      if (typeof window === 'undefined') return () => {};

      const onAddToCart = (event: Event) => {
        const detail = (event as CustomEvent<CommerceAddToCartPayload>).detail;
        if (!detail || !detail.id || !detail.title) return;
        addItem(detail);
      };

      const onOpenCart = (event: Event) => {
        const detail = (event as CustomEvent<{ tab?: DrawerTab } | undefined>).detail;
        state = {
          ...state,
          drawerOpen: true,
          drawerTab: detail?.tab ?? (state.cart.length > 0 ? 'bag' : state.orders.length > 0 && state.drawerTab === 'orders' ? 'orders' : 'bag'),
        };
        emit();
      };

      const onSyncRequest = () => {
        broadcastCartSummary();
      };

      window.addEventListener('valdevra:add-to-cart', onAddToCart);
      window.addEventListener('valdevra:open-cart', onOpenCart);
      window.addEventListener('valdevra:request-cart-sync', onSyncRequest);
      broadcastCartSummary();

      return () => {
        window.removeEventListener('valdevra:add-to-cart', onAddToCart);
        window.removeEventListener('valdevra:open-cart', onOpenCart);
        window.removeEventListener('valdevra:request-cart-sync', onSyncRequest);
      };
    },
    addItem,
    updateQty: (id, variant, delta) => {
      const nextCart: CommerceCartItem[] = [];
      for (const item of state.cart) {
        if (item.id === id && item.variant === variant) {
          const nextQty = item.quantity + delta;
          if (nextQty > 0) {
            nextCart.push({ ...item, quantity: Math.min(99, nextQty) });
          }
        } else {
          nextCart.push(item);
        }
      }
      state = { ...state, cart: nextCart };
      persistCart();
      emit();
    },
    removeItem: (id, variant) => {
      state = {
        ...state,
        cart: state.cart.filter((item) => !(item.id === id && item.variant === variant)),
      };
      persistCart();
      emit();
    },
    clearCart: () => {
      state = { ...state, cart: [], appliedCoupon: '' };
      persistCart();
      emit();
    },
    toggleWishlist: (item) => {
      const exists = state.wishlist.some((w) => w.id === item.id);
      const nextWishlist = exists
        ? state.wishlist.filter((w) => w.id !== item.id)
        : [item, ...state.wishlist];
      state = { ...state, wishlist: nextWishlist };
      persistWishlist();
      emit();
      api.ui.notify({
        title: exists ? 'Removed from wishlist' : 'Saved to wishlist',
        description: item.title,
        variant: 'default',
      });
    },
    isWishlisted: (id) => state.wishlist.some((w) => w.id === id),
    applyCoupon: (code) => {
      const cfg = getSettings();
      const res = resolveCouponDiscountPercent(code, cfg, state.cart);
      if (!res.valid) {
        return {
          ok: false,
          message: cfg.storeCouponCode
            ? `Invalid code. Try ${cfg.storeCouponCode.toUpperCase()} or VALDEVRA15.`
            : 'Invalid promo code. Try VALDEVRA15.',
        };
      }
      state = { ...state, appliedCoupon: res.normalizedCode };
      persistCart();
      emit();
      return {
        ok: true,
        message: `Applied ${res.normalizedCode} (${res.percent}% off).`,
      };
    },
    clearCoupon: () => {
      state = { ...state, appliedCoupon: '' };
      persistCart();
      emit();
    },
    openDrawer: (tab) => {
      state = {
        ...state,
        drawerOpen: true,
        drawerTab: tab ?? 'bag',
      };
      emit();
    },
    closeDrawer: () => {
      state = { ...state, drawerOpen: false };
      emit();
    },
    setDrawerTab: (tab) => {
      state = { ...state, drawerTab: tab };
      emit();
    },
    placeOrder: (customer) => {
      if (state.cart.length === 0) return null;
      const cfg = getSettings();
      const totals = computeCartTotals(state.cart, cfg, state.appliedCoupon);
      const record: CommerceOrderRecord = {
        orderId: generateOrderId(),
        createdAt: new Date().toISOString(),
        status: 'paid',
        currencyCode: cfg.currencyCode,
        currencySymbol: cfg.currencySymbol,
        items: state.cart.map((item) => ({ ...item })),
        subtotal: totals.subtotal,
        discount: totals.discount,
        ...(totals.appliedCoupon ? { couponCode: totals.appliedCoupon } : {}),
        shipping: totals.shipping,
        tax: totals.tax,
        total: totals.total,
        customer,
      };
      state = {
        ...state,
        cart: [],
        appliedCoupon: '',
        orders: [record, ...state.orders].slice(0, 50),
        lastOrder: record,
        drawerTab: 'orders',
      };
      persistCart();
      persistOrders();
      emit();
      api.ui.notify({
        title: `Order ${record.orderId} confirmed`,
        description: `Total ${formatMoney(record.total, cfg.currencySymbol)} ${cfg.currencyCode} · Receipt saved.`,
        variant: 'success',
      });
      return record;
    },
    cycleOrderStatus: (orderId) => {
      const orderSeq: readonly CommerceOrderRecord['status'][] = ['pending', 'paid', 'shipped'];
      state = {
        ...state,
        orders: state.orders.map((order) => {
          if (order.orderId !== orderId) return order;
          const idx = orderSeq.indexOf(order.status);
          const nextStatus = orderSeq[(idx + 1) % orderSeq.length] ?? 'paid';
          return { ...order, status: nextStatus };
        }),
      };
      persistOrders();
      emit();
    },
    broadcastCartSummary,
  };

  return controller;
}

function useCommerceState(controller: CommerceController): CommerceRuntimeState {
  const [snap, setSnap] = useState<CommerceRuntimeState>(() => controller.getState());
  useEffect(() => {
    const unsub = controller.subscribe(() => {
      setSnap(controller.getState());
    });
    return unsub;
  }, [controller]);
  return snap;
}

function CartDrawerModal({
  controller,
  cfg,
}: {
  controller: CommerceController;
  cfg: CommerceProSettings;
}) {
  const state = useCommerceState(controller);
  const [couponInput, setCouponInput] = useState('');
  const [couponFeedback, setCouponFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerCity, setCustomerCity] = useState('');
  const [customerPostal, setCustomerPostal] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'apple-pay' | 'invoice'>('card');
  const [formError, setFormError] = useState('');
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!state.drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') controller.closeDrawer();
    };
    window.addEventListener('keydown', onKey);
    const frame = requestAnimationFrame(() => closeBtnRef.current?.focus());
    return () => {
      window.removeEventListener('keydown', onKey);
      cancelAnimationFrame(frame);
    };
  }, [state.drawerOpen, controller]);

  if (!state.drawerOpen) return null;

  const totals = computeCartTotals(state.cart, cfg, state.appliedCoupon);
  const btnGradient = `linear-gradient(135deg, ${cfg.buttonStartColor}, ${cfg.buttonEndColor})`;
  const btnText = pickButtonTextColor(cfg.buttonStartColor);

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const res = controller.applyCoupon(couponInput);
    setCouponFeedback({ ok: res.ok, text: res.message });
    if (res.ok) setCouponInput('');
  };

  const handleSubmitOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !customerEmail.includes('@') || !customerAddress.trim()) {
      setFormError('Please enter your full name, valid email address, and shipping street.');
      return;
    }
    setFormError('');
    controller.placeOrder({
      name: customerName.trim(),
      email: customerEmail.trim(),
      address: customerAddress.trim(),
      city: customerCity.trim() || 'Metro City',
      postalCode: customerPostal.trim() || '10001',
      paymentMethod,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${cfg.storeName} shopping bag`}
      onClick={(e) => {
        if (e.target === e.currentTarget) controller.closeDrawer();
      }}
      className="fixed inset-0 z-[100] flex justify-end bg-black/60 backdrop-blur-[2px]"
    >
      <div className="relative flex h-full w-full max-w-lg flex-col bg-slate-950 text-slate-100 shadow-2xl border-l border-slate-800">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-bold tracking-tight text-white flex items-center gap-2">
              <ShoppingBag className="h-4 w-4 shrink-0" style={{ color: cfg.buttonStartColor }} aria-hidden="true" />
              <span>{cfg.storeName}</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
              {totals.itemCount} {totals.itemCount === 1 ? 'item' : 'items'} · {cfg.currencyCode}
              {cfg.enableWishlist ? ` · ${state.wishlist.length} saved` : ''}
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={() => controller.closeDrawer()}
            aria-label="Close shopping bag"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 border-b border-slate-800 px-5 py-2 text-xs">
          {(
            [
              { id: 'bag', label: `Bag (${totals.itemCount})` },
              { id: 'checkout', label: 'Checkout' },
              ...(cfg.enableWishlist
                ? [{ id: 'wishlist' as DrawerTab, label: `Saved (${state.wishlist.length})` }]
                : []),
              { id: 'orders', label: `Orders (${state.orders.length})` },
            ] as Array<{ id: DrawerTab; label: string }>
          ).map((tab) => {
            const active = state.drawerTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => controller.setDrawerTab(tab.id)}
                className={`rounded-md px-3 py-1.5 font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Free shipping progress strip */}
        {state.drawerTab === 'bag' && cfg.freeShippingThreshold > 0 && totals.itemCount > 0 ? (
          <div className="border-b border-slate-800/80 bg-slate-900/70 px-5 py-2.5 text-xs">
            <div className="flex items-center justify-between text-slate-300 mb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <Truck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                {totals.freeShippingRemaining > 0 ? (
                  <>
                    Add{' '}
                    <strong className="tabular-nums text-white">
                      {formatMoney(totals.freeShippingRemaining, cfg.currencySymbol)}
                    </strong>{' '}
                    more for free shipping
                  </>
                ) : (
                  <span className="text-emerald-300 font-medium">
                    Unlocked complimentary express shipping
                  </span>
                )}
              </span>
              <span className="tabular-nums text-slate-400">
                {Math.min(
                  100,
                  Math.round(((totals.subtotal - totals.discount) / cfg.freeShippingThreshold) * 100)
                )}
                %
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round(((totals.subtotal - totals.discount) / cfg.freeShippingThreshold) * 100)
                  )}%`,
                  background: btnGradient,
                }}
              />
            </div>
          </div>
        ) : null}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {state.drawerTab === 'bag' ? (
            state.cart.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 text-center space-y-3">
                <ShoppingBag className="h-10 w-10 text-slate-600" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-white">Your shopping bag is empty</p>
                  <p className="mt-1 text-xs text-slate-400 max-w-xs">
                    Browse any reviewed product on the storefront and click Add to Cart to start an order.
                  </p>
                </div>
              </div>
            ) : (
              <>
                <ul className="divide-y divide-slate-800">
                  {state.cart.map((item) => (
                    <li key={`${item.id}::${item.variant}`} className="flex gap-3.5 py-3.5 first:pt-0">
                      {item.image ? (
                        <img
                          src={item.image}
                          alt={item.title}
                          className="h-16 w-16 shrink-0 rounded-md object-cover border border-slate-800 bg-slate-900"
                        />
                      ) : (
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-md border border-slate-800 bg-slate-900 text-slate-500">
                          <Package className="h-5 w-5" aria-hidden="true" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              controller.closeDrawer();
                              const targetHref = item.slug.startsWith('/')
                                ? item.slug.replace(/^\/posts\/posts\//, '/posts/')
                                : item.slug.startsWith('posts/')
                                  ? `/${item.slug.replace(/^posts\/posts\//, 'posts/')}`
                                  : `/posts/${item.slug}`;
                              navigateValdevra(targetHref);
                            }}
                            className="text-left text-sm font-semibold text-white hover:underline line-clamp-1"
                          >
                            {item.title}
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${item.title}`}
                            onClick={() => controller.removeItem(item.id, item.variant)}
                            className="text-slate-500 hover:text-rose-400 p-0.5"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {item.variant} · <span className="font-mono">{item.sku}</span>
                        </p>
                        <div className="mt-2 flex items-center justify-between">
                          <div className="inline-flex items-center rounded-md border border-slate-700 bg-slate-900">
                            <button
                              type="button"
                              aria-label={`Decrease quantity for ${item.title}`}
                              onClick={() => controller.updateQty(item.id, item.variant, -1)}
                              className="px-2 py-1 text-slate-300 hover:text-white"
                            >
                              <Minus className="h-3 w-3" aria-hidden="true" />
                            </button>
                            <span className="min-w-[28px] text-center text-xs font-semibold tabular-nums text-white">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase quantity for ${item.title}`}
                              onClick={() => controller.updateQty(item.id, item.variant, 1)}
                              className="px-2 py-1 text-slate-300 hover:text-white"
                            >
                              <Plus className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </div>
                          <div className="text-right tabular-nums">
                            <span className="text-sm font-bold text-white">
                              {formatMoney(item.price * item.quantity, cfg.currencySymbol)}
                            </span>
                            {item.originalPrice && item.originalPrice > item.price ? (
                              <span className="ml-1.5 text-xs text-slate-500 line-through">
                                {formatMoney(item.originalPrice * item.quantity, cfg.currencySymbol)}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>

                {/* Promo coupon input */}
                {cfg.enableCoupons ? (
                  <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3.5 space-y-2">
                    <form onSubmit={handleApplyCoupon} className="flex gap-2">
                      <label htmlFor="valdevra-commerce-coupon" className="sr-only">
                        Promo coupon code
                      </label>
                      <input
                        id="valdevra-commerce-coupon"
                        type="text"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value)}
                        placeholder={
                          cfg.storeCouponCode
                            ? `Promo code (try ${cfg.storeCouponCode.toUpperCase()})`
                            : 'Promo code (e.g. VALDEVRA15)'
                        }
                        className="flex-1 rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-slate-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-md border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 whitespace-nowrap"
                      >
                        Apply
                      </button>
                    </form>
                    {totals.appliedCoupon ? (
                      <div className="flex items-center justify-between text-xs text-emerald-300">
                        <span className="inline-flex items-center gap-1.5">
                          <Tag className="h-3 w-3" aria-hidden="true" />
                          Code <strong className="font-mono">{totals.appliedCoupon}</strong> ·{' '}
                          {totals.discountPercent}% off
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            controller.clearCoupon();
                            setCouponFeedback(null);
                          }}
                          className="text-slate-400 hover:text-white underline"
                        >
                          Remove
                        </button>
                      </div>
                    ) : couponFeedback ? (
                      <p className={`text-xs ${couponFeedback.ok ? 'text-emerald-300' : 'text-rose-400'}`}>
                        {couponFeedback.text}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </>
            )
          ) : null}

          {state.drawerTab === 'checkout' ? (
            state.cart.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                Add at least one item to your bag before checking out.
              </div>
            ) : (
              <form id="valdevra-commerce-checkout-form" onSubmit={handleSubmitOrder} className="space-y-3.5">
                <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-xs text-slate-300 flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                  <span>{cfg.checkoutNotice}</span>
                </div>

                {formError ? (
                  <p role="alert" className="rounded-md border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
                    {formError}
                  </p>
                ) : null}

                <div>
                  <label htmlFor="vdv-co-name" className="block text-xs font-medium text-slate-300 mb-1">
                    Full Name
                  </label>
                  <input
                    id="vdv-co-name"
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Alex Mercer"
                    className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-slate-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="vdv-co-email" className="block text-xs font-medium text-slate-300 mb-1">
                    Email Address
                  </label>
                  <input
                    id="vdv-co-email"
                    type="email"
                    required
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="alex@example.com"
                    className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-slate-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="vdv-co-address" className="block text-xs font-medium text-slate-300 mb-1">
                    Shipping Address
                  </label>
                  <input
                    id="vdv-co-address"
                    type="text"
                    required
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    placeholder="742 Meridian Ave, Suite 4B"
                    className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-slate-500 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="vdv-co-city" className="block text-xs font-medium text-slate-300 mb-1">
                      City
                    </label>
                    <input
                      id="vdv-co-city"
                      type="text"
                      value={customerCity}
                      onChange={(e) => setCustomerCity(e.target.value)}
                      placeholder="Seattle"
                      className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-slate-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="vdv-co-postal" className="block text-xs font-medium text-slate-300 mb-1">
                      Postal Code
                    </label>
                    <input
                      id="vdv-co-postal"
                      type="text"
                      value={customerPostal}
                      onChange={(e) => setCustomerPostal(e.target.value)}
                      placeholder="98101"
                      className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-slate-500 focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <span className="block text-xs font-medium text-slate-300 mb-1.5">
                    Simulated Payment Method
                  </span>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    {(
                      [
                        { id: 'card', label: 'Card Demo' },
                        { id: 'apple-pay', label: 'Express Pay' },
                        { id: 'invoice', label: 'Invoice PO' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPaymentMethod(m.id)}
                        className={`rounded-md border px-2.5 py-2 font-medium transition-colors ${
                          paymentMethod === m.id
                            ? 'border-white bg-slate-800 text-white'
                            : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
              </form>
            )
          ) : null}

          {state.drawerTab === 'wishlist' && cfg.enableWishlist ? (
            state.wishlist.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                No saved products yet. Click the heart button on any product buy box to keep it here.
              </div>
            ) : (
              <ul className="divide-y divide-slate-800">
                {state.wishlist.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 py-3 first:pt-0">
                    <div className="flex items-center gap-3 min-w-0">
                      {item.image ? (
                        <img
                          src={item.image}
                          alt={item.title}
                          className="h-12 w-12 shrink-0 rounded object-cover border border-slate-800"
                        />
                      ) : null}
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">{item.title}</p>
                        <p className="text-xs text-slate-400 tabular-nums">
                          {formatMoney(item.price, cfg.currencySymbol)} · {item.sku}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          controller.addItem({
                            id: item.id,
                            title: item.title,
                            slug: item.slug,
                            price: item.price,
                            image: item.image,
                            sku: item.sku,
                            openDrawer: true,
                          })
                        }
                        className="rounded-md bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
                      >
                        Move to Bag
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${item.title} from wishlist`}
                        onClick={() => controller.toggleWishlist(item)}
                        className="p-1.5 text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )
          ) : null}

          {state.drawerTab === 'orders' ? (
            <div className="space-y-4">
              {state.lastOrder ? (
                <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/30 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-emerald-300 text-sm font-semibold">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Order Confirmed · <span className="font-mono">{state.lastOrder.orderId}</span>
                  </div>
                  <p className="text-xs text-slate-300">
                    Receipt recorded for <strong>{state.lastOrder.customer.name}</strong> (
                    {state.lastOrder.customer.email}). Total charged (demo):{' '}
                    <strong className="tabular-nums text-white">
                      {formatMoney(state.lastOrder.total, state.lastOrder.currencySymbol)}{' '}
                      {state.lastOrder.currencyCode}
                    </strong>
                    .
                  </p>
                </div>
              ) : null}

              {state.orders.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  No orders placed yet. Complete a simulated checkout to generate an instant receipt.
                </div>
              ) : (
                <ul className="space-y-3">
                  {state.orders.map((order) => (
                    <li
                      key={order.orderId}
                      className="rounded-lg border border-slate-800 bg-slate-900/60 p-3.5 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-white">
                          <Receipt className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          {order.orderId}
                        </span>
                        <span className="uppercase tracking-wider font-semibold text-emerald-300">
                          {order.status}
                        </span>
                      </div>
                      <p className="text-slate-400">
                        {order.customer.name} · {order.items.reduce((s, i) => s + i.quantity, 0)} items ·{' '}
                        {new Date(order.createdAt).toLocaleDateString()}
                        {order.couponCode ? ` · Code ${order.couponCode}` : ''}
                      </p>
                      <div className="flex items-center justify-between border-t border-slate-800 pt-2">
                        <span className="text-slate-400">
                          Ship to {order.customer.city}, {order.customer.postalCode}
                        </span>
                        <span className="font-bold text-white tabular-nums">
                          {formatMoney(order.total, order.currencySymbol)} {order.currencyCode}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </div>

        {/* Totals Footer for bag & checkout */}
        {(state.drawerTab === 'bag' || state.drawerTab === 'checkout') && state.cart.length > 0 ? (
          <div className="border-t border-slate-800 bg-slate-900/80 px-5 py-4 space-y-3">
            <dl className="space-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between text-slate-300">
                <dt>Subtotal</dt>
                <dd>{formatMoney(totals.subtotal, cfg.currencySymbol)}</dd>
              </div>
              {totals.discount > 0 ? (
                <div className="flex justify-between text-emerald-300">
                  <dt>Discount ({totals.appliedCoupon})</dt>
                  <dd>-{formatMoney(totals.discount, cfg.currencySymbol)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between text-slate-300">
                <dt>Shipping</dt>
                <dd>{totals.shipping === 0 ? 'Free' : formatMoney(totals.shipping, cfg.currencySymbol)}</dd>
              </div>
              <div className="flex justify-between text-slate-300">
                <dt>Est. Tax ({cfg.taxRatePercent}%)</dt>
                <dd>{formatMoney(totals.tax, cfg.currencySymbol)}</dd>
              </div>
              <div className="flex justify-between border-t border-slate-800 pt-2 text-sm font-bold text-white">
                <dt>Total ({cfg.currencyCode})</dt>
                <dd>{formatMoney(totals.total, cfg.currencySymbol)}</dd>
              </div>
            </dl>

            {state.drawerTab === 'bag' ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => controller.setDrawerTab('checkout')}
                  className="flex-1 rounded-md px-4 py-2.5 text-xs font-bold tracking-wide transition-opacity hover:opacity-95"
                  style={{ background: btnGradient, color: btnText }}
                >
                  Proceed to Checkout · {formatMoney(totals.total, cfg.currencySymbol)}
                </button>
                <button
                  type="button"
                  onClick={() => controller.clearCart()}
                  className="rounded-md border border-slate-700 px-3 py-2.5 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
                >
                  Clear
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => controller.setDrawerTab('bag')}
                  className="rounded-md border border-slate-700 px-3 py-2.5 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
                >
                  Back
                </button>
                <button
                  type="submit"
                  form="valdevra-commerce-checkout-form"
                  className="flex-1 rounded-md px-4 py-2.5 text-xs font-bold tracking-wide transition-opacity hover:opacity-95"
                  style={{ background: btnGradient, color: btnText }}
                >
                  Place Demo Order · {formatMoney(totals.total, cfg.currencySymbol)}
                </button>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Slot Factories                                                             */
/* -------------------------------------------------------------------------- */

export function createCommerceHeaderSlot(
  controller: CommerceController,
  getSettings: () => CommerceProSettings
) {
  return function CommerceHeaderSlot({ context }: ValdevraSlotComponentProps) {
    const cfg = getSettings();
    const state = useCommerceState(controller);
    const totals = computeCartTotals(state.cart, cfg, state.appliedCoupon);
    const hideInlineBar = !cfg.showHeaderCartButton || context?.themeId === 'valdevra-store-pro';
    const btnGradient = `linear-gradient(135deg, ${cfg.buttonStartColor}, ${cfg.buttonEndColor})`;
    const btnText = pickButtonTextColor(cfg.buttonStartColor);

    return (
      <>
        {!hideInlineBar ? (
          <div
            className="w-full py-2 flex flex-wrap items-center justify-between gap-2 text-xs border-b"
            style={{
              borderColor: 'var(--valdevra-border, rgba(148,163,184,0.22))',
              color: 'var(--valdevra-text, inherit)',
            }}
          >
            <span className="font-medium truncate">
              {cfg.storeName}
              {cfg.freeShippingThreshold > 0
                ? ` · Free shipping over ${formatMoney(cfg.freeShippingThreshold, cfg.currencySymbol)}`
                : ' · Free shipping included'}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              {cfg.enableWishlist ? (
                <button
                  type="button"
                  onClick={() => controller.openDrawer('wishlist')}
                  className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-medium tabular-nums"
                  style={{
                    borderColor: 'var(--valdevra-border, rgba(148,163,184,0.3))',
                  }}
                >
                  <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                  Saved ({state.wishlist.length})
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => controller.openDrawer('bag')}
                className="inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-semibold tabular-nums"
                style={{ background: btnGradient, color: btnText }}
              >
                <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                Bag ({totals.itemCount}) · {formatMoney(totals.subtotal, cfg.currencySymbol)}
              </button>
            </div>
          </div>
        ) : null}
        <CartDrawerModal controller={controller} cfg={cfg} />
      </>
    );
  };
}

function ProductBuyBoxCard({
  controller,
  cfg,
  compact,
  product,
}: {
  controller: CommerceController;
  cfg: CommerceProSettings;
  compact: boolean;
  product: ReturnType<typeof resolveEntryProductInfo>;
}) {
  const state = useCommerceState(controller);
  const [selectedVariant, setSelectedVariant] = useState<string>(product.variants[0] ?? 'Standard Edition');
  const [quantity, setQuantity] = useState(1);
  const [justAdded, setJustAdded] = useState(false);

  const activeVariant = product.variants.includes(selectedVariant)
    ? selectedVariant
    : product.variants[0] ?? 'Standard Edition';
  const wishlisted = state.wishlist.some((w) => w.id === product.id);
  const btnGradient = `linear-gradient(135deg, ${cfg.buttonStartColor}, ${cfg.buttonEndColor})`;
  const btnText = pickButtonTextColor(cfg.buttonStartColor);

  const triggerAdd = (openDrawer: boolean, startCheckout = false) => {
    controller.addItem({
      id: product.id,
      title: product.title,
      slug: product.slug,
      price: product.price,
      originalPrice: product.originalPrice,
      quantity,
      variant: activeVariant,
      image: product.image,
      sku: product.sku,
      couponHint: product.couponHint,
      openDrawer,
      startCheckout,
    });
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1600);
  };

  if (compact) {
    return (
      <div
        className="w-full rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 my-3"
        style={{
          backgroundColor: 'var(--valdevra-surface, rgba(15,23,42,0.04))',
          borderColor: 'var(--valdevra-border, rgba(148,163,184,0.28))',
          color: 'var(--valdevra-text, inherit)',
        }}
      >
        <div className="min-w-0">
          <p className="text-xs font-semibold truncate">
            {cfg.storeName} · <span className="font-mono opacity-75">{product.sku}</span>
          </p>
          <p className="text-sm font-bold tabular-nums mt-0.5">
            {product.formattedPrice}
            {product.formattedOriginalPrice ? (
              <span className="ml-2 text-xs font-normal line-through opacity-60">
                {product.formattedOriginalPrice}
              </span>
            ) : null}
            {product.discountLabel ? (
              <span className="ml-2 text-xs font-semibold text-emerald-500">
                Save {product.discountLabel}
              </span>
            ) : null}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => triggerAdd(true)}
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition-opacity hover:opacity-95"
            style={{ background: btnGradient, color: btnText }}
          >
            {justAdded ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />}
            {justAdded ? 'Added' : 'Add to Cart'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label={`Purchase ${product.title}`}
      className="w-full rounded-xl border p-5 sm:p-6 my-6 space-y-4"
      style={{
        backgroundColor: 'var(--valdevra-surface, rgba(15,23,42,0.04))',
        borderColor: 'var(--valdevra-border, rgba(148,163,184,0.28))',
        color: 'var(--valdevra-text, inherit)',
      }}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1 min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] opacity-70">
            {cfg.storeName} · Direct Purchase · {product.sku}
          </p>
          <h3 className="text-lg font-bold tracking-tight">{product.title}</h3>
          <p className="text-xs opacity-75">
            {product.stockLabel}
            {cfg.freeShippingThreshold > 0
              ? ` · Free shipping over ${formatMoney(cfg.freeShippingThreshold, cfg.currencySymbol)}`
              : ' · Free express shipping'}
          </p>
        </div>
        <div className="sm:text-right shrink-0 tabular-nums">
          <div className="text-2xl font-extrabold tracking-tight">{product.formattedPrice}</div>
          {product.formattedOriginalPrice ? (
            <div className="text-xs mt-0.5">
              <span className="line-through opacity-55">{product.formattedOriginalPrice}</span>
              {product.discountLabel ? (
                <span className="ml-2 font-semibold text-emerald-500">
                  Save {product.discountLabel}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {/* Edition Selector + Quantity */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between pt-2 border-t" style={{ borderColor: 'var(--valdevra-border, rgba(148,163,184,0.2))' }}>
        <div className="space-y-1.5">
          <span className="block text-[11px] font-semibold uppercase tracking-wider opacity-70">
            Select Edition
          </span>
          <div className="flex flex-wrap gap-1.5">
            {product.variants.map((variant) => {
              const selected = activeVariant === variant;
              return (
                <button
                  key={variant}
                  type="button"
                  onClick={() => setSelectedVariant(variant)}
                  className="rounded-md border px-3 py-1.5 text-xs font-medium transition-colors"
                  style={
                    selected
                      ? {
                          borderColor: cfg.buttonStartColor,
                          backgroundColor: cfg.buttonStartColor,
                          color: btnText,
                        }
                      : {
                          borderColor: 'var(--valdevra-border, rgba(148,163,184,0.3))',
                          color: 'var(--valdevra-text, inherit)',
                        }
                  }
                >
                  {variant}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            className="inline-flex items-center rounded-md border"
            style={{ borderColor: 'var(--valdevra-border, rgba(148,163,184,0.3))' }}
          >
            <button
              type="button"
              aria-label="Decrease quantity"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="px-2.5 py-2 opacity-80 hover:opacity-100"
            >
              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <span className="min-w-[30px] text-center text-xs font-bold tabular-nums">{quantity}</span>
            <button
              type="button"
              aria-label="Increase quantity"
              onClick={() => setQuantity((q) => Math.min(25, q + 1))}
              className="px-2.5 py-2 opacity-80 hover:opacity-100"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => triggerAdd(true)}
            className="inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-bold transition-opacity hover:opacity-95 whitespace-nowrap"
            style={{ background: btnGradient, color: btnText }}
          >
            {justAdded ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />}
            {justAdded ? 'Added to Bag' : 'Add to Cart'}
          </button>

          <button
            type="button"
            onClick={() => triggerAdd(true, true)}
            className="rounded-md border px-3.5 py-2 text-xs font-semibold hover:opacity-85 whitespace-nowrap"
            style={{ borderColor: 'var(--valdevra-border, rgba(148,163,184,0.35))' }}
          >
            Buy Now
          </button>

          {cfg.enableWishlist ? (
            <button
              type="button"
              aria-label={wishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
              onClick={() =>
                controller.toggleWishlist({
                  id: product.id,
                  title: product.title,
                  slug: product.slug,
                  price: product.price,
                  image: product.image,
                  sku: product.sku,
                })
              }
              className="inline-flex items-center justify-center rounded-md border p-2 hover:opacity-85"
              style={{
                borderColor: wishlisted ? cfg.buttonStartColor : 'var(--valdevra-border, rgba(148,163,184,0.35))',
                color: wishlisted ? cfg.buttonStartColor : 'inherit',
              }}
            >
              <Heart className="h-4 w-4" fill={wishlisted ? 'currentColor' : 'none'} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {cfg.enableCoupons && cfg.storeCouponCode ? (
        <p className="text-[11px] opacity-70">
          Use promo code <strong className="font-mono">{cfg.storeCouponCode.toUpperCase()}</strong> at checkout for{' '}
          {cfg.storeCouponPercent}% off{product.couponHint ? ` · Partner code: ${product.couponHint}` : ''}.
        </p>
      ) : null}
    </section>
  );
}

export function createCommerceBeforeSlot(
  controller: CommerceController,
  getSettings: () => CommerceProSettings
) {
  return function CommerceBeforeSlot({ context }: ValdevraSlotComponentProps) {
    const cfg = getSettings();
    const entry = context?.entry;
    if (!entry || !cfg.enableBuyBoxTop) return null;
    if (entry.typeId === 'page' && !cfg.showOnPages) return null;
    const product = resolveEntryProductInfo(entry, context?.locale, cfg);
    return <ProductBuyBoxCard controller={controller} cfg={cfg} compact product={product} />;
  };
}

export function createCommerceAfterSlot(
  controller: CommerceController,
  getSettings: () => CommerceProSettings
) {
  return function CommerceAfterSlot({ context }: ValdevraSlotComponentProps) {
    const cfg = getSettings();
    const entry = context?.entry;
    if (!entry || !cfg.enableBuyBoxBottom) return null;
    if (entry.typeId === 'page' && !cfg.showOnPages) return null;
    const product = resolveEntryProductInfo(entry, context?.locale, cfg);
    return <ProductBuyBoxCard controller={controller} cfg={cfg} compact={false} product={product} />;
  };
}

export function createCommerceSidebarSlot(
  controller: CommerceController,
  getSettings: () => CommerceProSettings
) {
  return function CommerceSidebarSlot({ context }: ValdevraSlotComponentProps) {
    const cfg = getSettings();
    const entry = context?.entry;
    const state = useCommerceState(controller);
    if (!cfg.showSidebarBuyCard) return null;

    const btnGradient = `linear-gradient(135deg, ${cfg.buttonStartColor}, ${cfg.buttonEndColor})`;
    const btnText = pickButtonTextColor(cfg.buttonStartColor);

    if (!entry || (entry.typeId === 'page' && !cfg.showOnPages)) {
      const totals = computeCartTotals(state.cart, cfg, state.appliedCoupon);
      return (
        <div
          className="rounded-xl border p-4 space-y-3"
          style={{
            backgroundColor: 'var(--valdevra-surface, rgba(15,23,42,0.04))',
            borderColor: 'var(--valdevra-border, rgba(148,163,184,0.28))',
            color: 'var(--valdevra-text, inherit)',
          }}
        >
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider opacity-75">Shopping Bag</h4>
            <span className="text-xs font-mono tabular-nums opacity-75">{totals.itemCount} items</span>
          </div>
          <p className="text-lg font-extrabold tabular-nums">
            {formatMoney(totals.subtotal, cfg.currencySymbol)}
          </p>
          <button
            type="button"
            onClick={() => controller.openDrawer('bag')}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-bold"
            style={{ background: btnGradient, color: btnText }}
          >
            <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
            Open Bag Drawer
          </button>
          {cfg.enableCoupons && cfg.storeCouponCode ? (
            <p className="text-[11px] opacity-65">
              Promo <strong className="font-mono">{cfg.storeCouponCode.toUpperCase()}</strong> saves{' '}
              {cfg.storeCouponPercent}%.
            </p>
          ) : null}
        </div>
      );
    }

    const product = resolveEntryProductInfo(entry, context?.locale, cfg);
    const wishlisted = state.wishlist.some((w) => w.id === product.id);

    return (
      <div
        className="rounded-xl border p-4 space-y-3"
        style={{
          backgroundColor: 'var(--valdevra-surface, rgba(15,23,42,0.04))',
          borderColor: 'var(--valdevra-border, rgba(148,163,184,0.28))',
          color: 'var(--valdevra-text, inherit)',
        }}
      >
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] opacity-70">
          Direct Store · {product.sku}
        </p>
        <div className="flex items-baseline gap-2 tabular-nums">
          <span className="text-2xl font-extrabold">{product.formattedPrice}</span>
          {product.formattedOriginalPrice ? (
            <span className="text-xs line-through opacity-55">{product.formattedOriginalPrice}</span>
          ) : null}
        </div>
        <p className="text-xs opacity-75">{product.stockLabel}</p>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() =>
              controller.addItem({
                id: product.id,
                title: product.title,
                slug: product.slug,
                price: product.price,
                originalPrice: product.originalPrice,
                image: product.image,
                sku: product.sku,
                couponHint: product.couponHint,
                openDrawer: true,
              })
            }
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-bold"
            style={{ background: btnGradient, color: btnText }}
          >
            <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
            Add to Cart
          </button>
          {cfg.enableWishlist ? (
            <button
              type="button"
              onClick={() =>
                controller.toggleWishlist({
                  id: product.id,
                  title: product.title,
                  slug: product.slug,
                  price: product.price,
                  image: product.image,
                  sku: product.sku,
                })
              }
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium"
              style={{ borderColor: 'var(--valdevra-border, rgba(148,163,184,0.35))' }}
            >
              <Heart className="h-3.5 w-3.5" fill={wishlisted ? 'currentColor' : 'none'} aria-hidden="true" />
              {wishlisted ? 'Saved in Wishlist' : 'Save to Wishlist'}
            </button>
          ) : null}
        </div>
      </div>
    );
  };
}

export function createCommerceDashboardWidget(
  controller: CommerceController,
  getSettings: () => CommerceProSettings
) {
  return function CommerceDashboardWidget() {
    const cfg = getSettings();
    const state = useCommerceState(controller);
    const revenue = state.orders.reduce((sum, o) => sum + o.total, 0);
    const avgOrder = state.orders.length > 0 ? revenue / state.orders.length : 0;

    return (
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <ShoppingBag className="h-4 w-4 text-rose-600" aria-hidden="true" />
              {cfg.storeName} · Orders
            </h3>
            <p className="text-xs text-slate-500">Live simulated commerce ledger ({cfg.currencyCode})</p>
          </div>
          <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
            {state.orders.length} total
          </span>
        </div>

        <div className="grid grid-cols-3 gap-3 border-y border-slate-100 py-3 tabular-nums">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-500">Revenue</p>
            <p className="text-base font-bold text-slate-900">{formatMoney(revenue, cfg.currencySymbol)}</p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-500">Avg Order</p>
            <p className="text-base font-bold text-slate-900">{formatMoney(avgOrder, cfg.currencySymbol)}</p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-500">Active Bag</p>
            <p className="text-base font-bold text-slate-900">
              {state.cart.reduce((s, i) => s + i.quantity, 0)} items
            </p>
          </div>
        </div>

        {state.orders.length === 0 ? (
          <p className="text-xs text-slate-500">
            No demo orders recorded yet. Add a product to cart on the storefront and complete checkout.
          </p>
        ) : (
          <div className="space-y-2">
            {state.orders.slice(0, 4).map((order) => (
              <div
                key={order.orderId}
                className="flex items-center justify-between gap-2 text-xs border-b border-slate-100 pb-2 last:border-b-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="font-mono font-semibold text-slate-900 truncate">{order.orderId}</p>
                  <p className="text-slate-500 truncate">{order.customer.name}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0 tabular-nums">
                  <span className="font-semibold text-slate-900">
                    {formatMoney(order.total, order.currencySymbol)}
                  </span>
                  <button
                    type="button"
                    onClick={() => controller.cycleOrderStatus(order.orderId)}
                    title="Click to cycle order status"
                    className="rounded border border-slate-200 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-700 hover:bg-slate-50"
                  >
                    {order.status}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };
}

/* -------------------------------------------------------------------------- */
/* Standalone Inline Editor Block: product-buy-card                           */
/* -------------------------------------------------------------------------- */

export function ProductBuyCardBlockEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const data = block.data;
  const title = typeof data.title === 'string' ? data.title : 'Featured Product Edition';
  const price = typeof data.price === 'string' || typeof data.price === 'number' ? String(data.price) : '79.99';
  const originalPrice =
    typeof data.originalPrice === 'string' || typeof data.originalPrice === 'number'
      ? String(data.originalPrice)
      : '99.99';
  const sku = typeof data.sku === 'string' ? data.sku : 'VDV-PRO1';
  const variants = typeof data.variants === 'string' ? data.variants : 'Standard, Collector, Pro Bundle';
  const summary =
    typeof data.summary === 'string'
      ? data.summary
      : 'Direct store release with verified review score and express shipping.';
  const image = typeof data.image === 'string' ? data.image : '';

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-slate-900">Product Buy Card Block</span>
        <span className="font-mono text-[11px] text-slate-500">valdevra-commerce-pro</span>
      </div>
      <div className="grid gap-2.5 sm:grid-cols-2">
        <label className="block space-y-1">
          <span className="font-medium text-slate-700">Product Title</span>
          <input
            type="text"
            value={title}
            onChange={(e) => onChange({ ...data, title: e.target.value })}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900"
          />
        </label>
        <label className="block space-y-1">
          <span className="font-medium text-slate-700">SKU</span>
          <input
            type="text"
            value={sku}
            onChange={(e) => onChange({ ...data, sku: e.target.value })}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-slate-900"
          />
        </label>
        <label className="block space-y-1">
          <span className="font-medium text-slate-700">Sale Price</span>
          <input
            type="text"
            value={price}
            onChange={(e) => onChange({ ...data, price: e.target.value })}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 tabular-nums text-slate-900"
          />
        </label>
        <label className="block space-y-1">
          <span className="font-medium text-slate-700">Original MSRP (optional)</span>
          <input
            type="text"
            value={originalPrice}
            onChange={(e) => onChange({ ...data, originalPrice: e.target.value })}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 tabular-nums text-slate-900"
          />
        </label>
      </div>
      <label className="block space-y-1">
        <span className="font-medium text-slate-700">Editions / Variants (comma-separated)</span>
        <input
          type="text"
          value={variants}
          onChange={(e) => onChange({ ...data, variants: e.target.value })}
          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900"
        />
      </label>
      <label className="block space-y-1">
        <span className="font-medium text-slate-700">Cover Image URL (optional)</span>
        <input
          type="text"
          value={image}
          onChange={(e) => onChange({ ...data, image: e.target.value })}
          placeholder="/assets/images/review_gear_mech_keyboard.jpg"
          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900"
        />
      </label>
      <label className="block space-y-1">
        <span className="font-medium text-slate-700">Short Summary</span>
        <textarea
          rows={2}
          value={summary}
          onChange={(e) => onChange({ ...data, summary: e.target.value })}
          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900"
        />
      </label>
    </div>
  );
}

export function createProductBuyCardBlockRender(
  controller: CommerceController,
  getSettings: () => CommerceProSettings
) {
  return function ProductBuyCardBlockRender({ block, sanitizeUrl }: ValdevraBlockRenderProps) {
    const cfg = getSettings();
    const data = block.data;
    const title = typeof data.title === 'string' && data.title.trim() ? data.title.trim() : 'Featured Product';
    const price = parseMoneyAmount(data.price, cfg.defaultProductPrice);
    const parsedOrig = parseMoneyAmount(data.originalPrice, 0);
    const originalPrice = parsedOrig > price ? parsedOrig : undefined;
    const sku = typeof data.sku === 'string' && data.sku.trim() ? data.sku.trim() : buildDeterministicSku(title);
    const variants = normalizeProductVariants(data.variants);
    const summary = typeof data.summary === 'string' ? data.summary : '';
    const safeImg =
      typeof data.image === 'string' && data.image.trim()
        ? sanitizeUrl(data.image.trim())
        : '';
    const [variant, setVariant] = useState(variants[0] ?? 'Standard Edition');
    const btnGradient = `linear-gradient(135deg, ${cfg.buttonStartColor}, ${cfg.buttonEndColor})`;
    const btnText = pickButtonTextColor(cfg.buttonStartColor);

    return (
      <div
        className="my-5 rounded-xl border p-4 sm:p-5 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between"
        style={{
          backgroundColor: 'var(--valdevra-surface, rgba(15,23,42,0.04))',
          borderColor: 'var(--valdevra-border, rgba(148,163,184,0.28))',
          color: 'var(--valdevra-text, inherit)',
        }}
      >
        <div className="flex items-start gap-3.5 min-w-0">
          {safeImg ? (
            <img
              src={safeImg}
              alt={title}
              className="h-20 w-20 shrink-0 rounded-lg object-cover border"
              style={{ borderColor: 'var(--valdevra-border, rgba(148,163,184,0.25))' }}
            />
          ) : null}
          <div className="min-w-0 space-y-1">
            <p className="text-[11px] font-mono uppercase tracking-wider opacity-65">
              {cfg.storeName} · {sku}
            </p>
            <h4 className="text-base font-bold leading-snug">{title}</h4>
            {summary ? <p className="text-xs opacity-75 line-clamp-2">{summary}</p> : null}
            <div className="flex flex-wrap gap-1 pt-1">
              {variants.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVariant(v)}
                  className="rounded border px-2 py-0.5 text-[11px] font-medium"
                  style={
                    variant === v
                      ? { backgroundColor: cfg.buttonStartColor, borderColor: cfg.buttonStartColor, color: btnText }
                      : { borderColor: 'var(--valdevra-border, rgba(148,163,184,0.3))' }
                  }
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="flex sm:flex-col items-center sm:items-end gap-2 shrink-0 w-full sm:w-auto justify-between">
          <div className="tabular-nums text-right">
            <span className="text-xl font-extrabold">{formatMoney(price, cfg.currencySymbol)}</span>
            {originalPrice ? (
              <span className="ml-1.5 text-xs line-through opacity-55">
                {formatMoney(originalPrice, cfg.currencySymbol)}
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() =>
              controller.addItem({
                id: `block-${block.id}`,
                title,
                slug: title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                price,
                originalPrice,
                variant,
                image: safeImg || undefined,
                sku,
                openDrawer: true,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-bold whitespace-nowrap"
            style={{ background: btnGradient, color: btnText }}
          >
            <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
            Add to Cart
          </button>
        </div>
      </div>
    );
  };
}
