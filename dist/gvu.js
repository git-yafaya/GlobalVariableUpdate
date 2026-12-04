// GlobalVarUpdate（GVU）0.2.0：全局世界书变量更新。由 build.mjs 生成，请勿直接修改。
var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// node_modules/fast-json-patch/index.mjs
var fast_json_patch_exports = {};
__export(fast_json_patch_exports, {
  JsonPatchError: () => PatchError,
  _areEquals: () => _areEquals,
  applyOperation: () => applyOperation,
  applyPatch: () => applyPatch,
  applyReducer: () => applyReducer,
  compare: () => compare,
  deepClone: () => _deepClone,
  default: () => fast_json_patch_default,
  escapePathComponent: () => escapePathComponent,
  generate: () => generate,
  getValueByPointer: () => getValueByPointer,
  observe: () => observe,
  unescapePathComponent: () => unescapePathComponent,
  unobserve: () => unobserve,
  validate: () => validate,
  validator: () => validator
});

// node_modules/fast-json-patch/module/core.mjs
var core_exports = {};
__export(core_exports, {
  JsonPatchError: () => JsonPatchError,
  _areEquals: () => _areEquals,
  applyOperation: () => applyOperation,
  applyPatch: () => applyPatch,
  applyReducer: () => applyReducer,
  deepClone: () => deepClone,
  getValueByPointer: () => getValueByPointer,
  validate: () => validate,
  validator: () => validator
});

// node_modules/fast-json-patch/module/helpers.mjs
var __extends = /* @__PURE__ */ (function() {
  var extendStatics = function(d, b) {
    extendStatics = Object.setPrototypeOf || { __proto__: [] } instanceof Array && function(d2, b2) {
      d2.__proto__ = b2;
    } || function(d2, b2) {
      for (var p in b2) if (b2.hasOwnProperty(p)) d2[p] = b2[p];
    };
    return extendStatics(d, b);
  };
  return function(d, b) {
    extendStatics(d, b);
    function __() {
      this.constructor = d;
    }
    d.prototype = b === null ? Object.create(b) : (__.prototype = b.prototype, new __());
  };
})();
var _hasOwnProperty = Object.prototype.hasOwnProperty;
function hasOwnProperty(obj, key) {
  return _hasOwnProperty.call(obj, key);
}
function _objectKeys(obj) {
  if (Array.isArray(obj)) {
    var keys_1 = new Array(obj.length);
    for (var k = 0; k < keys_1.length; k++) {
      keys_1[k] = "" + k;
    }
    return keys_1;
  }
  if (Object.keys) {
    return Object.keys(obj);
  }
  var keys = [];
  for (var i in obj) {
    if (hasOwnProperty(obj, i)) {
      keys.push(i);
    }
  }
  return keys;
}
function _deepClone(obj) {
  switch (typeof obj) {
    case "object":
      return JSON.parse(JSON.stringify(obj));
    //Faster than ES5 clone - http://jsperf.com/deep-cloning-of-objects/5
    case "undefined":
      return null;
    //this is how JSON.stringify behaves for array items
    default:
      return obj;
  }
}
function isInteger(str) {
  var i = 0;
  var len = str.length;
  var charCode;
  while (i < len) {
    charCode = str.charCodeAt(i);
    if (charCode >= 48 && charCode <= 57) {
      i++;
      continue;
    }
    return false;
  }
  return true;
}
function escapePathComponent(path) {
  if (path.indexOf("/") === -1 && path.indexOf("~") === -1)
    return path;
  return path.replace(/~/g, "~0").replace(/\//g, "~1");
}
function unescapePathComponent(path) {
  return path.replace(/~1/g, "/").replace(/~0/g, "~");
}
function hasUndefined(obj) {
  if (obj === void 0) {
    return true;
  }
  if (obj) {
    if (Array.isArray(obj)) {
      for (var i_1 = 0, len = obj.length; i_1 < len; i_1++) {
        if (hasUndefined(obj[i_1])) {
          return true;
        }
      }
    } else if (typeof obj === "object") {
      var objKeys = _objectKeys(obj);
      var objKeysLength = objKeys.length;
      for (var i = 0; i < objKeysLength; i++) {
        if (hasUndefined(obj[objKeys[i]])) {
          return true;
        }
      }
    }
  }
  return false;
}
function patchErrorMessageFormatter(message, args) {
  var messageParts = [message];
  for (var key in args) {
    var value = typeof args[key] === "object" ? JSON.stringify(args[key], null, 2) : args[key];
    if (typeof value !== "undefined") {
      messageParts.push(key + ": " + value);
    }
  }
  return messageParts.join("\n");
}
var PatchError = (
  /** @class */
  (function(_super) {
    __extends(PatchError2, _super);
    function PatchError2(message, name, index, operation, tree) {
      var _newTarget = this.constructor;
      var _this = _super.call(this, patchErrorMessageFormatter(message, { name, index, operation, tree })) || this;
      _this.name = name;
      _this.index = index;
      _this.operation = operation;
      _this.tree = tree;
      Object.setPrototypeOf(_this, _newTarget.prototype);
      _this.message = patchErrorMessageFormatter(message, { name, index, operation, tree });
      return _this;
    }
    return PatchError2;
  })(Error)
);

// node_modules/fast-json-patch/module/core.mjs
var JsonPatchError = PatchError;
var deepClone = _deepClone;
var objOps = {
  add: function(obj, key, document) {
    obj[key] = this.value;
    return { newDocument: document };
  },
  remove: function(obj, key, document) {
    var removed = obj[key];
    delete obj[key];
    return { newDocument: document, removed };
  },
  replace: function(obj, key, document) {
    var removed = obj[key];
    obj[key] = this.value;
    return { newDocument: document, removed };
  },
  move: function(obj, key, document) {
    var removed = getValueByPointer(document, this.path);
    if (removed) {
      removed = _deepClone(removed);
    }
    var originalValue = applyOperation(document, { op: "remove", path: this.from }).removed;
    applyOperation(document, { op: "add", path: this.path, value: originalValue });
    return { newDocument: document, removed };
  },
  copy: function(obj, key, document) {
    var valueToCopy = getValueByPointer(document, this.from);
    applyOperation(document, { op: "add", path: this.path, value: _deepClone(valueToCopy) });
    return { newDocument: document };
  },
  test: function(obj, key, document) {
    return { newDocument: document, test: _areEquals(obj[key], this.value) };
  },
  _get: function(obj, key, document) {
    this.value = obj[key];
    return { newDocument: document };
  }
};
var arrOps = {
  add: function(arr, i, document) {
    if (isInteger(i)) {
      arr.splice(i, 0, this.value);
    } else {
      arr[i] = this.value;
    }
    return { newDocument: document, index: i };
  },
  remove: function(arr, i, document) {
    var removedList = arr.splice(i, 1);
    return { newDocument: document, removed: removedList[0] };
  },
  replace: function(arr, i, document) {
    var removed = arr[i];
    arr[i] = this.value;
    return { newDocument: document, removed };
  },
  move: objOps.move,
  copy: objOps.copy,
  test: objOps.test,
  _get: objOps._get
};
function getValueByPointer(document, pointer) {
  if (pointer == "") {
    return document;
  }
  var getOriginalDestination = { op: "_get", path: pointer };
  applyOperation(document, getOriginalDestination);
  return getOriginalDestination.value;
}
function applyOperation(document, operation, validateOperation, mutateDocument, banPrototypeModifications, index) {
  if (validateOperation === void 0) {
    validateOperation = false;
  }
  if (mutateDocument === void 0) {
    mutateDocument = true;
  }
  if (banPrototypeModifications === void 0) {
    banPrototypeModifications = true;
  }
  if (index === void 0) {
    index = 0;
  }
  if (validateOperation) {
    if (typeof validateOperation == "function") {
      validateOperation(operation, 0, document, operation.path);
    } else {
      validator(operation, 0);
    }
  }
  if (operation.path === "") {
    var returnValue = { newDocument: document };
    if (operation.op === "add") {
      returnValue.newDocument = operation.value;
      return returnValue;
    } else if (operation.op === "replace") {
      returnValue.newDocument = operation.value;
      returnValue.removed = document;
      return returnValue;
    } else if (operation.op === "move" || operation.op === "copy") {
      returnValue.newDocument = getValueByPointer(document, operation.from);
      if (operation.op === "move") {
        returnValue.removed = document;
      }
      return returnValue;
    } else if (operation.op === "test") {
      returnValue.test = _areEquals(document, operation.value);
      if (returnValue.test === false) {
        throw new JsonPatchError("Test operation failed", "TEST_OPERATION_FAILED", index, operation, document);
      }
      returnValue.newDocument = document;
      return returnValue;
    } else if (operation.op === "remove") {
      returnValue.removed = document;
      returnValue.newDocument = null;
      return returnValue;
    } else if (operation.op === "_get") {
      operation.value = document;
      return returnValue;
    } else {
      if (validateOperation) {
        throw new JsonPatchError("Operation `op` property is not one of operations defined in RFC-6902", "OPERATION_OP_INVALID", index, operation, document);
      } else {
        return returnValue;
      }
    }
  } else {
    if (!mutateDocument) {
      document = _deepClone(document);
    }
    var path = operation.path || "";
    var keys = path.split("/");
    var obj = document;
    var t = 1;
    var len = keys.length;
    var existingPathFragment = void 0;
    var key = void 0;
    var validateFunction = void 0;
    if (typeof validateOperation == "function") {
      validateFunction = validateOperation;
    } else {
      validateFunction = validator;
    }
    while (true) {
      key = keys[t];
      if (key && key.indexOf("~") != -1) {
        key = unescapePathComponent(key);
      }
      if (banPrototypeModifications && (key == "__proto__" || key == "prototype" && t > 0 && keys[t - 1] == "constructor")) {
        throw new TypeError("JSON-Patch: modifying `__proto__` or `constructor/prototype` prop is banned for security reasons, if this was on purpose, please set `banPrototypeModifications` flag false and pass it to this function. More info in fast-json-patch README");
      }
      if (validateOperation) {
        if (existingPathFragment === void 0) {
          if (obj[key] === void 0) {
            existingPathFragment = keys.slice(0, t).join("/");
          } else if (t == len - 1) {
            existingPathFragment = operation.path;
          }
          if (existingPathFragment !== void 0) {
            validateFunction(operation, 0, document, existingPathFragment);
          }
        }
      }
      t++;
      if (Array.isArray(obj)) {
        if (key === "-") {
          key = obj.length;
        } else {
          if (validateOperation && !isInteger(key)) {
            throw new JsonPatchError("Expected an unsigned base-10 integer value, making the new referenced value the array element with the zero-based index", "OPERATION_PATH_ILLEGAL_ARRAY_INDEX", index, operation, document);
          } else if (isInteger(key)) {
            key = ~~key;
          }
        }
        if (t >= len) {
          if (validateOperation && operation.op === "add" && key > obj.length) {
            throw new JsonPatchError("The specified index MUST NOT be greater than the number of elements in the array", "OPERATION_VALUE_OUT_OF_BOUNDS", index, operation, document);
          }
          var returnValue = arrOps[operation.op].call(operation, obj, key, document);
          if (returnValue.test === false) {
            throw new JsonPatchError("Test operation failed", "TEST_OPERATION_FAILED", index, operation, document);
          }
          return returnValue;
        }
      } else {
        if (t >= len) {
          var returnValue = objOps[operation.op].call(operation, obj, key, document);
          if (returnValue.test === false) {
            throw new JsonPatchError("Test operation failed", "TEST_OPERATION_FAILED", index, operation, document);
          }
          return returnValue;
        }
      }
      obj = obj[key];
      if (validateOperation && t < len && (!obj || typeof obj !== "object")) {
        throw new JsonPatchError("Cannot perform operation at the desired path", "OPERATION_PATH_UNRESOLVABLE", index, operation, document);
      }
    }
  }
}
function applyPatch(document, patch, validateOperation, mutateDocument, banPrototypeModifications) {
  if (mutateDocument === void 0) {
    mutateDocument = true;
  }
  if (banPrototypeModifications === void 0) {
    banPrototypeModifications = true;
  }
  if (validateOperation) {
    if (!Array.isArray(patch)) {
      throw new JsonPatchError("Patch sequence must be an array", "SEQUENCE_NOT_AN_ARRAY");
    }
  }
  if (!mutateDocument) {
    document = _deepClone(document);
  }
  var results = new Array(patch.length);
  for (var i = 0, length_1 = patch.length; i < length_1; i++) {
    results[i] = applyOperation(document, patch[i], validateOperation, true, banPrototypeModifications, i);
    document = results[i].newDocument;
  }
  results.newDocument = document;
  return results;
}
function applyReducer(document, operation, index) {
  var operationResult = applyOperation(document, operation);
  if (operationResult.test === false) {
    throw new JsonPatchError("Test operation failed", "TEST_OPERATION_FAILED", index, operation, document);
  }
  return operationResult.newDocument;
}
function validator(operation, index, document, existingPathFragment) {
  if (typeof operation !== "object" || operation === null || Array.isArray(operation)) {
    throw new JsonPatchError("Operation is not an object", "OPERATION_NOT_AN_OBJECT", index, operation, document);
  } else if (!objOps[operation.op]) {
    throw new JsonPatchError("Operation `op` property is not one of operations defined in RFC-6902", "OPERATION_OP_INVALID", index, operation, document);
  } else if (typeof operation.path !== "string") {
    throw new JsonPatchError("Operation `path` property is not a string", "OPERATION_PATH_INVALID", index, operation, document);
  } else if (operation.path.indexOf("/") !== 0 && operation.path.length > 0) {
    throw new JsonPatchError('Operation `path` property must start with "/"', "OPERATION_PATH_INVALID", index, operation, document);
  } else if ((operation.op === "move" || operation.op === "copy") && typeof operation.from !== "string") {
    throw new JsonPatchError("Operation `from` property is not present (applicable in `move` and `copy` operations)", "OPERATION_FROM_REQUIRED", index, operation, document);
  } else if ((operation.op === "add" || operation.op === "replace" || operation.op === "test") && operation.value === void 0) {
    throw new JsonPatchError("Operation `value` property is not present (applicable in `add`, `replace` and `test` operations)", "OPERATION_VALUE_REQUIRED", index, operation, document);
  } else if ((operation.op === "add" || operation.op === "replace" || operation.op === "test") && hasUndefined(operation.value)) {
    throw new JsonPatchError("Operation `value` property is not present (applicable in `add`, `replace` and `test` operations)", "OPERATION_VALUE_CANNOT_CONTAIN_UNDEFINED", index, operation, document);
  } else if (document) {
    if (operation.op == "add") {
      var pathLen = operation.path.split("/").length;
      var existingPathLen = existingPathFragment.split("/").length;
      if (pathLen !== existingPathLen + 1 && pathLen !== existingPathLen) {
        throw new JsonPatchError("Cannot perform an `add` operation at the desired path", "OPERATION_PATH_CANNOT_ADD", index, operation, document);
      }
    } else if (operation.op === "replace" || operation.op === "remove" || operation.op === "_get") {
      if (operation.path !== existingPathFragment) {
        throw new JsonPatchError("Cannot perform the operation at a path that does not exist", "OPERATION_PATH_UNRESOLVABLE", index, operation, document);
      }
    } else if (operation.op === "move" || operation.op === "copy") {
      var existingValue = { op: "_get", path: operation.from, value: void 0 };
      var error = validate([existingValue], document);
      if (error && error.name === "OPERATION_PATH_UNRESOLVABLE") {
        throw new JsonPatchError("Cannot perform the operation from a path that does not exist", "OPERATION_FROM_UNRESOLVABLE", index, operation, document);
      }
    }
  }
}
function validate(sequence, document, externalValidator) {
  try {
    if (!Array.isArray(sequence)) {
      throw new JsonPatchError("Patch sequence must be an array", "SEQUENCE_NOT_AN_ARRAY");
    }
    if (document) {
      applyPatch(_deepClone(document), _deepClone(sequence), externalValidator || true);
    } else {
      externalValidator = externalValidator || validator;
      for (var i = 0; i < sequence.length; i++) {
        externalValidator(sequence[i], i, document, void 0);
      }
    }
  } catch (e) {
    if (e instanceof JsonPatchError) {
      return e;
    } else {
      throw e;
    }
  }
}
function _areEquals(a, b) {
  if (a === b)
    return true;
  if (a && b && typeof a == "object" && typeof b == "object") {
    var arrA = Array.isArray(a), arrB = Array.isArray(b), i, length, key;
    if (arrA && arrB) {
      length = a.length;
      if (length != b.length)
        return false;
      for (i = length; i-- !== 0; )
        if (!_areEquals(a[i], b[i]))
          return false;
      return true;
    }
    if (arrA != arrB)
      return false;
    var keys = Object.keys(a);
    length = keys.length;
    if (length !== Object.keys(b).length)
      return false;
    for (i = length; i-- !== 0; )
      if (!b.hasOwnProperty(keys[i]))
        return false;
    for (i = length; i-- !== 0; ) {
      key = keys[i];
      if (!_areEquals(a[key], b[key]))
        return false;
    }
    return true;
  }
  return a !== a && b !== b;
}

// node_modules/fast-json-patch/module/duplex.mjs
var duplex_exports = {};
__export(duplex_exports, {
  compare: () => compare,
  generate: () => generate,
  observe: () => observe,
  unobserve: () => unobserve
});
var beforeDict = /* @__PURE__ */ new WeakMap();
var Mirror = (
  /** @class */
  /* @__PURE__ */ (function() {
    function Mirror2(obj) {
      this.observers = /* @__PURE__ */ new Map();
      this.obj = obj;
    }
    return Mirror2;
  })()
);
var ObserverInfo = (
  /** @class */
  /* @__PURE__ */ (function() {
    function ObserverInfo2(callback, observer) {
      this.callback = callback;
      this.observer = observer;
    }
    return ObserverInfo2;
  })()
);
function getMirror(obj) {
  return beforeDict.get(obj);
}
function getObserverFromMirror(mirror, callback) {
  return mirror.observers.get(callback);
}
function removeObserverFromMirror(mirror, observer) {
  mirror.observers.delete(observer.callback);
}
function unobserve(root, observer) {
  observer.unobserve();
}
function observe(obj, callback) {
  var patches = [];
  var observer;
  var mirror = getMirror(obj);
  if (!mirror) {
    mirror = new Mirror(obj);
    beforeDict.set(obj, mirror);
  } else {
    var observerInfo = getObserverFromMirror(mirror, callback);
    observer = observerInfo && observerInfo.observer;
  }
  if (observer) {
    return observer;
  }
  observer = {};
  mirror.value = _deepClone(obj);
  if (callback) {
    observer.callback = callback;
    observer.next = null;
    var dirtyCheck = function() {
      generate(observer);
    };
    var fastCheck = function() {
      clearTimeout(observer.next);
      observer.next = setTimeout(dirtyCheck);
    };
    if (typeof window !== "undefined") {
      window.addEventListener("mouseup", fastCheck);
      window.addEventListener("keyup", fastCheck);
      window.addEventListener("mousedown", fastCheck);
      window.addEventListener("keydown", fastCheck);
      window.addEventListener("change", fastCheck);
    }
  }
  observer.patches = patches;
  observer.object = obj;
  observer.unobserve = function() {
    generate(observer);
    clearTimeout(observer.next);
    removeObserverFromMirror(mirror, observer);
    if (typeof window !== "undefined") {
      window.removeEventListener("mouseup", fastCheck);
      window.removeEventListener("keyup", fastCheck);
      window.removeEventListener("mousedown", fastCheck);
      window.removeEventListener("keydown", fastCheck);
      window.removeEventListener("change", fastCheck);
    }
  };
  mirror.observers.set(callback, new ObserverInfo(callback, observer));
  return observer;
}
function generate(observer, invertible) {
  if (invertible === void 0) {
    invertible = false;
  }
  var mirror = beforeDict.get(observer.object);
  _generate(mirror.value, observer.object, observer.patches, "", invertible);
  if (observer.patches.length) {
    applyPatch(mirror.value, observer.patches);
  }
  var temp = observer.patches;
  if (temp.length > 0) {
    observer.patches = [];
    if (observer.callback) {
      observer.callback(temp);
    }
  }
  return temp;
}
function _generate(mirror, obj, patches, path, invertible) {
  if (obj === mirror) {
    return;
  }
  if (typeof obj.toJSON === "function") {
    obj = obj.toJSON();
  }
  var newKeys = _objectKeys(obj);
  var oldKeys = _objectKeys(mirror);
  var changed = false;
  var deleted = false;
  for (var t = oldKeys.length - 1; t >= 0; t--) {
    var key = oldKeys[t];
    var oldVal = mirror[key];
    if (hasOwnProperty(obj, key) && !(obj[key] === void 0 && oldVal !== void 0 && Array.isArray(obj) === false)) {
      var newVal = obj[key];
      if (typeof oldVal == "object" && oldVal != null && typeof newVal == "object" && newVal != null && Array.isArray(oldVal) === Array.isArray(newVal)) {
        _generate(oldVal, newVal, patches, path + "/" + escapePathComponent(key), invertible);
      } else {
        if (oldVal !== newVal) {
          changed = true;
          if (invertible) {
            patches.push({ op: "test", path: path + "/" + escapePathComponent(key), value: _deepClone(oldVal) });
          }
          patches.push({ op: "replace", path: path + "/" + escapePathComponent(key), value: _deepClone(newVal) });
        }
      }
    } else if (Array.isArray(mirror) === Array.isArray(obj)) {
      if (invertible) {
        patches.push({ op: "test", path: path + "/" + escapePathComponent(key), value: _deepClone(oldVal) });
      }
      patches.push({ op: "remove", path: path + "/" + escapePathComponent(key) });
      deleted = true;
    } else {
      if (invertible) {
        patches.push({ op: "test", path, value: mirror });
      }
      patches.push({ op: "replace", path, value: obj });
      changed = true;
    }
  }
  if (!deleted && newKeys.length == oldKeys.length) {
    return;
  }
  for (var t = 0; t < newKeys.length; t++) {
    var key = newKeys[t];
    if (!hasOwnProperty(mirror, key) && obj[key] !== void 0) {
      patches.push({ op: "add", path: path + "/" + escapePathComponent(key), value: _deepClone(obj[key]) });
    }
  }
}
function compare(tree1, tree2, invertible) {
  if (invertible === void 0) {
    invertible = false;
  }
  var patches = [];
  _generate(tree1, tree2, patches, "", invertible);
  return patches;
}

// node_modules/fast-json-patch/index.mjs
var fast_json_patch_default = Object.assign({}, core_exports, duplex_exports, {
  JsonPatchError: PatchError,
  deepClone: _deepClone,
  escapePathComponent,
  unescapePathComponent
});

// gvu.js
var jsonpatch = applyOperation ? fast_json_patch_exports : fast_json_patch_default;
var PROTOCOL_VERSION = 1;
var REGISTRY_KEY = "gvu";
var RESERVED_IDS = /* @__PURE__ */ new Set([
  "gvu",
  "stat_data",
  "schema",
  "display_data",
  "delta_data",
  "initialized_lorebooks",
  "snapshot",
  // 普通对象继承的属性名，作 ID 会被误判为已有数据
  "constructor",
  "prototype"
]);
var ID_PATTERN = /^[a-z][a-z0-9_]{0,31}$/;
var FORBIDDEN_NAME_CHARS = /[.[\]]/;
var FORBIDDEN_NAMES = /* @__PURE__ */ new Set(["__proto__", "constructor", "prototype"]);
var ENTRY_COMMENT = /\[(GSchema|GInitVar)_([^\]]+)\]/i;
var ENTRY_KINDS = { gschema: "structure", ginitvar: "init" };
var TOKEN_PATTERN = /<(\/?)(?:GlobalUpdateVariable_([a-z][a-z0-9_]{0,31})|analysis)>/gi;
var PATCH_PATTERN = /<GVUJSONPatch>([\s\S]*?)<\/GVUJSONPatch>/gi;
var ANALYSIS_PATTERN = /<analysis>[\s\S]*?<\/analysis>/gi;
var ANALYSIS_TAG = /<\/?analysis>/i;
var SUPPORTED_OPS = /* @__PURE__ */ new Set(["add", "replace", "remove", "move", "insert", "delta"]);
function matchEntryComment(comment) {
  const matched = String(comment ?? "").match(ENTRY_COMMENT);
  return matched ? { kind: ENTRY_KINDS[matched[1].toLowerCase()], id: matched[2] } : null;
}
function checkId(id) {
  if (typeof id !== "string" || !ID_PATTERN.test(id)) {
    return "ID 只能使用英文小写字母、数字和下划线，以字母开头，长度不超过 32 个字符";
  }
  if (RESERVED_IDS.has(id)) return `“${id}”是保留名，不能用作 ID`;
  return null;
}
function checkName(name) {
  if (name === "" || FORBIDDEN_NAME_CHARS.test(name) || FORBIDDEN_NAMES.has(name)) {
    return `名称“${name}”不合法：不能为空，不能包含 . [ ]，也不能是 ${[...FORBIDDEN_NAMES].join("、")}`;
  }
  return null;
}
function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function toNumber(text) {
  return text === void 0 ? void 0 : Number(text);
}
var LEAF_PARSERS = [
  [/^int(?:\s+(-?\d+)\.\.(-?\d+))?$/, (m) => ({ type: "int", min: toNumber(m[1]), max: toNumber(m[2]) })],
  [
    /^num(?:\s+(-?\d+(?:\.\d+)?)\.\.(-?\d+(?:\.\d+)?))?$/,
    (m) => ({ type: "num", min: toNumber(m[1]), max: toNumber(m[2]) })
  ],
  [/^str(?:\s*(?:≤|<=)\s*(\d+))?$/, (m) => ({ type: "str", maxLength: toNumber(m[1]) })],
  [/^bool$/, () => ({ type: "bool" })],
  [/^str\[\](?:\s*(?:≤|<=)\s*(\d+))?$/, (m) => ({ type: "str[]", maxItems: toNumber(m[1]) })],
  [/^enum\s+(.+)$/, (m) => ({ type: "enum", options: m[1].split("|").map((option) => option.trim()) })]
];
function parseLeaf(source, path) {
  const text = source.trim();
  for (const [pattern, build] of LEAF_PARSERS) {
    const match = text.match(pattern);
    if (!match) continue;
    const leaf = { kind: "leaf", source: text, ...build(match) };
    if (leaf.min !== void 0 && leaf.min > leaf.max) throw new Error(`${path || "/"}：取值范围下限大于上限`);
    if (leaf.type === "enum" && (leaf.options.some((option) => option === "") || new Set(leaf.options).size !== leaf.options.length)) {
      throw new Error(`${path || "/"}：枚举选项不能为空或重复`);
    }
    return leaf;
  }
  throw new Error(`${path || "/"}：无法识别的类型“${text}”`);
}
function parseNode(raw, path) {
  if (typeof raw === "string") return parseLeaf(raw, path);
  if (!isPlainObject(raw)) throw new Error(`${path || "/"}：枝必须写成对象，叶必须写成类型字符串`);
  const keys = Object.keys(raw);
  if (keys.includes("*")) {
    if (keys.length !== 1) throw new Error(`${path || "/"}：动态枝只能包含一个键“*”`);
    return { kind: "dynamic", item: parseNode(raw["*"], `${path}/*`) };
  }
  if (keys.length === 0) throw new Error(`${path || "/"}：枝不能为空`);
  const children = {};
  for (const key of keys) {
    const problem = checkName(key);
    if (problem) throw new Error(`${path || "/"}：${problem}`);
    children[key] = parseNode(raw[key], `${path}/${key}`);
  }
  return { kind: "branch", children };
}
function emptyLeafValue(leaf) {
  switch (leaf.type) {
    case "int":
    case "num":
      if (leaf.min !== void 0 && (0 < leaf.min || 0 > leaf.max)) return leaf.min;
      return 0;
    case "str":
      return "";
    case "bool":
      return false;
    case "str[]":
      return [];
    case "enum":
      return leaf.options[0];
  }
  throw new Error(`未知的叶类型：${leaf.type}`);
}
function defaultValue(node) {
  if (node.kind === "leaf") return emptyLeafValue(node);
  if (node.kind === "dynamic") return {};
  return Object.fromEntries(Object.entries(node.children).map(([key, child]) => [key, defaultValue(child)]));
}
function coerceLeaf(leaf, value) {
  switch (leaf.type) {
    case "int":
    case "num": {
      const number = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
      if (!Number.isFinite(number)) return value;
      return leaf.min === void 0 ? number : Math.min(Math.max(number, leaf.min), leaf.max);
    }
    case "bool":
      return value === "true" ? true : value === "false" ? false : value;
    case "enum":
      return typeof value === "number" || typeof value === "boolean" ? String(value) : value;
  }
  return value;
}
function leafProblem(leaf, value) {
  const inRange = (number) => leaf.min === void 0 || number >= leaf.min && number <= leaf.max;
  switch (leaf.type) {
    case "int":
      if (!Number.isInteger(value)) return "应为整数";
      return inRange(value) ? null : `应在 ${leaf.min}..${leaf.max} 之间`;
    case "num":
      if (typeof value !== "number" || !Number.isFinite(value)) return "应为数值";
      return inRange(value) ? null : `应在 ${leaf.min}..${leaf.max} 之间`;
    case "str":
      if (typeof value !== "string") return "应为字符串";
      return leaf.maxLength === void 0 || [...value].length <= leaf.maxLength ? null : `长度不能超过 ${leaf.maxLength}`;
    case "bool":
      return typeof value === "boolean" ? null : "应为布尔值";
    case "str[]":
      if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) return "应为字符串数组";
      return leaf.maxItems === void 0 || value.length <= leaf.maxItems ? null : `项数不能超过 ${leaf.maxItems}`;
    case "enum":
      return leaf.options.includes(value) ? null : `只能取 ${leaf.options.join("、")} 之一`;
  }
  return "未知类型";
}
function normalizeValue(node, value, path = "") {
  if (node.kind === "leaf") {
    const coerced = coerceLeaf(node, value);
    const problem = leafProblem(node, coerced);
    return problem ? { ok: false, error: `${path || "/"}：${problem}` } : { ok: true, value: structuredClone(coerced) };
  }
  if (!isPlainObject(value)) return { ok: false, error: `${path || "/"}：应为对象` };
  const result = {};
  if (node.kind === "dynamic") {
    for (const [key, member] of Object.entries(value)) {
      const problem = checkName(key);
      if (problem) return { ok: false, error: `${path || "/"}：${problem}` };
      const child = normalizeValue(node.item, member, `${path}/${key}`);
      if (!child.ok) return child;
      result[key] = child.value;
    }
    return { ok: true, value: result };
  }
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(node.children, key)) return { ok: false, error: `${path}/${key}：不在结构中` };
  }
  for (const [key, child] of Object.entries(node.children)) {
    if (!Object.hasOwn(value, key)) {
      result[key] = defaultValue(child);
      continue;
    }
    const normalized = normalizeValue(child, value[key], `${path}/${key}`);
    if (!normalized.ok) return normalized;
    result[key] = normalized.value;
  }
  return { ok: true, value: result };
}
function conformData(node, value, defaults) {
  const fallback = () => defaults === void 0 ? defaultValue(node) : structuredClone(defaults);
  if (node.kind === "leaf") {
    const coerced = coerceLeaf(node, value);
    return leafProblem(node, coerced) ? fallback() : structuredClone(coerced);
  }
  if (!isPlainObject(value)) return fallback();
  if (node.kind === "dynamic") {
    return Object.fromEntries(
      Object.entries(value).filter(([key]) => !checkName(key)).map(([key, member]) => [key, conformData(node.item, member, isPlainObject(defaults) && Object.hasOwn(defaults, key) ? defaults[key] : void 0)])
    );
  }
  return Object.fromEntries(
    Object.entries(node.children).map(([key, child]) => {
      const childDefault = defaults?.[key];
      if (Object.hasOwn(value, key)) return [key, conformData(child, value[key], childDefault)];
      return [key, childDefault === void 0 ? defaultValue(child) : structuredClone(childDefault)];
    })
  );
}
function parseStructureEntry(text, id, initText = null, readInit = JSON.parse) {
  const idProblem = checkId(id);
  if (idProblem) return { ok: false, error: idProblem };
  let raw;
  try {
    raw = JSON.parse(stripCodeFence(String(text)));
  } catch (error) {
    return { ok: false, error: `结构条目不是合法的 JSON：${error.message}` };
  }
  if (!isPlainObject(raw)) return { ok: false, error: "结构条目应为 JSON 对象" };
  if (Object.hasOwn(raw, "gvu") && Object.hasOwn(raw, "结构")) {
    return { ok: false, error: "结构条目只写结构本身：去掉外层的 gvu、id、分析，把“结构”中的内容直接作为条目内容" };
  }
  let schema;
  try {
    schema = parseNode(raw, "");
  } catch (error) {
    return { ok: false, error: `结构有误：${error.message}` };
  }
  let initial;
  try {
    initial = parseInitVar(schema, initText, readInit);
  } catch (error) {
    return { ok: false, error: `结构有误：${error.message}` };
  }
  if (!initial.ok) return { ok: false, error: `[GInitVar_${id}] 有误：${initial.error}` };
  return { ok: true, decl: { id, schema, defaultData: initial.value } };
}
function mergeData(base, extra) {
  if (!isPlainObject(base) || !isPlainObject(extra)) return extra;
  const keys = /* @__PURE__ */ new Set([...Object.keys(base), ...Object.keys(extra)]);
  return Object.fromEntries(
    [...keys].map((key) => {
      if (!Object.hasOwn(extra, key)) return [key, base[key]];
      return [key, Object.hasOwn(base, key) ? mergeData(base[key], extra[key]) : extra[key]];
    })
  );
}
function parseInitVar(schema, texts, readInit) {
  let merged = {};
  for (const text of [texts ?? []].flat()) {
    if (String(text).trim() === "") continue;
    let raw;
    try {
      raw = readInit(stripCodeFence(String(text)));
    } catch (error) {
      return { ok: false, error: `无法解析：${error.message}` };
    }
    if (!isPlainObject(raw)) return { ok: false, error: "应为对象" };
    merged = mergeData(merged, raw);
  }
  return normalizeValue(schema, merged);
}
function decodePointer(path) {
  return path.split("/").slice(1).map((segment) => segment.replace(/~1/g, "/").replace(/~0/g, "~"));
}
function resolvePath(schema, segments) {
  let node = schema;
  let parentKind = null;
  let arrayLeaf = null;
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    if (node.kind === "branch") {
      if (!Object.hasOwn(node.children, segment)) return { error: "路径不在结构中" };
      node = node.children[segment];
      parentKind = "branch";
    } else if (node.kind === "dynamic") {
      const problem = checkName(segment);
      if (problem) return { error: problem };
      node = node.item;
      parentKind = "dynamic";
    } else if (node.type === "str[]" && index === segments.length - 1 && /^(?:-|\d+)$/.test(segment)) {
      arrayLeaf = node;
      node = { kind: "element" };
      parentKind = "array";
    } else {
      return { error: "路径不在结构中" };
    }
  }
  return { node, parentKind, arrayLeaf };
}
var isRemovable = (target) => target.parentKind === "dynamic" || target.parentKind === "array";
function checkWrite(target, op, path, value) {
  if (target.node.kind === "element") {
    if (typeof value !== "string") return { error: "数组元素应为字符串" };
    return { steps: [{ op, path, value }], arrayLeaf: target.arrayLeaf };
  }
  const normalized = normalizeValue(target.node, value, path);
  if (!normalized.ok) return { error: normalized.error };
  return { steps: [{ op, path, value: normalized.value }] };
}
function checkOperation(schema, operation, data) {
  if (!isPlainObject(operation)) return { error: "指令应为对象" };
  if (!SUPPORTED_OPS.has(operation.op)) return { error: `不支持的操作“${operation.op}”` };
  if (typeof operation.path !== "string" || !operation.path.startsWith("/")) return { error: "路径应以 / 开头" };
  const segments = decodePointer(operation.path);
  const target = resolvePath(schema, segments);
  if (target.error) return { error: target.error };
  if (operation.op === "remove") {
    if (!isRemovable(target)) return { error: "固定枝和固定叶不能删除" };
    if (valueAt(data, segments) === void 0) return { error: "要删除的数据不存在" };
    return { steps: [{ op: "remove", path: operation.path }], segments, operation: { op: "remove", path: operation.path } };
  }
  if (operation.op === "move") {
    if (typeof operation.from !== "string" || !operation.from.startsWith("/")) return { error: "from 应以 / 开头" };
    const fromSegments = decodePointer(operation.from);
    const source = resolvePath(schema, fromSegments);
    if (source.error) return { error: `from：${source.error}` };
    if (!isRemovable(source)) return { error: "只能移动动态枝的成员和数组元素" };
    const value2 = valueAt(data, fromSegments);
    if (value2 === void 0) return { error: "from 处没有数据" };
    const indexProblem = arrayIndexProblem(target, segments, data);
    if (indexProblem) return { error: indexProblem };
    const write2 = checkWrite(target, "add", operation.path, value2);
    if (write2.error) return write2;
    return { ...write2, steps: [{ op: "remove", path: operation.from }, ...write2.steps], segments, operation: { op: "move", from: operation.from, path: operation.path } };
  }
  if (!Object.hasOwn(operation, "value")) return { error: "缺少 value" };
  let { op, value } = operation;
  if (op === "insert") op = "add";
  if (op === "delta") {
    const current = valueAt(data, segments);
    const amount = coerceLeaf({ type: "num" }, value);
    if (target.node.kind !== "leaf" || !["int", "num"].includes(target.node.type)) return { error: "delta 只能用于数值" };
    if (typeof current !== "number") return { error: "要累加的数据不存在" };
    if (typeof amount !== "number") return { error: "delta 的 value 应为数值" };
    [op, value] = ["replace", current + amount];
  }
  if (op === "replace" && valueAt(data, segments) === void 0) return { error: "要替换的数据不存在" };
  if (op === "add") {
    const indexProblem = arrayIndexProblem(target, segments, data);
    if (indexProblem) return { error: indexProblem };
  }
  const write = checkWrite(target, op, operation.path, value);
  if (write.error) return write;
  return { ...write, segments, operation: write.steps[0] };
}
function arrayIndexProblem(target, segments, data) {
  if (target.parentKind !== "array" || segments.at(-1) === "-") return null;
  const array = valueAt(data, segments.slice(0, -1));
  return Number(segments.at(-1)) > (array?.length ?? 0) ? "数组下标超出范围" : null;
}
function valueAt(data, segments) {
  return segments.reduce(
    (current, segment) => current !== null && typeof current === "object" && Object.hasOwn(current, segment) ? current[segment] : void 0,
    data
  );
}
function applyPatch2(schema, data, operations) {
  if (!Array.isArray(operations)) {
    return { data, applied: [], rejected: [{ operation: operations, reason: "指令列表应为数组" }] };
  }
  let current = data;
  const applied = [];
  const rejected = [];
  for (const operation of operations) {
    const checked = checkOperation(schema, operation, current);
    if (checked.error) {
      rejected.push({ operation, reason: checked.error });
      continue;
    }
    let next;
    try {
      next = checked.steps.reduce((document, step) => jsonpatch.applyOperation(document, step, true, false).newDocument, current);
    } catch (error) {
      rejected.push({ operation, reason: error.message });
      continue;
    }
    if (checked.arrayLeaf?.maxItems !== void 0) {
      const array = valueAt(next, checked.segments.slice(0, -1));
      if (array.length > checked.arrayLeaf.maxItems) {
        rejected.push({ operation, reason: `项数不能超过 ${checked.arrayLeaf.maxItems}` });
        continue;
      }
    }
    current = next;
    applied.push(checked.operation);
  }
  return { data: current, applied, rejected };
}
var STATUS_PLACEHOLDER = /\n*<GlobalStatusPlaceHolderImpl_[a-z][a-z0-9_]{0,31}\/>/g;
var statusPlaceholder = (id) => `<GlobalStatusPlaceHolderImpl_${id}/>`;
var stripStatusPlaceholders = (text) => text.replace(STATUS_PLACEHOLDER, "");
function withStatusPlaceholders(text, ids) {
  const body = stripStatusPlaceholders(text);
  return ids.length === 0 ? body : `${body}

${ids.map(statusPlaceholder).join("\n")}`;
}
function stripCodeFence(text) {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```[^\n]*\n([\s\S]*?)\n?```$/);
  return fenced ? fenced[1] : trimmed;
}
var NESTED_ERROR = "更新块嵌套或交叉，已忽略";
var OPEN_ANALYSIS_ERROR = "<analysis> 未闭合，已忽略";
var IN_OPEN_ANALYSIS_ERROR = "位于未闭合的 <analysis> 中，已忽略";
var BLOCK_TAG = /<\/?GlobalUpdateVariable_[a-z][a-z0-9_]{0,31}>/i;
var ANALYSIS_TAGS = /<(\/?)analysis>/gi;
function analysisCloseAfter(source, from) {
  let depth = 0;
  for (const match of source.slice(from).matchAll(ANALYSIS_TAGS)) {
    if (match[1] !== "/") depth += 1;
    else if (depth > 0) depth -= 1;
    else return from + match.index;
  }
  return -1;
}
var withNested = (blocks) => blocks.flatMap((block) => [block, ...withNested(block.nested)]);
function readBlock(source, block, readPatch2) {
  const result = {
    id: block.id,
    start: block.start,
    end: block.end,
    operations: null,
    error: block.error
  };
  if (result.error) return result;
  const body = source.slice(block.bodyStart, block.bodyEnd).replace(ANALYSIS_PATTERN, "");
  if (ANALYSIS_TAG.test(body)) return { ...result, error: OPEN_ANALYSIS_ERROR };
  if (BLOCK_TAG.test(body)) return { ...result, error: NESTED_ERROR };
  const patches = [...body.matchAll(PATCH_PATTERN)];
  if (patches.length === 0) return { ...result, error: "缺少 <GVUJSONPatch>" };
  if (patches.length > 1) return { ...result, error: "有多个 <GVUJSONPatch>，无法判断以哪个为准" };
  try {
    return { ...result, operations: readPatch2(stripCodeFence(patches[0][1])) };
  } catch (error) {
    return { ...result, error: `GVUJSONPatch 无法解析：${error.message}` };
  }
}
function extractBlocks(text, readPatch2 = JSON.parse) {
  const source = String(text ?? "");
  const stack = [];
  const topLevel = [];
  const adopt = (blocks) => (stack.length > 0 ? stack.at(-1).inner : topLevel).push(...blocks);
  let ambiguousUntil = -1;
  for (const match of source.matchAll(TOKEN_PATTERN)) {
    const token = { closing: match[1] === "/", id: match[2]?.toLowerCase() ?? null, start: match.index, end: match.index + match[0].length, inner: [] };
    if (!token.closing) {
      if (token.id !== null || stack.some((element) => element.id !== null)) stack.push(token);
      continue;
    }
    const floor = token.id === null ? 0 : stack.findLastIndex((element) => element.id === null) + 1;
    let index = stack.findLastIndex((element, position) => position >= floor && element.id === token.id);
    let cut = false;
    if (index < 0 && token.id !== null) {
      const owner = stack.slice(0, floor).findLastIndex((element) => element.id !== null);
      if (owner >= 0 && stack[owner].id === token.id && stack.slice(owner + 1, floor).every((element) => element.id === null) && !new RegExp(`</GlobalUpdateVariable_${token.id}>`, "i").test(source.slice(token.end))) {
        index = owner;
        cut = true;
      }
    }
    if (index < 0) continue;
    if (token.id === null) {
      stack.splice(index);
      continue;
    }
    const opened = stack[index];
    const unclosed = stack.slice(index + 1);
    stack.splice(index, cut ? Infinity : 1);
    const inner = [opened, ...unclosed].flatMap((element) => element.inner);
    for (const element of unclosed) {
      element.inner = [];
      element.broken = true;
    }
    const block = {
      id: token.id,
      start: opened.start,
      end: token.end,
      bodyStart: opened.end,
      bodyEnd: token.start,
      error: opened.start < ambiguousUntil ? IN_OPEN_ANALYSIS_ERROR : null,
      nested: inner
    };
    if (cut) {
      block.error = OPEN_ANALYSIS_ERROR;
      for (const member of withNested(inner)) member.error ??= IN_OPEN_ANALYSIS_ERROR;
      ambiguousUntil = Math.max(ambiguousUntil, analysisCloseAfter(source, token.end));
    } else if (opened.broken || unclosed.length > 0 || inner.length > 0) {
      for (const member of withNested([block])) member.error = NESTED_ERROR;
    }
    (index > 0 ? stack[index - 1].inner : topLevel).push(block);
  }
  while (stack.length > 0) {
    const element = stack.pop();
    const owner = stack.at(-1);
    const mentioned = element.id === null && Boolean(owner?.id) && source.slice(owner.end, element.start).trim() !== "";
    if (element.id === null && !mentioned) {
      for (const member of withNested(element.inner)) member.error ??= IN_OPEN_ANALYSIS_ERROR;
      if (owner?.id) {
        const cut = { id: owner.id, start: owner.start, end: source.length, error: OPEN_ANALYSIS_ERROR, nested: [] };
        stack.pop();
        adopt([cut, ...owner.inner]);
      }
    }
    adopt(element.inner);
  }
  return withNested(topLevel).sort((a, b) => a.start - b.start).map((block) => readBlock(source, block, readPatch2));
}
function settleBlocks(decl, baseData, blocks) {
  let data = baseData;
  let applied = 0;
  const rejected = [];
  for (const block of blocks) {
    if (block.id !== decl.id) continue;
    if (block.error) {
      rejected.push({ operation: null, reason: block.error });
      continue;
    }
    const result = applyPatch2(decl.schema, data, block.operations);
    data = result.data;
    applied += result.applied.length;
    rejected.push(...result.rejected);
  }
  return { data, applied, rejected };
}
function escapeSegment(segment) {
  return segment.replace(/~/g, "~0").replace(/\//g, "~1");
}
var EMPTY_DYNAMIC = /* @__PURE__ */ Symbol("空的动态枝");
function dataEntries(node, value, prefix = "") {
  if (node.kind === "leaf") return [[prefix, value]];
  if (node.kind === "dynamic") {
    const entries = Object.entries(value ?? {});
    if (entries.length === 0) return [[prefix, EMPTY_DYNAMIC]];
    return entries.flatMap(([key, member]) => dataEntries(node.item, member, `${prefix}/${escapeSegment(key)}`));
  }
  return Object.entries(node.children).flatMap(([key, child]) => dataEntries(child, value?.[key], `${prefix}/${escapeSegment(key)}`));
}
var valueText = (value) => value === EMPTY_DYNAMIC ? "{}" : JSON.stringify(value);
function renderData(node, value) {
  return dataEntries(node, value).map(([path, leaf]) => `${path}: ${valueText(leaf)}`);
}
function swipeVariables(message) {
  const all = message?.variables;
  if (typeof all !== "object" || all === null) return [];
  return Object.entries(all).filter(([key, value]) => /^\d+$/.test(key) && typeof value === "object" && value !== null).map(([, value]) => value);
}
function registeredIdsOf(variables) {
  const registry = variables[REGISTRY_KEY];
  return typeof registry === "object" && registry !== null ? Object.keys(registry).filter((id) => checkId(id) === null) : [];
}
function countRegisteredIds(chat) {
  const counts = /* @__PURE__ */ new Map();
  for (const message of chat) {
    const ids = new Set(swipeVariables(message).flatMap(registeredIdsOf));
    for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}
function clearRegisteredIds(chat, requested, until = chat.length) {
  const ids = requested?.filter((id) => checkId(id) === null);
  let changed = 0;
  for (const message of chat.slice(0, until)) {
    for (const variables of swipeVariables(message)) {
      const registry = variables[REGISTRY_KEY];
      const targets = (ids ?? registeredIdsOf(variables)).filter((id) => typeof registry === "object" && registry !== null && Object.hasOwn(registry, id));
      if (targets.length === 0) continue;
      for (const id of targets) {
        delete variables[id];
        delete registry[id];
      }
      if (Object.keys(registry).length === 0) delete variables[REGISTRY_KEY];
      changed += 1;
    }
  }
  return changed;
}
var PACKAGE_VERSION = 1;
var MAX_PACKAGE_BYTES = 20 * 1024 * 1024;
var MAX_ENTRIES_PER_BOOK = 2e4;
var MAX_JSON_DEPTH = 64;
var ILLEGAL_FILE_CHARS = /[\/?<>\\:*|"\u0000-\u001f\u0080-\u009f]/;
var WINDOWS_RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;
var FILE_NAME_BYTES = 255;
var RENAME_SUFFIX_BYTES = 4;
var VALID_PLACEMENTS = /* @__PURE__ */ new Set([1, 2, 3, 5, 6]);
var REGEX_BOOLEAN_FIELDS = ["disabled", "markdownOnly", "promptOnly", "runOnEdit"];
var RESERVED_PACKAGE_NAMES = /* @__PURE__ */ new Set(["__proto__", "constructor", "prototype"]);
var isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
var isNonEmptyString = (value) => typeof value === "string" && value.trim() !== "";
var nameKey = (name) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
var utf8Bytes = (text) => new TextEncoder().encode(text).length;
function fileNameProblem(name, { reserveSuffix = true } = {}) {
  if (ILLEGAL_FILE_CHARS.test(name)) return "含有不能用作文件名的字符";
  if (/^\.+$/.test(name) || /[. ]$/.test(name)) return "不能以点或空格结尾";
  if (WINDOWS_RESERVED.test(name)) return "是 Windows 保留的文件名";
  if (utf8Bytes(`${name}.json`) + (reserveSuffix ? RENAME_SUFFIX_BYTES : 0) > FILE_NAME_BYTES) return "过长";
  return null;
}
function tooDeep(value, depth = 0) {
  if (depth > MAX_JSON_DEPTH) return true;
  if (typeof value !== "object" || value === null) return false;
  return Object.values(value).some((child) => tooDeep(child, depth + 1));
}
function buildPackage(meta, worldbooks, regexes) {
  return {
    gvu包: PACKAGE_VERSION,
    名称: meta.名称,
    版本: meta.版本 ?? "",
    作者: meta.作者 ?? "",
    世界书: worldbooks.map(({ name, data, regexNames }) => ({ 名称: name, 正则: regexNames, 内容: data })),
    正则: regexes
  };
}
function validateRegex(regex, label) {
  if (!isObject(regex)) return [`${label}不是对象`];
  const errors = [];
  if (!isNonEmptyString(regex.scriptName)) errors.push(`${label}缺少名称 scriptName`);
  if (typeof regex.findRegex !== "string" || regex.findRegex === "") errors.push(`${label}缺少查找正则 findRegex`);
  if (typeof regex.replaceString !== "string") errors.push(`${label}的替换内容 replaceString 不是字符串`);
  if (!Array.isArray(regex.placement) || !regex.placement.every((value) => VALID_PLACEMENTS.has(value))) {
    errors.push(`${label}的作用范围 placement 含有无效的取值`);
  }
  for (const field of REGEX_BOOLEAN_FIELDS) {
    if (regex[field] !== void 0 && typeof regex[field] !== "boolean") errors.push(`${label}的 ${field} 不是布尔值`);
  }
  if (regex.trimStrings !== void 0 && !(Array.isArray(regex.trimStrings) && regex.trimStrings.every((item) => typeof item === "string"))) {
    errors.push(`${label}的 trimStrings 不是字符串数组`);
  }
  if (regex.substituteRegex !== void 0 && ![0, 1, 2].includes(regex.substituteRegex)) errors.push(`${label}的 substituteRegex 取值无效`);
  for (const field of ["minDepth", "maxDepth"]) {
    const value = regex[field];
    if (value !== void 0 && value !== null && value !== "" && !Number.isInteger(value)) errors.push(`${label}的 ${field} 不是整数`);
  }
  return errors;
}
function entryProblem(entry) {
  if (!isObject(entry)) return "不是对象";
  if (entry.content !== void 0 && typeof entry.content !== "string") return "的 content 不是字符串";
  if (entry.comment !== void 0 && typeof entry.comment !== "string") return "的 comment 不是字符串";
  for (const field of ["key", "keysecondary"]) {
    if (entry[field] !== void 0 && !(Array.isArray(entry[field]) && entry[field].every((item) => typeof item === "string"))) {
      return `的 ${field} 不是字符串数组`;
    }
  }
  return null;
}
function validateWorldbook(book, label, regexNames, schemaIds) {
  if (!isObject(book)) return [`${label}不是对象`];
  const errors = [];
  if (!isNonEmptyString(book.名称)) errors.push(`${label}缺少名称`);
  else if (fileNameProblem(book.名称)) errors.push(`${label}的名称“${book.名称}”${fileNameProblem(book.名称)}`);
  if (!isObject(book.内容) || !isObject(book.内容.entries)) {
    errors.push(`${label}的内容不是世界书（缺少 entries）`);
  } else {
    const entries = Object.values(book.内容.entries);
    if (entries.length > MAX_ENTRIES_PER_BOOK) errors.push(`${label}的条目超过 ${MAX_ENTRIES_PER_BOOK} 条`);
    for (const [index, entry] of entries.entries()) {
      const problem = entryProblem(entry);
      if (problem) {
        errors.push(`${label}的第 ${index + 1} 个条目${problem}`);
        continue;
      }
      const matched = matchEntryComment(entry.comment ?? "");
      if (matched?.kind !== "structure") continue;
      const result = parseStructureEntry(entry.content ?? "", matched.id);
      if (!result.ok) errors.push(`${label}的 ${entry.comment} 不合格：${result.error}`);
      if (schemaIds.has(matched.id)) errors.push(`${label}的 ${entry.comment} 与包内其他结构条目的 ID 重复`);
      schemaIds.add(matched.id);
    }
  }
  if (!Array.isArray(book.正则) || !book.正则.every((name) => typeof name === "string")) {
    errors.push(`${label}的配对正则不是名称列表`);
  } else {
    for (const name of book.正则) {
      if (!regexNames.has(name)) errors.push(`${label}配对的正则“${name}”不在包内`);
    }
  }
  return errors;
}
function validatePackage(raw) {
  if (!isObject(raw)) return { ok: false, errors: ["文件内容不是 GVU 包"] };
  if (tooDeep(raw)) return { ok: false, errors: [`包内数据嵌套超过 ${MAX_JSON_DEPTH} 层`] };
  if (!Object.hasOwn(raw, "gvu包")) return { ok: false, errors: ["这不是 GVU 包（缺少 gvu包 字段）"] };
  if (raw.gvu包 !== PACKAGE_VERSION) return { ok: false, errors: [`包格式版本应为 ${PACKAGE_VERSION}，实际为 ${JSON.stringify(raw.gvu包)}`] };
  const errors = [];
  if (!isNonEmptyString(raw.名称)) errors.push("包缺少名称");
  else if (RESERVED_PACKAGE_NAMES.has(raw.名称)) errors.push(`包名不能是“${raw.名称}”`);
  for (const field of ["版本", "作者"]) {
    if (raw[field] !== void 0 && typeof raw[field] !== "string") errors.push(`包的${field}不是字符串`);
  }
  if (!Array.isArray(raw.世界书) || !Array.isArray(raw.正则)) {
    return { ok: false, errors: [...errors, "包缺少世界书或正则列表"] };
  }
  if (raw.世界书.length + raw.正则.length === 0) errors.push("包内没有世界书，也没有正则");
  const regexNames = /* @__PURE__ */ new Set();
  raw.正则.forEach((regex, index) => {
    const label = `第 ${index + 1} 条正则`;
    errors.push(...validateRegex(regex, label));
    if (!isNonEmptyString(regex?.scriptName)) return;
    if (regexNames.has(regex.scriptName)) errors.push(`正则名称“${regex.scriptName}”重复，配对无法区分`);
    regexNames.add(regex.scriptName);
  });
  const bookNames = /* @__PURE__ */ new Set();
  const schemaIds = /* @__PURE__ */ new Set();
  raw.世界书.forEach((book, index) => {
    errors.push(...validateWorldbook(book, `第 ${index + 1} 本世界书`, regexNames, schemaIds));
    if (!isNonEmptyString(book?.名称)) return;
    if (bookNames.has(nameKey(book.名称))) errors.push(`世界书名称“${book.名称}”重复`);
    bookNames.add(nameKey(book.名称));
  });
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, pkg: { ...raw, 世界书: raw.世界书.map(withEntryDefaults), 正则: raw.正则.map(withRegexDefaults) } };
}
function withEntryDefaults(book) {
  const entries = Object.fromEntries(
    Object.entries(book.内容.entries).map(([uid, entry]) => [uid, { ...entry, key: entry.key ?? [], keysecondary: entry.keysecondary ?? [] }])
  );
  return { ...book, 内容: { ...book.内容, entries } };
}
function withRegexDefaults(regex) {
  return { trimStrings: [], disabled: false, markdownOnly: false, promptOnly: false, runOnEdit: false, minDepth: null, maxDepth: null, ...regex };
}
var MAX_RENAME_NUMBER = 999;
function claimFreeName(name, taken, usable = () => true) {
  for (let number = 1; number <= MAX_RENAME_NUMBER; number += 1) {
    const candidate = number === 1 ? name : `${name}_${number}`;
    if (taken.has(nameKey(candidate)) || !usable(candidate)) continue;
    taken.add(nameKey(candidate));
    return candidate;
  }
  return null;
}
function regexStage(regex) {
  if (regex.markdownOnly && regex.promptOnly) return "显示和提示词，不改写正文";
  if (regex.markdownOnly) return "仅显示";
  if (regex.promptOnly) return "仅提示词";
  return "直接改写保存的正文";
}
var DISPLAY_CLASS = "gvu-data";
var STYLE_ID = "gvu-style";
var DISPLAY_SETTING_KEY = "gvu_show_data";
var SKIPPED_GENERATION_TYPES = /* @__PURE__ */ new Set(["quiet", "impersonate"]);
var REPLACING_GENERATION_TYPES = /* @__PURE__ */ new Set(["swipe", "continue"]);
var NON_REPLY_TYPES = /* @__PURE__ */ new Set(["command", "first_message", "extension"]);
var PREPARE_GRACE_MS = 1e4;
var TOUCHED_POLL_MS = 1e3;
var CLEAR_SAVE_ATTEMPTS = 3;
var state = {
  /** @type {Map<string, object>} 当前聊天生效的声明，键为 ID */
  decls: /* @__PURE__ */ new Map(),
  /** decls 属于哪个聊天；换了聊天、新的扫描完成之前不用旧聊天的声明 */
  declsChat: null,
  /** 已提示过的问题，避免每轮重复弹出 */
  reported: /* @__PURE__ */ new Set(),
  /** 已提示过的被撤销指令（聊天身份 + 内容），重算同一楼时不再弹出 */
  rejectionsShown: /* @__PURE__ */ new Set(),
  /** 等待合并成一条提示的被撤销指令 */
  pendingRejections: [],
  rejectionTimer: null,
  /** 生成期间被切换或编辑的楼层：消息本身 → 聊天身份，生成结束后回查 */
  touched: /* @__PURE__ */ new Map(),
  /** 本轮生成开始时生效的 ID 与目标；结算时只认这一组 */
  round: null,
  /** 生成前准备的序号，较早的准备不能覆盖较新的一轮 */
  roundSeq: 0,
  /** 生成前正在准备本轮：SillyTavern 在这之后才设置自己的生成状态 */
  preparing: false,
  /** 准备本轮结束的时刻；到生成结束前的一小段时间仍算生成中（PREPARE_GRACE_MS） */
  preparedAt: 0,
  /** 世界书扫描的序号，较早发起的扫描不能覆盖较新的结果 */
  scanSeq: 0,
  /** 已在内存中清除、尚未确认保存的 ID：聊天身份 → (ID → 发起清除的序号) */
  pendingClear: /* @__PURE__ */ new Map(),
  clearSeq: 0,
  /** 一次重算中读过的楼层变量；酒馆助手每次读取都会复制整楼变量 */
  floorCache: null,
  /** 延后的改动等生成状态解除的计时器：宿主没有发结束事件（上锁前退出、结束后才解除标记）时也能处理 */
  touchedTimer: null,
  /** 世界书保存的次数（WORLDINFO_UPDATED），清除前的核对期间有保存时作废 */
  worldinfoVersion: 0
};
var hostWindow = window.parent ?? window;
var notifier = globalThis.toastr ?? hostWindow.toastr;
var tavernContext = () => (globalThis.SillyTavern ?? hostWindow.SillyTavern).getContext();
var readInitVar = (text) => (globalThis.YAML ?? hostWindow.YAML).parse(substitudeMacros(text));
function readPatch(text) {
  try {
    return JSON.parse(text);
  } catch (jsonError) {
    try {
      return (globalThis.YAML ?? hostWindow.YAML).parse(text);
    } catch {
      throw jsonError;
    }
  }
}
var blocksIn = (text) => extractBlocks(text, readPatch);
var MAX_REJECTION_LINES = 3;
function reportRejections(id, messageId, rejected) {
  for (const { operation, reason } of rejected) {
    console.warn(`[GVU] ${id} 第 ${messageId} 楼的指令被撤销：${reason}`, operation);
    const path = typeof operation?.path === "string" ? ` ${operation.path}` : "";
    const line = `${id} 第 ${messageId} 楼${path}：${reason}`;
    const key = `${currentChatKey()}
${line}`;
    if (state.rejectionsShown.has(key)) continue;
    state.rejectionsShown.add(key);
    state.pendingRejections.push(line);
  }
  if (state.pendingRejections.length > 0 && state.rejectionTimer === null) state.rejectionTimer = setTimeout(flushRejections, 0);
}
function flushRejections() {
  state.rejectionTimer = null;
  const lines = state.pendingRejections.splice(0);
  if (lines.length === 0) return;
  const rest = lines.length > MAX_REJECTION_LINES ? `；等共 ${lines.length} 条` : "";
  notifier?.warning(lines.slice(0, MAX_REJECTION_LINES).join("；") + rest, "GVU 指令已撤销");
}
function report(problems) {
  for (const problem of problems) {
    if (state.reported.has(problem)) continue;
    state.reported.add(problem);
    notifier?.warning(problem, "GVU");
    console.warn("[GVU]", problem);
  }
}
function isGenerating() {
  return state.preparing || Date.now() - state.preparedAt < PREPARE_GRACE_MS || hostWindow.document?.body?.dataset?.generating === "true";
}
function currentChatKey() {
  const context = tavernContext();
  const chatId = context.getCurrentChatId?.();
  if (!chatId) return null;
  if (context.groupId) return `group:${context.groupId}:${chatId}`;
  return `char:${context.characters?.[context.characterId]?.avatar ?? context.characterId}:${chatId}`;
}
function activeWorldbookNames({ strict = false } = {}) {
  const names = [...getGlobalWorldbookNames()];
  try {
    const character = getCharWorldbookNames("current");
    if (character.primary) names.push(character.primary);
    names.push(...character.additional);
  } catch (error) {
    if (strict && !tavernContext().groupId) throw new Error(`无法读取角色绑定的世界书：${error.message}`);
    console.debug("[GVU] 无法读取角色世界书", error);
  }
  const chat = getChatWorldbookName("current");
  if (chat) names.push(chat);
  return [...new Set(names)];
}
async function scanWorldbooks() {
  const seq = ++state.scanSeq;
  const chatKey = currentChatKey();
  const decls = /* @__PURE__ */ new Map();
  const mentioned = /* @__PURE__ */ new Set();
  const problems = [];
  const failed = [];
  for (const name of activeWorldbookNames()) {
    let entries;
    try {
      entries = await getWorldbook(name);
    } catch (error) {
      failed.push(name);
      problems.push(`读取世界书“${name}”失败：${error.message}`);
      continue;
    }
    const inits = /* @__PURE__ */ new Map();
    for (const entry of entries) {
      const matched = matchEntryComment(entry.name);
      if (matched?.kind === "init") inits.set(matched.id, [...inits.get(matched.id) ?? [], entry.content]);
    }
    for (const entry of entries) {
      const matched = matchEntryComment(entry.name);
      if (matched?.kind !== "structure") continue;
      mentioned.add(matched.id);
      const result = parseStructureEntry(entry.content, matched.id, inits.get(matched.id) ?? null, readInitVar);
      if (!result.ok) {
        problems.push(`世界书“${name}”的 ${entry.name} 未加载：${result.error}`);
        continue;
      }
      const existing = decls.get(result.decl.id);
      if (existing) {
        problems.push(`ID ${result.decl.id} 同时由“${existing.worldbook}”和“${name}”声明，只加载前者`);
        continue;
      }
      decls.set(result.decl.id, { ...result.decl, worldbook: name });
    }
  }
  if (seq === state.scanSeq && currentChatKey() === chatKey) {
    report(problems);
    state.decls = decls;
    state.declsChat = chatKey;
  }
  return { decls, mentioned, problems, failed, seq };
}
function lastMessageId() {
  return tavernContext().chat.length - 1;
}
function readFloorVariables(messageId) {
  const cache = state.floorCache;
  if (cache?.has(messageId)) return cache.get(messageId);
  const variables = getVariables({ type: "message", message_id: messageId }) ?? {};
  cache?.set(messageId, variables);
  return variables;
}
function withFloorCache(run) {
  if (state.floorCache) return run();
  state.floorCache = /* @__PURE__ */ new Map();
  try {
    return run();
  } finally {
    state.floorCache = null;
  }
}
function ownRecord(variables, id) {
  const registry = variables[REGISTRY_KEY];
  if (!registry || !Object.hasOwn(registry, id) || !Object.hasOwn(variables, id)) return null;
  return { data: variables[id], registration: registry[id] };
}
function findParentRecord(id, beforeFloor) {
  let userFloorRecord = null;
  for (let floor = beforeFloor - 1; floor >= 0; floor -= 1) {
    const record = ownRecord(readFloorVariables(floor), id);
    if (!record) continue;
    if (isAssistantFloor(floor)) return record;
    userFloorRecord ??= record;
  }
  return userFloorRecord;
}
function isForeignKey(variables, id) {
  return Object.hasOwn(variables, id) && !(variables[REGISTRY_KEY] && Object.hasOwn(variables[REGISTRY_KEY], id));
}
function isForeignAt(floor, id) {
  for (let index = floor; index >= 0; index -= 1) {
    const variables = readFloorVariables(index);
    if (Object.hasOwn(variables, id)) return isForeignKey(variables, id);
  }
  return false;
}
function parentBase(decl, floor) {
  const parent = findParentRecord(decl.id, floor);
  if (parent) return conformData(decl.schema, parent.data, decl.defaultData);
  let data = structuredClone(decl.defaultData);
  for (let index = 0; index < floor; index += 1) {
    const message = isAssistantFloor(index);
    if (message) data = settleBlocks(decl, data, blocksIn(message.message)).data;
  }
  return data;
}
function initializeMissing(decls, floor) {
  if (floor < 0 || floor > lastMessageId() || decls.size === 0) return [];
  const missing = withFloorCache(
    () => [...decls.values()].filter((decl) => !isForeignAt(floor, decl.id) && !findParentRecord(decl.id, floor + 1))
  );
  if (missing.length === 0) return [];
  const text = isAssistantFloor(floor)?.message;
  const blocks = text === void 0 ? [] : blocksIn(text);
  const updates = withFloorCache(
    () => missing.map((decl) => {
      return { id: decl.id, data: settleBlocks(decl, parentBase(decl, floor), blocks).data };
    })
  );
  updateVariablesWith(
    (variables) => {
      const registry = { ...variables[REGISTRY_KEY] ?? {} };
      for (const update of updates) {
        variables[update.id] = update.data;
        registry[update.id] = { 协议: PROTOCOL_VERSION };
      }
      variables[REGISTRY_KEY] = registry;
      return variables;
    },
    { type: "message", message_id: floor }
  );
  state.floorCache?.delete(floor);
  if (text !== void 0 && !isGenerating()) placeStatusPlaceholders(floor);
  return updates.map((update) => update.id);
}
function placeStatusPlaceholders(messageId) {
  const message = isAssistantFloor(messageId);
  if (!message || stripStatusPlaceholders(message.message).trim() === "") return;
  const next = withStatusPlaceholders(message.message, registeredIdsOf(readFloorVariables(messageId)));
  if (next === message.message) return;
  setChatMessages([{ message_id: messageId, message: next }], { refresh: "affected" }).catch((error) => {
    console.error(`[GVU] 第 ${messageId} 楼补充状态栏占位符失败`, error);
    notifier?.error(`第 ${messageId} 楼的状态栏占位符添加失败`, "GVU");
  });
}
function stripPlaceholdersFromChat({ chat }) {
  for (const message of chat ?? []) {
    if (typeof message.content === "string") message.content = stripStatusPlaceholders(message.content);
    else if (Array.isArray(message.content)) {
      for (const part of message.content) if (typeof part?.text === "string") part.text = stripStatusPlaceholders(part.text);
    }
  }
}
function stripPlaceholdersFromText(data) {
  if (typeof data?.prompt === "string") data.prompt = stripStatusPlaceholders(data.prompt);
}
function isAssistantFloor(messageId) {
  if (!Number.isInteger(messageId) || messageId < 0 || messageId > lastMessageId()) return null;
  const [message] = getChatMessages(messageId);
  return message?.role === "assistant" ? message : null;
}
async function onGenerationAfterCommands(type, _option, dryRun) {
  if (dryRun || SKIPPED_GENERATION_TYPES.has(type)) return;
  state.round = null;
  const seq = ++state.roundSeq;
  const chatKey = currentChatKey();
  state.preparing = true;
  try {
    await prepareRound(type, seq, chatKey);
  } finally {
    if (seq === state.roundSeq && state.preparing) {
      state.preparing = false;
      state.preparedAt = Date.now();
    }
  }
}
async function prepareRound(type, seq, chatKey) {
  const scan = await scanWorldbooks();
  if (seq !== state.roundSeq || currentChatKey() !== chatKey) return;
  const chat = tavernContext().chat;
  const last = chat.length - 1;
  const replacesLast = type === "regenerate" ? last >= 0 && !chat[last].is_user : REPLACING_GENERATION_TYPES.has(type) && Boolean(isAssistantFloor(last));
  const foreignFloor = type === "regenerate" && replacesLast ? last - 1 : last;
  initializeMissing(scan.decls, replacesLast ? last - 1 : last);
  const active = withFloorCache(() => activeDecls(scan.decls, foreignFloor));
  if (type === "swipe" && replacesLast) withFloorCache(() => resetNewSwipe(last, active));
  const round = {
    chatKey,
    target: replacesLast && type !== "regenerate" ? chat[last] : null,
    existing: new WeakSet(chat),
    continued: type === "continue" && replacesLast,
    decls: active,
    ready: true
  };
  if (round.target) round.swipeId = chat[last].swipe_id ?? 0;
  state.round = round;
}
function resetNewSwipe(floor, active) {
  const updates = [...active.values()].map((decl) => [decl.id, parentBase(decl, floor)]);
  if (updates.length === 0) return;
  updateVariablesWith(
    (variables) => {
      const registry = { ...variables[REGISTRY_KEY] ?? {} };
      for (const [id, data] of updates) {
        variables[id] = data;
        registry[id] = { 协议: PROTOCOL_VERSION };
      }
      variables[REGISTRY_KEY] = registry;
      return variables;
    },
    { type: "message", message_id: floor }
  );
  state.floorCache?.delete(floor);
}
function activeDecls(decls, foreignFloor) {
  const active = /* @__PURE__ */ new Map();
  for (const decl of decls.values()) {
    if (isForeignAt(foreignFloor, decl.id)) {
      report([`ID ${decl.id} 与其他扩展使用的变量同名，世界书“${decl.worldbook}”未加载`]);
      continue;
    }
    active.set(decl.id, decl);
  }
  return active;
}
var sameList = (a, b) => JSON.stringify(a) === JSON.stringify(b);
var targetFloorOf = (round) => round.target ? tavernContext().chat.indexOf(round.target) : -1;
function matchesRound(round, messageId, type) {
  if (!round?.ready || NON_REPLY_TYPES.has(type) || round.chatKey !== currentChatKey()) return false;
  const message = tavernContext().chat[messageId];
  if (round.target) return message === round.target;
  return Boolean(message) && !round.existing.has(message);
}
function settleFloor(messageId, decls) {
  const message = isAssistantFloor(messageId);
  if (!message || decls.size === 0) return true;
  const blocks = blocksIn(message.message);
  const updates = [];
  let complete = true;
  for (const decl of decls.values()) {
    if (isForeignAt(messageId, decl.id)) {
      complete = false;
      continue;
    }
    const result = settleBlocks(decl, parentBase(decl, messageId), blocks);
    reportRejections(decl.id, messageId, result.rejected);
    updates.push({ id: decl.id, data: result.data });
  }
  if (updates.length === 0) return complete;
  updateVariablesWith(
    (variables) => {
      const registry = { ...variables[REGISTRY_KEY] ?? {} };
      for (const update of updates) {
        variables[update.id] = update.data;
        registry[update.id] = { 协议: PROTOCOL_VERSION };
      }
      variables[REGISTRY_KEY] = registry;
      return variables;
    },
    { type: "message", message_id: messageId }
  );
  state.floorCache?.delete(messageId);
  placeStatusPlaceholders(messageId);
  return complete;
}
function ensureFloorConsistent(messageId) {
  return withFloorCache(() => {
    if (!isAssistantFloor(messageId) || state.decls.size === 0 || state.declsChat !== currentChatKey()) return false;
    const variables = readFloorVariables(messageId);
    const due = new Map(
      [...state.decls].filter(([id]) => !isForeignAt(messageId, id) && (findParentRecord(id, messageId) || hasBlocksThrough(id, messageId)))
    );
    if (due.size === 0) return false;
    const before = Object.fromEntries([...due.keys()].map((id) => [id, JSON.stringify(variables[id])]));
    settleFloor(messageId, due);
    const after = readFloorVariables(messageId);
    return [...due.keys()].some((id) => JSON.stringify(after[id]) !== before[id]);
  });
}
function hasBlocksThrough(id, floor) {
  for (let index = floor; index >= 0; index -= 1) {
    const message = isAssistantFloor(index);
    if (message && blocksIn(message.message).some((block) => block.id === id)) return true;
  }
  return false;
}
function warnIfLaterFloorsDepend(messageId) {
  for (let floor = messageId + 1; floor <= lastMessageId(); floor += 1) {
    const variables = readFloorVariables(floor);
    if ([...state.decls.keys()].some((id) => ownRecord(variables, id))) {
      notifier?.info(`第 ${messageId} 楼的 GVU 数据已按正文重新计算，之后楼层仍基于修改前的值；如需同步后续楼层，请使用“重演楼层”`, "GVU");
      return;
    }
  }
}
function watchTouched() {
  if (state.touchedTimer) return;
  state.touchedTimer = setInterval(() => {
    if (state.touched.size === 0) {
      clearInterval(state.touchedTimer);
      state.touchedTimer = null;
      return;
    }
    if (!isGenerating()) guarded("重算楼层", processTouched)();
  }, TOUCHED_POLL_MS);
  state.touchedTimer.unref?.();
}
var isPendingSwipe = (message) => Array.isArray(message?.swipes) && (message.swipe_id ?? 0) >= message.swipes.length;
function recheckFloor(messageId) {
  if (isPendingSwipe(tavernContext().chat[messageId])) return;
  if (isGenerating() || state.declsChat !== currentChatKey()) {
    const message = tavernContext().chat[messageId];
    if (!message) return;
    state.touched.set(message, currentChatKey());
    watchTouched();
    return;
  }
  if (ensureFloorConsistent(messageId)) warnIfLaterFloorsDepend(messageId);
  renderDisplay(messageId);
}
function onGenerationFinished() {
  state.preparedAt = 0;
  const round = state.round;
  if (round?.continued && round.chatKey === currentChatKey()) {
    const floor = targetFloorOf(round);
    if (floor >= 0) settleRound(round, floor);
  }
  processTouched();
}
function onGenerationStopped() {
  if (state.preparing) {
    state.preparing = false;
    state.round = null;
    state.roundSeq += 1;
  }
  onGenerationFinished();
}
function processTouched() {
  const chatKey = currentChatKey();
  if (state.declsChat !== chatKey) return;
  for (const [message, touchedChat] of state.touched) {
    state.touched.delete(message);
    if (touchedChat !== chatKey) continue;
    const index = tavernContext().chat.indexOf(message);
    if (index < 0) continue;
    if (ensureFloorConsistent(index)) warnIfLaterFloorsDepend(index);
    renderDisplay(index);
  }
}
function settleRound(round, messageId) {
  if (round.target) {
    const target = tavernContext().chat[messageId];
    if (round.lost || target !== round.target || (target.swipe_id ?? 0) !== round.swipeId) {
      if (round.decls.size > 0) report([`第 ${messageId} 楼生成期间候选回复有变化，GVU 没有结算这次回复，请核对数据`]);
      ensureFloorConsistent(messageId);
      return;
    }
  }
  withFloorCache(() => settleFloor(messageId, round.decls));
}
function onMessageReceived(messageId, type) {
  if (SKIPPED_GENERATION_TYPES.has(type)) return;
  const round = state.round;
  if (matchesRound(round, messageId, type)) {
    state.round = null;
    state.preparedAt = 0;
    state.touched.delete(tavernContext().chat[messageId]);
    settleRound(round, messageId);
  } else if (!round || round.chatKey !== currentChatKey()) {
    ensureFloorConsistent(messageId);
  }
  renderDisplay(messageId);
}
function clearWorldbookNames() {
  const names = activeWorldbookNames({ strict: true });
  const context = tavernContext();
  const group = context.groupId ? context.groups?.find((item) => item.id === context.groupId) : null;
  for (const avatar of group?.members ?? []) {
    const books = getCharWorldbookNames(avatar);
    if (books.primary) names.push(books.primary);
    names.push(...books.additional);
  }
  return [...new Set(names)];
}
async function readMentionedIds() {
  const names = clearWorldbookNames();
  const context = tavernContext();
  const mentioned = /* @__PURE__ */ new Set();
  const failed = [];
  const note = (comment) => {
    const matched = matchEntryComment(String(comment ?? ""));
    if (matched?.kind === "structure") mentioned.add(matched.id);
  };
  for (const name of names) {
    try {
      const response = await hostWindow.fetch("/api/worldinfo/get", {
        method: "POST",
        headers: context.getRequestHeaders(),
        body: JSON.stringify({ name }),
        cache: "no-cache"
      });
      if (!response.ok) throw new Error(`服务器返回 ${response.status}`);
      const book = await response.json();
      for (const entry of Object.values(book?.entries ?? {})) note(entry?.comment);
      for (const entry of await getWorldbook(name)) note(entry.name);
    } catch (error) {
      failed.push(name);
      console.warn(`[GVU] 读取世界书“${name}”失败`, error);
    }
  }
  return { names, mentioned, failed };
}
async function listStoredIds() {
  const chatKey = currentChatKey();
  let check;
  let blocked = null;
  try {
    check = await readMentionedIds();
    if (check.failed.length > 0) blocked = `读取世界书“${check.failed.join("、")}”失败，无法确认哪些 ID 已取消挂载`;
  } catch (error) {
    check = { mentioned: /* @__PURE__ */ new Set() };
    blocked = `无法读取绑定的世界书：${error.message}`;
  }
  if (currentChatKey() !== chatKey) throw new Error("聊天已切换，请重新打开");
  const ids = [...countRegisteredIds(tavernContext().chat)].map(([id, floors]) => ({ id, floors, active: check.mentioned.has(id) }));
  return { ids, blocked, unsaved: [...state.pendingClear.get(chatKey)?.keys() ?? []] };
}
function chatLocator() {
  const context = tavernContext();
  const chatId = context.getCurrentChatId();
  if (context.groupId) return ["/api/chats/group/get", { id: chatId }];
  const character = context.characters?.[context.characterId];
  return ["/api/chats/get", { ch_name: character?.name, file_name: chatId, avatar_url: character?.avatar }];
}
async function savedChatHasNone([url, body], ids) {
  const context = tavernContext();
  const response = await hostWindow.fetch(url, { method: "POST", headers: context.getRequestHeaders(), body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`读取聊天返回 ${response.status}`);
  const lines = await response.json();
  if (!Array.isArray(lines) || lines.length < 2) throw new Error("服务器上的聊天为空");
  const remaining = countRegisteredIds(lines);
  return ids.every((id) => !remaining.has(id));
}
async function saveClearedChat(chatKey, locator, ids) {
  const context = tavernContext();
  let lastError = null;
  for (let attempt = 0; attempt < CLEAR_SAVE_ATTEMPTS; attempt += 1) {
    if (currentChatKey() !== chatKey) break;
    try {
      await context.saveChat();
      if (await savedChatHasNone(locator, ids)) return true;
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError) console.warn("[GVU] 清除后保存聊天失败", lastError);
  return false;
}
async function clearStoredIds(ids, chatKey) {
  const version = state.worldinfoVersion;
  const check = await readMentionedIds();
  if (currentChatKey() !== chatKey) throw new Error("聊天已切换，请重新选择");
  if (state.worldinfoVersion !== version) throw new Error("核对期间有世界书被保存，请再试一次");
  if (check.failed.length > 0) throw new Error(`读取世界书“${check.failed.join("、")}”失败，无法确认 ID 是否已取消挂载`);
  if (!sameList(check.names, clearWorldbookNames())) throw new Error("世界书的挂载状态在核对期间有变化，请再试一次");
  if (isGenerating()) throw new Error("正在生成回复，请在生成结束后再清除");
  const active = ids.filter((id) => check.mentioned.has(id));
  if (active.length > 0) throw new Error(`${active.join("、")} 仍出现在生效的世界书中，请先取消挂载`);
  const locator = chatLocator();
  const changed = clearRegisteredIds(tavernContext().chat, ids);
  if (state.round?.chatKey === chatKey) for (const id of ids) state.round.decls.delete(id);
  for (const id of ids) state.decls.delete(id);
  void refreshChat();
  const seq = ++state.clearSeq;
  const pending = state.pendingClear.get(chatKey) ?? /* @__PURE__ */ new Map();
  for (const id of ids) pending.set(id, seq);
  state.pendingClear.set(chatKey, pending);
  const unsaved = [...pending.keys()];
  const saved = await saveClearedChat(chatKey, locator, unsaved);
  if (saved) {
    for (const [id, owner] of pending) if (owner <= seq) pending.delete(id);
    if (pending.size === 0 && state.pendingClear.get(chatKey) === pending) state.pendingClear.delete(chatKey);
  }
  return { changed, saved };
}
async function retryClearSave(chatKey) {
  const ids = [...state.pendingClear.get(chatKey)?.keys() ?? []];
  if (ids.length === 0 || currentChatKey() !== chatKey) throw new Error("聊天已切换，请重新打开");
  return (await clearStoredIds(ids, chatKey)).saved;
}
function assertIdle() {
  if (isGenerating()) throw new Error("正在生成回复，请在生成结束后再试");
  if (state.declsChat !== currentChatKey()) throw new Error("世界书尚未读取完成，请稍后再试");
}
async function replayFloors(start) {
  assertIdle();
  const chatKey = currentChatKey();
  const scan = await scanWorldbooks();
  if (scan.seq !== state.scanSeq || currentChatKey() !== chatKey) throw new Error("聊天已切换，请重试");
  assertIdle();
  const last = lastMessageId();
  if (last < 0) throw new Error("当前聊天没有楼层");
  if (!Number.isInteger(start) || start < 0 || start > last) throw new Error(`楼层应在 0 到 ${last} 之间`);
  let floors = 0;
  for (let floor = start; floor <= last; floor += 1) {
    if (!isAssistantFloor(floor)) {
      withFloorCache(() => refreshCopies(floor));
      continue;
    }
    withFloorCache(() => settleFloor(floor, state.decls));
    renderDisplay(floor);
    floors += 1;
  }
  await tavernContext().saveChat();
  return { floors };
}
function refreshCopies(floor) {
  const variables = readFloorVariables(floor);
  const updates = [...state.decls.values()].filter((decl) => ownRecord(variables, decl.id)).map((decl) => [decl.id, parentBase(decl, floor)]);
  if (updates.length === 0) return;
  updateVariablesWith(
    (current) => {
      for (const [id, data] of updates) current[id] = data;
      return current;
    },
    { type: "message", message_id: floor }
  );
  state.floorCache?.delete(floor);
}
async function clearOldFloors() {
  assertIdle();
  const recent = [];
  for (let floor = lastMessageId(); floor >= 0 && recent.length < 2; floor -= 1) {
    if (Object.keys(readFloorVariables(floor)[REGISTRY_KEY] ?? {}).length > 0) recent.push(floor);
  }
  if (recent.length < 2) return { changed: 0, keptFrom: null };
  const changed = clearRegisteredIds(tavernContext().chat, null, recent[1]);
  if (changed > 0) await tavernContext().saveChat();
  return { changed, keptFrom: recent[1] };
}
async function reloadInitialData() {
  if (isGenerating()) throw new Error("正在生成回复，请在生成结束后再试");
  const chatKey = currentChatKey();
  state.reported.clear();
  const scan = await scanWorldbooks();
  if (scan.seq !== state.scanSeq || currentChatKey() !== chatKey) throw new Error("聊天已切换，请重试");
  const initialized = initializeMissing(scan.decls, lastMessageId());
  if (initialized.length > 0) await tavernContext().saveChat();
  renderAllDisplays();
  return { loaded: [...scan.decls.keys()], initialized, problems: scan.problems };
}
function ensureStyle() {
  if ($(`#${STYLE_ID}`).length > 0) return;
  $("head").append(
    $("<style>", { id: STYLE_ID }).text(`
.${DISPLAY_CLASS} { margin-top: 6px; font-size: 0.85em; opacity: 0.85; }
.${DISPLAY_CLASS} summary { cursor: pointer; user-select: none; }
.${DISPLAY_CLASS} pre { margin: 4px 0 0; white-space: pre-wrap; word-break: break-all; font-size: 0.95em; }
`)
  );
}
function renderDisplay(messageId) {
  const container = retrieveDisplayedMessage(messageId);
  if (container.length === 0) return;
  container.siblings(`.${DISPLAY_CLASS}`).remove();
  if (!isDataDisplayOn() || !isAssistantFloor(messageId) || state.declsChat !== currentChatKey()) return;
  const variables = readFloorVariables(messageId);
  const sections = [];
  for (const decl of state.decls.values()) {
    const record = ownRecord(variables, decl.id);
    if (record) sections.push([`[${decl.id}]`, ...renderData(decl.schema, record.data)].join("\n"));
  }
  if (sections.length === 0) return;
  ensureStyle();
  const details = $("<details>", { class: DISPLAY_CLASS }).append($("<summary>").text("GVU")).append($("<pre>").text(sections.join("\n\n")));
  container.after(details);
}
var isDataDisplayOn = () => getVariables({ type: "script" })?.[DISPLAY_SETTING_KEY] === true;
function setDataDisplay(on) {
  updateVariablesWith(
    (variables) => {
      variables[DISPLAY_SETTING_KEY] = on;
      return variables;
    },
    { type: "script" }
  );
  renderAllDisplays();
}
function renderAllDisplays() {
  $("#chat > .mes").each((_index, element) => {
    const messageId = Number($(element).attr("mesid"));
    if (Number.isInteger(messageId)) renderDisplay(messageId);
  });
}
function guarded(name, handler) {
  return async (...args) => {
    try {
      await handler(...args);
    } catch (error) {
      console.error(`[GVU] ${name} 处理失败`, error);
      notifier?.error(`${name} 处理失败：${error.message}`, "GVU");
    }
  };
}
function onSwipeDeleted({ messageId, swipeId }) {
  const round = state.round;
  if (round?.target && round.chatKey === currentChatKey() && targetFloorOf(round) === messageId) {
    if (swipeId < round.swipeId) round.swipeId -= 1;
    else if (swipeId === round.swipeId) round.lost = true;
  }
  const message = tavernContext().chat[messageId];
  if (message && Array.isArray(message.swipes) && message.mes !== message.swipes[message.swipe_id ?? 0]) return;
  recheckFloor(messageId);
}
eventOn(tavern_events.GENERATION_AFTER_COMMANDS, guarded("生成前准备", onGenerationAfterCommands));
eventOn(tavern_events.CHAT_COMPLETION_PROMPT_READY, stripPlaceholdersFromChat);
eventOn(tavern_events.GENERATE_AFTER_COMBINE_PROMPTS, stripPlaceholdersFromText);
eventOn(tavern_events.GENERATION_ENDED, guarded("生成结束", onGenerationFinished));
eventOn(tavern_events.GENERATION_STOPPED, guarded("生成停止", onGenerationStopped));
eventOn(tavern_events.MESSAGE_RECEIVED, guarded("结算更新块", onMessageReceived));
eventOn(tavern_events.MESSAGE_SWIPED, guarded("重算楼层", (messageId) => recheckFloor(Number(messageId))));
eventOn(tavern_events.MESSAGE_UPDATED, guarded("重算楼层", (messageId) => recheckFloor(Number(messageId))));
eventOn(tavern_events.MESSAGE_SWIPE_DELETED, guarded("删除候选", onSwipeDeleted));
eventOn(
  tavern_events.WORLDINFO_UPDATED,
  guarded("世界书更新", () => {
    state.worldinfoVersion += 1;
  })
);
eventOn(tavern_events.CHARACTER_MESSAGE_RENDERED, guarded("显示数据", (messageId) => renderDisplay(messageId)));
eventOn(tavern_events.MORE_MESSAGES_LOADED, guarded("显示数据", renderAllDisplays));
var refreshChat = guarded("切换聊天", async () => {
  const chatKey = currentChatKey();
  const scan = await scanWorldbooks();
  if (scan.seq !== state.scanSeq || currentChatKey() !== chatKey) return;
  if (!isGenerating()) processTouched();
  recheckFloor(lastMessageId());
  if (!isGenerating()) initializeMissing(scan.decls, lastMessageId());
  renderAllDisplays();
});
eventOn(tavern_events.CHAT_CHANGED, refreshChat);
refreshChat();
var PACKAGE_CSS = `
.gvu-overlay {
  /* 显式给出视口尺寸：SillyTavern 移动端布局下 inset: 0 得到的高度为 0 */
  position: fixed; top: 0; left: 0; width: 100vw; height: 100dvh; z-index: 9999;
  display: grid; place-items: center; padding: 16px;
  background: rgb(0 0 0 / 0.5);
  opacity: 0; transition: opacity 0.18s ease;
}
.gvu-overlay.is-open { opacity: 1; }

.gvu-panel {
  --gvu-fg: var(--SmartThemeBodyColor, #dcdcd2);
  /* 强调色和状态色上的文字用面板底色：主题保证它们在底色上可读，反过来同样可读 */
  --gvu-bg: rgb(from var(--SmartThemeBlurTintColor, #1c1c1e) r g b / 1);
  --gvu-accent: var(--SmartThemeQuoteColor, #e18a24);
  --gvu-line: color-mix(in srgb, var(--gvu-fg) 11%, transparent);
  --gvu-soft: color-mix(in srgb, var(--gvu-fg) 5%, transparent);
  --gvu-softer: color-mix(in srgb, var(--gvu-fg) 8%, transparent);
  --gvu-muted: color-mix(in srgb, var(--gvu-fg) 58%, transparent);
  --gvu-tint: color-mix(in srgb, var(--gvu-accent) 14%, transparent);
  --gvu-ok: #3fb950; --gvu-warn: #d29922; --gvu-err: #f85149;
  --gvu-ease: cubic-bezier(0.2, 0.8, 0.2, 1);
  position: relative;
  width: min(800px, 100%); height: min(86vh, 680px);
  display: flex; flex-direction: column; overflow: hidden;
  color: var(--gvu-fg);
  /* 不透明：背后的聊天透出来会干扰阅读 */
  background: var(--gvu-bg);
  border: 1px solid var(--gvu-line); border-radius: 18px;
  box-shadow: 0 30px 80px -20px rgb(0 0 0 / 0.55), 0 2px 6px rgb(0 0 0 / 0.18);
  font-size: calc(var(--mainFontSize, 15px) * 0.94); line-height: 1.5;
  transform: scale(0.97) translateY(6px); transition: transform 0.22s var(--gvu-ease);
  outline: none;
}
.gvu-overlay.is-open .gvu-panel { transform: none; }
.gvu-panel *, .gvu-panel *::before, .gvu-panel *::after { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
.gvu-panel ::selection { background: var(--gvu-tint); }
.gvu-panel button { font: inherit; color: inherit; }
.gvu-panel :focus { outline: none; }
.gvu-panel :focus-visible { outline: none; box-shadow: 0 0 0 2px color-mix(in srgb, var(--gvu-fg) 35%, transparent); }

.gvu-head { display: flex; align-items: center; gap: 14px; padding: 14px 14px 14px 22px; border-bottom: 1px solid var(--gvu-line); }
.gvu-title { font-weight: 650; letter-spacing: 0.01em; margin-right: auto; white-space: nowrap; }
.gvu-icon-btn {
  display: grid; place-items: center; width: 30px; height: 30px; flex: none;
  border: 0; border-radius: 8px; background: none; color: var(--gvu-muted); cursor: pointer;
  transition: background 0.15s, color 0.15s;
}
.gvu-icon-btn:hover { background: var(--gvu-soft); color: var(--gvu-fg); }

.gvu-seg { position: relative; display: inline-flex; gap: 2px; padding: 3px; border-radius: 10px; background: var(--gvu-soft); }
.gvu-seg-pill {
  position: absolute; top: 0; left: 0; border-radius: 7px;
  background: color-mix(in srgb, var(--gvu-fg) 11%, transparent);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.18);
  transition: transform 0.24s var(--gvu-ease), width 0.24s var(--gvu-ease), height 0.24s var(--gvu-ease);
  pointer-events: none;
}
.gvu-seg-pill.no-anim { transition: none; }
.gvu-seg-btn {
  position: relative; z-index: 1; border: 0; background: none; cursor: pointer;
  padding: 4px 14px; border-radius: 7px; color: var(--gvu-muted); white-space: nowrap;
  transition: color 0.15s;
}
.gvu-seg-btn[aria-pressed="true"] { color: var(--gvu-fg); }
.gvu-seg-btn:disabled { opacity: 0.38; cursor: default; }
.gvu-seg-btn small { display: block; font-size: 0.8em; color: var(--gvu-muted); overflow: hidden; text-overflow: ellipsis; }
.gvu-seg.is-small .gvu-seg-btn { padding: 2px 10px; font-size: 0.88em; }
.gvu-seg.is-cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); width: 100%; gap: 4px; padding: 4px; border-radius: 12px; }
.gvu-seg.is-cards .gvu-seg-btn { text-align: left; padding: 9px 12px; border-radius: 9px; }
.gvu-seg.is-cards .gvu-seg-pill { border-radius: 9px; background: var(--gvu-tint); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--gvu-accent) 45%, transparent); }

.gvu-body { flex: 1; overflow: auto; padding: 20px 22px 24px; overscroll-behavior: contain; }
.gvu-foot { display: flex; align-items: center; gap: 10px; min-height: 60px; padding: 12px 14px 12px 22px; border-top: 1px solid var(--gvu-line); }
.gvu-foot:empty { display: none; }
.gvu-foot-info { margin-right: auto; color: var(--gvu-muted); font-size: 0.9em; }
.gvu-foot-info.is-warn { color: var(--gvu-warn); }
.gvu-stage { min-height: 100%; display: flex; flex-direction: column; }
.gvu-stage > .gvu-drop { flex: 1; }
.gvu-stage.is-enter { animation: gvu-fade 0.2s ease both; }
@keyframes gvu-fade { from { opacity: 0; } to { opacity: 1; } }

.gvu-btn {
  display: inline-flex; align-items: center; gap: 7px; height: 34px; padding: 0 16px;
  border: 1px solid var(--gvu-line); border-radius: 9px; background: var(--gvu-soft); cursor: pointer;
  white-space: nowrap; transition: background 0.15s, filter 0.15s, opacity 0.15s;
}
.gvu-btn:hover { background: var(--gvu-softer); }
.gvu-btn.is-primary { border-color: transparent; background: var(--gvu-accent); color: var(--gvu-bg); font-weight: 600; }
.gvu-btn.is-primary:hover { filter: brightness(1.08); }
.gvu-btn.is-ghost { border-color: transparent; background: none; color: var(--gvu-muted); }
.gvu-btn.is-ghost:hover { color: var(--gvu-fg); background: var(--gvu-soft); }
.gvu-btn.is-danger { border-color: transparent; background: var(--gvu-err); color: var(--gvu-bg); font-weight: 600; }
.gvu-btn.is-danger:hover { filter: brightness(1.08); }
.gvu-btn.is-small { height: 28px; padding: 0 10px; font-size: 0.88em; }
.gvu-btn:disabled { opacity: 0.4; cursor: default; filter: none; }

.gvu-label { display: block; margin: 0 0 6px; font-size: 0.78em; letter-spacing: 0.06em; color: var(--gvu-muted); }
.gvu-section + .gvu-section { margin-top: 24px; }
.gvu-input {
  width: 100%; height: 36px; padding: 0 11px; border-radius: 9px;
  border: 1px solid transparent; background: var(--gvu-soft); color: inherit; font: inherit;
  transition: border-color 0.15s, background 0.15s;
}
.gvu-input::placeholder { color: var(--gvu-muted); }
.gvu-input:focus { border-color: color-mix(in srgb, var(--gvu-fg) 26%, transparent); background: var(--gvu-softer); box-shadow: none; }
.gvu-meta { display: grid; grid-template-columns: minmax(0, 1fr) 120px 170px; gap: 12px; margin-bottom: 22px; }
.gvu-meta .gvu-input.is-title { font-size: 1.12em; font-weight: 600; }

.gvu-cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; }
.gvu-col { display: flex; flex-direction: column; min-width: 0; border: 1px solid var(--gvu-line); border-radius: 14px; overflow: hidden; }
.gvu-col-head { display: flex; align-items: center; gap: 8px; padding: 12px 14px 8px; }
.gvu-col-title { font-weight: 600; }
.gvu-count { min-width: 20px; height: 20px; padding: 0 6px; border-radius: 999px; display: inline-grid; place-items: center; font-size: 0.75em; background: var(--gvu-soft); color: var(--gvu-muted); transition: background 0.15s, color 0.15s; }
.gvu-count.is-on { background: var(--gvu-accent); color: var(--gvu-bg); }
.gvu-search { position: relative; padding: 0 10px 8px; }
.gvu-search i { position: absolute; left: 21px; top: 50%; transform: translateY(calc(-50% - 4px)); font-size: 0.8em; color: var(--gvu-muted); pointer-events: none; }
.gvu-search .gvu-input { height: 32px; padding-left: 30px; font-size: 0.92em; }
.gvu-rows { height: 268px; overflow: auto; padding: 0 6px 8px; border-top: 1px solid var(--gvu-line); padding-top: 6px; }
.gvu-group { padding: 10px 10px 4px; font-size: 0.74em; letter-spacing: 0.06em; color: var(--gvu-muted); }
.gvu-row {
  display: flex; align-items: center; gap: 10px; padding: 7px 10px; border-radius: 9px;
  cursor: pointer; user-select: none; transition: background 0.12s;
}
.gvu-row:hover { background: var(--gvu-soft); }
.gvu-row.is-on { background: var(--gvu-tint); }
.gvu-row[hidden] { display: none; }
.gvu-check {
  width: 17px; height: 17px; flex: none; border-radius: 50%;
  display: grid; place-items: center; font-size: 9px; color: transparent;
  border: 1.5px solid color-mix(in srgb, var(--gvu-fg) 32%, transparent);
  transition: background 0.15s, border-color 0.15s, color 0.15s;
}
.gvu-row.is-on .gvu-check { background: var(--gvu-accent); border-color: var(--gvu-accent); color: var(--gvu-bg); }
.gvu-row.is-disabled { cursor: default; opacity: 0.55; }
.gvu-row.is-disabled:hover { background: none; }
.gvu-row-meta { flex: none; font-size: 0.85em; color: var(--gvu-muted); }
.gvu-row-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gvu-tools { border: 1px solid var(--gvu-line); border-radius: 14px; overflow: hidden; }
.gvu-tool { display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 8px 10px 8px 14px; }
.gvu-tool + .gvu-tool { border-top: 1px solid var(--gvu-line); }
.gvu-tools.is-list { padding: 6px; }
.gvu-tool-name { flex: 1; min-width: 0; }
.gvu-tool .gvu-input { width: 96px; height: 28px; font-size: 0.88em; }
/* 去掉数字框的原生步进箭头，直接输入 */
.gvu-input[type='number'] { -moz-appearance: textfield; appearance: textfield; }
.gvu-input[type='number']::-webkit-inner-spin-button,
.gvu-input[type='number']::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
.gvu-empty { display: grid; place-items: center; gap: 10px; padding: 36px 12px; color: var(--gvu-muted); text-align: center; }
.gvu-empty i { font-size: 1.6em; opacity: 0.6; }

.gvu-pairs { display: grid; gap: 10px; }
.gvu-pair { padding: 12px 14px; border: 1px solid var(--gvu-line); border-radius: 12px; }
.gvu-pair-name { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; font-weight: 600; }
.gvu-pair-name i, .gvu-item-icon { color: var(--gvu-muted); }
.gvu-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.gvu-chip {
  display: inline-flex; align-items: center; gap: 6px; padding: 3px 11px; border-radius: 999px;
  border: 1px solid var(--gvu-line); background: none; font-size: 0.88em; cursor: pointer;
  transition: background 0.15s, border-color 0.15s, color 0.15s;
}
.gvu-chip:hover { background: var(--gvu-soft); }
.gvu-chip.is-on { background: var(--gvu-tint); border-color: color-mix(in srgb, var(--gvu-accent) 50%, transparent); }
.gvu-chip.is-static { cursor: default; }
.gvu-chip.is-static:hover { background: none; }
.gvu-chip.is-gone { color: var(--gvu-muted); text-decoration: line-through; }

.gvu-drop {
  display: grid; place-content: center; justify-items: center; gap: 10px; min-height: 100%; padding: 48px 20px; text-align: center; cursor: pointer;
  border: 1.5px dashed color-mix(in srgb, var(--gvu-fg) 22%, transparent); border-radius: 16px;
  transition: border-color 0.15s, background 0.15s;
}
.gvu-drop:hover, .gvu-drop.is-over { border-color: var(--gvu-accent); background: color-mix(in srgb, var(--gvu-accent) 6%, transparent); }
.gvu-drop i { margin-bottom: 6px; font-size: 2.2em; color: var(--gvu-accent); }
.gvu-drop strong { font-weight: 600; }
.gvu-drop span { color: var(--gvu-muted); font-size: 0.88em; }

.gvu-pkg-head { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 22px; }
.gvu-pkg-name { font-size: 1.25em; font-weight: 650; line-height: 1.3; }
.gvu-pkg-meta { color: var(--gvu-muted); font-size: 0.9em; }
.gvu-pkg-head > div { flex: 1; min-width: 0; }

.gvu-items { border: 1px solid var(--gvu-line); border-radius: 14px; }
.gvu-item { padding: 12px 14px; }
.gvu-item + .gvu-item { border-top: 1px solid var(--gvu-line); }
.gvu-item-main { display: flex; align-items: center; gap: 12px; }
.gvu-item-icon { width: 18px; text-align: center; flex: none; }
.gvu-item-text { flex: 1; min-width: 0; }
.gvu-item-name { font-weight: 550; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gvu-item-sub { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 3px; color: var(--gvu-muted); font-size: 0.86em; }
.gvu-item-side { display: flex; align-items: center; gap: 8px; flex: none; }
.gvu-raw { margin: 10px 0 0 30px; max-height: 240px; overflow: auto; padding: 10px 12px; border-radius: 10px; background: var(--gvu-soft); font-family: var(--monoFontFamily, monospace); font-size: 0.8em; white-space: pre-wrap; word-break: break-all; }
.gvu-raw[hidden] { display: none; }
.gvu-chevron { transition: transform 0.2s var(--gvu-ease); font-size: 0.8em; }
.gvu-btn[aria-expanded="true"] .gvu-chevron { transform: rotate(180deg); }

.gvu-badge { display: inline-flex; align-items: center; gap: 5px; padding: 1px 8px; border-radius: 999px; font-size: 0.82em; background: var(--gvu-soft); color: var(--gvu-muted); white-space: nowrap; }
.gvu-badge.is-warn { background: color-mix(in srgb, var(--gvu-warn) 16%, transparent); color: var(--gvu-warn); }
.gvu-badge.is-ok { background: color-mix(in srgb, var(--gvu-ok) 15%, transparent); color: var(--gvu-ok); }
.gvu-badge.is-err { background: color-mix(in srgb, var(--gvu-err) 15%, transparent); color: var(--gvu-err); }

.gvu-callout { display: flex; gap: 10px; padding: 12px 14px; border-radius: 12px; background: var(--gvu-soft); font-size: 0.9em; }
.gvu-callout > i { margin-top: 3px; color: var(--gvu-muted); }
.gvu-callout ul { margin: 0; padding-left: 1.1em; }
.gvu-callout li + li { margin-top: 2px; }
.gvu-callout.is-warn { background: color-mix(in srgb, var(--gvu-warn) 10%, transparent); }
.gvu-callout.is-warn > i { color: var(--gvu-warn); }
.gvu-callout.is-err { background: color-mix(in srgb, var(--gvu-err) 10%, transparent); }
.gvu-callout.is-err > i { color: var(--gvu-err); }
.gvu-callout + .gvu-callout { margin-top: 10px; }

.gvu-dd { position: relative; }
.gvu-dd-list {
  position: absolute; right: 0; top: calc(100% + 4px); z-index: 2; min-width: 240px; max-width: 360px; padding: 4px;
  border: 1px solid var(--gvu-line); border-radius: 10px; background: rgb(from var(--SmartThemeBlurTintColor, #1c1c1e) r g b / 0.98);
  backdrop-filter: blur(24px); box-shadow: 0 12px 32px -8px rgb(0 0 0 / 0.45);
  opacity: 0; transform: translateY(-4px); pointer-events: none; visibility: hidden;
  transition: opacity 0.15s, transform 0.15s var(--gvu-ease), visibility 0s 0.15s;
}
.gvu-dd.is-open .gvu-dd-list { opacity: 1; transform: none; pointer-events: auto; visibility: visible; transition-delay: 0s; }
.gvu-dd-option { display: block; width: 100%; padding: 7px 10px; border: 0; border-radius: 7px; background: none; text-align: left; cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gvu-dd-option:hover { background: var(--gvu-soft); }
.gvu-dd-option[aria-selected="true"] { background: var(--gvu-tint); }

.gvu-record { padding: 16px 18px; border: 1px solid var(--gvu-line); border-radius: 14px; }
.gvu-record + .gvu-record { margin-top: 12px; }
.gvu-record-head { display: flex; align-items: baseline; gap: 10px; margin-bottom: 12px; }
.gvu-record-name { font-weight: 650; font-size: 1.05em; }
.gvu-record-time { margin-left: auto; color: var(--gvu-muted); font-size: 0.85em; white-space: nowrap; }
.gvu-record-line { display: flex; align-items: flex-start; gap: 10px; padding: 6px 0; }
.gvu-record-line > i { width: 18px; margin-top: 4px; text-align: center; color: var(--gvu-muted); }
.gvu-record-line .gvu-chips { margin-top: 6px; }
.gvu-gone { color: var(--gvu-muted); text-decoration: line-through; }

@media (max-width: 640px) {
  .gvu-overlay { padding: 0; align-items: end; }
  .gvu-panel { height: 92vh; border-radius: 18px 18px 0 0; }
  /* 窄屏放不下标题和分页时，分页换到第二行 */
  .gvu-head { padding-left: 16px; flex-wrap: wrap; row-gap: 10px; }
  .gvu-head > .gvu-seg { order: 1; }
  .gvu-body { padding: 16px; }
  .gvu-cols { grid-template-columns: minmax(0, 1fr); }
  .gvu-meta { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .gvu-meta .is-title { grid-column: 1 / -1; }
  .gvu-seg.is-cards { grid-template-columns: minmax(0, 1fr); }
  .gvu-rows { height: 200px; }
}
@media (prefers-reduced-motion: reduce) {
  .gvu-overlay, .gvu-panel, .gvu-seg-pill, .gvu-dd-list, .gvu-chevron { transition: none !important; }
  .gvu-stage.is-enter { animation: none; }
}
/* 不支持相对颜色语法的旧内核里上面的底色整条失效、面板变透明：退回主题原色 */
@supports not (color: rgb(from red r g b)) {
  .gvu-panel { --gvu-bg: var(--SmartThemeBlurTintColor, #1c1c1e); }
  .gvu-dd-list { background: var(--SmartThemeBlurTintColor, #1c1c1e); }
}
`;
var BUTTON_NAME = "GVU 面板";
var PANEL_TITLE = "GlobalVarUpdate";
var INDEX_KEY = "导入记录";
var PACKAGE_STYLE_ID = "gvu-package-style";
var DOWNLOAD_URL_LIFETIME_MS = 6e4;
var PANEL_CLOSE_MS = 200;
var UNSAFE_FILE_CHARS = /[\\/:*?"<>|\u0000-\u001f]/g;
var SAVE_CHECK_INTERVAL_MS = 500;
var SAVE_CHECK_ATTEMPTS = 12;
var PENDING_SAVE_WAIT_MS = 1500;
var PRESET_SETTING_KEYS = {
  openai: ["openai_settings", "openai_setting_names"],
  textgenerationwebui: ["textgenerationwebui_presets", "textgenerationwebui_preset_names"],
  kobold: ["koboldai_settings", "koboldai_setting_names"],
  novel: ["novelai_settings", "novelai_setting_names"]
};
var parentWindow = window.parent;
var parentDocument = parentWindow.document;
var packageNotifier = globalThis.toastr ?? parentWindow.toastr;
var st = () => (globalThis.SillyTavern ?? parentWindow.SillyTavern).getContext();
var reducedMotion = () => parentWindow.matchMedia("(prefers-reduced-motion: reduce)").matches;
function currentLocations() {
  const ctx = st();
  const presetManager = ctx.getPresetManager();
  const presetName = presetManager?.getSelectedPresetName();
  const character = ctx.characterId === void 0 ? null : ctx.characters[ctx.characterId];
  return {
    全局: { 类型: "全局" },
    预设: presetName && isNamedPreset(presetManager, presetName) ? { 类型: "预设", api: presetManager.apiId, 目标: presetName } : null,
    角色: character ? { 类型: "角色", avatar: character.avatar, 目标: character.name } : null
  };
}
function isNamedPreset(presetManager, name) {
  const names = presetManager?.getPresetList()?.preset_names;
  if (!names) return false;
  return Array.isArray(names) ? names.includes(name) : Object.hasOwn(names, name);
}
function locationLabel(location) {
  if (location.类型 === "全局") return "全局";
  if (location.类型 === "预设") return `预设 · ${location.目标}`;
  return `角色 · ${location.目标}`;
}
function readRegexes(location) {
  const ctx = st();
  let scripts;
  if (location.类型 === "全局") scripts = ctx.extensionSettings.regex;
  else if (location.类型 === "预设") {
    scripts = ctx.getPresetManager(location.api)?.readPresetExtensionField({ name: location.目标, path: "regex_scripts" });
  } else scripts = ctx.characters.find((character) => character.avatar === location.avatar)?.data?.extensions?.regex_scripts;
  return Array.isArray(scripts) ? scripts : [];
}
async function writeRegexes(location, scripts) {
  const ctx = st();
  if (location.类型 === "全局") {
    ctx.extensionSettings.regex = scripts;
    ctx.saveSettingsDebounced();
    return;
  }
  if (location.类型 === "预设") {
    const presetManager = ctx.getPresetManager(location.api);
    if (!presetManager) throw new Error(`找不到 ${location.api} 的预设管理`);
    await presetManager.writePresetExtensionField({ name: location.目标, path: "regex_scripts", value: scripts });
    return;
  }
  const host = parentWindow.SillyTavern.getContext();
  const index = host.characters.findIndex((character) => character.avatar === location.avatar);
  if (index < 0) throw new Error(`找不到角色“${location.目标}”`);
  await host.writeExtensionField(index, "regex_scripts", scripts);
}
async function postJson(url, body) {
  const response = await parentWindow.fetch(url, { method: "POST", headers: st().getRequestHeaders(), body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`${url} 返回 ${response.status}`);
  return response.json();
}
async function fetchCharacterRegexes(avatar) {
  const character = await postJson("/api/characters/get", { avatar_url: avatar });
  if (!character?.data) throw new Error("读取完整角色卡失败");
  const scripts = character.data.extensions?.regex_scripts;
  return Array.isArray(scripts) ? scripts : [];
}
async function readSavedRegexes(location) {
  if (location.类型 === "角色") return fetchCharacterRegexes(location.avatar);
  const saved = await postJson("/api/settings/get", {});
  if (location.类型 === "全局") return JSON.parse(saved.settings)?.extension_settings?.regex ?? [];
  const keys = PRESET_SETTING_KEYS[location.api];
  if (!keys) throw new Error(`无法从服务器读回 ${location.api} 的预设`);
  const index = saved[keys[1]]?.indexOf(location.目标) ?? -1;
  if (index < 0) throw new Error(`服务器上没有预设“${location.目标}”`);
  const preset = saved[keys[0]][index];
  const scripts = (typeof preset === "string" ? JSON.parse(preset) : preset)?.extensions?.regex_scripts;
  return Array.isArray(scripts) ? scripts : [];
}
var sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
var loadRegexes = (location) => readSavedRegexes(location);
function pageMatchesServer(location, server) {
  return location.类型 === "角色" || sameJson(readRegexes(location), server);
}
var sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitForSavedRegexes(location, expected) {
  let saved = [];
  for (let attempt = 0; attempt < SAVE_CHECK_ATTEMPTS; attempt += 1) {
    saved = await readSavedRegexes(location);
    if (sameJson(saved, expected)) break;
    await sleep(SAVE_CHECK_INTERVAL_MS);
  }
  return saved;
}
function isLocationAllowed(location) {
  const settings = st().extensionSettings;
  if (location.类型 === "全局") return true;
  if (location.类型 === "预设") return Boolean(settings.preset_allowed_regex?.[location.api]?.includes(location.目标));
  return Boolean(settings.character_allowed_regex?.includes(location.avatar));
}
function readIndex() {
  const records = getVariables({ type: "script" })?.[INDEX_KEY];
  return records && typeof records === "object" ? records : {};
}
function updateRecord(packageName, mutate) {
  updateVariablesWith(
    (variables) => {
      const records = { ...variables[INDEX_KEY] ?? {} };
      records[packageName] = mutate(structuredClone(Object.hasOwn(records, packageName) ? records[packageName] : {}));
      variables[INDEX_KEY] = records;
      return variables;
    },
    { type: "script" }
  );
}
async function serverWorldNames() {
  const saved = await postJson("/api/settings/get", {});
  return Array.isArray(saved.world_names) ? saved.world_names : [];
}
var readBook = (name) => postJson("/api/worldinfo/get", { name });
function planBooks(pkg, names) {
  const existing = new Map(names.map((name) => [nameKey(name), name]));
  const taken = /* @__PURE__ */ new Set([...existing.keys(), ...pkg.世界书.map((book) => nameKey(book.名称))]);
  return pkg.世界书.map((book) => {
    const current = existing.get(nameKey(book.名称));
    const rename = current ? claimFreeName(book.名称, taken, (candidate) => !fileNameProblem(candidate, { reserveSuffix: false })) : null;
    return { 原名: book.名称, 内容: book.内容, 配对: book.正则, existing: current, rename, choice: current && !rename ? "overwrite" : "rename" };
  });
}
function planRegexes(pkg, target) {
  const taken = /* @__PURE__ */ new Set([...target.map((script) => nameKey(script.scriptName ?? "")), ...pkg.正则.map((regex) => nameKey(regex.scriptName))]);
  return pkg.正则.map((regex) => {
    const matches = target.flatMap(
      (script, index) => script.scriptName === regex.scriptName ? [{ script, position: index + 1, uniqueId: typeof script.id === "string" && script.id !== "" && target.filter((other) => other.id === script.id).length === 1 }] : []
    );
    const rename = matches.length > 0 ? claimFreeName(regex.scriptName, taken) : null;
    return { 原名: regex.scriptName, regex, matches, rename, choice: matches.length > 0 && !rename ? "overwrite" : "rename", matchIndex: 0 };
  });
}
var isOverwrite = (item) => item.choice === "overwrite" && (item.existing || item.matches?.length > 0);
function finalBookName(item) {
  if (!item.existing) return item.原名;
  return item.choice === "overwrite" ? item.existing : item.rename;
}
function finalRegexName(item) {
  if (item.matches.length === 0) return item.原名;
  return item.choice === "overwrite" ? item.matches[item.matchIndex].script.scriptName : item.rename;
}
function toPlan(bookItems, regexItems, regexBaseline) {
  const ctx = st();
  return {
    notices: /* @__PURE__ */ new Set(),
    /** 预览时目标位置的整组正则；写入时目标须仍是这个样子，或是上次写入后的样子 */
    regexBaseline: structuredClone(regexBaseline),
    regexWritten: null,
    books: bookItems.map((item) => ({
      原名: item.原名,
      内容: item.内容,
      覆盖: isOverwrite(item),
      // 被覆盖的世界书在预览时的内容：写入和重试前据此判断它是否在别处被改过
      基线: isOverwrite(item) ? item.基线 : void 0,
      名称: finalBookName(item),
      状态: "未写入"
    })),
    regexes: regexItems.map((item) => {
      const match = isOverwrite(item) ? item.matches[item.matchIndex] : null;
      return {
        原名: item.原名,
        regex: item.regex,
        覆盖: Boolean(match),
        id: match?.uniqueId ? match.script.id : ctx.uuidv4(),
        original: match ? structuredClone(match.script) : null,
        position: match ? match.position - 1 : -1,
        名称: finalRegexName(item),
        状态: "未写入"
      };
    })
  };
}
var mark = (item, 状态, 错误 = null) => Object.assign(item, { 状态, 错误 });
async function refreshWorldbookPage(plan, name, saved) {
  try {
    const moduleUrl = new URL("scripts/world-info.js", parentDocument.baseURI).href;
    const worldInfo = await new parentWindow.Function("url", "return import(url)")(moduleUrl);
    if (saved) {
      if (worldInfo.worldInfoCache?.has(name)) worldInfo.worldInfoCache.set(name, structuredClone(saved));
    } else worldInfo.worldInfoCache?.delete(name);
    st().reloadWorldInfoEditor?.(name);
  } catch (error) {
    plan.notices.add(`世界书“${name}”的页面缓存未能刷新，请刷新页面后再编辑它：${error.message}`);
  }
}
function recordSafely(plan, packageName, mutate) {
  try {
    updateRecord(packageName, mutate);
  } catch (error) {
    plan.notices.add(`导入记录未能更新：${error.message}`);
  }
}
async function bookOnServer(name) {
  return (await serverWorldNames()).includes(name) ? readBook(name) : null;
}
async function targetState(name) {
  const names = await serverWorldNames();
  const current = names.includes(name) ? await readBook(name) : null;
  return { current, clash: !current && names.some((other) => nameKey(other) === nameKey(name)) };
}
async function writeBook(plan, book) {
  let current;
  let clash;
  try {
    ({ current, clash } = await targetState(book.名称));
  } catch (error) {
    mark(book, book.状态 === "未确认" ? "未确认" : "未写入", `读取目标失败：${error.message}`);
    return;
  }
  if (clash) {
    mark(book, "未写入", "已有名称只差大小写或重音的世界书，未写入");
    return;
  }
  if (!(current && sameJson(current, book.内容))) {
    if (book.覆盖 ? !current || !sameJson(current, book.基线) : current) {
      mark(book, "未写入", book.覆盖 ? "目标世界书已在别处修改或删除，未覆盖" : "已有同名世界书，未写入");
      return;
    }
    try {
      await postJson("/api/worldinfo/edit", { name: book.名称, data: book.内容 });
    } catch (error) {
      console.warn("[GVU] 写入世界书的请求失败", error);
    }
  }
  let saved = null;
  try {
    saved = await bookOnServer(book.名称);
    if (saved && sameJson(saved, book.内容) && book.覆盖) {
      await sleep(PENDING_SAVE_WAIT_MS);
      saved = await bookOnServer(book.名称);
    }
  } catch (error) {
    mark(book, "未确认", `读回失败：${error.message}`);
    await refreshWorldbookPage(plan, book.名称, null);
    return;
  }
  if (saved && sameJson(saved, book.内容)) mark(book, "已写入");
  else mark(book, "未确认", saved ? "服务器上的内容与包内不一致，可能被编辑器中尚未保存的修改覆盖" : "未出现在世界书列表中");
  await refreshWorldbookPage(plan, book.名称, saved);
}
function locateRegex(scripts, item, expected) {
  const byId = scripts.flatMap((script, index) => script.id === item.id ? [index] : []);
  if (byId.length > 1) return { error: "目标位置有多条 ID 相同的正则，无法确定写入哪一条" };
  if (byId.length === 1) {
    const current = scripts[byId[0]];
    if (sameJson(current, expected) || item.覆盖 && sameJson(current, item.original)) return { index: byId[0] };
    return { error: "该正则已在别处修改，未覆盖" };
  }
  if (!item.覆盖) return { index: -1 };
  if (sameJson(scripts[item.position], item.original)) return { index: item.position };
  return { error: "要覆盖的正则已被修改或删除" };
}
var expectedRegex = (item) => ({ ...structuredClone(item.regex), id: item.id, scriptName: item.名称 });
async function writeRegexGroup(pkg, plan, pendingItems, location) {
  let items = pendingItems;
  let scripts;
  try {
    scripts = structuredClone(await loadRegexes(location));
  } catch (error) {
    for (const item of items) mark(item, item.状态 === "未确认" ? "未确认" : "未写入", error.message);
    return;
  }
  if (plan.regexWritten && sameJson(scripts, plan.regexWritten)) {
    for (const item of items) if (scripts.some((script) => sameJson(script, expectedRegex(item)))) confirmRegex(pkg, plan, item);
    items = items.filter((item) => item.状态 !== "已写入");
    if (items.length === 0) return;
  }
  if (!pageMatchesServer(location, scripts)) {
    for (const item of items) mark(item, item.状态 === "未确认" ? "未确认" : "未写入", "本页的正则与服务器上的不一致（可能有尚未保存的修改，或在其他窗口改过），请稍候或刷新页面后重试");
    return;
  }
  if (!sameJson(scripts, plan.regexBaseline) && !(plan.regexWritten && sameJson(scripts, plan.regexWritten))) {
    for (const item of items) {
      if (scripts.some((script) => sameJson(script, expectedRegex(item)))) confirmRegex(pkg, plan, item);
      else mark(item, "未写入", "目标位置的正则在确认后有变化，无法直接重试，请返回重新选择包导入");
    }
    return;
  }
  const before = structuredClone(scripts);
  const writing = [];
  for (const item of items) {
    if (!item.名称) {
      mark(item, "未写入", "没有可用的新名称");
      continue;
    }
    const expected = expectedRegex(item);
    const found = locateRegex(scripts, item, expected);
    if (found.error) {
      mark(item, "未写入", found.error);
      continue;
    }
    if (found.index >= 0) scripts[found.index] = expected;
    else scripts.push(expected);
    writing.push([item, expected]);
  }
  if (writing.length === 0) return;
  let writeError = null;
  try {
    await writeRegexes(location, structuredClone(scripts));
  } catch (error) {
    writeError = error;
  }
  plan.regexWritten = structuredClone(scripts);
  let saved;
  try {
    saved = await waitForSavedRegexes(location, scripts);
  } catch (error) {
    for (const [item] of writing) mark(item, "未确认", error.message);
    return;
  }
  const othersIntact = sameJson(saved, scripts);
  for (const [item, expected] of writing) {
    if (othersIntact && saved.some((script) => sameJson(script, expected))) confirmRegex(pkg, plan, item);
    else if (writeError && sameJson(saved, before)) mark(item, "未写入", writeError.message);
    else if (sameJson(saved, before)) mark(item, "未确认", "服务器上的正则还没有变化，保存可能失败或尚未完成，请稍后重试");
    else mark(item, "未确认", "目标位置的正则与预期不一致");
  }
}
function confirmRegex(pkg, plan, item) {
  mark(item, "已写入");
  recordSafely(plan, pkg.名称, (record) => ({ ...record, 正则: { ...record.正则, [item.原名]: { 名称: item.名称, id: item.id } } }));
}
async function writePending(pkg, plan, location) {
  const books = plan.books.filter((item) => item.状态 !== "已写入");
  for (const book of books) {
    await writeBook(plan, book);
    if (book.状态 !== "已写入") continue;
    const paired = pkg.世界书.find((item) => item.名称 === book.原名).正则;
    recordSafely(plan, pkg.名称, (record) => ({ ...record, 世界书: { ...record.世界书, [book.原名]: { 名称: book.名称, 正则: paired } } }));
  }
  if (books.length > 0) {
    try {
      await st().updateWorldInfoList();
    } catch (error) {
      plan.notices.add(`世界书列表未能刷新，请刷新页面：${error.message}`);
    }
  }
  const regexes = plan.regexes.filter((item) => item.状态 !== "已写入");
  if (regexes.length === 0) return;
  await writeRegexGroup(pkg, plan, regexes, location);
  if (regexes.some((item) => item.状态 === "已写入")) await refreshRegexView(plan, location);
}
var SELF_SYNCED_REGEX_LIST = ".bai-bai-regex-vue-list";
async function refreshRegexView(plan, location) {
  if (parentDocument.body.dataset.generating === "true") {
    plan.notices.add("正则未出现，请在回复生成结束后刷新页面");
    return;
  }
  try {
    await st().reloadCurrentChat();
  } catch (error) {
    console.warn("[GVU] 导入正则后重新载入聊天失败", error);
    plan.notices.add("正则未出现，请刷新页面");
    return;
  }
  if (location.类型 !== "角色" && parentDocument.querySelector(SELF_SYNCED_REGEX_LIST)) plan.notices.add("正则未出现，请刷新页面");
}
function h(tag, props, ...children) {
  const node = $(parentDocument.createElement(tag));
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === void 0 || value === null || value === false) continue;
    if (key === "class") node.addClass(value);
    else if (key.startsWith("on")) node.on(key.slice(2), value);
    else node.attr(key, value === true ? "" : String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child === void 0 || child === null || child === false || child === "") continue;
    node.append(typeof child === "string" || typeof child === "number" ? parentDocument.createTextNode(String(child)) : child);
  }
  return node;
}
var icon = (name) => h("i", { class: `fa-solid fa-${name}`, "aria-hidden": "true" });
var button = (label, { kind = "", onclick, disabled = false, iconName } = {}) => h("button", { type: "button", class: `gvu-btn ${kind}`, onclick, disabled }, iconName && icon(iconName), label);
var badge = (text, kind = "") => h("span", { class: `gvu-badge ${kind}` }, text);
var callout = (kind, iconName, ...content) => h("div", { class: `gvu-callout ${kind}` }, icon(iconName), h("div", {}, ...content));
var section = (label, ...content) => h("div", { class: "gvu-section" }, label && h("div", { class: "gvu-label" }, label), ...content);
function segmented(options, initial, onChange, kind = "") {
  let current = initial;
  const pill = h("span", { class: "gvu-seg-pill no-anim" });
  const buttons = options.map(
    (option) => h(
      "button",
      { type: "button", class: "gvu-seg-btn", "aria-pressed": String(option.value === current), disabled: option.disabled, onclick: () => select(option.value) },
      option.label,
      option.sub && h("small", {}, option.sub)
    )
  );
  const root = h("div", { class: `gvu-seg ${kind}`, role: "group" }, pill, buttons);
  function place(animate) {
    const active = buttons[options.findIndex((option) => option.value === current)]?.[0];
    if (!active || !active.offsetWidth) return;
    pill.toggleClass("no-anim", !animate || reducedMotion());
    pill.css({ width: active.offsetWidth, height: active.offsetHeight, transform: `translate(${active.offsetLeft}px, ${active.offsetTop}px)` });
  }
  function select(value) {
    if (value === current) return;
    current = value;
    buttons.forEach((element, index) => element.attr("aria-pressed", String(options[index].value === current)));
    place(true);
    onChange(value);
  }
  parentWindow.requestAnimationFrame(() => place(false));
  new parentWindow.ResizeObserver(() => place(false)).observe(root[0]);
  return root;
}
var openDropdown = null;
function dropdown(options, initial, onChange) {
  let current = initial;
  const label = h("span", {}, options[current].label);
  const trigger = button([label, icon("chevron-down").addClass("gvu-chevron")], { kind: "is-small", onclick: () => root.hasClass("is-open") ? close() : open() });
  trigger.attr("aria-haspopup", "listbox");
  const list = h(
    "div",
    { class: "gvu-dd-list", role: "listbox" },
    options.map(
      (option, index) => h("button", { type: "button", class: "gvu-dd-option", role: "option", "aria-selected": String(index === current), onclick: () => pick(index) }, option.label)
    )
  );
  const root = h("div", { class: "gvu-dd" }, trigger, list);
  const onOutside = (event) => {
    if (!root[0].contains(event.target)) close();
  };
  function open() {
    openDropdown?.close();
    root.addClass("is-open");
    trigger.attr("aria-expanded", "true");
    parentDocument.addEventListener("mousedown", onOutside, true);
    openDropdown = { close };
  }
  function close() {
    root.removeClass("is-open");
    trigger.attr("aria-expanded", "false");
    parentDocument.removeEventListener("mousedown", onOutside, true);
    if (openDropdown?.close === close) openDropdown = null;
  }
  function pick(index) {
    current = index;
    label.text(options[index].label);
    list.children().each((i, element) => $(element).attr("aria-selected", String(i === index)));
    close();
    onChange(index);
  }
  return root;
}
function selectRow(name, onToggle) {
  const row = h(
    "div",
    { class: "gvu-row", role: "checkbox", "aria-checked": "false", tabindex: "0", "data-name": name.toLowerCase() },
    h("span", { class: "gvu-check" }, icon("check")),
    h("span", { class: "gvu-row-name", title: name }, name)
  );
  const toggle = () => {
    const on = !row.hasClass("is-on");
    row.toggleClass("is-on", on).attr("aria-checked", String(on));
    onToggle(on);
  };
  row.on("click", toggle).on("keydown", (event) => {
    if (event.key !== " " && event.key !== "Enter") return;
    event.preventDefault();
    toggle();
  });
  return row;
}
function column(title, rows, placeholder, emptyText) {
  const count = h("span", { class: "gvu-count" }, "0");
  const list = h("div", { class: "gvu-rows" }, rows.length > 0 ? rows : h("div", { class: "gvu-empty" }, emptyText));
  const search = h("input", { class: "gvu-input", type: "text", placeholder, "aria-label": placeholder });
  search.on("input", () => {
    const query = String(search.val()).trim().toLowerCase();
    list.find(".gvu-row").each((_i, row) => {
      row.hidden = query !== "" && !row.dataset.name.includes(query);
    });
    list.find(".gvu-group").each((_i, group) => {
      group.hidden = $(group).nextUntil(".gvu-group").filter(".gvu-row:not([hidden])").length === 0;
    });
  });
  const element = h(
    "div",
    { class: "gvu-col" },
    h("div", { class: "gvu-col-head" }, h("span", { class: "gvu-col-title" }, title), count),
    rows.length > 0 && h("div", { class: "gvu-search" }, icon("magnifying-glass"), search),
    list
  );
  return { element, setCount: (value) => count.text(String(value)).toggleClass("is-on", value > 0) };
}
function stage(view, animate, ...children) {
  view.body.empty().scrollTop(0);
  view.foot.empty();
  view.body.append(h("div", { class: `gvu-stage ${animate ? "is-enter" : ""}` }, ...children));
}
function downloadJson(fileName, value) {
  const url = parentWindow.URL.createObjectURL(new parentWindow.Blob([JSON.stringify(value, null, 2)], { type: "application/json" }));
  const link = parentDocument.createElement("a");
  link.href = url;
  link.download = fileName;
  parentDocument.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => parentWindow.URL.revokeObjectURL(url), DOWNLOAD_URL_LIFETIME_MS);
}
async function packingSources() {
  const sources = [];
  for (const location of Object.values(currentLocations()).filter(Boolean)) {
    try {
      const scripts = await loadRegexes(location);
      if (scripts.length > 0) sources.push({ location, scripts });
    } catch (error) {
      packageNotifier?.warning(`读取${locationLabel(location)}的正则失败：${error.message}`, "GVU");
    }
  }
  return sources;
}
async function renderPack(view) {
  const ctx = st();
  const books = /* @__PURE__ */ new Set();
  const regexes = /* @__PURE__ */ new Map();
  const pairing = /* @__PURE__ */ new Map();
  const generation = view.generation;
  const sources = await packingSources();
  if (view.generation !== generation) return;
  const meta = {
    名称: h("input", { class: "gvu-input is-title", placeholder: "包名", "aria-label": "包名" }),
    版本: h("input", { class: "gvu-input", value: "1.0.0", "aria-label": "版本" }),
    作者: h("input", { class: "gvu-input", placeholder: "作者", "aria-label": "作者" })
  };
  const bookColumn = column(
    "世界书",
    ctx.getWorldInfoNames().map(
      (name) => selectRow(name, (on) => {
        if (on) books.add(name);
        else books.delete(name);
        refresh();
      })
    ),
    "搜索世界书",
    "没有世界书"
  );
  const regexColumn = column(
    "正则",
    sources.flatMap((source, sourceIndex) => [
      h("div", { class: "gvu-group" }, locationLabel(source.location)),
      ...source.scripts.map(
        (script, index) => selectRow(script.scriptName ?? "", (on) => {
          const key = `${sourceIndex}:${index}`;
          if (on) regexes.set(key, script);
          else regexes.delete(key);
          refresh();
        })
      )
    ]),
    "搜索正则",
    "全局、当前预设和当前角色中都没有正则"
  );
  const pairArea = h("div");
  const errorArea = h("div");
  const info = h("span", { class: "gvu-foot-info" });
  const generate2 = button("生成 JSON", { kind: "is-primary", iconName: "download", onclick: guarded("打包", pack) });
  view.body.append(
    h("div", { class: "gvu-meta" }, meta.名称, meta.版本, meta.作者),
    h("div", { class: "gvu-cols" }, bookColumn.element, regexColumn.element),
    pairArea,
    errorArea
  );
  view.foot.append(info, generate2);
  refresh();
  function pairsOf(book) {
    if (!pairing.has(book)) pairing.set(book, /* @__PURE__ */ new Set());
    return pairing.get(book);
  }
  function refresh() {
    errorArea.empty();
    bookColumn.setCount(books.size);
    regexColumn.setCount(regexes.size);
    info.text(books.size + regexes.size === 0 ? "勾选要发布的世界书和正则" : `${books.size} 本世界书 · ${regexes.size} 条正则`);
    generate2.prop("disabled", books.size + regexes.size === 0);
    pairArea.empty();
    if (books.size === 0 || regexes.size === 0) return;
    const regexNames = [...new Set([...regexes.values()].map((script) => script.scriptName))];
    pairArea.append(
      h(
        "div",
        { class: "gvu-section", style: "margin-top: 22px" },
        h("div", { class: "gvu-label" }, "配对"),
        h(
          "div",
          { class: "gvu-pairs" },
          [...books].map(
            (book) => h(
              "div",
              { class: "gvu-pair" },
              h("div", { class: "gvu-pair-name" }, icon("book"), book),
              h(
                "div",
                { class: "gvu-chips" },
                regexNames.map((name) => {
                  const chip = h("button", { type: "button", class: "gvu-chip", "aria-pressed": String(pairsOf(book).has(name)) }, name);
                  chip.toggleClass("is-on", pairsOf(book).has(name));
                  chip.on("click", () => {
                    const on = !pairsOf(book).has(name);
                    if (on) pairsOf(book).add(name);
                    else pairsOf(book).delete(name);
                    chip.toggleClass("is-on", on).attr("aria-pressed", String(on));
                  });
                  return chip;
                })
              )
            )
          )
        )
      )
    );
  }
  async function pack() {
    errorArea.empty();
    const selectedRegexes = [...regexes.values()].map((script) => structuredClone(script));
    const regexNames = new Set(selectedRegexes.map((script) => script.scriptName));
    const worldbooks = [];
    for (const name of books) {
      const data = await ctx.loadWorldInfo(name);
      if (!data) throw new Error(`读取世界书“${name}”失败`);
      worldbooks.push({ name, data: structuredClone(data), regexNames: [...pairsOf(name)].filter((regex) => regexNames.has(regex)) });
    }
    const packageName = String(meta.名称.val()).trim() || [...books][0] || selectedRegexes[0].scriptName;
    const pkg = buildPackage({ 名称: packageName, 版本: String(meta.版本.val()).trim(), 作者: String(meta.作者.val()).trim() }, worldbooks, selectedRegexes);
    const result = validatePackage(pkg);
    if (!result.ok) {
      errorArea.append(h("div", { style: "margin-top: 18px" }, callout("is-err", "circle-exclamation", h("ul", {}, result.errors.map((error) => h("li", {}, error))))));
      return;
    }
    const fileName = `${packageName.replace(UNSAFE_FILE_CHARS, "_")}.json`;
    downloadJson(fileName, pkg);
    packageNotifier?.success(`已生成 ${fileName}`, "GVU");
  }
}
function pickFile() {
  return new Promise((resolve) => {
    const input = $('<input type="file" accept=".json,application/json">');
    input.on("change", () => resolve(input[0].files?.[0] ?? null));
    input.on("cancel", () => resolve(null));
    input[0].click();
  });
}
function renderImport(view) {
  let writing = false;
  let pkg = null;
  let location = null;
  let bookItems = [];
  let regexItems = [];
  let regexBaseline = [];
  let previewSeq = 0;
  const generation = view.generation;
  const isLatest = (seq) => seq === previewSeq && view.generation === generation;
  showPicker(false, null);
  function showPicker(animate, errors) {
    const drop = h(
      "div",
      { class: "gvu-drop", role: "button", tabindex: "0", "aria-label": "选择 GVU 包文件" },
      icon("file-import"),
      h("strong", {}, "拖入 GVU 包，或点击选择文件"),
      h("span", {}, "JSON 文件")
    );
    const choose = async () => {
      const file = await pickFile();
      if (file) await load(file);
    };
    drop.on("click", guarded("选择文件", choose)).on("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        guarded("选择文件", choose)();
      }
    }).on("dragover", (event) => {
      event.preventDefault();
      drop.addClass("is-over");
    }).on("dragleave drop", () => drop.removeClass("is-over")).on("drop", (event) => {
      event.preventDefault();
      const file = event.originalEvent.dataTransfer?.files?.[0];
      if (file) guarded("读取文件", load)(file);
    });
    stage(
      view,
      animate,
      drop,
      errors && h("div", { style: "margin-top: 16px" }, callout("is-err", "circle-exclamation", h("div", { style: "font-weight: 600" }, "无法导入"), h("ul", {}, errors.map((error) => h("li", {}, error)))))
    );
  }
  async function load(file) {
    const seq = ++previewSeq;
    const fail = (errors) => isLatest(seq) && showPicker(true, errors);
    if (file.size > MAX_PACKAGE_BYTES) {
      fail([`文件超过 ${MAX_PACKAGE_BYTES / 1024 / 1024} MB 上限，无法导入`]);
      return;
    }
    let text;
    try {
      text = await file.text();
    } catch (error) {
      fail([`读取文件失败：${error.message}`]);
      return;
    }
    let raw;
    try {
      raw = JSON.parse(text);
    } catch (error) {
      fail([`文件不是合法的 JSON：${error.message}`]);
      return;
    }
    const validation = validatePackage(raw);
    if (!validation.ok) {
      fail(validation.errors);
      return;
    }
    if (await preview(validation.pkg, validation.pkg.正则.length > 0 ? currentLocations().全局 : null, seq)) showReview(true, null);
  }
  async function preview(nextPkg, nextLocation, seq = ++previewSeq) {
    const nextBooks = planBooks(nextPkg, await serverWorldNames());
    for (const item of nextBooks.filter((book) => book.existing)) item.基线 = await readBook(item.existing);
    const baseline = nextLocation ? await loadRegexes(nextLocation) : [];
    const nextRegexes = planRegexes(nextPkg, baseline);
    if (!isLatest(seq)) return false;
    [pkg, location, bookItems, regexBaseline, regexItems] = [nextPkg, nextLocation, nextBooks, baseline, nextRegexes];
    return true;
  }
  function packageHeader(extra, shown = pkg) {
    return h(
      "div",
      { class: "gvu-pkg-head" },
      h("div", {}, h("div", { class: "gvu-pkg-name" }, shown.名称), h("div", { class: "gvu-pkg-meta" }, [shown.版本 && `版本 ${shown.版本}`, shown.作者].filter(Boolean).join(" · "))),
      extra
    );
  }
  function showReview(animate, notice) {
    if (view.generation !== generation) return;
    const itemsArea = h("div");
    const allowedArea = h("div");
    const locations = currentLocations();
    const locationKey = location ? Object.keys(locations).find((key) => locations[key] && sameJson(locations[key], location)) ?? null : "全局";
    const renderItems = () => {
      itemsArea.empty().append(reviewItems());
      allowedArea.empty();
      if (location && !isLocationAllowed(location)) {
        allowedArea.append(
          h(
            "div",
            { style: "margin-top: 12px" },
            callout("is-warn", "triangle-exclamation", `尚未允许该${location.类型}的正则，导入后处于“已安装、未启用”状态，请在正则面板中勾选允许。`)
          )
        );
      }
    };
    stage(
      view,
      animate,
      packageHeader(
        button("重新选择", {
          kind: "is-ghost is-small",
          iconName: "arrow-rotate-left",
          onclick: () => {
            previewSeq += 1;
            showPicker(true, null);
          }
        })
      ),
      (notice || locationKey === null) && h("div", { style: "margin-bottom: 20px" }, callout("is-warn", "triangle-exclamation", notice ?? "原先选择的正则位置已不可用，请重新选择。")),
      pkg.正则.length > 0 && section(
        "正则放在",
        segmented(
          Object.entries(locations).map(([key, value]) => ({
            value: key,
            label: key,
            sub: value ? value.类型 === "全局" ? "所有聊天" : value.目标 : "当前没有",
            disabled: !value
          })),
          locationKey,
          guarded("选择位置", async (key) => {
            const seq = ++previewSeq;
            view.foot.find(".gvu-btn.is-primary").prop("disabled", true);
            const shownItems = bookItems;
            let adopted;
            try {
              adopted = await preview(pkg, locations[key], seq);
            } catch (error) {
              if (isLatest(seq)) showReview(false, null);
              throw error;
            }
            if (!adopted) return;
            const bookChoices = new Map(shownItems.map((item) => [item.原名, item.choice]));
            for (const item of bookItems) if (item.rename && bookChoices.has(item.原名)) item.choice = bookChoices.get(item.原名);
            showReview(false, null);
          }),
          "is-cards"
        ),
        allowedArea
      ),
      section("将要写入", itemsArea),
      section(
        "",
        callout(
          "",
          "circle-info",
          h(
            "ul",
            {},
            pkg.世界书.length > 0 && h("li", {}, "世界书只导入，不挂载。"),
            pkg.正则.length > 0 && h("li", {}, "正则可以改变显示内容、发送给模型的提示词或保存的正文，查找和替换内容支持宏。"),
            pkg.正则.length > 0 && h("li", {}, "全局正则对所有聊天生效，与配对的世界书是否挂载无关。"),
            pkg.世界书.length > 0 && h("li", {}, "世界书中的 EJS 代码在提示词模板扩展启用时会执行。"),
            h("li", {}, "覆盖的内容无法通过 GVU 恢复。")
          )
        )
      )
    );
    renderItems();
    const start = button("导入", { kind: "is-primary", iconName: "file-import", disabled: locationKey === null, onclick: guarded("导入", () => write(start)) });
    view.foot.append(
      h("span", { class: "gvu-foot-info" }, [bookItems.length && `${bookItems.length} 本世界书`, regexItems.length && `${regexItems.length} 条正则`].filter(Boolean).join(" · ")),
      start
    );
  }
  function rawToggle(value) {
    const raw = h("pre", { class: "gvu-raw", hidden: true });
    const toggle = button(["原文", icon("chevron-down").addClass("gvu-chevron")], { kind: "is-ghost is-small" });
    toggle.attr("aria-expanded", "false").on("click", () => {
      const open = raw.prop("hidden");
      if (open && raw.text() === "") raw.text(JSON.stringify(value, null, 2));
      raw.prop("hidden", !open);
      toggle.attr("aria-expanded", String(open));
    });
    return { toggle, raw };
  }
  function reviewItems() {
    const regexNameOf = new Map(regexItems.map((item) => [item.原名, item]));
    const bookSubs = [];
    const updateBookSubs = () => bookSubs.forEach((update) => update());
    const bookRows = bookItems.map((item) => {
      const name = h("div", { class: "gvu-item-name" }, finalBookName(item));
      const sub = h("div", { class: "gvu-item-sub" });
      const updateSub = () => {
        const paired = item.配对.map((original) => finalRegexName(regexNameOf.get(original)));
        sub.empty().append(
          h("span", {}, paired.length > 0 ? `配对：${paired.join("、")}` : "无配对正则"),
          isOverwrite(item) && badge("覆盖后，已挂载它的聊天立即受影响", "is-warn")
        );
      };
      bookSubs.push(updateSub);
      updateSub();
      const { toggle, raw } = rawToggle(item.内容);
      const side = h("div", { class: "gvu-item-side" }, toggle);
      if (item.existing) {
        side.prepend(
          segmented(
            [
              { value: "rename", label: "改名", disabled: !item.rename },
              { value: "overwrite", label: "覆盖" }
            ],
            item.choice,
            (choice) => {
              item.choice = choice;
              name.text(finalBookName(item));
              updateSub();
            },
            "is-small"
          )
        );
      } else side.prepend(badge("新建"));
      return h("div", { class: "gvu-item" }, h("div", { class: "gvu-item-main" }, icon("book").addClass("gvu-item-icon"), h("div", { class: "gvu-item-text" }, name, sub), side), raw);
    });
    const regexRows = regexItems.map((item) => {
      const name = h("div", { class: "gvu-item-name" }, finalRegexName(item));
      const stageText = regexStage(item.regex);
      const sub = h(
        "div",
        { class: "gvu-item-sub" },
        badge(stageText, stageText === "直接改写保存的正文" ? "is-warn" : ""),
        item.regex.disabled && badge("已停用")
      );
      const { toggle, raw } = rawToggle(item.regex);
      const side = h("div", { class: "gvu-item-side" }, toggle);
      if (item.matches.length > 0) {
        const picker = item.matches.length > 1 ? dropdown(
          item.matches.map((match) => ({ label: `第 ${match.position} 条 · ${match.script.findRegex}` })),
          item.matchIndex,
          (index) => {
            item.matchIndex = index;
          }
        ) : null;
        picker?.toggle(item.choice === "overwrite");
        side.prepend(
          segmented(
            [
              { value: "rename", label: "改名", disabled: !item.rename },
              { value: "overwrite", label: item.matches.length > 1 ? `覆盖（同名 ${item.matches.length} 条）` : "覆盖" }
            ],
            item.choice,
            (choice) => {
              item.choice = choice;
              name.text(finalRegexName(item));
              picker?.toggle(choice === "overwrite");
              updateBookSubs();
            },
            "is-small"
          ),
          picker
        );
      } else side.prepend(badge("新建"));
      return h("div", { class: "gvu-item" }, h("div", { class: "gvu-item-main" }, icon("code").addClass("gvu-item-icon"), h("div", { class: "gvu-item-text" }, name, sub), side), raw);
    });
    return h("div", { class: "gvu-items" }, bookRows, regexRows);
  }
  async function targetsChanged(plan, target, baseline) {
    const names = new Set((await serverWorldNames()).map(nameKey));
    const bookChanged = plan.books.some((book) => book.覆盖 ? !names.has(nameKey(book.名称)) : names.has(nameKey(book.名称)));
    return bookChanged || target !== null && !sameJson(await loadRegexes(target), baseline);
  }
  async function write(start) {
    if (writing) return;
    writing = true;
    previewSeq += 1;
    view.body.find("button, input").prop("disabled", true);
    start.prop("disabled", true);
    const [frozenPkg, frozenLocation] = [pkg, location];
    let plan = null;
    try {
      plan = toPlan(bookItems, regexItems, regexBaseline);
      await writeConfirmed(start, plan, frozenPkg, frozenLocation);
    } catch (error) {
      if (plan?.started) showOutcome(plan, frozenPkg, frozenLocation);
      else showReview(false, null);
      throw error;
    } finally {
      writing = false;
    }
  }
  async function writeConfirmed(start, plan, frozenPkg, frozenLocation) {
    if (frozenLocation && !Object.values(currentLocations()).some((value) => value && sameJson(value, frozenLocation))) {
      showReview(false, null);
      return;
    }
    if (await targetsChanged(plan, frozenLocation, plan.regexBaseline)) {
      const locations = currentLocations();
      const stillAvailable = !frozenLocation || Object.values(locations).some((value) => value && sameJson(value, frozenLocation));
      await preview(frozenPkg, stillAvailable ? frozenLocation : locations.全局);
      showReview(
        true,
        `确认后目标位置发生了变化（可能在其他窗口中导入或修改了同名项目），已按最新情况重新生成${stillAvailable ? "" : "，正则位置已改为全局"}，请再次确认。`
      );
      return;
    }
    plan.started = true;
    updateRecord(frozenPkg.名称, () => ({ 版本: frozenPkg.版本, 作者: frozenPkg.作者, 时间: (/* @__PURE__ */ new Date()).toISOString(), 位置: frozenLocation, 世界书: {}, 正则: {} }));
    start.empty().append(icon("spinner").addClass("fa-spin"), "正在写入");
    await writePending(frozenPkg, plan, frozenLocation);
    showOutcome(plan, frozenPkg, frozenLocation);
  }
  function showOutcome(plan, frozenPkg, frozenLocation) {
    if (view.generation === generation) {
      showResult(plan, frozenPkg, frozenLocation);
      return;
    }
    const done = [...plan.books, ...plan.regexes].every((item) => item.状态 === "已写入");
    const summary = done ? `“${frozenPkg.名称}”已全部写入` : `“${frozenPkg.名称}”有项目未完成写入，请重新导入`;
    packageNotifier?.[done ? "success" : "warning"]([summary, ...plan.notices].join("。"), "GVU");
  }
  function showResult(plan, frozenPkg, frozenLocation) {
    const rows = [...plan.books.map((item) => ["book", item]), ...plan.regexes.map((item) => ["code", item])];
    const statusBadge = (status) => ({ 已写入: badge([icon("check"), "已写入"], "is-ok"), 未确认: badge([icon("question"), "未确认"], "is-warn"), 未写入: badge([icon("xmark"), "未写入"], "is-err") })[status];
    const done = rows.every(([, item]) => item.状态 === "已写入");
    stage(
      view,
      true,
      packageHeader(null, frozenPkg),
      section(
        done ? "已全部写入" : "部分项目未完成",
        h(
          "div",
          { class: "gvu-items" },
          rows.map(
            ([iconName, item]) => h(
              "div",
              { class: "gvu-item" },
              h(
                "div",
                { class: "gvu-item-main" },
                icon(iconName).addClass("gvu-item-icon"),
                h("div", { class: "gvu-item-text" }, h("div", { class: "gvu-item-name" }, item.名称), item.错误 && h("div", { class: "gvu-item-sub" }, item.错误)),
                statusBadge(item.状态)
              )
            )
          )
        )
      ),
      plan.notices.size > 0 && section("", callout("is-warn", "triangle-exclamation", h("ul", {}, [...plan.notices].map((notice) => h("li", {}, notice))))),
      frozenLocation && plan.regexes.length > 0 && !isLocationAllowed(frozenLocation) && section("", callout("is-warn", "triangle-exclamation", `正则已安装但尚未启用，请在正则面板中勾选允许该${frozenLocation.类型}的正则。`))
    );
    if (done) {
      view.foot.append(
        h("span", { class: "gvu-foot-info" }, plan.books.length > 0 ? "世界书需要自行挂载" : "全部项目已写入"),
        button("完成", { kind: "is-primary", onclick: () => view.close() })
      );
      return;
    }
    const retry = button("重试未完成的项目", {
      kind: "is-primary",
      iconName: "rotate-right",
      onclick: guarded("重试", async () => {
        retry.prop("disabled", true);
        await writePending(frozenPkg, plan, frozenLocation);
        showOutcome(plan, frozenPkg, frozenLocation);
      })
    });
    view.foot.append(h("span", { class: "gvu-foot-info" }), button("关闭", { kind: "is-ghost", onclick: () => view.close() }), retry);
  }
}
function formatTime(iso) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("zh-CN", { dateStyle: "medium", timeStyle: "short" });
}
async function existingRegexIds(location) {
  if (!location) return /* @__PURE__ */ new Set();
  try {
    return new Set((await loadRegexes(location)).map((script) => script.id));
  } catch (error) {
    console.warn("[GVU] 读取导入记录的正则位置失败", error);
    return null;
  }
}
async function renderRecords(view) {
  const generation = view.generation;
  const bookNames = await serverWorldNames().then(
    (names) => new Set(names),
    () => null
  );
  if (view.generation !== generation) return;
  const records = Object.entries(readIndex()).sort(([, a], [, b]) => String(b.时间).localeCompare(String(a.时间)));
  if (records.length === 0) {
    view.body.append(h("div", { class: "gvu-empty", style: "padding: 72px 12px" }, icon("box-open"), "尚未导入 GVU 包"));
    return;
  }
  const regexIdsByRecord = await Promise.all(records.map(([, record]) => existingRegexIds(record.位置)));
  if (view.generation !== generation) return;
  view.body.append(
    records.map(([name, record], recordIndex) => {
      const regexIds = regexIdsByRecord[recordIndex];
      const regexChip = (original) => {
        const regex = record.正则?.[original];
        if (!regex) return h("span", { class: "gvu-chip is-static is-gone", title: "未写入" }, original);
        const exists = regexIds === null || regexIds.has(regex.id);
        return h("span", { class: `gvu-chip is-static ${exists ? "" : "is-gone"}`, title: exists ? null : "已不存在" }, regex.名称);
      };
      const books = Object.values(record.世界书 ?? {});
      const paired = new Set(books.flatMap((book) => book.正则));
      const unpaired = Object.keys(record.正则 ?? {}).filter((original) => !paired.has(original));
      return h(
        "div",
        { class: "gvu-record" },
        h(
          "div",
          { class: "gvu-record-head" },
          h("span", { class: "gvu-record-name" }, name),
          h("span", { class: "gvu-pkg-meta" }, [record.版本, record.作者].filter(Boolean).join(" · ")),
          h("span", { class: "gvu-record-time" }, formatTime(record.时间))
        ),
        books.map((book) => {
          const exists = bookNames === null || bookNames.has(book.名称);
          return h(
            "div",
            { class: "gvu-record-line" },
            icon("book"),
            h(
              "div",
              {},
              h("span", { class: exists ? "" : "gvu-gone" }, book.名称),
              !exists && h("span", { style: "margin-left: 8px" }, badge("已不存在")),
              book.正则.length > 0 && h("div", { class: "gvu-chips" }, book.正则.map(regexChip))
            )
          );
        }),
        unpaired.length > 0 && h("div", { class: "gvu-record-line" }, icon("code"), h("div", {}, h("span", { class: "gvu-pkg-meta" }, "未配对的正则"), h("div", { class: "gvu-chips" }, unpaired.map(regexChip)))),
        record.位置 && h("div", { class: "gvu-record-line" }, icon("location-dot"), h("span", { class: "gvu-pkg-meta" }, `正则位置：${locationLabel(record.位置)}`))
      );
    })
  );
}
var CLEAR_OLD_WARNING = "只保留最近两个有数据的楼层，更早楼层的 GVU 数据将被删除，需要时按正文重建";
function notifyReplay({ floors }, single = false) {
  if (floors === 0) packageNotifier?.info(single ? "最新一楼不是 AI 回复" : "所选范围内没有 AI 回复", "GVU");
  else packageNotifier?.success(`已重算 ${floors} 个楼层`, "GVU");
}
async function confirmAction(text) {
  const { callGenericPopup, POPUP_TYPE, POPUP_RESULT } = SillyTavern;
  return await callGenericPopup(text, POPUP_TYPE.CONFIRM) === POPUP_RESULT.AFFIRMATIVE;
}
async function reprocessLatest() {
  const last = lastMessageId();
  if (last >= 0 && !await confirmAction(`将按正文重算第 ${last} 楼的 GVU 数据，确定继续吗？`)) return;
  notifyReplay(await replayFloors(last), true);
}
async function replayFrom(start) {
  const last = lastMessageId();
  const valid = Number.isInteger(start) && start >= 0 && start <= last;
  if (valid && !await confirmAction(`将从第 ${start} 楼起按正文重算 ${last - start + 1} 个楼层的 GVU 数据，确定继续吗？`)) return;
  notifyReplay(await replayFloors(start));
}
async function reloadInit() {
  const { loaded, initialized, problems } = await reloadInitialData();
  if (loaded.length === 0 && problems.length === 0) packageNotifier?.info("当前聊天没有挂载 GVU 世界书", "GVU");
  else if (initialized.length > 0) packageNotifier?.success(`已初始化 ${initialized.join("、")}`, "GVU");
  else if (problems.length === 0) packageNotifier?.info(`${loaded.join("、")} 均已有数据`, "GVU");
}
async function clearOld() {
  if (!await confirmAction(`${CLEAR_OLD_WARNING}。确定清理吗？`)) return;
  const { changed, keptFrom } = await clearOldFloors();
  if (keptFrom === null) packageNotifier?.info("有数据的楼层不足两个，无需清理", "GVU");
  else packageNotifier?.success(`已清理第 ${keptFrom} 楼之前 ${changed} 条候选回复的 GVU 数据`, "GVU");
}
var maintenance = (name, task) => guarded(name, async (...args) => {
  try {
    await task(...args);
  } catch (error) {
    packageNotifier?.error(error.message, "GVU");
  }
});
var floorOf = (text) => String(text ?? "").trim() === "" ? 0 : Number(text);
function maintenanceSection(view, generation) {
  const run = (name, task) => maintenance(name, async (event) => {
    const trigger = event.currentTarget;
    trigger.disabled = true;
    try {
      await task();
    } finally {
      if (view.generation === generation) view.reload();
    }
  });
  const start = h("input", { class: "gvu-input", type: "number", min: "0", step: "1", placeholder: "0", "aria-label": "起始楼层，留空从第 0 楼开始" });
  const tool = (name, ...controls) => h("div", { class: "gvu-tool" }, h("span", { class: "gvu-tool-name" }, name), ...controls);
  return section(
    "维护",
    h(
      "div",
      { class: "gvu-tools" },
      tool("重新处理变量", button("处理", { kind: "is-small", iconName: "rotate-right", onclick: run("重新处理变量", reprocessLatest) })),
      tool(
        "重演楼层",
        start,
        button("重演", { kind: "is-small", iconName: "clock-rotate-left", onclick: run("重演楼层", () => replayFrom(floorOf(start.val()))) })
      ),
      tool("重新读取初始变量", button("读取", { kind: "is-small", iconName: "file-import", onclick: run("重新读取初始变量", reloadInit) })),
      tool("清除旧楼层变量", button("清理", { kind: "is-small", iconName: "broom", onclick: run("清除旧楼层变量", clearOld) }))
    )
  );
}
function scriptButtonsSection() {
  const visible = new Map(getScriptButtons().map(({ name, visible: visible2 }) => [name, visible2]));
  const setVisible = (name, on) => replaceScriptButtons(getScriptButtons().map((entry) => entry.name === name ? { ...entry, visible: on } : entry));
  const rows = [BUTTON_NAME, ...Object.keys(MAINTENANCE_BUTTONS)].map((name) => {
    const row = selectRow(name, maintenance("脚本按钮", (on) => setVisible(name, on)));
    return visible.get(name) ? row.addClass("is-on").attr("aria-checked", "true") : row;
  });
  return section("脚本按钮", h("div", { class: "gvu-tools is-list" }, rows));
}
function dataDisplaySection() {
  const row = selectRow("在回复下方显示数据", maintenance("显示数据", setDataDisplay));
  if (isDataDisplayOn()) row.addClass("is-on").attr("aria-checked", "true");
  return section("显示", h("div", { class: "gvu-tools is-list" }, row));
}
async function renderStoredData(view) {
  const generation = view.generation;
  const chatKey = currentChatKey();
  const { ids: stored, blocked, unsaved } = await listStoredIds();
  if (view.generation !== generation) return;
  if (unsaved.length > 0) {
    const retry = button("重新保存", {
      kind: "is-small",
      iconName: "rotate-right",
      onclick: guarded("保存聊天", async () => {
        retry.prop("disabled", true);
        try {
          const saved = await retryClearSave(chatKey);
          if (!saved) packageNotifier?.error("聊天仍未保存成功，请稍后再试", "GVU");
        } finally {
          if (view.generation === generation) view.reload();
        }
      })
    });
    view.body.append(
      h(
        "div",
        { style: "margin-bottom: 14px" },
        callout("is-warn", "triangle-exclamation", h("div", {}, `已在本页清除 ${unsaved.join("、")}，但聊天尚未确认保存，重新打开聊天前请保存。`), h("div", { style: "margin-top: 8px" }, retry))
      )
    );
  }
  if (blocked) view.body.append(h("div", { style: "margin-bottom: 14px" }, callout("is-err", "circle-exclamation", blocked)));
  if (stored.length === 0) {
    view.body.append(
      h("div", { class: "gvu-empty", style: "padding: 48px 12px" }, icon("database"), "当前聊天没有 GVU 数据"),
      h("div", { style: "margin-top: 18px" }, maintenanceSection(view, generation)),
      h("div", { style: "margin-top: 18px" }, scriptButtonsSection()),
      h("div", { style: "margin-top: 18px" }, dataDisplaySection())
    );
    return;
  }
  const selected = /* @__PURE__ */ new Set();
  const clear = button("清除", { kind: "is-danger", iconName: "trash-can", disabled: true, onclick: guarded("清除数据", () => clearSelected()) });
  const rows = stored.map(({ id, floors, active }) => {
    const meta = h("span", { class: "gvu-row-meta" }, `${floors} 层`);
    if (active || blocked) {
      return h(
        "div",
        { class: "gvu-row is-disabled", "aria-disabled": "true", title: active ? "所在世界书仍生效，取消挂载后才能清除" : blocked, "data-name": id.toLowerCase() },
        h("span", { class: "gvu-check" }),
        h("span", { class: "gvu-row-name" }, id),
        active && badge("生效中"),
        meta
      );
    }
    const row = selectRow(id, (on) => {
      if (on) selected.add(id);
      else selected.delete(id);
      list.setCount(selected.size);
      clear.prop("disabled", selected.size === 0);
    });
    return row.append(meta);
  });
  const list = column("当前聊天的数据", rows, "搜索 ID", "");
  view.body.append(
    list.element,
    h("div", { style: "margin-top: 24px" }, maintenanceSection(view, generation)),
    h("div", { style: "margin-top: 18px" }, scriptButtonsSection()),
    h("div", { style: "margin-top: 18px" }, dataDisplaySection())
  );
  view.foot.empty().append(h("span", { class: "gvu-foot-info" }), clear);
  async function clearSelected() {
    const ids = [...selected];
    if (!await confirmAction(`将删除 ${ids.join("、")} 在本聊天全部楼层和候选回复中的数据，无法恢复。确定清除吗？`)) return;
    clear.prop("disabled", true);
    try {
      const { changed, saved } = await clearStoredIds(ids, chatKey);
      if (saved) packageNotifier?.success(`已清除 ${ids.join("、")}，共 ${changed} 条候选回复的数据`, "GVU");
      else packageNotifier?.warning("已在本页清除，但聊天尚未确认保存", "GVU");
    } finally {
      if (view.generation === generation) view.reload();
    }
  }
}
var panelOpen = false;
var closeOpenPanel = null;
var FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
function ensurePackageStyle() {
  const style = $(`#${PACKAGE_STYLE_ID}`);
  if (style.length === 0) $("head").append($("<style>", { id: PACKAGE_STYLE_ID }).text(PACKAGE_CSS));
  else if (style.text() !== PACKAGE_CSS) style.text(PACKAGE_CSS);
}
function openPanel() {
  if (panelOpen) return;
  panelOpen = true;
  ensurePackageStyle();
  const tabs = { 打包: renderPack, 导入: renderImport, 记录: renderRecords, 数据: renderStoredData };
  const body = h("div", { class: "gvu-body" });
  const foot = h("div", { class: "gvu-foot" });
  const view = { body, foot, close, reload: () => show(current) };
  let current = "导入";
  const show = (tab) => {
    current = tab;
    view.generation = (view.generation ?? 0) + 1;
    openDropdown?.close();
    body.empty().scrollTop(0);
    foot.empty();
    guarded(`显示${tab}`, tabs[tab])(view);
  };
  const panel = h(
    "div",
    { class: "gvu-panel", role: "dialog", "aria-modal": "true", "aria-label": PANEL_TITLE, tabindex: "-1" },
    h(
      "div",
      { class: "gvu-head" },
      h("div", { class: "gvu-title" }, PANEL_TITLE),
      segmented(Object.keys(tabs).map((tab) => ({ value: tab, label: tab })), "导入", show),
      h("button", { type: "button", class: "gvu-icon-btn", "aria-label": "关闭", onclick: close }, icon("xmark"))
    ),
    body,
    foot
  );
  const overlay = h("div", { class: "gvu-overlay" }, panel);
  overlay.on("mousedown", (event) => {
    if (event.target === overlay[0]) close();
  });
  overlay.on("dragover drop", (event) => {
    event.preventDefault();
    event.stopPropagation();
  });
  const previousFocus = parentDocument.activeElement;
  const inHostDialog = (element) => Boolean(element?.closest?.("dialog"));
  const onKey = (event) => {
    if (inHostDialog(event.target)) return;
    if (event.key === "Tab") {
      trapTab(event);
      return;
    }
    if (event.key !== "Escape" || event.isComposing) return;
    event.stopPropagation();
    if (openDropdown) openDropdown.close();
    else if (event.target.matches?.("input, textarea")) panel[0].focus();
    else close();
  };
  const trapTab = (event) => {
    const items = [...panel[0].querySelectorAll(FOCUSABLE)].filter((element) => element.getClientRects().length > 0);
    const active = parentDocument.activeElement;
    if (items.length === 0) {
      event.preventDefault();
      panel[0].focus();
      return;
    }
    const outside = !panel[0].contains(active) || active === panel[0];
    if (event.shiftKey && (outside || active === items[0])) {
      event.preventDefault();
      items.at(-1).focus();
    } else if (!event.shiftKey && (outside || active === items.at(-1))) {
      event.preventDefault();
      items[0].focus();
    }
  };
  const onFocusIn = (event) => {
    if (!overlay[0].contains(event.target) && !inHostDialog(event.target)) panel[0].focus();
  };
  parentDocument.addEventListener("keydown", onKey, true);
  parentDocument.addEventListener("focusin", onFocusIn, true);
  $(parentDocument.body).append(overlay);
  show("导入");
  parentWindow.requestAnimationFrame(() => overlay.addClass("is-open"));
  panel[0].focus();
  closeOpenPanel = () => {
    close();
    overlay.remove();
  };
  function close() {
    view.generation += 1;
    closeOpenPanel = null;
    openDropdown?.close();
    parentDocument.removeEventListener("keydown", onKey, true);
    parentDocument.removeEventListener("focusin", onFocusIn, true);
    if (previousFocus instanceof parentWindow.HTMLElement && previousFocus.isConnected) previousFocus.focus();
    overlay.removeClass("is-open");
    setTimeout(() => overlay.remove(), reducedMotion() ? 0 : PANEL_CLOSE_MS);
    panelOpen = false;
  }
}
var MAINTENANCE_BUTTONS = {
  "GVU 重新处理变量": reprocessLatest,
  "GVU 重演楼层": async () => {
    const { callGenericPopup, POPUP_TYPE } = SillyTavern;
    const text = await callGenericPopup("从第几楼开始重演？留空从第 0 楼开始", POPUP_TYPE.INPUT, "");
    if (typeof text !== "string") return;
    await replayFrom(floorOf(text));
  },
  "GVU 重新读取初始变量": reloadInit,
  "GVU 清除旧楼层变量": clearOld
};
appendInexistentScriptButtons([BUTTON_NAME, ...Object.keys(MAINTENANCE_BUTTONS)].map((name) => ({ name, visible: true })));
eventOn(getButtonEvent(BUTTON_NAME), guarded("GVU 面板", openPanel));
for (const [name, task] of Object.entries(MAINTENANCE_BUTTONS)) eventOn(getButtonEvent(name), maintenance(name, task));
var WAND_ITEM_ID = "gvu-wand-item";
$(`#${WAND_ITEM_ID}`, parentDocument).remove();
$("#extensionsMenu", parentDocument).append(
  h(
    "div",
    { id: WAND_ITEM_ID, class: "list-group-item flex-container flexGap5 interactable", tabindex: "0", role: "listitem", onclick: guarded("GVU 面板", openPanel) },
    h("div", { class: "fa-fw fa-solid fa-globe extensionsMenuExtensionButton" }),
    h("span", {}, BUTTON_NAME)
  )
);
$(window).on("pagehide", () => {
  closeOpenPanel?.();
  $(`#${WAND_ITEM_ID}`, parentDocument).remove();
});
/*! Bundled license information:

fast-json-patch/module/helpers.mjs:
  (*!
   * https://github.com/Starcounter-Jack/JSON-Patch
   * (c) 2017-2022 Joachim Wester
   * MIT licensed
   *)

fast-json-patch/module/duplex.mjs:
  (*!
   * https://github.com/Starcounter-Jack/JSON-Patch
   * (c) 2017-2021 Joachim Wester
   * MIT license
   *)
*/
/*! 打包的 fast-json-patch 的许可证：
(The MIT License)

Copyright (c) 2013, 2014, 2020 Joachim Wester

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
'Software'), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED 'AS IS', WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
*/
