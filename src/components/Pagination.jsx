import { useEffect } from "react";
import "./pagination.css";

export default function Pagination({ currentPage, totalItems, pageSize = 10, onPageChange, label = "items" }) {
  const totalPages = Math.ceil(totalItems / pageSize);

  useEffect(() => {
    if (totalPages > 0 && currentPage > totalPages) onPageChange(totalPages);
    else if (totalPages === 0 && currentPage !== 1) onPageChange(1);
  }, [currentPage, totalPages, onPageChange]);

  if (totalPages <= 1) return null;

  const firstItem = (currentPage - 1) * pageSize + 1;
  const lastItem = Math.min(currentPage * pageSize, totalItems);
  const pages = Array.from({ length: totalPages }, (_, index) => index + 1);

  return (
    <nav className="pagination-control" aria-label={`${label} pages`}>
      <span className="pagination-count">Showing {firstItem}–{lastItem} of {totalItems} {label}</span>
      <div className="pagination-buttons">
        <button type="button" onClick={() => onPageChange(currentPage - 1)} disabled={currentPage <= 1} aria-label="Previous page">Previous</button>
        {pages.map((page) => (
          <button key={page} type="button" className={page === currentPage ? "active" : ""} onClick={() => onPageChange(page)} aria-label={`Page ${page}`} aria-current={page === currentPage ? "page" : undefined}>{page}</button>
        ))}
        <button type="button" onClick={() => onPageChange(currentPage + 1)} disabled={currentPage >= totalPages} aria-label="Next page">Next</button>
      </div>
    </nav>
  );
}
