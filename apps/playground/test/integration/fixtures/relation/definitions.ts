import {
  definePolicies,
  defineResource,
  type CurrentUser,
  type DashildMetadata,
  type FieldMetadata,
  type ModelMetadata,
  type RelationEditorDefinition,
  type ResourceDefinition,
} from "@dashild/core";

const field = (overrides: Partial<FieldMetadata>): FieldMetadata => ({
  name: "sample",
  type: "String",
  kind: "scalar",
  isRequired: true,
  isList: false,
  isId: false,
  isUnique: false,
  isReadOnly: false,
  hasDefaultValue: false,
  ...overrides,
});

const staffModel: ModelMetadata = {
  name: "Staff",
  fields: [
    field({ name: "id", isId: true, isReadOnly: true }),
    field({ name: "name" }),
    field({ name: "organizationId", isReadOnly: true }),
    field({
      name: "services",
      type: "StaffService",
      kind: "object",
      isList: true,
      isRequired: false,
      relationName: "StaffServices",
    }),
  ],
};

const staffServiceModel: ModelMetadata = {
  name: "StaffService",
  fields: [
    field({ name: "id", isId: true, isReadOnly: true, hasDefaultValue: true }),
    field({ name: "staffId" }),
    field({ name: "serviceId" }),
    field({ name: "price", type: "Int" }),
    field({ name: "order", type: "Int" }),
    field({ name: "active", type: "Boolean", isRequired: false }),
    field({ name: "note", isRequired: false }),
    field({
      name: "staff",
      type: "Staff",
      kind: "object",
      relationName: "StaffServices",
      relationFromFields: ["staffId"],
    }),
    field({
      name: "service",
      type: "Service",
      kind: "object",
      relationName: "ServiceStaff",
      relationFromFields: ["serviceId"],
    }),
  ],
};

const serviceModel: ModelMetadata = {
  name: "Service",
  fields: [
    field({ name: "id", isId: true, isReadOnly: true }),
    field({ name: "name" }),
    field({ name: "organizationId", isReadOnly: true }),
    field({
      name: "staff",
      type: "StaffService",
      kind: "object",
      isList: true,
      isRequired: false,
      relationName: "ServiceStaff",
    }),
  ],
};

export const relationMetadata: DashildMetadata = {
  formatVersion: 1,
  schemaPath: "test/integration/fixtures/relation/schema.prisma",
  models: [staffModel, staffServiceModel, serviceModel],
  enums: [],
};

export const relationEditorDefinition: RelationEditorDefinition = {
  relation: "services",
  pivotModel: "StaffService",
  childRelation: "service",
  label: { en: "Services", es: "Servicios" },
  fields: [
    { field: "price", type: "number", rules: { required: true } },
    { field: "order", type: "number", rules: { required: true } },
    { field: "active", type: "boolean", tristate: true },
    { field: "note", type: "text" },
  ],
  orderBy: "order",
  searchable: ["note"],
  pageSize: 2,
};

export const staffResource: ResourceDefinition = defineResource({
  model: "Staff",
  navigation: { label: "Staff", slug: "staff" },
  table: { columns: [{ field: "name" }] },
  form: { fields: [] },
  relations: [relationEditorDefinition],
  policy: { scope: "organization" },
});

export const staffServiceResource: ResourceDefinition = defineResource({
  model: "StaffService",
  navigation: { label: "Staff services", slug: "staff-services" },
  table: { columns: [] },
  form: { fields: [] },
  policy: { scope: "organization" },
});

export const serviceResource: ResourceDefinition = defineResource({
  model: "Service",
  navigation: { label: "Services", slug: "services" },
  table: { columns: [{ field: "name" }] },
  form: { fields: [] },
  policy: { scope: "organization" },
});

export const relationResources = [
  staffResource,
  staffServiceResource,
  serviceResource,
];

export interface RelationPolicyOptions {
  pivotCanUpdate?: (
    ctx: unknown,
    values?: Record<string, unknown>,
  ) => boolean | Promise<boolean>;
  manageServices?: boolean;
  /**
   * Con `false`, el scope del pivote queda vacío y la pertenencia se comprueba
   * solo con `canRecord`. Por defecto el scope es real
   * (`{ staff: { organizationId } }`).
   */
  pivotScoped?: boolean;
  pivotStaffByOrg?: Record<string, string>;
}

const staffByOrganization: Record<string, string> = {
  "org-a": "staff-a",
  "org-b": "staff-b",
};

export function createRelationPolicies(options: RelationPolicyOptions = {}) {
  const pivotStaff = options.pivotStaffByOrg ?? staffByOrganization;
  return definePolicies<CurrentUser>({
    resources: {
      Staff: {
        scope: (ctx) =>
          ctx.organizationId
            ? { organizationId: ctx.organizationId }
            : null,
        can: {
          update: () => true,
          manageServices: () => options.manageServices ?? true,
        },
      },
      StaffService: {
        // Aislamiento real por la organización del padre vía relación.
        scope: (ctx) =>
          ctx.organizationId
            ? options.pivotScoped === false
              ? {}
              : { staff: { organizationId: ctx.organizationId } }
            : null,
        can: {
          create: () => true,
          update: options.pivotCanUpdate ?? (() => true),
          delete: () => true,
        },
        canRecord: {
          update: (ctx, record) =>
            pivotStaff[ctx.organizationId ?? ""] === record.staffId,
          delete: (ctx, record) =>
            pivotStaff[ctx.organizationId ?? ""] === record.staffId,
        },
      },
      Service: {
        scope: (ctx) =>
          ctx.organizationId
            ? { organizationId: ctx.organizationId }
            : null,
        can: {
          update: () => true,
          list: () => true,
        },
      },
    },
  });
}
