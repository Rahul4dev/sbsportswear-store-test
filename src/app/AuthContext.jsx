import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../utils/api";
import { store } from "./store";
import { replaceCart } from "./features/cart/cartSlice";

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => { try { return JSON.parse(localStorage.getItem("sportswear_user") || "null"); } catch { return null; } });
  const [authLoading, setAuthLoading] = useState(Boolean(localStorage.getItem("sportswear_token")));

  const acceptSession = useCallback(async (session) => {
    const guestCart = store.getState().cart.cartList;
    localStorage.setItem("sportswear_token", session.token);
    localStorage.setItem("sportswear_user", JSON.stringify(session.user));
    setUser(session.user);
    const cart = await apiRequest("/api/cart");
    const merged = new Map();
    [...(Array.isArray(cart.items) ? cart.items : []), ...guestCart].forEach((item) => {
      const key = item.cartKey || `${item.id}-${item.selectedSize || "one-size"}-${item.selectedColor || "default"}`;
      const previous = merged.get(key);
      merged.set(key, { ...item, cartKey: key, qty: Number(item.qty || 1) + Number(previous?.qty || 0) });
    });
    const mergedItems = [...merged.values()];
    await apiRequest("/api/cart", { method: "PUT", body: { items: mergedItems } });
    localStorage.setItem("cartList", JSON.stringify(mergedItems));
    store.dispatch(replaceCart(mergedItems));
    return session.user;
  }, []);

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem("sportswear_token");
    if (!token) return undefined;
    apiRequest("/api/auth/me").then(async ({ user: currentUser }) => {
      if (!active) return;
      setUser(currentUser);
      localStorage.setItem("sportswear_user", JSON.stringify(currentUser));
      const cart = await apiRequest("/api/cart");
      if (active) {
        const serverItems = Array.isArray(cart.items) ? cart.items : [];
        const savedItems = store.getState().cart.cartList;
        const items = serverItems.length ? serverItems : savedItems;
        localStorage.setItem("cartList", JSON.stringify(items));
        store.dispatch(replaceCart(items));
        if (!serverItems.length && savedItems.length) {
          apiRequest("/api/cart", { method: "PUT", body: { items: savedItems } }).catch(() => {});
        }
      }
    }).catch(() => {
      localStorage.removeItem("sportswear_token");
      localStorage.removeItem("sportswear_user");
      if (active) setUser(null);
    }).finally(() => { if (active) setAuthLoading(false); });
    return () => { active = false; };
  }, []);

  const login = useCallback(async (credentials) => acceptSession(await apiRequest("/api/auth/login", { method: "POST", body: credentials })), [acceptSession]);
  const register = useCallback(async (details) => acceptSession(await apiRequest("/api/auth/register", { method: "POST", body: details })), [acceptSession]);
  const logout = useCallback(() => {
    localStorage.removeItem("sportswear_token");
    localStorage.removeItem("sportswear_user");
    localStorage.setItem("cartList", "[]");
    setUser(null);
    store.dispatch(replaceCart([]));
  }, []);
  const updateUser = useCallback((nextUser) => {
    setUser(nextUser);
    localStorage.setItem("sportswear_user", JSON.stringify(nextUser));
  }, []);
  const value = useMemo(() => ({ user, authLoading, login, register, logout, updateUser }), [user, authLoading, login, register, logout, updateUser]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
