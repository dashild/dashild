import { z } from "zod";

import {
  isCommonFieldType,
  isSpecialFieldType,
  normalizeCommonField,
  normalizeSpecialField,
  translate,
  type CommonFieldType,
  type FieldDefinition,
  type Locale,
  type ResourceDefinition,
  type SpecialFieldType,
} from "@dashild/core";

import { toMinorUnits, unitScale } from "../units.js";

const MESSAGES = {
  en: {
    number: "Invalid number.",
    email: "Invalid email.",
    json: "Invalid JSON.",
    min: (count: number) => `At least ${count} characters.`,
    max: (count: number) => `At most ${count} characters.`,
    minNumber: (value: number) => `Must be at least ${value}.`,
    maxNumber: (value: number) => `Must be at most ${value}.`,
    pattern: "Invalid format.",
    required: "This field is required.",
  },
  es: {
    number: "Número no válido.",
    email: "Email no válido.",
    json: "JSON no válido.",
    min: (count: number) => `Mínimo ${count} caracteres.`,
    max: (count: number) => `Máximo ${count} caracteres.`,
    minNumber: (value: number) => `Mínimo ${value}.`,
    maxNumber: (value: number) => `Máximo ${value}.`,
    pattern: "Formato no válido.",
    required: "Este campo es obligatorio.",
  },
} as const;

/**
 * Esquema de cliente.
 *
 * Solo valida mientras el usuario escribe; la autoridad es el servidor, que
 * importa los metadatos y las mismas reglas. Aquí no hay nada que el cliente
 * pueda “saltarse” para escribir datos inválidos.
 */
export function buildFormSchema(
  resource: ResourceDefinition,
  locale: Locale = "en",
): z.ZodObject<Record<string, z.ZodTypeAny>> {
  return buildFieldsSchema(resource.form.fields, locale);
}

/** Validates a standalone list of fields (custom page/action forms). */
export function buildFieldsSchema(
  fields: FieldDefinition[],
  locale: Locale = "en",
): z.ZodObject<Record<string, z.ZodTypeAny>> {
  const shape: Record<string, z.ZodTypeAny> = {};

  for (const field of fields) {
    shape[field.field] = buildFieldSchema(field, locale);
  }

  return z.object(shape);
}

function buildFieldSchema(
  field: FieldDefinition,
  locale: Locale,
): z.ZodTypeAny {
  const messages = locale === "es" ? MESSAGES.es : MESSAGES.en;
  let schema: z.ZodTypeAny;

  if (isCommonFieldType(field.type) || isSpecialFieldType(field.type)) {
    const fieldType = field.type;
    const required = field.rules?.required ?? field.required;
    return z.any().optional().transform((value, ctx) => {
      const blank =
        value === undefined ||
        value === null ||
        (typeof value === "string" && value.trim() === "");
      if (blank) {
        if (required) {
          ctx.addIssue({
            code: "custom",
            message: translate(locale, "validation.required"),
          });
          return z.NEVER;
        }
        return "";
      }
      const result = isCommonFieldType(fieldType)
        ? normalizeCommonField(
            fieldType as CommonFieldType,
            value,
            field,
            locale,
          )
        : normalizeSpecialField(
            fieldType as SpecialFieldType,
            value,
            field,
            locale,
          );
      if (!result.ok) {
        ctx.addIssue({
          code: "custom",
          message: result.message ?? translate(locale, "validation.common"),
        });
        return z.NEVER;
      }
      return result.value ?? "";
    });
  }

  switch (field.type) {
    case "number":
      schema = z.union([
        z
          .string()
          .refine(
            (value) => value.trim() === "" || Number.isFinite(Number(value)),
            messages.number,
          ),
        z.number().refine(Number.isFinite, messages.number),
      ]);
      break;
    case "boolean":
      schema = z.boolean();
      break;
    case "email":
      schema = z.string().email(messages.email);
      break;
    case "relation":
      schema = field.multiple ? z.array(z.string()) : z.string();
      break;
    case "bytes":
      schema = z.string();
      break;
    case "json":
      schema = z.string().refine((value) => {
        if (value.trim() === "") return true;
        try {
          JSON.parse(value);
          return true;
        } catch {
          return false;
        }
      }, messages.json);
      break;
    default:
      schema = z.string();
  }

  if (field.type === "number") {
    const isBlank = (value: unknown) =>
      typeof value === "string" ? value.trim() === "" : value == null;
    if (field.rules?.min !== undefined) {
      schema = schema.refine(
        (value) => isBlank(value) || Number(value) >= field.rules!.min!,
        messages.minNumber(field.rules.min),
      );
    }
    if (field.rules?.max !== undefined) {
      schema = schema.refine(
        (value) => isBlank(value) || Number(value) <= field.rules!.max!,
        messages.maxNumber(field.rules.max),
      );
    }
    const isRequired = field.rules?.required ?? field.required;
    if (isRequired) {
      const requiredSchema = schema.refine(
        (value) => !isBlank(value),
        messages.required,
      );
      const scale = unitScale(field);
      return scale > 0
        ? requiredSchema.transform((value) => toMinorUnits(value, scale))
        : requiredSchema;
    }
    const optional = schema.optional();
    const scale = unitScale(field);
    return scale > 0
      ? optional.transform((value) =>
          value === undefined || value === null
            ? value
            : toMinorUnits(value, scale),
        )
      : optional;
  }

  if (field.rules?.min !== undefined || field.rules?.max !== undefined) {
    if (schema instanceof z.ZodString) {
      let stringSchema = schema;
      if (field.rules.min !== undefined) {
        stringSchema = stringSchema.min(
          field.rules.min,
          messages.min(field.rules.min),
        );
      }
      if (field.rules.max !== undefined) {
        stringSchema = stringSchema.max(
          field.rules.max,
          messages.max(field.rules.max),
        );
      }
      schema = stringSchema;
    }
  }

  if (field.rules?.pattern && schema instanceof z.ZodString) {
    schema = schema.regex(new RegExp(field.rules.pattern), messages.pattern);
  }

  if (field.rules?.required ?? field.required) {
    if (schema instanceof z.ZodString) {
      return schema.min(1, messages.required);
    }
    return schema;
  }

  return z.preprocess(
    (value) => (value === "" ? null : value),
    schema.nullish(),
  );
}
