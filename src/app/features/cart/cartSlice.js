import { createSlice } from "@reduxjs/toolkit";
import { apiRequest } from "../../../utils/api";

// Items from the retired static catalog had no sku and can never be checked out; drop them.
const catalogItems = (items) => (Array.isArray(items) ? items.filter((item) => item && item.sku) : []);

const storedCartList = (() => {
  try {
    return catalogItems(JSON.parse(localStorage.getItem("cartList") || "[]"));
  } catch {
    return [];
  }
})();

const initialState = {
  cartList: storedCartList,
};

export const cartSlice = createSlice({
  name: "cart",
  initialState,
  reducers: {
    addToCart: (state, action) => {
      const productToAdd = action.payload.product;
      const quantity = Number(action.payload.num) || 1;
      const cartKey = productToAdd.cartKey || `${productToAdd.id}-${productToAdd.selectedSize || "one-size"}-${productToAdd.selectedColor || "default"}`;
      const productExit = state.cartList.find((item) => (item.cartKey || `${item.id}-${item.selectedSize || "one-size"}-${item.selectedColor || "default"}`) === cartKey);
      if (productExit) {
        state.cartList = state.cartList.map((item) =>
          (item.cartKey || `${item.id}-${item.selectedSize || "one-size"}-${item.selectedColor || "default"}`) === cartKey
            ? { ...productExit, qty: (Number(productExit.qty) || 0) + quantity }
            : item
        );
      } else {
        state.cartList.push({ ...productToAdd, cartKey, qty: quantity });
      }
    },
    decreaseQty: (state, action) => {
      const productTodecreaseQnty = action.payload;
      const targetKey = productTodecreaseQnty.cartKey || `${productTodecreaseQnty.id}-${productTodecreaseQnty.selectedSize || "one-size"}-${productTodecreaseQnty.selectedColor || "default"}`;
      const productExit = state.cartList.find((item) => (item.cartKey || `${item.id}-${item.selectedSize || "one-size"}-${item.selectedColor || "default"}`) === targetKey);
      if (!productExit) return;
      if (Number(productExit.qty) <= 1) {
        state.cartList = state.cartList.filter(
          (item) => (item.cartKey || `${item.id}-${item.selectedSize || "one-size"}-${item.selectedColor || "default"}`) !== targetKey
        );
      } else {
        state.cartList = state.cartList.map((item) =>
          (item.cartKey || `${item.id}-${item.selectedSize || "one-size"}-${item.selectedColor || "default"}`) === targetKey
            ? { ...productExit, qty: productExit.qty - 1 }
            : item
        );
      }
    },
    deleteProduct: (state, action) => {
      const productToDelete = action.payload;
      const targetKey = productToDelete.cartKey || `${productToDelete.id}-${productToDelete.selectedSize || "one-size"}-${productToDelete.selectedColor || "default"}`;
      state.cartList = state.cartList.filter(
        (item) => (item.cartKey || `${item.id}-${item.selectedSize || "one-size"}-${item.selectedColor || "default"}`) !== targetKey
      );
    },
    replaceCart: (state, action) => {
      state.cartList = catalogItems(action.payload);
    },
  },
});

let cartSyncQueue = Promise.resolve();
export const cartSyncComplete = () => cartSyncQueue;

export const cartMiddleware = (store) => (next) => (action) => {
  const result = next(action);
  if (action.type?.startsWith("cart/") && action.type !== "cart/replaceCart") {
    const cartList = store.getState().cart.cartList;
    localStorage.setItem("cartList", JSON.stringify(cartList));
    const token = localStorage.getItem("sportswear_token");
    if (token) cartSyncQueue = cartSyncQueue.catch(() => {}).then(() => apiRequest("/api/cart", { method: "PUT", body: { items: cartList } })).catch(() => {});
  }
  return result;
};

export const { addToCart, decreaseQty, deleteProduct, replaceCart } = cartSlice.actions;

export default cartSlice.reducer;
