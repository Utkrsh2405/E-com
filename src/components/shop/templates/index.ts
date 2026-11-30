import { createElement, type ComponentType, type ReactElement } from "react";
import {
  DefaultCollection,
  EditorialLookbookCollection,
  Grid4Collection,
  SidebarFilterCollection,
  type CollectionTemplateProps,
} from "./collection-templates";
import {
  DefaultProduct,
  FullBleedHeroProduct,
  SplitScreenProduct,
  StickyGalleryProduct,
  type ProductTemplateProps,
} from "./product-templates";

export const productTemplates: Record<string, ComponentType<ProductTemplateProps>> = {
  default: DefaultProduct,
  "sticky-gallery": StickyGalleryProduct,
  "full-bleed-hero": FullBleedHeroProduct,
  "split-screen": SplitScreenProduct,
};

export const collectionTemplates: Record<string, ComponentType<CollectionTemplateProps>> = {
  default: DefaultCollection,
  "grid-4": Grid4Collection,
  "editorial-lookbook": EditorialLookbookCollection,
  "sidebar-filter": SidebarFilterCollection,
};

const pick = <T>(reg: Record<string, T>, id: string | null | undefined): T =>
  id && Object.hasOwn(reg, id) ? reg[id] : reg.default;

/** Renders the product template chosen by entity.templateId (falls back to default). */
export const renderProductTemplate = (id: string | null | undefined, props: ProductTemplateProps): ReactElement =>
  createElement(pick(productTemplates, id), props);

export const renderCollectionTemplate = (
  id: string | null | undefined,
  props: CollectionTemplateProps,
): ReactElement => createElement(pick(collectionTemplates, id), props);
