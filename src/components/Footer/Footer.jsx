import { Container } from "react-bootstrap";
import { Link } from "react-router-dom";
import "./style.css";

const Footer = () => (
  <footer className="site-footer">
    <Container>
      <div className="footer-main">
        <div className="footer-brand"><Link to="/" className="footer-logo"><strong>S.B.</strong><span>SPORTSWEAR INC.</span></Link><p>Apparel, trusted styles, and dependable service to help bring your ideas to life.</p><address className="footer-contact"><span>77 A. Albetson Ave<br />Albetson, NY 11507</span><a href="mailto:Sbsportswear@aol.com">Sbsportswear@aol.com</a></address><Link to="/register" className="footer-join">Get started <span aria-hidden="true">→</span></Link></div>
        <div className="footer-column"><h2>Shop</h2><Link to="/shop">T-Shirts</Link><Link to="/shop">Fleece &amp; Sweatshirts</Link><Link to="/shop">Polos</Link><Link to="/shop">Headwear</Link><Link to="/shop">Sale</Link></div>
        <div className="footer-column"><h2>Resources</h2><Link to="/resources">Catalogs &amp; documents</Link><Link to="/help">Help center &amp; FAQ</Link><Link to="/account">Track your orders</Link><Link to="/pages/shipping">Shipping information</Link><Link to="/pages/returns">Returns policy</Link></div>
        <div className="footer-column"><h2>Your account</h2><Link to="/login">Sign in</Link><Link to="/register">Create an account</Link><Link to="/cart">Shopping cart</Link><Link to="/shop">Browse products</Link></div>
      </div>
      <div className="footer-bottom"><span>© {new Date().getFullYear()} S.B. Sportswear Inc.</span><div><Link to="/pages/privacy">Privacy</Link><Link to="/pages/terms">Terms of use</Link></div></div>
    </Container>
  </footer>
);

export default Footer;
