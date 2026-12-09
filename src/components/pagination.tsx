import { useId, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { NativeSelect, NativeSelectOption } from './ui/native-select';

export function usePagination<T>(records: readonly T[], resetKey = '', pageSize = 5) {
  const [selection, setSelection] = useState({ key: resetKey, page: 1 });
  const pageCount = Math.max(1, Math.ceil(records.length / pageSize));
  const page = selection.key === resetKey ? Math.min(selection.page, pageCount) : 1;
  if (selection.key !== resetKey || selection.page !== page) {
    setSelection({ key: resetKey, page });
  }
  const start = (page - 1) * pageSize;
  return {
    page, pageSize, total: records.length,
    items: records.slice(start, start + pageSize),
    setPage: (next: number) => setSelection({ key: resetKey, page: Math.max(1, Math.min(next, pageCount)) }),
  };
}

type PaginationProps = {
  page: number;
  pageSize: number;
  total: number;
  setPage: (page: number) => void;
  pageSizeControl?: { options: readonly number[]; onChange: (pageSize: number) => void };
  numbered?: boolean;
};

export function Pagination({ page, pageSize, total, setPage, pageSizeControl, numbered = false }: PaginationProps) {
  const pageSizeId = useId();
  if (!total) return null;
  const pageCount = Math.ceil(total / pageSize);
  const firstPageNumber = Math.max(1, Math.min(page - 2, pageCount - 4));
  const lastPageNumber = Math.min(pageCount, firstPageNumber + 4);
  return (
    <div className="list-pagination" role="group" aria-label="Pagination">
      <span aria-live="polite">{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}</span>
      {pageSizeControl && <div>
        <label htmlFor={pageSizeId}>Rows per page</label>
        <NativeSelect id={pageSizeId} className="h-8 py-1 text-xs" value={pageSize}
          onChange={event => pageSizeControl.onChange(Number(event.target.value))}>
          {pageSizeControl.options.map(option => <NativeSelectOption key={option} value={option}>{option}</NativeSelectOption>)}
        </NativeSelect>
      </div>}
      <div className={numbered ? 'max-w-full flex-wrap' : undefined}>
        <button type="button" disabled={page === 1} aria-label="Previous page" onClick={() => setPage(page - 1)}>
          <ChevronLeft size={15} />
        </button>
        {numbered ? <>
          {firstPageNumber > 1 && <span aria-hidden="true">…</span>}
          {Array.from({ length: lastPageNumber - firstPageNumber + 1 }, (_, index) => {
            const number = firstPageNumber + index;
            return <button key={number} type="button" aria-label={`Page ${number}`} aria-current={number === page ? 'page' : undefined}
              className={number === page ? '!border-brand !bg-brand !text-white' : undefined} onClick={() => setPage(number)}>{number}</button>;
          })}
          {lastPageNumber < pageCount && <span aria-hidden="true">…</span>}
        </> : <span>Page {page} of {pageCount}</span>}
        <button type="button" disabled={page === pageCount} aria-label="Next page" onClick={() => setPage(page + 1)}>
          <ChevronRight size={15} />
        </button>
      </div>
    </div>
  );
}
