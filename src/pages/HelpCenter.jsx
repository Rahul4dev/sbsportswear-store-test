import { Link } from "react-router-dom";
import { Container } from "react-bootstrap";
import "./help-center.css";

const questions = [
  { q: "Where can I find my order status?", a: <>Sign in and open your <Link to="/account">account order history</Link> to view order status and invoice details.</> },
  { q: "When will my order arrive?", a: <>Available delivery methods and estimated delivery windows are shown during checkout. You can review our <Link to="/pages/shipping">shipping information</Link> for more details.</> },
  { q: "Can I return or exchange an item?", a: <>Return requests can be submitted from your account after an order is marked delivered. Please read the <Link to="/pages/returns">returns policy</Link> for eligibility and timing.</> },
  { q: "How do I choose the right size?", a: <>Open a product page to review available sizes and colors. For help with a specific style, email our team with the product name and your sizing question.</> },
  { q: "Can I place a bulk or team order?", a: <>Yes. Browse the catalog and add the required sizes and colors to your cart. For a large or custom order enquiry, contact us by email with the styles and quantities you need.</> },
  { q: "How can I get help with a damaged or incorrect item?", a: <>Contact us by email and include your order number, a short description of the issue, and photos when useful. You can also start a return request from your account.</> },
];

export default function HelpCenter() {
  return <main className="help-center">
    <section className="help-hero">
      <Container>
        <div className="help-breadcrumb"><Link to="/">Home</Link><span>/</span><span>Help center</span></div>
        <div className="help-hero-content"><span className="help-eyebrow">S.B. SPORTSWEAR INC. · CUSTOMER CARE</span><h1>How can we<br/><em>help you?</em></h1><p>Find quick answers about orders, delivery, returns, sizing, and more.</p><a className="help-email-button" href="#help-contact">Contact details <span aria-hidden="true">↓</span></a></div>
        <div className="help-hero-stamp" aria-hidden="true"><span>HERE FOR</span><strong>YOU</strong><span>EVERY STEP</span></div>
      </Container>
    </section>

    <Container className="help-main">
      <section className="help-quick-links" aria-label="Popular help topics">
        <Link to="/account" className="help-quick-card"><span className="help-card-icon" aria-hidden="true">01</span><span><strong>Orders & invoices</strong><small>View your order history and invoices</small></span><b aria-hidden="true">→</b></Link>
        <Link to="/pages/shipping" className="help-quick-card"><span className="help-card-icon" aria-hidden="true">02</span><span><strong>Shipping information</strong><small>Delivery methods and estimates</small></span><b aria-hidden="true">→</b></Link>
        <Link to="/pages/returns" className="help-quick-card"><span className="help-card-icon" aria-hidden="true">03</span><span><strong>Returns & exchanges</strong><small>How to request a return</small></span><b aria-hidden="true">→</b></Link>
        <Link to="/resources" className="help-quick-card"><span className="help-card-icon" aria-hidden="true">04</span><span><strong>Catalog & resources</strong><small>Browse our product guides</small></span><b aria-hidden="true">→</b></Link>
      </section>

      <div className="help-content-grid">
        <section className="help-faq-section">
          <div className="help-section-heading"><span className="help-eyebrow">NEED A QUICK ANSWER?</span><h2>Frequently asked questions</h2><p>Helpful information for your shopping experience.</p></div>
          <div className="help-faq-list">{questions.map((item) => <details className="help-faq" key={item.q}><summary>{item.q}<span aria-hidden="true">+</span></summary><div className="help-faq-answer">{item.a}</div></details>)}</div>
        </section>

        <aside className="help-contact-card" id="help-contact">
          <div className="help-contact-top"><span className="help-contact-mark" aria-hidden="true">S.B.</span><span className="help-eyebrow">WE’RE HERE TO HELP</span><h2>Talk to our team.</h2><p>Have a question that isn’t covered here? Our contact details will be added soon.</p><div className="help-contact-email">Email <strong>Add support email</strong></div><div className="help-contact-email">Phone <strong>Add phone number</strong></div></div>
          <div className="help-business-address"><span className="help-eyebrow">BUSINESS DETAILS</span><address><strong>Address</strong><br/>Add business address<br/><strong>Support hours</strong><br/>Add support hours</address><Link to="/">Back to shopping <span aria-hidden="true">→</span></Link></div>
        </aside>
      </div>
    </Container>
  </main>;
}
