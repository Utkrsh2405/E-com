"use client";

import { memo } from "react";
import { CollectionField, NumberField, RangeField, SelectField, SwitchField, TextField } from "./BasicFields";
import { ColorField, LinkField } from "./ColorLinkFields";
import { ImageField, ImageListField } from "./ImageFields";
import { FocalPointField } from "./FocalPointField";
import { AspectChipsField, IconPickerField, VideoField, isAspectSpec } from "./SpecialFields";
import { ItemsField } from "./ItemsField";
import { MarkdownField } from "./MarkdownField";
import type { FieldProps } from "./env";

/** Dispatches a FieldSpec to its renderer. Memoised: only re-renders when its own value changes. */
export const FieldRenderer = memo(function FieldRenderer(props: FieldProps) {
  switch (props.spec.kind) {
    case "text":
      return props.spec.name === "src" && /video/i.test(props.spec.label) ? <VideoField {...props} /> : <TextField {...props} />;
    case "textarea":
    case "url":
      return <TextField {...props} />;
    case "focalPoint":
      return <FocalPointField {...props} />;
    case "markdown":
      return <MarkdownField {...props} />;
    case "number":
      return <NumberField {...props} />;
    case "range":
      return <RangeField {...props} />;
    case "boolean":
      return <SwitchField {...props} />;
    case "select":
      if (isAspectSpec(props.spec.options)) return <AspectChipsField {...props} />;
      if (props.spec.name === "icon" && props.spec.options?.includes("")) return <IconPickerField {...props} />;
      return <SelectField {...props} />;
    case "color":
      return <ColorField {...props} />;
    case "image":
      return <ImageField {...props} />;
    case "imageList":
      return <ImageListField {...props} />;
    case "link":
      return <LinkField {...props} />;
    case "collection":
      return <CollectionField {...props} />;
    case "items":
    case "list":
      return <ItemsField {...props} />;
    default:
      return null;
  }
});
