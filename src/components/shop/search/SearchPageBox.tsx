"use client";

import { SearchBox } from "./SearchBox";

export function SearchPageBox() {
  return <SearchBox className="mb-4 max-w-xl [&_input]:h-11 [&_input]:text-base" placeholder="Search products, brands, collections" id="page-search" />;
}
