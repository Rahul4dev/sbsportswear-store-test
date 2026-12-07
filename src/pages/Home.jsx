import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Container } from "react-bootstrap";
import useWindowScrollToTop from "../hooks/useWindowScrollToTop";
import { apiRequest } from "../utils/api";
import "./home.css";
import "./home-refresh.css";
import "./home-comparison.css";

const categories = [
  { title: "T-Shirts", detail: "Everyday tees, endless possibilities", className: "tees" },
  { title: "Fleece", detail: "Hoodies and crews for every season", className: "fleece" },
  { title: "Polos", detail: "A polished look, ready to make yours", className: "polos" },
  { title: "Headwear", detail: "Top off your next great idea", className: "headwear" },
];

const comparisonItems = [
  { alternative: "Hard to find your fit", alternativeDetail: "Too many styles can make choosing the right one difficult.", advantage: "Everyday styles in one place", advantageDetail: "Browse apparel for work, teams, and daily wear." },
  { alternative: "Colors are hard to compare", alternativeDetail: "Finding a shade that works for your project takes time.", advantage: "Colors for your project", advantageDetail: "Compare available colors on each product." },
  { alternative: "Sizing feels uncertain", alternativeDetail: "It helps to know what sizes a style comes in.", advantage: "Clear size options", advantageDetail: "Check the available sizes before you choose." },
  { alternative: "Product details are unclear", alternativeDetail: "Missing information makes it harder to shop confidently.", advantage: "Useful product details", advantageDetail: "Review each style's description, color, and size options." },
  { alternative: "Need a hand choosing?", alternativeDetail: "Finding the right apparel for a project can take some guidance.", advantage: "Get in touch with us", advantageDetail: "Contact S.B. Sportswear Inc. for help with your questions." },
];

const Home = () => {
  const [banner,setBanner]=useState(null);
  useEffect(()=>{apiRequest("/api/banners").then(({banners})=>{if(banners?.length)setBanner(banners[0]);}).catch(()=>{});},[]);
  useWindowScrollToTop();
  return (
    <main className="ss-home">
      <section className="ss-hero">
        <div className="ss-hero-image" role="img" aria-label={banner?.title||"A blank t-shirt ready for custom design"} style={banner?.imageUrl?{backgroundImage:`url("${banner.imageUrl}")`,backgroundSize:"cover"}:undefined} />
        <div className="ss-hero-shade" />
        <Container className="ss-hero-content">
          <span className="ss-eyebrow">THE BLANK CANVAS FOR WHAT'S NEXT</span>
          <h1>{banner?.title||<>Take your vision<br/><em>further.</em></>}</h1>
          <p>{banner?.subtitle||"Quality apparel, trusted styles, and the tools to bring your next big idea to life."}</p>
          <div className="ss-hero-actions">
            <Link className="ss-button ss-button-light" to={banner?.linkUrl||"/shop"}>Explore products <span className="cta-arrow" aria-hidden="true" /></Link>
            <Link className="ss-text-link" to="/register">Get started</Link>
          </div>
        </Container>
        <div className="ss-hero-index"><span>01</span><i /> MADE FOR YOUR NEXT BIG IDEA</div>
      </section>

      <section className="ss-category-section">
        <Container>
          <div className="ss-section-heading">
            <div><span className="ss-eyebrow">START WITH THE RIGHT BLANK</span><h2>Made for every kind of idea.</h2></div>
            <Link to="/shop" className="ss-inline-link">Shop all products <span className="link-arrow" aria-hidden="true" /></Link>
          </div>
          <div className="ss-category-grid">
            {categories.map((category, index) => (
              <Link to="/shop" className={`ss-category-card ${category.className}`} key={category.title}>
                <span className="ss-category-number">0{index + 1}</span>
                <span className="ss-category-copy"><strong>{category.title}</strong><small>{category.detail}</small></span>
                <span className="ss-category-arrow" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </Container>
      </section>

      <section className="ss-proof-strip" aria-label="S.B. Sportswear benefits">
        <Container className="ss-proof-container">
          <div className="ss-metrics-grid">
            <div><strong>Everyday</strong><span>apparel for work, teams, and daily wear.</span></div>
            <div><strong>Comfort</strong><span>easy-to-wear styles for everyday use.</span></div>
            <div><strong>Your style</strong><span>classic colors and versatile designs.</span></div>
            <div><strong>More sizes</strong><span>options to help everyone find a fit.</span></div>
            <div><strong>Easy to shop</strong><span>browse apparel by type, size, and color.</span></div>
            <div><strong>Here to help</strong><span>personal support when you need it.</span></div>
          </div>
          <div className="ss-get-started">
            <div><span className="ss-eyebrow">GET STARTED</span><p>Explore apparel, find your fit, and get help with your next order.</p></div>
            <div className="ss-get-started-actions"><Link to="/register" className="ss-register-button">Register Now</Link><Link to="/login" className="ss-login-button">Login</Link></div>
          </div>
        </Container>
      </section>

      <section className="ss-story-section">
        <Container className="ss-story-grid">
          <div className="ss-story-art"><div className="ss-art-circle"/><div className="ss-art-label">IDEAS<br/>IN MOTION</div><span className="ss-art-word">S.B.</span></div>
          <div className="ss-story-copy">
            <span className="ss-eyebrow">YOUR PARTNER IN THE PROCESS</span>
            <h2>Big ideas deserve a better starting point.</h2>
            <p>Explore apparel styles, colors, and sizes for work, teams, and everyday wear.</p>
            <Link to="/shop" className="ss-inline-link">Find your next favorite <span className="link-arrow" aria-hidden="true" /></Link>
            <div className="ss-story-stats">
              <div><strong>All the brands</strong><span>Trusted names for every budget.</span></div>
              <div><strong>Here when you need us</strong><span>Reliable service from people who know apparel.</span></div>
            </div>
          </div>
        </Container>
      </section>

      <section className="ss-difference-section">
        <Container>
          <div className="ss-difference-heading">
            <span className="ss-eyebrow">A BETTER WAY TO BUILD</span>
            <h2>What Sets S.B. Sportswear Apart</h2>
            <p>Browse apparel with clear product details, color choices, and size options.</p>
          </div>
          <div className="ss-comparison-labels" aria-hidden="true"><span>The alternative</span><span>With S.B. Sportswear</span></div>
          <div className="ss-comparison-list">
            {comparisonItems.map((item) => (
              <article className="ss-comparison-row" key={item.advantage}>
                <div className="ss-comparison-side ss-alternative"><span className="ss-comparison-tag">THE ALTERNATIVE</span><h3>{item.alternative}</h3><p>{item.alternativeDetail}</p></div>
                <div className="ss-comparison-side ss-advantage"><span className="ss-comparison-tag">THE S.B. SPORTSWEAR DIFFERENCE</span><h3>{item.advantage}</h3><p>{item.advantageDetail}</p></div>
              </article>
            ))}
          </div>
        </Container>
      </section>

      <section className="ss-cta-section">
        <Container className="ss-cta-inner">
          <div><span className="ss-eyebrow">LET'S GET TO WORK</span><h2>Your next great project starts here.</h2><p>Join makers, decorators, and businesses building something of their own.</p></div>
          <Link className="ss-button ss-button-dark" to="/register">Create your account <span className="cta-arrow" aria-hidden="true" /></Link>
        </Container>
      </section>
    </main>
  );
};

export default Home;
