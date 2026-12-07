import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { useAuth } from "../app/AuthContext";
import { apiRequest } from "../utils/api";
import { formatCurrency } from "../utils/currency";
import { cartSyncComplete, replaceCart } from "../app/features/cart/cartSlice";
import "./management.css";
import "./checkout-modal.css";

const emptyAddress={name:"",line1:"",line2:"",city:"",state:"",postalCode:"",country:"India",phone:""};
const STRIPE_CART_BACKUP_KEY="stripeCheckoutCartBackup";
export default function Checkout(){
  const {user,updateUser}=useAuth();const {cartList}=useSelector((state)=>state.cart);const dispatch=useDispatch();const [methods,setMethods]=useState([]);const [storeSettings,setStoreSettings]=useState({freeShippingThreshold:100,stripeEnabled:false});const [addresses,setAddresses]=useState((user?.addresses||[]).filter((a)=>a.kind!=="billing"));const [addressId,setAddressId]=useState("");const [address,setAddress]=useState(emptyAddress);const [useNew,setUseNew]=useState(addresses.length===0);const [saveAddress,setSaveAddress]=useState(false);const [shippingMethod,setShippingMethod]=useState("");const [paymentMethod,setPaymentMethod]=useState("cash_on_delivery");const [error,setError]=useState("");const [notice,setNotice]=useState("");const [busy,setBusy]=useState(false);const [cancelPaymentPrompt,setCancelPaymentPrompt]=useState(false);const [confirmCodOpen,setConfirmCodOpen]=useState(false);const [currentStep,setCurrentStep]=useState(1);const navigate=useNavigate();const [searchParams]=useSearchParams();
  useEffect(()=>{let active=true;Promise.all([apiRequest("/api/shipping-methods"),apiRequest("/api/store-settings")]).then(([result,site])=>{if(active){setMethods(result.shippingMethods||[]);setShippingMethod(result.shippingMethods?.[0]?.id||"");setStoreSettings(site);if(site.stripeEnabled)setPaymentMethod("stripe");}}).catch((e)=>setError(e.message));return()=>{active=false;};},[]);
  useEffect(()=>{if(searchParams.get("payment")==="cancelled")setNotice("Payment was cancelled. Your cart is ready; you can try again or choose cash on delivery.");},[searchParams]);
  useEffect(()=>{let handled=false;const restoreAfterStripeBack=()=>{if(handled)return;let saved;try{saved=JSON.parse(sessionStorage.getItem(STRIPE_CART_BACKUP_KEY)||"null");}catch{}if(!Array.isArray(saved)||!saved.length)return;handled=true;dispatch(replaceCart(saved));localStorage.setItem("cartList",JSON.stringify(saved));apiRequest("/api/cart",{method:"PUT",body:{items:saved}}).catch(()=>{});setCancelPaymentPrompt(true);};window.addEventListener("pageshow",restoreAfterStripeBack);if(sessionStorage.getItem(STRIPE_CART_BACKUP_KEY))restoreAfterStripeBack();return()=>window.removeEventListener("pageshow",restoreAfterStripeBack);},[dispatch]);
  const subtotal=useMemo(()=>cartList.reduce((sum,item)=>sum+Number(item.price)*Number(item.qty),0),[cartList]);const activeAddress=addresses.find((item)=>item.id===addressId);const selectedMethod=methods.find((item)=>item.id===shippingMethod);const shipping=selectedMethod?(subtotal>=Number(storeSettings.freeShippingThreshold)?0:Number(selectedMethod.charge||0)):0;
  const advanceStep=()=>{setError("");if(currentStep===1){if(!useNew&&!activeAddress){setError("Select a delivery address or add a new one.");return;}if(useNew&&(!address.name||!address.phone||!address.line1||!address.city||!address.state||!address.postalCode||!address.country)){setError("Complete all required delivery address details.");return;}}if(currentStep===2&&!selectedMethod){setError("Choose a shipping method.");return;}setCurrentStep((step)=>Math.min(3,step+1));window.scrollTo({top:0,behavior:"smooth"});};
  const submitOrder=async()=>{setConfirmCodOpen(false);setBusy(true);try{await cartSyncComplete();await apiRequest("/api/cart",{method:"PUT",body:{items:cartList}});let deliveryAddressId=useNew?undefined:addressId;if(useNew&&saveAddress){const saved={...address,id:crypto.randomUUID(),kind:"shipping",label:"Checkout address"};const nextAddresses=[...(user.addresses||[]),saved];const result=await apiRequest("/api/account/profile",{method:"PATCH",body:{addresses:nextAddresses}});updateUser(result.user);setAddresses(nextAddresses);deliveryAddressId=saved.id;}const result=await apiRequest("/api/checkout",{method:"POST",body:{addressId:deliveryAddressId,address:useNew?address:undefined,shippingMethod,paymentMethod}});if(paymentMethod==="stripe"){if(!result.paymentUrl)throw new Error("Secure payment could not be opened. Please try again.");sessionStorage.setItem(STRIPE_CART_BACKUP_KEY,JSON.stringify(cartList));window.location.assign(result.paymentUrl);return;}dispatch(replaceCart([]));localStorage.setItem("cartList","[]");navigate(`/account/invoices/${result.order.id}?placed=1`);}catch(e){setError(e.message);}finally{setBusy(false);}};
  const placeOrder=async(event)=>{event.preventDefault();setError("");setNotice("");if(!cartList.length){setError("Your cart is empty.");return;}if(!useNew&&!activeAddress){setError("Select a delivery address or add a new one.");return;}if(useNew&&(!address.name||!address.phone||!address.line1||!address.city||!address.state||!address.postalCode||!address.country)){setError("Complete all required delivery address details.");return;}if(!selectedMethod){setError("Choose a shipping method.");return;}if(paymentMethod==="cash_on_delivery"){setConfirmCodOpen(true);return;}await submitOrder();};
  if(!cartList.length)return <main className="account-page"><h1>Your cart is empty</h1><p>Add apparel to your cart before checkout.</p><Link className="management-primary" to="/shop">Browse products</Link></main>;
  return (
    <main className="account-page checkout-page">
      {cancelPaymentPrompt&&<div className="checkout-cancel-backdrop"><section className="checkout-cancel-dialog" role="alertdialog" aria-modal="true" aria-labelledby="cancel-payment-title" aria-describedby="cancel-payment-description"><span className="checkout-cancel-icon" aria-hidden="true">!</span><span className="checkout-cancel-eyebrow">PAYMENT NOT COMPLETED</span><h2 id="cancel-payment-title">Leave secure checkout?</h2><p id="cancel-payment-description">Do you want to leave checkout and return to your cart?</p><div className="checkout-cancel-actions"><button type="button" className="checkout-cancel-stay" onClick={()=>{sessionStorage.removeItem(STRIPE_CART_BACKUP_KEY);setCancelPaymentPrompt(false);}}>Stay at checkout</button><button type="button" className="checkout-cancel-return" onClick={()=>{sessionStorage.removeItem(STRIPE_CART_BACKUP_KEY);setCancelPaymentPrompt(false);navigate("/cart");}}>Yes, go to cart <span aria-hidden="true">→</span></button></div></section></div>}
      {confirmCodOpen&&<div className="checkout-cancel-backdrop"><section className="checkout-cancel-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-cod-title" aria-describedby="confirm-cod-description"><button type="button" className="checkout-confirm-close" aria-label="Close and return to cart" onClick={()=>{setConfirmCodOpen(false);navigate("/cart");}}>×</button><span className="checkout-cancel-icon" aria-hidden="true">✓</span><span className="checkout-cancel-eyebrow">CASH ON DELIVERY</span><h2 id="confirm-cod-title">Confirm your order?</h2><p id="confirm-cod-description">Your order total is {formatCurrency(subtotal+shipping)}. You’ll pay the delivery carrier when it arrives.</p><div className="checkout-cancel-actions"><button type="button" className="checkout-cancel-stay" onClick={()=>{setConfirmCodOpen(false);navigate("/shop");}}>Add more products</button><button type="button" className="checkout-cancel-return" disabled={busy} onClick={submitOrder}>{busy?"Placing order…":"Confirm order"}</button></div></section></div>}
      <header className="checkout-heading">
        <div><span className="management-kicker">S.B. SPORTSWEAR · SECURE CHECKOUT</span><h1>Complete your order</h1><p>Review your delivery details and choose how you’d like your order shipped.</p></div>
        <Link to="/cart">← Back to bag</Link>
      </header>
      <nav className="checkout-progress" aria-label="Checkout progress"><span className={currentStep===1?"current":""}><i>{currentStep>1?"✓":"1"}</i> Address</span><b></b><span className={currentStep===2?"current":""}><i>{currentStep>2?"✓":"2"}</i> Shipping</span><b></b><span className={currentStep===3?"current":""}><i>3</i> Payment</span></nav>
      <div className="checkout-layout">
      <section className="checkout-main">
        {error && <p className="management-error" role="alert">{error}</p>}{notice&&<p className="management-success" role="status">{notice}</p>}
        <form className={`management-card management-form checkout-form checkout-step-${currentStep}`} noValidate onSubmit={placeOrder}>
          {currentStep===1&&<>
          <div className="checkout-section-heading"><span>01</span><div><h2>Delivery address</h2><p>Where should we send your order?</p></div></div>
          {addresses.length > 0 && (
            <div className="checkout-addresses">
              <h2>Saved addresses</h2>
              {addresses.map((item) => (
                <label className={`checkout-address-option${!useNew && addressId === item.id ? " selected" : ""}`} key={item.id}>
                  <input type="radio" name="delivery-address" checked={!useNew && addressId === item.id} onChange={() => { setUseNew(false); setAddressId(item.id); }} />
                  <span>
                    <strong>{item.label || item.kind || "Address"}</strong>
                    <span>{item.line1}{item.line2 ? `, ${item.line2}` : ""}, {item.city}, {item.state} {item.postalCode}, {item.country}</span>
                  </span>
                </label>
              ))}
              <button className="quiet-button" type="button" onClick={() => setUseNew(true)}>Use a new address</button>
            </div>
          )}
          {(useNew || addresses.length === 0) && (
            <>
              <h3 className="checkout-subheading">New shipping address</h3>
              <div className="management-field-grid">
                <label>Recipient name<input required value={address.name} onChange={(e) => setAddress({ ...address, name: e.target.value })} /></label>
                <label>Phone<input required value={address.phone} onChange={(e) => setAddress({ ...address, phone: e.target.value })} /></label>
                <label>Address line 1<input required value={address.line1} onChange={(e) => setAddress({ ...address, line1: e.target.value })} /></label>
                <label>Address line 2<input value={address.line2} onChange={(e) => setAddress({ ...address, line2: e.target.value })} /></label>
                <label>City<input required value={address.city} onChange={(e) => setAddress({ ...address, city: e.target.value })} /></label>
                <label>State<input required value={address.state} onChange={(e) => setAddress({ ...address, state: e.target.value })} /></label>
                <label>Postal code<input required value={address.postalCode} onChange={(e) => setAddress({ ...address, postalCode: e.target.value })} /></label>
                <label>Country<input required value={address.country} onChange={(e) => setAddress({ ...address, country: e.target.value })} /></label>
              </div>
              <label className="management-checkbox">
                <input type="checkbox" checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} />
                Save this address to my account
              </label>
            </>
          )}
          </>}
          {currentStep===2&&<>
          <div className="checkout-section-heading"><span>02</span><div><h2>Shipping method</h2><p>Choose the delivery speed that works for you.</p></div></div>
          <div className="checkout-methods">
            {methods.map((method) => (
              <label className={`checkout-method${shippingMethod === method.id ? " selected" : ""}`} key={method.id}>
                <input type="radio" name="shipping-method" checked={shippingMethod === method.id} onChange={() => setShippingMethod(method.id)} />
                <span><strong>{method.name}</strong><small>{method.estimatedDays}</small></span>
                <b>{method.charge ? formatCurrency(method.charge) : "Free"}</b>
              </label>
            ))}
          </div>
          </>}
          {currentStep===3&&<>
          <div className="checkout-section-heading"><span>03</span><div><h2>Payment method</h2><p>Select a secure way to pay for your order.</p></div></div>
          <div className="checkout-payment-options">
            <label className={`checkout-payment-option${paymentMethod==="stripe"?" selected":""}${!storeSettings.stripeEnabled?" disabled":""}`}><input type="radio" name="payment-method" value="stripe" checked={paymentMethod==="stripe"} disabled={!storeSettings.stripeEnabled} onChange={()=>setPaymentMethod("stripe")}/><span><strong>Pay securely online</strong><small>{storeSettings.stripeEnabled?"Credit or debit card · Secure checkout by Stripe":"Online card payments are being set up"}</small></span><b>↗</b></label>
            <label className={`checkout-payment-option${paymentMethod==="cash_on_delivery"?" selected":""}`}><input type="radio" name="payment-method" value="cash_on_delivery" checked={paymentMethod==="cash_on_delivery"} onChange={()=>setPaymentMethod("cash_on_delivery")}/><span><strong>Cash on delivery</strong><small>Pay {formatCurrency(subtotal+shipping)} to the carrier when your order arrives.</small></span><b>COD</b></label>
          </div>
          <p className="checkout-secure-note">Your payment details are entered on Stripe’s secure page. This store never receives or stores your card number.</p>
          <button className="management-primary checkout-place-order" type="submit" disabled={busy}>{busy ? (paymentMethod==="stripe"?"Opening secure checkout…":"Placing order…") : paymentMethod==="stripe" ? `Continue to secure payment · ${formatCurrency(subtotal+shipping)}` : "Place COD order"}</button>
          </>}
          <div className="checkout-step-actions">
            {currentStep>1&&<button className="checkout-step-back" type="button" onClick={()=>{setError("");setCurrentStep((step)=>step-1);window.scrollTo({top:0,behavior:"smooth"});}}>Back</button>}
            {currentStep===3&&<button className="management-primary checkout-place-order" type="submit" disabled={busy}>{busy?"Processing…":paymentMethod==="stripe"?`Continue to secure payment · ${formatCurrency(subtotal+shipping)}`:"Place COD order"}</button>}
            {currentStep<3&&<button className="management-primary checkout-step-next" type="button" onClick={advanceStep}>Continue to {currentStep===1?"shipping":"payment"}<span aria-hidden="true">→</span></button>}
          </div>
         </form>
      </section>
      <aside className="management-card checkout-summary">
        <div className="checkout-summary-heading"><div><span className="management-kicker">YOUR ORDER</span><h2>Order summary</h2></div><span>{cartList.reduce((sum,item)=>sum+Number(item.qty),0)} items</span></div>
        {cartList.map((item) => (
          <div className="checkout-summary-line" key={item.cartKey || item.id}>
            <span>{item.productName}<small>{item.selectedSize} / {item.selectedColor} / Qty {item.qty}</small></span>
            <strong>{formatCurrency(item.price * item.qty)}</strong>
          </div>
        ))}
        <div className="checkout-totals">
          <span>Subtotal</span><strong>{formatCurrency(subtotal)}</strong>
          <span>Shipping</span><strong>{shipping === 0 ? "Free" : formatCurrency(shipping)}</strong>
          <span>{paymentMethod==="stripe"?"Pay online now":"Due on delivery"}</span><strong>{formatCurrency(subtotal + shipping)}</strong>
        </div>
        <Link to="/cart">Return to cart</Link>
      </aside>
      </div>
    </main>
  );
}
