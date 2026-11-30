/**
 * The arguments a client's AI sends a tool, checked against the tool's own inputSchema before
 * anything runs. Only the part of JSON Schema the tools here use is understood, and `supported`
 * refuses a schema that uses any other keyword, so a schema can never promise a check this file
 * does not make (lib/mcp/schema.test.mjs runs it over every tool).
 *
 * Every problem is named at once, with its path, in words the AI can act on.
 */

const KEYWORDS = new Set([
  "type", "description", "title", "properties", "required", "additionalProperties", "items", "enum",
  "minLength", "maxLength", "format", "minimum", "maximum", "minItems", "maxItems", "default", "examples",
]);

/** The formats checked: a calendar day that exists. */
const FORMATS = {
  date: {
    says: "should be a date as YYYY-MM-DD",
    test: (v) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
      if (!m) return false;
      const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
      return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
    },
  },
};

/** Throws when the schema uses a keyword `validate` does not check. */
export function supported(schema, path = "(root)") {
  if (schema === null || typeof schema !== "object" || Array.isArray(schema)) throw new Error(`${path}: a schema is an object`);
  for (const k of Object.keys(schema)) {
    if (!KEYWORDS.has(k)) throw new Error(`${path}: the keyword ${JSON.stringify(k)} is not checked by lib/mcp/schema.js`);
  }
  if (schema.format !== undefined && !FORMATS[schema.format]) throw new Error(`${path}: the format ${JSON.stringify(schema.format)} is not checked by lib/mcp/schema.js`);
  if (schema.additionalProperties !== undefined && schema.additionalProperties !== false) {
    throw new Error(`${path}: additionalProperties may only be false`);
  }
  for (const [name, sub] of Object.entries(schema.properties ?? {})) supported(sub, `${path}.${name}`);
  if (schema.items) supported(schema.items, `${path}[]`);
}

const kindOf = (v) => (v === null ? "null" : Array.isArray(v) ? "array" : Number.isInteger(v) ? "integer" : typeof v);
const fits = (type, v) => {
  const k = kindOf(v);
  return k === type || (type === "number" && k === "integer");
};
const label = (path) => path || "the arguments";

/** Every way `value` breaks `schema`, as sentences; an empty list when it fits. */
export function validate(schema, value, path = "") {
  const problems = [];
  if (schema.type && !fits(schema.type, value)) {
    const want = schema.type === "integer" ? "a whole number" : schema.type === "array" ? "a list" : `a ${schema.type}`;
    problems.push(`${label(path)}: should be ${want}, got ${kindOf(value)}`);
    return problems;
  }
  if (schema.enum && !schema.enum.includes(value)) {
    problems.push(`${label(path)}: one of ${schema.enum.map((e) => JSON.stringify(e)).join(", ")}`);
  }
  if (typeof value === "string") {
    if (schema.minLength != null && value.length < schema.minLength) {
      problems.push(schema.minLength === 1 ? `${label(path)}: must not be empty` : `${label(path)}: at least ${schema.minLength} characters`);
    }
    if (schema.maxLength != null && value.length > schema.maxLength) {
      problems.push(`${label(path)}: at most ${schema.maxLength.toLocaleString("en-US")} characters, got ${value.length.toLocaleString("en-US")}`);
    }
    if (schema.format && !FORMATS[schema.format].test(value)) problems.push(`${label(path)}: ${FORMATS[schema.format].says}`);
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) problems.push(`${label(path)}: a finite number`);
    if (schema.minimum != null && value < schema.minimum) problems.push(`${label(path)}: at least ${schema.minimum}`);
    if (schema.maximum != null && value > schema.maximum) problems.push(`${label(path)}: at most ${schema.maximum}`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems != null && value.length < schema.minItems) problems.push(`${label(path)}: at least ${schema.minItems} item${schema.minItems === 1 ? "" : "s"}`);
    if (schema.maxItems != null && value.length > schema.maxItems) problems.push(`${label(path)}: at most ${schema.maxItems} items`);
    if (schema.items) value.forEach((v, i) => problems.push(...validate(schema.items, v, `${path}[${i}]`)));
  }
  if (kindOf(value) === "object") {
    const props = schema.properties ?? {};
    for (const r of schema.required ?? []) {
      if (value[r] === undefined) problems.push(`${path ? `${path}.` : ""}${r}: required`);
    }
    if (schema.additionalProperties === false) {
      for (const k of Object.keys(value)) {
        if (!(k in props)) problems.push(`${path ? `${path}.` : ""}${k}: not a field this tool takes (it takes ${Object.keys(props).join(", ") || "nothing"})`);
      }
    }
    for (const [k, sub] of Object.entries(props)) {
      if (value[k] !== undefined) problems.push(...validate(sub, value[k], path ? `${path}.${k}` : k));
    }
  }
  return problems;
}
