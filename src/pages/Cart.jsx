import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  addToCart,
  decreaseQty,
  deleteProduct,
} from "../app/features/cart/cartSlice";
import { formatCurrency } from "../utils/currency";
import { getColorName } from "../utils/products";
import { Link } from "react-router-dom";

const Cart = () => {
  const { cartList } = useSelector((state) => state.cart);
  const dispatch = useDispatch();
  const totalPrice = cartList.reduce(
    (price, item) => price + Number(item.qty) * Number(item.price),
    0
  );
  const totalQuantity = cartList.reduce(
    (quantity, item) => quantity + Number(item.qty),
    0
  );

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <section className="cart-items">
      <div className="container cart-page-container">
        <header className="cart-page-heading">
          <div>
            <span className="cart-eyebrow">YOUR BAG</span>
            <h1>Shopping cart</h1>
            <p>Review your items and make any changes before checkout.</p>
          </div>
          {cartList.length > 0 && (
            <span className="cart-item-count">
              {totalQuantity} {totalQuantity === 1 ? "item" : "items"}
            </span>
          )}
        </header>

        {cartList.length === 0 ? (
          <div className="cart-empty-state">
            <div className="cart-empty-icon" aria-hidden="true">🛍</div>
            <h2>Your cart is empty</h2>
            <p>Looks like you haven’t found your next favorite yet.</p>
            <Link className="cart-primary-button" to="/shop">Explore the collection</Link>
          </div>
        ) : (
          <div className="cart-layout">
            <div className="cart-items-list">
              {cartList.map((item) => {
                const lineTotal = Number(item.price) * Number(item.qty);
                return (
                  <article className="cart-list" key={item.cartKey || item.id}>
                    <div className="image-holder">
                      <img src={item.imgUrl} alt={item.productName} />
                    </div>
                    <div className="cart-card-content">
                      <div className="cart-card-top">
                        <div>
                          {item.category && <span className="cart-category">{item.category}</span>}
                          <h2>{item.productName}</h2>
                        </div>
                        <button
                          className="cart-remove-button"
                          type="button"
                          aria-label={`Remove ${item.productName} from cart`}
                          onClick={() => dispatch(deleteProduct(item))}
                        >
                          <span aria-hidden="true">×</span>
                        </button>
                      </div>

                      <div className="cart-product-meta">
                        {item.styleNumber && <span>Style <strong>{item.styleNumber}</strong></span>}
                        {item.selectedSize && <span>Size <strong>{item.selectedSize}</strong></span>}
                        {item.selectedColor && (
                          <span className="cart-color-detail">
                            <i style={{ backgroundColor: item.selectedColor }} />
                            Color <strong>{getColorName(item.selectedColor)}</strong>
                          </span>
                        )}
                      </div>

                      <div className="cart-card-bottom">
                        <div className="cart-price-block">
                          <span className="cart-unit-price">{formatCurrency(item.price)} each</span>
                          <strong className="cart-line-total">{formatCurrency(lineTotal)}</strong>
                        </div>
                        <div className="cartControl" aria-label={`Quantity controls for ${item.productName}`}>
                          <button
                            className="desCart"
                            type="button"
                            aria-label={`Decrease quantity of ${item.productName}`}
                            onClick={() => dispatch(decreaseQty(item))}
                          >
                            <span aria-hidden="true">−</span>
                          </button>
                          <span className="cart-quantity" aria-live="polite">{item.qty}</span>
                          <button
                            className="incCart"
                            type="button"
                            aria-label={`Increase quantity of ${item.productName}`}
                            onClick={() => dispatch(addToCart({ product: item, num: 1 }))}
                          >
                            <span aria-hidden="true">+</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
              <Link className="cart-continue-shopping" to="/shop">← Continue shopping</Link>
            </div>

            <aside className="cart-total">
              <span className="cart-summary-eyebrow">ORDER SUMMARY</span>
              <h2>Cart summary</h2>
              <div className="cart-summary-row">
                <span>Items ({totalQuantity})</span>
                <strong>{formatCurrency(totalPrice)}</strong>
              </div>
              <div className="cart-summary-row">
                <span>Shipping</span>
                <span className="cart-shipping-note">Calculated at checkout</span>
              </div>
              <div className="cart-summary-total">
                <span>Subtotal</span>
                <strong>{formatCurrency(totalPrice)}</strong>
              </div>
              <p className="cart-summary-help">Shipping and delivery options are shown at checkout.</p>
              <Link className="cart-checkout-button" to="/checkout">
                Continue to checkout <span aria-hidden="true">→</span>
              </Link>
              <div className="cart-secure-note"><span aria-hidden="true">✓</span> Secure checkout</div>
            </aside>
          </div>
        )}
      </div>
    </section>
  );
};

export default Cart;
