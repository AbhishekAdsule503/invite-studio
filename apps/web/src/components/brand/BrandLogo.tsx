'use client';

import React from 'react';
import Image from 'next/image';
import { cn } from '@/lib/utils';

interface BrandLogoProps {
  className?: string;
  imageClassName?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  textClassName?: string;
  variant?: 'light' | 'dark';
}

export function BrandLogo({
  className,
  imageClassName,
  size = 'md',
  showText = false,
  textClassName,
  variant = 'dark',
}: BrandLogoProps) {
  // Dimensions for the 1.5 aspect ratio AST logo
  const sizeMap = {
    sm: { width: 36, height: 24, text: 'text-lg' },
    md: { width: 48, height: 32, text: 'text-xl' },
    lg: { width: 64, height: 43, text: 'text-2xl' },
    xl: { width: 88, height: 59, text: 'text-3xl' },
  };

  const { width, height, text } = sizeMap[size];

  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <div className="relative shrink-0 flex items-center justify-center">
        <Image
          src="/brand/logo.png"
          alt="A Social Toolkit Logo"
          width={width}
          height={height}
          className={cn('object-contain transition-transform duration-200', imageClassName)}
          priority
        />
      </div>
      {showText && (
        <span
          className={cn(
            'font-serif font-bold tracking-tight leading-tight',
            text,
            variant === 'light' ? 'text-white' : 'text-[#380C19]',
            textClassName
          )}
        >
          A Social Toolkit
        </span>
      )}
    </div>
  );
}
