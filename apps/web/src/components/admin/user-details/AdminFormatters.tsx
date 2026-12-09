'use client';

import React from 'react';
import { Button } from '@/components/ui/Button';

export function formatAdminDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatAdminDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} ${d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit'
  })}`;
}

export function formatAdminCurrency(paise?: number | null): string {
  if (paise === null || paise === undefined) return '—';
  return `₹${(paise / 100).toLocaleString('en-IN')}`;
}

export function AdminPaginationBar({
  page,
  totalPages,
  total,
  label = 'records',
  loading,
  onPageChange
}: {
  page: number;
  totalPages: number;
  total: number;
  label?: string;
  loading?: boolean;
  onPageChange: (nextPage: number) => void;
}) {
  return (
    <div className="py-3 px-5 border-t border-charcoal-800 bg-charcoal-900/80 flex items-center justify-between text-xs text-charcoal-400">
      <span>
        Page {page} of {totalPages} ({total} {label})
      </span>
      <div className="space-x-2">
        <Button
          size="sm"
          variant="outline"
          disabled={page <= 1 || loading}
          onClick={() => onPageChange(page - 1)}
          className="border-charcoal-800 text-charcoal-200 text-xs px-2.5 py-1 h-auto"
        >
          Previous
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={page >= totalPages || loading}
          onClick={() => onPageChange(page + 1)}
          className="border-charcoal-800 text-charcoal-200 text-xs px-2.5 py-1 h-auto"
        >
          Next
        </Button>
      </div>
    </div>
  );
}
