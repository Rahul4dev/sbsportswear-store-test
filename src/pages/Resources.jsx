import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { apiRequest } from "../utils/api";
import "./management.css";

export default function Resources() {
  const [resources, setResources] = useState([]);
  const [error, setError] = useState("");
  const location = useLocation();
  const search = new URLSearchParams(location.search).get("search") || "";

  useEffect(() => {
    apiRequest("/api/resources").then((result) => setResources(result.resources || [])).catch((e) => setError(e.message));
  }, []);

  const visibleResources = useMemo(() => {
    const term = search.toLowerCase();
    return term ? resources.filter((resource) => `${resource.title} ${resource.description} ${resource.kind}`.toLowerCase().includes(term)) : resources;
  }, [resources, search]);

  return <main className="account-page">
    <span className="management-kicker">PRODUCT GUIDES & DOCUMENTS</span>
    <h1>{search ? `${search.replace(/\b\w/g, (char) => char.toUpperCase())} resources` : "Catalog and resources"}</h1>
    <p className="management-help">Browse downloadable catalogs, product documents, and image resources.</p>
    {search && <p className="management-help">Showing resources that match “{search}”. <Link to="/resources">View all resources</Link></p>}
    {error && <p className="management-error">{error}</p>}
    <div className="resource-grid">{visibleResources.map((resource) => <article className="management-card resource-card" key={resource.id}><span className="resource-type">{resource.kind}</span><h2>{resource.title}</h2><p>{resource.description}</p><a className="management-primary" href={resource.fileUrl} download={resource.fileName}>Download resource</a></article>)}</div>
    {!visibleResources.length && !error && <p className="management-empty">{search ? `No resources match “${search}” yet.` : "Resources will appear here when published."}</p>}
  </main>;
}
