import { useEffect, useState } from "react";
import Banner from "../components/Banner/Banner";
import { Container } from "react-bootstrap";
import ShopList from "../components/ShopList";
import { useParams } from "react-router-dom";
import ProductDetails from "../components/ProductDetails/ProductDetails";
import ProductReviews from "../components/ProductReviews/ProductReviews";
import useWindowScrollToTop from "../hooks/useWindowScrollToTop";
import { apiRequest } from "../utils/api";

const Product = () => {
  const { id } = useParams();
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    window.scrollTo(0, 0);
    setSelectedProduct(null);
    setRelatedProducts([]);
    setError("");
    apiRequest(`/api/products/${encodeURIComponent(id)}`).then(({ product }) => {
      if (active) setSelectedProduct(product);
      return apiRequest("/api/products").then(({ products: catalog }) => {
        if (active) setRelatedProducts(catalog.filter((item) => item.category === product.category && String(item.id) !== String(id)).slice(0, 4));
      });
    }).catch((e) => {
      if (active) setError(e.message);
    });
    return () => { active = false; };
  }, [id]);
  useWindowScrollToTop();

  if (error && !selectedProduct) return <main className="account-page"><h1>Product not found</h1><p>{error}</p></main>;
  if (!selectedProduct) return <main className="account-page"><p>Loading product...</p></main>;
  return <main className="product-detail-page">
    <Banner title={selectedProduct.productName || selectedProduct.name} />
    <ProductDetails key={selectedProduct.id} selectedProduct={selectedProduct} />
    <ProductReviews selectedProduct={selectedProduct} />
    <section className="related-products"><Container><h3>You might also like</h3></Container><ShopList productItems={relatedProducts} /></section>
  </main>;
};

export default Product;
