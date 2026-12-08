import {
  DEFAULT_API_URL,
  PeraflyError,
  SIGNATURE_TOLERANCE_SECONDS,
  SINGLE,
  createClient,
  isPeraflyError,
  parseHookEvent,
  verifySignature
} from "./chunk-QDJKDDKN.js";
import {
  DEFAULT_STUDIO_ORIGIN,
  connectStudio
} from "./chunk-WDHS5OWN.js";

// src/attr.ts
var EDIT_ATTRIBUTE = "data-pf";
var NAME = /^[a-z][a-z0-9_-]{0,63}$/;
var RECORD = /^(single|rec_[0-9A-Za-z]{1,64})$/;
var PATH = /^[a-z][a-zA-Z0-9_]{0,63}(\[\d{1,4}\]|\.[a-z][a-zA-Z0-9_]{0,63})*$/;
var fieldPath = (...segments) => segments.reduce((path, part) => typeof part === "number" ? `${path}[${part}]` : path ? `${path}.${part}` : part, "");
var formatTarget = (target) => `${target.collection}:${target.record}:${target.field}`;
var parseTarget = (value) => {
  if (typeof value !== "string" || value.length > 512) return null;
  const [collection, record, field, ...rest] = value.split(":");
  if (rest.length || !collection || !record || !field) return null;
  return NAME.test(collection) && RECORD.test(record) && PATH.test(field) ? { collection, record, field } : null;
};
var editable = (collection, record, enabled = true) => {
  const id = typeof record === "string" ? record : record?.id;
  return (...path) => {
    if (!enabled || !id) return {};
    const value = formatTarget({ collection, record: id, field: fieldPath(...path) });
    return parseTarget(value) ? { [EDIT_ATTRIBUTE]: value } : {};
  };
};

// src/grants.ts
var own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
var actionsFor = (grants, collection) => {
  const content = grants?.content;
  if (!content || typeof content !== "object") return [];
  const row = own(content, collection) ? content[collection] : own(content, "*") ? content["*"] : [];
  return Array.isArray(row) ? row : [];
};
var can = (grants, collection, action) => actionsFor(grants, collection).includes(action);
var MEDIA_RANK = { none: 0, read: 1, write: 2 };
var mediaRank = (grants) => grants && own(MEDIA_RANK, grants.media) ? MEDIA_RANK[grants.media] : 0;
var canMedia = (grants, write = false) => mediaRank(grants) >= (write ? 2 : 1);
var canManageUsers = (grants) => grants?.users === true;
var covers = (holder, wanted) => {
  if (!wanted) return true;
  if (wanted.users === true && holder?.users !== true) return false;
  if (mediaRank(wanted) > mediaRank(holder)) return false;
  const names = /* @__PURE__ */ new Set(["*", ...Object.keys(holder?.content ?? {}), ...Object.keys(wanted.content ?? {})]);
  for (const name of names) {
    const have = actionsFor(holder, name);
    if (actionsFor(wanted, name).some((action) => !have.includes(action))) return false;
  }
  return true;
};
export {
  DEFAULT_API_URL,
  DEFAULT_STUDIO_ORIGIN,
  EDIT_ATTRIBUTE,
  PeraflyError,
  SIGNATURE_TOLERANCE_SECONDS,
  SINGLE,
  actionsFor,
  can,
  canManageUsers,
  canMedia,
  connectStudio,
  covers,
  createClient,
  editable,
  fieldPath,
  formatTarget,
  isPeraflyError,
  parseHookEvent,
  parseTarget,
  verifySignature
};
