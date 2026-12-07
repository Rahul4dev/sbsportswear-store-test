import { useEffect, useState } from "react";
import { Container } from "react-bootstrap";
import { Link, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import "./navbar.css";
import { useAuth } from "../../app/AuthContext";

const menuItems = [
  { label: "Shop", eyebrow: "SHOP APPAREL", description: "Find everyday essentials and trusted styles for every project.", links: ["T-Shirts", "Fleece & Sweatshirts", "Polos", "Performance Wear", "Outerwear", "Headwear", "Bags & Accessories"] },
  { label: "Brands", eyebrow: "BRANDS WE TRUST", description: "Quality staples from names you know and love.", links: ["Bella + Canvas", "Gildan", "Comfort Colors", "Hanes", "Independent Trading Co.", "All Brands"] },
  { label: "Sale", eyebrow: "LIMITED TIME", description: "Save on dependable favorites while supplies last.", links: ["Clearance", "Closeout Deals", "Sale Best Sellers"] },
  { label: "Explore", eyebrow: "FIND YOUR NEXT FAVORITE", description: "Fresh picks, customer favorites, and thoughtful styles.", links: ["New Arrivals", "Best Sellers", "Seasonal Favorites", "Sustainable Styles"] },
  { label: "Resources", eyebrow: "HERE TO HELP", description: "Everything you need to choose and customize with confidence.", links: ["Catalogs", "Size Charts", "Artwork Guidelines", "Marketing Tools", "Help Center"] },
];

const NavBar = () => {
  const { cartList } = useSelector((state) => state.cart);
  const cartCount = cartList.reduce((total, item) => total + (Number(item.qty) || 1), 0);
  const { user, logout } = useAuth();
  const [isFixed, setIsFixed] = useState(false);
  const [activeMenu, setActiveMenu] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const scrollHandler = () => setIsFixed(window.scrollY >= 100);
    window.addEventListener("scroll", scrollHandler, { passive: true });
    scrollHandler();
    return () => window.removeEventListener("scroll", scrollHandler);
  }, []);

  const goToShop = () => {
    setActiveMenu(null);
    setMobileOpen(false);
    navigate("/shop?collection=all-products");
  };

  const openMenuPage = (link) => {
    setActiveMenu(null);
    setMobileOpen(false);
    if (link === "Help Center") { navigate("/help"); return; }
    const resourceSearch = { "Catalogs": "", "Size Charts": "size chart", "Artwork Guidelines": "artwork", "Marketing Tools": "marketing" }[link];
    if (resourceSearch !== undefined) { navigate(resourceSearch ? `/resources?search=${encodeURIComponent(resourceSearch)}` : "/resources"); return; }
    const categories = { "T-Shirts": "T-Shirts", "Fleece & Sweatshirts": "Fleece & Sweatshirts", "Polos": "Polos", "Performance Wear": "Polos", "Outerwear": "Jackets", "Headwear": "Headwear", "Bags & Accessories": "Bags & Accessories" };
    const brands = ["Bella + Canvas", "Gildan", "Comfort Colors", "Hanes", "Independent Trading Co."];
    if (categories[link]) navigate(`/shop?category=${encodeURIComponent(categories[link])}`);
    else if (brands.includes(link)) navigate(`/shop?brand=${encodeURIComponent(link)}`);
    else if (link === "New Arrivals") navigate("/shop?new=true");
    else navigate(`/shop?collection=${link.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`);
  };

  const submitSearch = (event) => {
    event.preventDefault();
    const term = new FormData(event.currentTarget).get("search").trim();
    navigate(term ? `/shop?search=${encodeURIComponent(term)}` : "/shop");
  };

  return (
    <header className={`site-header${isFixed ? " is-fixed" : ""}`}>
      <div className="navbar-top">
        <Container className="navbar-top-inner">
          <Link to="/" className="brand-mark" aria-label="S.B. Sportswear Inc. home">
            <span className="brand-icon" aria-hidden="true">S.B.</span>
            <span className="brand-name">SPORTSWEAR INC.</span>
          </Link>
          <form className="navbar-search" role="search" onSubmit={submitSearch}>
            <input name="search" aria-label="Search products" placeholder="Style # or Keyword" />
            <button type="submit" aria-label="Search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></svg></button>
          </form>
          <div className="navbar-actions">
            <div className="account-menu">
              {user ? <Link to={user.role === "admin" ? "/admin" : "/account"} className="account-link">{user.role === "admin" ? "Admin" : user.firstName || "My account"}</Link> : <Link to="/login" className="account-link">Log in/Register</Link>}
              <div className="account-dropdown">{user ? <><Link to={user.role === "admin" ? "/admin" : "/account"}>{user.role === "admin" ? "Dashboard" : "My account"}</Link>{user.role === "admin" && <Link to="/admin">Manage store</Link>}<button type="button" onClick={() => { logout(); navigate("/"); }}>Sign out</button></> : <><Link to="/login">Sign in</Link><Link to="/register">Create an account</Link></>}</div>
            </div>
            <Link to="/shop" className="utility-button" aria-label="Track your order"><svg viewBox="0 0 28 24" aria-hidden="true"><path d="M1.5 3.5h15v14h-15zM16.5 8h5l5 5v4.5h-10z"/><circle cx="6" cy="19" r="2.5"/><circle cx="21.5" cy="19" r="2.5"/></svg></Link>
            <Link to="/help" className="utility-button help-button" aria-label="Help center">?</Link>
            <Link to="/cart" className="utility-button cart-button" aria-label={`Cart, ${cartCount} items`} data-num={cartCount}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 3h2l2.5 12.5h12L21 7H5"/><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/></svg></Link>
            <button type="button" className={`mobile-menu-toggle${mobileOpen ? " is-open" : ""}`} aria-label={mobileOpen ? "Close menu" : "Open menu"} aria-expanded={mobileOpen} aria-controls="main-menu" onClick={() => { setMobileOpen((open) => !open); setActiveMenu(null); }}><span/><span/><span/></button>
          </div>
        </Container>
      </div>
      <nav id="main-menu" className={`category-navbar${mobileOpen ? " mobile-open" : ""}`} aria-label="Main navigation">
        <Container className="category-inner">
          <div className="category-links">
            {menuItems.map((item) => (
              <div className={`category-item${activeMenu === item.label ? " active" : ""}`} key={item.label} onMouseEnter={() => setActiveMenu(item.label)} onMouseLeave={() => setActiveMenu(null)}>
                <button type="button" className="category-trigger" aria-expanded={activeMenu === item.label} onClick={() => setActiveMenu(activeMenu === item.label ? null : item.label)}>{item.label}</button>
                <div className="mega-menu" aria-hidden={activeMenu !== item.label}>
                  <div className="mega-intro"><span>{item.eyebrow}</span><h2>{item.label === "Shop" ? "Shop apparel" : item.label}</h2><p>{item.description}</p><button type="button" onClick={goToShop}>Explore all {item.label.toLowerCase()} <span aria-hidden="true">→</span></button></div>
                  <div className="mega-content"><div className="mega-links">{item.links.map((link) => <button type="button" key={link} onClick={() => openMenuPage(link)}>{link}<span aria-hidden="true">↗</span></button>)}</div></div>
                </div>
              </div>
            ))}
          </div>
        </Container>
      </nav>
    </header>
  );
};

export default NavBar;
