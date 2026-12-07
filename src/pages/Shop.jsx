import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import ShopList from "../components/ShopList";
import Banner from "../components/Banner/Banner";
import useWindowScrollToTop from "../hooks/useWindowScrollToTop";
import { apiRequest } from "../utils/api";
import "./shop.css";

const initialFilters = { categories: [], subcategories: [], brands: [], sizes: [], colors: [], stock: [], newOnly: false, style: "", minPrice: "", maxPrice: "" };
const unique = (values) => [...new Set(values)];
const menuCollectionTitles = { "all-products": "All Products", "all-brands": "All Brands", clearance: "Clearance", "closeout-deals": "Closeout Deals", "sale-best-sellers": "Sale Best Sellers", "best-sellers": "Best Sellers", "seasonal-favorites": "Seasonal Favorites", "sustainable-styles": "Sustainable Styles" };
const filtersFromSearch = (search) => {
  const params = new URLSearchParams(search);
  return {
    ...initialFilters,
    query: params.get("search") || "",
    categories: params.getAll("category"),
    brands: params.getAll("brand"),
    newOnly: params.get("new") === "true",
  };
};
const colorNames = { "#f4f0e8": "Natural", "#101010": "Black", "#b8c2d0": "Blue Gray", "#b52332": "Red", "#1d3151": "Navy", "#dbe9f5": "Light Blue", "#ded8d0": "Stone", "#171717": "Black", "#a82632": "Red", "#e7e2d6": "Natural", "#d8e0e8": "Light Blue", "#243b51": "Navy", "#152c41": "Navy", "#55514b": "Charcoal", "#d0c7b9": "Oatmeal", "#16191c": "Black", "#31465a": "Blue", "#6b6d64": "Olive", "#151515": "Black", "#a92731": "Red", "#334a40": "Forest", "#c4b9a9": "Taupe", "#202b38": "Navy", "#9f2433": "Burgundy", "#4d3d2e": "Brown", "#1d252d": "Charcoal", "#9db4c6": "Light Blue", "#344d68": "Denim", "#bd1524": "Red", "#f0f0ec": "White", "#1a3551": "Navy", "#70543c": "Brown", "#353b35": "Olive", "#233c59": "Navy", "#315a4b": "Forest", "#a42532": "Burgundy", "#c52835": "Red", "#90969a": "Gray" };
const createFilterGroups = (catalog) => [
  { key: "stock", title: "In Stock", options: [{ value: "high", label: "High Inventory" }, { value: "available", label: "Available inventory" }] },
  { key: "new", title: "New & Limited", options: [{ value: "new", label: "New arrivals" }] },
  { key: "categories", title: "Category", options: unique(catalog.map((item) => item.category)).map((value) => ({ value, label: value })) },
  { key: "subcategories", title: "Subcategory", options: unique(catalog.map((item) => item.subcategory).filter(Boolean)).map((value) => ({ value, label: value })) },
  { key: "brands", title: "Brand", options: unique(catalog.map((item) => item.brand).filter(Boolean)).map((value) => ({ value, label: value })) },
  { key: "sizes", title: "Size", options: unique(catalog.flatMap((item) => item.sizes || [])).map((value) => ({ value, label: value })) },
  { key: "colors", title: "Color", options: unique(catalog.flatMap((item) => item.colors || [])).map((value) => ({ value, label: colorNames[value] || value })) },
];

function FilterGroup({ group, filters, toggle, expanded, onToggle }) {
  const values = group.key === "new" ? (filters.newOnly ? ["new"] : []) : filters[group.key];
  return <section className="catalog-filter-group">
    <button className="catalog-filter-heading" type="button" aria-expanded={expanded} onClick={onToggle}>{group.title}<span>{expanded ? "−" : "+"}</span></button>
    {expanded && <div className="catalog-filter-options">{group.options.map((option) => <label key={option.value}>
      <input type="checkbox" checked={values.includes(option.value)} onChange={() => toggle(group.key, option.value)} />
      {group.key === "colors" && <i className="filter-color-swatch" style={{ "--swatch": option.value }} />}
      <span>{option.label}</span>
    </label>)}</div>}
  </section>;
}

const Shop = () => {
  const location = useLocation();
  const [catalog, setCatalog] = useState([]);
  const [catalogStatus, setCatalogStatus] = useState("loading");
  const [catalogError, setCatalogError] = useState("");
  const [filters, setFilters] = useState(() => filtersFromSearch(location.search));
  const [sort, setSort] = useState("featured");
  const [expanded, setExpanded] = useState({ stock: true, new: false, categories: false, subcategories: false, brands: false, sizes: false, colors: false, style: false, price: false });
  const navigate = useNavigate();
  useWindowScrollToTop();
  useEffect(() => { let active = true; apiRequest("/api/products").then((result) => { if (active) { setCatalog(result.products || []); setCatalogStatus("ready"); } }).catch((e) => { if (active) { setCatalogError(e.message); setCatalogStatus("error"); } }); return () => { active = false; }; }, []);
  useEffect(() => {
    setFilters(filtersFromSearch(location.search));
  }, [location.search]);

  const filteredProducts = useMemo(() => {
    const query = (filters.query || "").trim().toLowerCase();
    const result = catalog.filter((item) => {
      if (query && !`${item.productName} ${item.styleNumber} ${item.category}`.toLowerCase().includes(query)) return false;
      if (filters.categories.length && !filters.categories.includes(item.category)) return false;
      if (filters.subcategories.length && !filters.subcategories.includes(item.subcategory)) return false;
      if (filters.brands.length && !filters.brands.includes(item.brand)) return false;
      if (filters.sizes.length && !filters.sizes.some((size) => item.sizes?.includes(size))) return false;
      if (filters.colors.length && !filters.colors.some((color) => item.colors?.includes(color))) return false;
      if (filters.stock.includes("available") && !item.inStock) return false;
      if (filters.stock.includes("high") && !item.highInventory) return false;
      if (filters.newOnly && !item.isNew) return false;
      if (filters.style && !item.styleNumber.toLowerCase().includes(filters.style.trim().toLowerCase())) return false;
      if (filters.minPrice !== "" && item.price < Number(filters.minPrice)) return false;
      if (filters.maxPrice !== "" && item.price > Number(filters.maxPrice)) return false;
      return true;
    });
    if (sort === "price-low") result.sort((a, b) => a.price - b.price);
    if (sort === "price-high") result.sort((a, b) => b.price - a.price);
    if (sort === "name") result.sort((a, b) => a.productName.localeCompare(b.productName));
    return result;
  }, [catalog, filters, sort]);

  const toggleFilter = (key, value) => setFilters((current) => {
    if (key === "new") return { ...current, newOnly: !current.newOnly };
    const values = current[key];
    return { ...current, [key]: values.includes(value) ? values.filter((item) => item !== value) : [...values, value] };
  });
  const clearFilters = () => { setFilters({ ...initialFilters, query: "" }); if (location.search) navigate("/shop", { replace: true }); };
  const activeCount = filters.categories.length + filters.subcategories.length + filters.brands.length + filters.sizes.length + filters.colors.length + filters.stock.length + Number(filters.newOnly) + Number(Boolean(filters.style)) + Number(filters.minPrice !== "" || filters.maxPrice !== "") + Number(Boolean(filters.query));
  const activeChips = [
    ...filters.categories.map((value) => ["categories", value, value]),
    ...filters.subcategories.map((value) => ["subcategories", value, value]),
    ...filters.brands.map((value) => ["brands", value, value]),
    ...filters.sizes.map((value) => ["sizes", value, `Size ${value}`]),
    ...filters.colors.map((value) => ["colors", value, colorNames[value] || "Color"]),
    ...filters.stock.map((value) => ["stock", value, value === "high" ? "High Inventory" : "Available inventory"]),
    ...(filters.newOnly ? [["new", "new", "New arrivals"]] : []),
    ...(filters.style ? [["style", filters.style, `Style: ${filters.style}`]] : []),
    ...(filters.query ? [["query", filters.query, `Search: ${filters.query}`]] : []),
    ...((filters.minPrice || filters.maxPrice) ? [["price", "price", `Price: ${filters.minPrice || "0"}–${filters.maxPrice || "∞"}`]] : []),
  ];
  const filterGroups = createFilterGroups(catalog);
  const menuCollection = menuCollectionTitles[new URLSearchParams(location.search).get("collection")];
  const selectedCategory = filters.categories[0];
  const catalogHeading = selectedCategory === "Jackets" ? "Outerwear" : selectedCategory || (filters.brands[0] ? filters.brands[0] : filters.newOnly ? "New arrivals" : menuCollection || "Find your fit.");
  const catalogDescription = selectedCategory ? `Browse ${selectedCategory === "Jackets" ? "outerwear" : selectedCategory} in the current catalog. Use the filters to narrow by brand, size, color, and availability.` : filters.brands[0] ? `Browse ${filters.brands[0]} products in the catalog. Use the filters to refine your results.` : filters.newOnly ? "Explore products recently added to the store catalog." : menuCollection && !["All Brands", "All Products"].includes(menuCollection) ? `Browse the full product catalog and use the filters to narrow your results. Products for ${menuCollection} will be highlighted when that collection data is available.` : menuCollection === "All Brands" ? "Explore every brand currently represented in the product catalog." : menuCollection === "All Products" ? "Browse every product in the catalog. Use the filters to narrow by category, brand, size, color, and availability." : "Explore everyday essentials, trusted styles, and the right sizes for your next project.";

  return <>
    <Banner title="Shop Apparel" />
    <main className="catalog-page">
      <div className="catalog-breadcrumb"><Link to="/">Home</Link><span>/</span><strong>Apparel</strong></div>
      <header className="catalog-title-row"><div><span className="catalog-eyebrow">THE APPAREL COLLECTION</span><h1>{catalogHeading}</h1><p>{catalogDescription}</p></div></header>
      <div className="catalog-search-row"><label className="catalog-search"><span aria-hidden="true">⌕</span><input value={filters.query} onChange={(event) => setFilters((current) => ({ ...current, query: event.target.value }))} placeholder="Search style number or keyword" aria-label="Search style number or keyword" />{filters.query && <button type="button" onClick={() => setFilters((current) => ({ ...current, query: "" }))} aria-label="Clear search">×</button>}</label></div>
      <div className="catalog-layout">
        <aside className="catalog-sidebar" aria-label="Product filters">
          <div className="catalog-sidebar-top"><h2>Filters</h2><button type="button" onClick={clearFilters}>Clear all</button></div>
          {filterGroups.map((group) => <FilterGroup key={group.key} group={group} filters={filters} toggle={toggleFilter} expanded={expanded[group.key]} onToggle={() => setExpanded((value) => ({ ...value, [group.key]: !value[group.key] }))} />)}
          <section className="catalog-filter-group"><button className="catalog-filter-heading" type="button" aria-expanded={expanded.style} onClick={() => setExpanded((value) => ({ ...value, style: !value.style }))}>Style <span>{expanded.style ? "−" : "+"}</span></button>{expanded.style && <input className="catalog-style-input" value={filters.style} onChange={(event) => setFilters((current) => ({ ...current, style: event.target.value }))} placeholder="Enter style number" aria-label="Filter by style number" />}</section>
          <section className="catalog-filter-group"><button className="catalog-filter-heading" type="button" aria-expanded={expanded.price} onClick={() => setExpanded((value) => ({ ...value, price: !value.price }))}>Price <span>{expanded.price ? "−" : "+"}</span></button>{expanded.price && <div className="catalog-price-inputs"><label>Min<input type="number" min="0" value={filters.minPrice} onChange={(event) => setFilters((current) => ({ ...current, minPrice: event.target.value }))} /></label><label>Max<input type="number" min="0" value={filters.maxPrice} onChange={(event) => setFilters((current) => ({ ...current, maxPrice: event.target.value }))} /></label></div>}</section>
        </aside>
        <section className="catalog-results" aria-label="Products">
          <div className="catalog-toolbar"><div><strong>{filteredProducts.length}</strong> products <span className="catalog-filter-count">{activeCount ? `· ${activeCount} filter${activeCount === 1 ? "" : "s"} applied` : ""}</span></div><label>Sort by <select value={sort} onChange={(event) => setSort(event.target.value)}><option value="featured">Featured</option><option value="price-low">Price: Low to High</option><option value="price-high">Price: High to Low</option><option value="name">Name: A to Z</option></select></label></div>
          <div className="catalog-your-filters"><div><strong>Your filters</strong>{activeChips.length > 0 && <button type="button" onClick={clearFilters}>Clear all</button>}</div>{activeChips.length > 0 ? <div className="catalog-chips">{activeChips.map(([key, value, label], index) => <button type="button" key={`${key}-${value}-${index}`} onClick={() => key === "query" ? setFilters((current) => ({ ...current, query: "" })) : key === "style" ? setFilters((current) => ({ ...current, style: "" })) : key === "price" ? setFilters((current) => ({ ...current, minPrice: "", maxPrice: "" })) : toggleFilter(key, value)}>{label}<span>×</span></button>)}</div> : <p>Choose filters to narrow your results.</p>}</div>
          {catalogStatus === "loading" ? <p className="management-help">Loading products...</p> : catalogStatus === "error" ? <p className="management-error" role="alert">{catalogError}</p> : <ShopList productItems={filteredProducts} />}
        </section>
      </div>
    </main>
  </>;
};

export default Shop;
