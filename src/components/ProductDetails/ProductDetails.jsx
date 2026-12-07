import { useEffect, useState } from "react";
import { Col, Container, Row } from "react-bootstrap";
import { useDispatch } from "react-redux";
import { toast } from "react-toastify";
import { addToCart } from "../../app/features/cart/cartSlice";
import { formatCurrency } from "../../utils/currency";
import { getColorName } from "../../utils/products";
import "./product-details.css";

const ProductDetails = ({ selectedProduct }) => {
  const dispatch = useDispatch();

  const [quantity, setQuantity] = useState(1);
  const [selectedSize, setSelectedSize] = useState(selectedProduct?.sizes?.[0] || "");
  const [selectedColor, setSelectedColor] = useState(selectedProduct?.colors?.[0] || "");
  const selectedVariant = selectedProduct?.variants?.find((variant) => variant.size === selectedSize && variant.color === selectedColor);
  useEffect(() => {
    setQuantity(1);
    setSelectedSize(selectedProduct?.sizes?.[0] || "");
    setSelectedColor(selectedProduct?.colors?.[0] || "");
  }, [selectedProduct?.id, selectedProduct?.colors, selectedProduct?.sizes]);
  const handleQuantityChange = (e) => {
    const requested = Math.max(1, Number(e.target.value) || 1);
    const max = selectedVariant ? Math.max(1, Number(selectedVariant.stock) || 1) : requested;
    setQuantity(Math.min(requested, max));
  };
  const handelAdd = (selectedProduct, quantity) => {
    if (!selectedProduct || (selectedProduct.variants?.length && !Number(selectedVariant?.stock))) return;
    dispatch(addToCart({ product: { ...selectedProduct, selectedSize, selectedColor, variantSku: selectedVariant?.sku }, num: quantity }));
    toast.success("Product has been added to cart!");
  };

  return (
    <section className="product-page apparel-product-page">
      <Container>
        <Row className="product-detail-grid">
          <Col md={6} className="product-gallery-column">
            <div className="product-image-card">
              <span className="product-image-label">S.B. SPORTSWEAR · PRODUCT VIEW</span>
              <div className="product-image-frame"><img loading="lazy" src={selectedProduct?.imgUrl} alt={selectedProduct?.productName || selectedProduct?.name || ""} /></div>
              <div className="product-image-caption"><span>Made for everyday wear</span><span>{selectedProduct?.category}</span></div>
            </div>
          </Col>
          <Col md={6} className="product-info-column">
            <div className="product-info-card">
              <span className="product-style">STYLE {selectedProduct?.styleNumber || selectedProduct?.sku}</span>
              <h2>{selectedProduct?.productName || selectedProduct?.name}</h2>
              <div className="rate">
                <div className="stars" aria-label={`${selectedProduct?.avgRating || 0} out of 5 stars`}>
                  {[1,2,3,4,5].map((star) => <i className="fa fa-star" key={star} aria-hidden="true" />)}
                </div>
                <span>{selectedProduct?.avgRating || "4.8"} <span className="rating-label">customer rating</span></span>
              </div>
              <div className="product-price-row"><strong className="price">{formatCurrency(selectedProduct?.price)}</strong><span className="product-category-chip">{selectedProduct?.category}</span></div>
              <p className="product-summary">{selectedProduct?.shortDesc || selectedProduct?.description}</p>
              <div className="product-option"><strong>Color <span>{getColorName(selectedColor)}</span></strong><div className="product-color-options">{selectedProduct?.colors?.map((color) => { const available = !selectedProduct?.variants?.length || selectedProduct.variants.some((variant) => variant.color === color && variant.size === selectedSize && Number(variant.stock) > 0); return <button key={color} type="button" disabled={!available} aria-label={`Select color ${getColorName(color)}`} aria-pressed={selectedColor === color} className={selectedColor === color ? "selected" : ""} style={{ "--swatch": color }} onClick={() => setSelectedColor(color)} />; })}</div></div>
              <div className="product-option"><strong>Size <span>{selectedSize}</span></strong><div className="product-size-options">{selectedProduct?.sizes?.map((size) => { const available = !selectedProduct?.variants?.length || selectedProduct.variants.some((variant) => variant.size === size && variant.color === selectedColor && Number(variant.stock) > 0); return <button key={size} type="button" disabled={!available} aria-pressed={selectedSize === size} className={selectedSize === size ? "selected" : ""} onClick={() => setSelectedSize(size)}>{size}</button>; })}</div>{selectedProduct?.variants?.length>0&&<small className={`variant-availability${selectedVariant?.stock>0?" in-stock":" out-of-stock"}`}>{selectedVariant?.stock>0?`${selectedVariant.stock} available`:"Currently out of stock"}</small>}</div>
              <details className="product-description"><summary>Product details</summary><p>{selectedProduct?.description}</p></details>
              <div className="product-purchase-row">
                <div className="product-quantity"><span>Quantity</span><div className="quantity-stepper"><button type="button" aria-label="Decrease quantity" disabled={quantity<=1} onClick={()=>setQuantity((current)=>Math.max(1,current-1))}>−</button><input className="qty-input" type="number" min="1" max={selectedVariant?.stock || undefined} value={quantity} onChange={handleQuantityChange} aria-label="Quantity"/><button type="button" aria-label="Increase quantity" disabled={Boolean(selectedVariant&&quantity>=Number(selectedVariant.stock))} onClick={()=>setQuantity((current)=>current+1)}>+</button></div></div>
                <button aria-label="Add to cart" type="button" className="add" disabled={Boolean(selectedProduct?.variants?.length && !selectedVariant?.stock)} onClick={() => handelAdd(selectedProduct, quantity)}>{selectedProduct?.variants?.length && !selectedVariant?.stock ? "Out of stock" : <>Add to cart <span aria-hidden="true">→</span></>}</button>
              </div>
              <p className="product-care-note">Secure checkout · Easy online ordering</p>
            </div>
          </Col>
        </Row>
      </Container>
    </section>
  );
};

export default ProductDetails;
