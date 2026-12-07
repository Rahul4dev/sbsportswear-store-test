import { useState } from "react";
import { Container } from "react-bootstrap";
import "./product-review.css";

const ProductReviews = ({ selectedProduct }) => {
  const [listSelected, setListSelected] = useState("desc");
  return (
    <section className="product-reviews">
      <Container>
        <div className="product-review-tabs" role="tablist" aria-label="Product information">
          <button type="button" role="tab" aria-selected={listSelected === "desc"} className={listSelected === "desc" ? "active" : ""} onClick={() => setListSelected("desc")}>Description</button>
          <button type="button" role="tab" aria-selected={listSelected === "rev"} className={listSelected === "rev" ? "active" : ""} onClick={() => setListSelected("rev")}>Reviews ({selectedProduct?.reviews?.length || 0})</button>
        </div>
        <div className="product-review-panel" role="tabpanel">
        {listSelected === "desc" ? (
          <p>{selectedProduct?.description || "Product details are coming soon."}</p>
        ) : selectedProduct?.reviews?.length ? (
          <div className="rates">
            {selectedProduct?.reviews?.map((rate) => (
              <div className="rate-comment" key={`${rate.rating}-${rate.text}`}>
                <span>Customer review</span>
                <span>{rate.rating} (rating)</span>
                <p>{rate.text}</p>
              </div>
            ))}
          </div>
        ) : <p className="no-product-reviews">No reviews yet.</p>}
        </div>
      </Container>
    </section>
  );
};

export default ProductReviews;
