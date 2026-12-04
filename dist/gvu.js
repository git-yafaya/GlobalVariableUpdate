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
  var extendStatics = function(d3, b) {
    extendStatics = Object.setPrototypeOf || { __proto__: [] } instanceof Array && function(d4, b2) {
      d4.__proto__ = b2;
    } || function(d4, b2) {
      for (var p3 in b2) if (b2.hasOwnProperty(p3)) d4[p3] = b2[p3];
    };
    return extendStatics(d3, b);
  };
  return function(d3, b) {
    extendStatics(d3, b);
    function __() {
      this.constructor = d3;
    }
    d3.prototype = b === null ? Object.create(b) : (__.prototype = b.prototype, new __());
  };
})();
var _hasOwnProperty = Object.prototype.hasOwnProperty;
function hasOwnProperty(obj, key) {
  return _hasOwnProperty.call(obj, key);
}
function _objectKeys(obj) {
  if (Array.isArray(obj)) {
    var keys_1 = new Array(obj.length);
    for (var k2 = 0; k2 < keys_1.length; k2++) {
      keys_1[k2] = "" + k2;
    }
    return keys_1;
  }
  if (Object.keys) {
    return Object.keys(obj);
  }
  var keys = [];
  for (var i3 in obj) {
    if (hasOwnProperty(obj, i3)) {
      keys.push(i3);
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
  var i3 = 0;
  var len = str.length;
  var charCode;
  while (i3 < len) {
    charCode = str.charCodeAt(i3);
    if (charCode >= 48 && charCode <= 57) {
      i3++;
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
      for (var i3 = 0; i3 < objKeysLength; i3++) {
        if (hasUndefined(obj[objKeys[i3]])) {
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
  add: function(obj, key, document2) {
    obj[key] = this.value;
    return { newDocument: document2 };
  },
  remove: function(obj, key, document2) {
    var removed = obj[key];
    delete obj[key];
    return { newDocument: document2, removed };
  },
  replace: function(obj, key, document2) {
    var removed = obj[key];
    obj[key] = this.value;
    return { newDocument: document2, removed };
  },
  move: function(obj, key, document2) {
    var removed = getValueByPointer(document2, this.path);
    if (removed) {
      removed = _deepClone(removed);
    }
    var originalValue = applyOperation(document2, { op: "remove", path: this.from }).removed;
    applyOperation(document2, { op: "add", path: this.path, value: originalValue });
    return { newDocument: document2, removed };
  },
  copy: function(obj, key, document2) {
    var valueToCopy = getValueByPointer(document2, this.from);
    applyOperation(document2, { op: "add", path: this.path, value: _deepClone(valueToCopy) });
    return { newDocument: document2 };
  },
  test: function(obj, key, document2) {
    return { newDocument: document2, test: _areEquals(obj[key], this.value) };
  },
  _get: function(obj, key, document2) {
    this.value = obj[key];
    return { newDocument: document2 };
  }
};
var arrOps = {
  add: function(arr, i3, document2) {
    if (isInteger(i3)) {
      arr.splice(i3, 0, this.value);
    } else {
      arr[i3] = this.value;
    }
    return { newDocument: document2, index: i3 };
  },
  remove: function(arr, i3, document2) {
    var removedList = arr.splice(i3, 1);
    return { newDocument: document2, removed: removedList[0] };
  },
  replace: function(arr, i3, document2) {
    var removed = arr[i3];
    arr[i3] = this.value;
    return { newDocument: document2, removed };
  },
  move: objOps.move,
  copy: objOps.copy,
  test: objOps.test,
  _get: objOps._get
};
function getValueByPointer(document2, pointer) {
  if (pointer == "") {
    return document2;
  }
  var getOriginalDestination = { op: "_get", path: pointer };
  applyOperation(document2, getOriginalDestination);
  return getOriginalDestination.value;
}
function applyOperation(document2, operation, validateOperation, mutateDocument, banPrototypeModifications, index) {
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
      validateOperation(operation, 0, document2, operation.path);
    } else {
      validator(operation, 0);
    }
  }
  if (operation.path === "") {
    var returnValue = { newDocument: document2 };
    if (operation.op === "add") {
      returnValue.newDocument = operation.value;
      return returnValue;
    } else if (operation.op === "replace") {
      returnValue.newDocument = operation.value;
      returnValue.removed = document2;
      return returnValue;
    } else if (operation.op === "move" || operation.op === "copy") {
      returnValue.newDocument = getValueByPointer(document2, operation.from);
      if (operation.op === "move") {
        returnValue.removed = document2;
      }
      return returnValue;
    } else if (operation.op === "test") {
      returnValue.test = _areEquals(document2, operation.value);
      if (returnValue.test === false) {
        throw new JsonPatchError("Test operation failed", "TEST_OPERATION_FAILED", index, operation, document2);
      }
      returnValue.newDocument = document2;
      return returnValue;
    } else if (operation.op === "remove") {
      returnValue.removed = document2;
      returnValue.newDocument = null;
      return returnValue;
    } else if (operation.op === "_get") {
      operation.value = document2;
      return returnValue;
    } else {
      if (validateOperation) {
        throw new JsonPatchError("Operation `op` property is not one of operations defined in RFC-6902", "OPERATION_OP_INVALID", index, operation, document2);
      } else {
        return returnValue;
      }
    }
  } else {
    if (!mutateDocument) {
      document2 = _deepClone(document2);
    }
    var path = operation.path || "";
    var keys = path.split("/");
    var obj = document2;
    var t3 = 1;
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
      key = keys[t3];
      if (key && key.indexOf("~") != -1) {
        key = unescapePathComponent(key);
      }
      if (banPrototypeModifications && (key == "__proto__" || key == "prototype" && t3 > 0 && keys[t3 - 1] == "constructor")) {
        throw new TypeError("JSON-Patch: modifying `__proto__` or `constructor/prototype` prop is banned for security reasons, if this was on purpose, please set `banPrototypeModifications` flag false and pass it to this function. More info in fast-json-patch README");
      }
      if (validateOperation) {
        if (existingPathFragment === void 0) {
          if (obj[key] === void 0) {
            existingPathFragment = keys.slice(0, t3).join("/");
          } else if (t3 == len - 1) {
            existingPathFragment = operation.path;
          }
          if (existingPathFragment !== void 0) {
            validateFunction(operation, 0, document2, existingPathFragment);
          }
        }
      }
      t3++;
      if (Array.isArray(obj)) {
        if (key === "-") {
          key = obj.length;
        } else {
          if (validateOperation && !isInteger(key)) {
            throw new JsonPatchError("Expected an unsigned base-10 integer value, making the new referenced value the array element with the zero-based index", "OPERATION_PATH_ILLEGAL_ARRAY_INDEX", index, operation, document2);
          } else if (isInteger(key)) {
            key = ~~key;
          }
        }
        if (t3 >= len) {
          if (validateOperation && operation.op === "add" && key > obj.length) {
            throw new JsonPatchError("The specified index MUST NOT be greater than the number of elements in the array", "OPERATION_VALUE_OUT_OF_BOUNDS", index, operation, document2);
          }
          var returnValue = arrOps[operation.op].call(operation, obj, key, document2);
          if (returnValue.test === false) {
            throw new JsonPatchError("Test operation failed", "TEST_OPERATION_FAILED", index, operation, document2);
          }
          return returnValue;
        }
      } else {
        if (t3 >= len) {
          var returnValue = objOps[operation.op].call(operation, obj, key, document2);
          if (returnValue.test === false) {
            throw new JsonPatchError("Test operation failed", "TEST_OPERATION_FAILED", index, operation, document2);
          }
          return returnValue;
        }
      }
      obj = obj[key];
      if (validateOperation && t3 < len && (!obj || typeof obj !== "object")) {
        throw new JsonPatchError("Cannot perform operation at the desired path", "OPERATION_PATH_UNRESOLVABLE", index, operation, document2);
      }
    }
  }
}
function applyPatch(document2, patch, validateOperation, mutateDocument, banPrototypeModifications) {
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
    document2 = _deepClone(document2);
  }
  var results = new Array(patch.length);
  for (var i3 = 0, length_1 = patch.length; i3 < length_1; i3++) {
    results[i3] = applyOperation(document2, patch[i3], validateOperation, true, banPrototypeModifications, i3);
    document2 = results[i3].newDocument;
  }
  results.newDocument = document2;
  return results;
}
function applyReducer(document2, operation, index) {
  var operationResult = applyOperation(document2, operation);
  if (operationResult.test === false) {
    throw new JsonPatchError("Test operation failed", "TEST_OPERATION_FAILED", index, operation, document2);
  }
  return operationResult.newDocument;
}
function validator(operation, index, document2, existingPathFragment) {
  if (typeof operation !== "object" || operation === null || Array.isArray(operation)) {
    throw new JsonPatchError("Operation is not an object", "OPERATION_NOT_AN_OBJECT", index, operation, document2);
  } else if (!objOps[operation.op]) {
    throw new JsonPatchError("Operation `op` property is not one of operations defined in RFC-6902", "OPERATION_OP_INVALID", index, operation, document2);
  } else if (typeof operation.path !== "string") {
    throw new JsonPatchError("Operation `path` property is not a string", "OPERATION_PATH_INVALID", index, operation, document2);
  } else if (operation.path.indexOf("/") !== 0 && operation.path.length > 0) {
    throw new JsonPatchError('Operation `path` property must start with "/"', "OPERATION_PATH_INVALID", index, operation, document2);
  } else if ((operation.op === "move" || operation.op === "copy") && typeof operation.from !== "string") {
    throw new JsonPatchError("Operation `from` property is not present (applicable in `move` and `copy` operations)", "OPERATION_FROM_REQUIRED", index, operation, document2);
  } else if ((operation.op === "add" || operation.op === "replace" || operation.op === "test") && operation.value === void 0) {
    throw new JsonPatchError("Operation `value` property is not present (applicable in `add`, `replace` and `test` operations)", "OPERATION_VALUE_REQUIRED", index, operation, document2);
  } else if ((operation.op === "add" || operation.op === "replace" || operation.op === "test") && hasUndefined(operation.value)) {
    throw new JsonPatchError("Operation `value` property is not present (applicable in `add`, `replace` and `test` operations)", "OPERATION_VALUE_CANNOT_CONTAIN_UNDEFINED", index, operation, document2);
  } else if (document2) {
    if (operation.op == "add") {
      var pathLen = operation.path.split("/").length;
      var existingPathLen = existingPathFragment.split("/").length;
      if (pathLen !== existingPathLen + 1 && pathLen !== existingPathLen) {
        throw new JsonPatchError("Cannot perform an `add` operation at the desired path", "OPERATION_PATH_CANNOT_ADD", index, operation, document2);
      }
    } else if (operation.op === "replace" || operation.op === "remove" || operation.op === "_get") {
      if (operation.path !== existingPathFragment) {
        throw new JsonPatchError("Cannot perform the operation at a path that does not exist", "OPERATION_PATH_UNRESOLVABLE", index, operation, document2);
      }
    } else if (operation.op === "move" || operation.op === "copy") {
      var existingValue = { op: "_get", path: operation.from, value: void 0 };
      var error = validate([existingValue], document2);
      if (error && error.name === "OPERATION_PATH_UNRESOLVABLE") {
        throw new JsonPatchError("Cannot perform the operation from a path that does not exist", "OPERATION_FROM_UNRESOLVABLE", index, operation, document2);
      }
    }
  }
}
function validate(sequence, document2, externalValidator) {
  try {
    if (!Array.isArray(sequence)) {
      throw new JsonPatchError("Patch sequence must be an array", "SEQUENCE_NOT_AN_ARRAY");
    }
    if (document2) {
      applyPatch(_deepClone(document2), _deepClone(sequence), externalValidator || true);
    } else {
      externalValidator = externalValidator || validator;
      for (var i3 = 0; i3 < sequence.length; i3++) {
        externalValidator(sequence[i3], i3, document2, void 0);
      }
    }
  } catch (e3) {
    if (e3 instanceof JsonPatchError) {
      return e3;
    } else {
      throw e3;
    }
  }
}
function _areEquals(a4, b) {
  if (a4 === b)
    return true;
  if (a4 && b && typeof a4 == "object" && typeof b == "object") {
    var arrA = Array.isArray(a4), arrB = Array.isArray(b), i3, length, key;
    if (arrA && arrB) {
      length = a4.length;
      if (length != b.length)
        return false;
      for (i3 = length; i3-- !== 0; )
        if (!_areEquals(a4[i3], b[i3]))
          return false;
      return true;
    }
    if (arrA != arrB)
      return false;
    var keys = Object.keys(a4);
    length = keys.length;
    if (length !== Object.keys(b).length)
      return false;
    for (i3 = length; i3-- !== 0; )
      if (!b.hasOwnProperty(keys[i3]))
        return false;
    for (i3 = length; i3-- !== 0; ) {
      key = keys[i3];
      if (!_areEquals(a4[key], b[key]))
        return false;
    }
    return true;
  }
  return a4 !== a4 && b !== b;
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
  for (var t3 = oldKeys.length - 1; t3 >= 0; t3--) {
    var key = oldKeys[t3];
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
  for (var t3 = 0; t3 < newKeys.length; t3++) {
    var key = newKeys[t3];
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

// src/core.js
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
  [/^int(?:\s+(-?\d+)\.\.(-?\d+))?$/, (m3) => ({ type: "int", min: toNumber(m3[1]), max: toNumber(m3[2]) })],
  [
    /^num(?:\s+(-?\d+(?:\.\d+)?)\.\.(-?\d+(?:\.\d+)?))?$/,
    (m3) => ({ type: "num", min: toNumber(m3[1]), max: toNumber(m3[2]) })
  ],
  [/^str(?:\s*(?:≤|<=)\s*(\d+))?$/, (m3) => ({ type: "str", maxLength: toNumber(m3[1]) })],
  [/^bool$/, () => ({ type: "bool" })],
  [/^str\[\](?:\s*(?:≤|<=)\s*(\d+))?$/, (m3) => ({ type: "str[]", maxItems: toNumber(m3[1]) })],
  [/^enum\s+(.+)$/, (m3) => ({ type: "enum", options: m3[1].split("|").map((option) => option.trim()) })]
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
    const current2 = valueAt(data, segments);
    const amount = coerceLeaf({ type: "num" }, value);
    if (target.node.kind !== "leaf" || !["int", "num"].includes(target.node.type)) return { error: "delta 只能用于数值" };
    if (typeof current2 !== "number") return { error: "要累加的数据不存在" };
    if (typeof amount !== "number") return { error: "delta 的 value 应为数值" };
    [op, value] = ["replace", current2 + amount];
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
    (current2, segment) => current2 !== null && typeof current2 === "object" && Object.hasOwn(current2, segment) ? current2[segment] : void 0,
    data
  );
}
function applyPatch2(schema, data, operations) {
  if (!Array.isArray(operations)) {
    return { data, applied: [], rejected: [{ operation: operations, reason: "指令列表应为数组" }] };
  }
  let current2 = data;
  const applied = [];
  const rejected = [];
  for (const operation of operations) {
    const checked = checkOperation(schema, operation, current2);
    if (checked.error) {
      rejected.push({ operation, reason: checked.error });
      continue;
    }
    let next;
    try {
      next = checked.steps.reduce((document2, step) => jsonpatch.applyOperation(document2, step, true, false).newDocument, current2);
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
    current2 = next;
    applied.push(checked.operation);
  }
  return { data: current2, applied, rejected };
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
  return withNested(topLevel).sort((a4, b) => a4.start - b.start).map((block) => readBlock(source, block, readPatch2));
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

// src/runtime.js
var DISPLAY_CLASS = "gvu-data";
var STYLE_ID = "gvu-style";
var DISPLAY_SETTING_KEY = "gvu_show_data";
var SKIPPED_GENERATION_TYPES = /* @__PURE__ */ new Set(["quiet", "impersonate"]);
var REPLACING_GENERATION_TYPES = /* @__PURE__ */ new Set(["swipe", "continue"]);
var NON_REPLY_TYPES = /* @__PURE__ */ new Set(["command", "first_message", "extension"]);
var PREPARE_GRACE_MS = 1e4;
var TOUCHED_POLL_MS = 1e3;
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
    (current2) => {
      for (const [id, data] of updates) current2[id] = data;
      return current2;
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

// src/host.js
var hostWindow2 = window.parent ?? window;
var hostDocument = hostWindow2.document;
var notifier2 = globalThis.toastr ?? hostWindow2.toastr;
var tavern = () => (globalThis.SillyTavern ?? hostWindow2.SillyTavern).getContext();
var reducedMotion = () => hostWindow2.matchMedia("(prefers-reduced-motion: reduce)").matches;

// src/ui/maintenance.js
function notifyReplay({ floors }, single = false) {
  if (floors === 0) notifier2?.info(single ? "最新一楼不是 AI 回复" : "所选范围内没有 AI 回复", "GVU");
  else notifier2?.success(`已重算 ${floors} 个楼层`, "GVU");
}
async function reprocessLatest(confirm) {
  const last = lastMessageId();
  if (last >= 0 && !await confirm({ title: "重新处理变量？", body: `将按正文重算第 ${last} 楼的 GVU 数据。`, confirmLabel: "重算" })) return;
  notifyReplay(await replayFloors(last), true);
}
async function replayFrom(start, confirm) {
  const last = lastMessageId();
  const valid = Number.isInteger(start) && start >= 0 && start <= last;
  if (valid && !await confirm({ title: `从第 ${start} 楼重演？`, body: `将按正文重算 ${last - start + 1} 个楼层的 GVU 数据。`, confirmLabel: "重演" })) return;
  notifyReplay(await replayFloors(start));
}
async function reloadInit() {
  const { loaded, initialized, problems } = await reloadInitialData();
  if (loaded.length === 0 && problems.length === 0) notifier2?.info("当前聊天没有挂载 GVU 世界书", "GVU");
  else if (initialized.length > 0) notifier2?.success(`已初始化 ${initialized.join("、")}`, "GVU");
  else if (problems.length === 0) notifier2?.info(`${loaded.join("、")} 均已有数据`, "GVU");
}
async function clearOld(confirm) {
  const ok = await confirm({
    title: "清理旧楼层？",
    body: "删除较早楼层的 GVU 数据，仅保留最近两层。需要时可按正文重建。",
    confirmLabel: "清理",
    danger: true
  });
  if (!ok) return;
  const { changed, keptFrom } = await clearOldFloors();
  if (keptFrom === null) notifier2?.info("有数据的楼层不足两个，无需清理", "GVU");
  else notifier2?.success(`已清理第 ${keptFrom} 楼之前 ${changed} 条候选回复的 GVU 数据`, "GVU");
}
async function hostConfirm({ title, body = "" }) {
  const { callGenericPopup, POPUP_TYPE, POPUP_RESULT } = tavern();
  const content = hostDocument.createElement("div");
  content.textContent = body ? `${title}
${body}` : title;
  content.style.whiteSpace = "pre-wrap";
  return await callGenericPopup(content, POPUP_TYPE.CONFIRM) === POPUP_RESULT.AFFIRMATIVE;
}
async function hostAskFloor() {
  const { callGenericPopup, POPUP_TYPE } = tavern();
  const text = await callGenericPopup("从第几楼开始重演？", POPUP_TYPE.INPUT, "0");
  if (typeof text !== "string") return null;
  return text.trim() === "" ? 0 : Number(text);
}
function runMaintenance(task) {
  return async (...args) => {
    try {
      await task(...args);
    } catch (error) {
      console.warn("[GVU] 维护操作未完成", error);
      notifier2?.error(error.message, "GVU");
    }
  };
}

// src/ui/buttons.js
var BUTTON_NAME = "GVU 面板";
var MAINTENANCE_NAMES = ["GVU 重新处理变量", "GVU 重演楼层", "GVU 重新读取初始变量", "GVU 清除旧楼层变量"];

// node_modules/preact/dist/preact.mjs
var n;
var t;
var r;
var u;
var i;
var f;
var o;
var e;
var l;
var c;
var a;
var s;
var h = /* @__PURE__ */ Symbol.for("pv");
var p = {};
var y = [];
var v = /^m(i|n|o|s|text|space)$/;
var w = Array.isArray;
var d = y.slice;
var _ = Object.assign;
function g(n2) {
  n2 && n2.parentNode && n2.remove();
}
function m(r3, u3, i3, f4, o4) {
  var e3 = { type: r3, props: u3, key: i3, ref: f4, __k: null, __: null, __b: 0, __e: null, __c: null, constructor: h, __v: o4 || ++t, __i: -1, __u: 0 };
  return !o4 && n.vnode && n.vnode(e3), e3;
}
function $2(n2) {
  return n2.children;
}
function x(n2, t3) {
  this.props = n2, this.context = t3, this.__g = 0;
}
function S(n2, t3) {
  if (null == t3) return n2.__ && S(n2.__, n2.__i + 1);
  for (var r3; t3 < n2.__k.length; t3++) if ((r3 = n2.__k[t3]) && r3.__e) return r3.__e;
  return "function" != typeof n2.type || n2.props.__P ? null : S(n2);
}
function C(t3) {
  var r3, u3 = t3.__v, i3 = u3.__e, f4 = [], o4 = [], e3 = t3.__P;
  e3 && ((r3 = _({ constructor: h }, u3)).__v = u3.__v + 1, n.vnode && n.vnode(r3), z(e3, r3, u3, t3.__n, e3.namespaceURI, 32 & u3.__u ? [i3] : null, f4, i3 || S(u3), 32 & u3.__u, o4), r3.__v = u3.__v, r3.__.__k[r3.__i] = r3, E(f4, r3, o4), u3.__ = u3.__e = null, r3.__e != i3 && j(r3));
}
function j(n2) {
  if ((n2 = n2.__) && n2.__c && !n2.props.__P) return n2.__e = null, n2.__k.some(function(t3) {
    return t3 && (n2.__e = t3.__e);
  }), j(n2);
}
function L(t3) {
  (8 & t3.__g || (t3.__g |= 8, u.push(t3), f++)) && i == n.debounceRendering || ((i = n.debounceRendering) || queueMicrotask)(H);
}
function H() {
  try {
    for (var n2, t3 = 1; u.length; ) u.length > t3 && u.sort(o), n2 = u.shift(), t3 = u.length, 8 & n2.__g && C(n2);
  } finally {
    (f = u.length) && (i || queueMicrotask)(H);
  }
}
function I(n2, t3, r3, u3, i3, f4, o4, e3, l3, c3, a4) {
  var s3, h3, v3, w3, d3, _3, g3 = u3.__k || y, k2 = t3.length;
  for (l3 = q(r3, t3, g3, l3, k2), s3 = 0; s3 < k2; s3++) null != (v3 = r3.__k[s3]) && (h3 = ~v3.__i && g3[v3.__i] || p, v3.__i = s3, _3 = z(n2, v3, h3, i3, f4, o4, e3, l3, c3, a4), w3 = v3.__e, (h3.ref != v3.ref || 8 & h3.__u) && (h3.ref && G(h3.ref, null, v3, h3), v3.ref && a4.push(v3.ref, v3.__c || w3, v3)), d3 = d3 || w3, 4 & v3.__u ? (l3 = A(v3, l3, n2, !h3.__v), h3.__e && (h3.__e = null)) : "function" == typeof v3.type && void 0 !== _3 ? l3 = _3 : w3 && (l3 = w3.nextSibling), v3.__u &= -21);
  return r3.__e = d3, l3;
}
function q(n2, t3, r3, u3, i3) {
  var f4, o4, e3, l3, c3, a4, s3, p3, y3, v3 = r3.length, d3 = v3, _3 = 0, g3 = 0, k2 = n2.__k = Array(i3);
  for (f4 = 0; f4 < i3; f4++) null != (o4 = t3[f4]) && "boolean" != typeof o4 && "function" != typeof o4 ? ("object" != typeof o4 || o4.constructor === String ? o4 = k2[f4] = m(null, o4) : w(o4) ? o4 = k2[f4] = m($2, { children: o4 }) : o4.constructor === h && o4.__b ? o4 = k2[f4] = m(o4.type, o4.props, o4.key, o4.ref, o4.__v) : k2[f4] = o4, l3 = f4 + _3, o4.__ = n2, o4.__b = n2.__b + 1, e3 = null, ~(c3 = o4.__i = P(o4, r3, l3, d3)) && (d3--, (e3 = r3[c3]) && (e3.__u |= 2)), e3 && e3.__v ? (o4.__u |= 16, c3 == l3 - 1 ? _3-- : c3 == l3 + 1 ? _3++ : c3 != l3 && (c3 > l3 ? _3-- : _3++, g3 = 1)) : (~c3 || (i3 > v3 ? _3-- : i3 < v3 && _3++), "function" != typeof o4.type && (o4.__u |= 4))) : k2[f4] = null;
  if (g3) {
    for (a4 = [], s3 = [], f4 = 0; f4 < i3; f4++) if ((o4 = k2[f4]) && 16 & o4.__u) {
      for (_3 = 0, p3 = a4.length; _3 < p3; ) a4[y3 = _3 + p3 >> 1] < o4.__i ? _3 = y3 + 1 : p3 = y3;
      a4[_3] = o4.__i, s3[f4] = _3 + 1;
    }
    for (_3 = a4.length; f4--; ) s3[f4] && (s3[f4] == _3 ? _3-- : k2[f4].__u |= 4);
  }
  if (d3) for (f4 = 0; f4 < v3; f4++) !(e3 = r3[f4]) || 2 & e3.__u || (e3.__e == u3 && (u3 = S(e3)), J(e3, e3));
  return u3;
}
function A(n2, t3, r3, u3) {
  var i3, f4, o4, e3;
  if ("function" == typeof n2.type) {
    if (n2.props.__P) return t3;
    if (i3 = n2.__k) for (f4 = 0; f4 < i3.length; f4++) i3[f4] && (i3[f4].__ = n2, t3 = A(i3[f4], t3, r3, false));
    return t3;
  }
  for (t3 && !t3.parentNode && (t3 = S(n2)) && !t3.parentNode && (t3 = null), o4 = n2.__e, e3 = t3; e3 && 8 == e3.nodeType; ) e3 = e3.nextSibling;
  for (o4 != e3 && (!u3 && r3.moveBefore && o4.parentNode ? r3.moveBefore(o4, t3) : r3.insertBefore(o4, t3 || null)), t3 = o4; (t3 = t3 && t3.nextSibling) && 8 == t3.nodeType && !t3.data.startsWith("$s"); ) ;
  return t3;
}
function P(n2, t3, r3, u3) {
  var i3, f4 = n2.key, o4 = n2.type, e3 = t3[r3], l3 = e3 && !(2 & e3.__u);
  if (null === e3 && null == f4 || l3 && f4 == e3.key && o4 == e3.type) return r3;
  if (u3 > (l3 ? 1 : 0)) {
    for (i3 = r3 - 1; i3 >= 0; i3--) if ((e3 = t3[i3]) && !(2 & e3.__u) && f4 == e3.key && o4 == e3.type) return i3;
    for (i3 = r3 + 1; i3 < t3.length; i3++) if ((e3 = t3[i3]) && !(2 & e3.__u) && f4 == e3.key && o4 == e3.type) return i3;
  }
  return -1;
}
function T(n2, t3, r3) {
  null == r3 && (r3 = ""), "-" == t3[0] ? n2.setProperty(t3, r3) : n2[t3] = r3;
}
function N(n2, t3, r3, u3, i3) {
  var f4, o4;
  if ("style" == t3) if ("string" == typeof r3) n2.style.cssText = r3;
  else {
    if ("string" == typeof u3 && (n2.style.cssText = u3 = ""), u3) for (t3 in u3) r3 && t3 in r3 || T(n2.style, t3);
    if (r3) for (t3 in r3) u3 && r3[t3] == u3[t3] || T(n2.style, t3, r3[t3]);
  }
  else if ("o" == t3[0] && "n" == t3[1]) "function" != typeof r3 && (r3 = null), "function" != typeof u3 && (u3 = null), (n2.__e || (n2.__e = {}))[t3] = r3, r3 && u3 || (o4 = a[t3] || (a[t3] = V(t3)), (n2.__a || (n2.__a = {}))[t3] = c, f4 = t3 != (t3 = t3.replace(l, "$1")), (t3 = t3.slice(2))[0] < "a" && (t3 = t3.toLowerCase()), r3 ? n2.addEventListener(t3, o4, f4) : n2.removeEventListener(t3, o4, f4));
  else {
    if ("http://www.w3.org/2000/svg" == i3) t3 = t3.replace(/xlink(H|:h)/, "h").replace(/sName$/, "s");
    else if ("width" != t3 && "height" != t3 && "href" != t3 && "list" != t3 && "form" != t3 && "tabIndex" != t3 && "download" != t3 && "rowSpan" != t3 && "colSpan" != t3 && "role" != t3 && "popover" != t3 && t3 in n2) try {
      return void (n2[t3] = null == r3 ? "" : r3);
    } catch (n3) {
    }
    if ("function" == typeof r3) return;
    null == r3 || false === r3 && "-" != t3[4] ? n2.removeAttribute(t3) : n2.setAttribute(t3, "popover" == t3 && 1 == r3 ? "" : r3);
  }
}
function V(t3) {
  return function(r3) {
    var u3 = this.__e;
    if (u3) {
      if (u3 = u3[t3], null == r3[e]) r3[e] = c++;
      else if (r3[e] < this.__a[t3]) return;
      return u3(n.event ? n.event(r3) : r3);
    }
  };
}
function z(t3, r3, u3, i3, f4, o4, e3, l3, c3, a4) {
  var s3, p3, v3, d3, k2, b, m3, M, C3, j3, L2, H2, q2, A3, O, P2, T3, N2, V2 = r3.type;
  if (r3.constructor !== h) return null;
  128 & u3.__u && (c3 = 32 & u3.__u, s3 = u3.__c.__z) && (r3.__u |= c3, p3 = o4 = [], 8 == s3.nodeType ? l3 = B(s3, o4) : o4.push(s3), l3 = o4[0] || l3), (s3 = n.__b) && s3(r3);
  n: if ("function" == typeof V2) {
    v3 = e3.length;
    try {
      if (M = r3.props, C3 = (s3 = V2.prototype) && s3.render, j3 = (s3 = V2.contextType) && i3[s3.__c], L2 = s3 ? j3 ? j3.props.value : s3.__ : i3, (d3 = u3.__c) ? (r3.__c = d3, 2 & d3.__g && (d3.__g |= 1)) : (C3 ? r3.__c = d3 = new V2(M, L2) : (r3.__c = d3 = new x(M, L2), d3.constructor = V2, d3.render = K), j3 && j3.sub(d3), d3.state || (d3.state = {}), d3.__n = i3, d3.__g |= 8, d3.__h = [], d3.__k = []), C3 && (d3.__s || (d3.__s = d3.state), V2.getDerivedStateFromProps && (d3.__s == d3.state && (d3.__s = _({}, d3.__s)), _(d3.__s, V2.getDerivedStateFromProps(M, d3.__s)))), k2 = d3.props, b = d3.state, d3.__v = r3, u3.__c) {
        if (M !== k2 && C3 && !V2.getDerivedStateFromProps && d3.componentWillReceiveProps && d3.componentWillReceiveProps(M, L2), r3.__v == u3.__v && !(8 & d3.__g) || !(4 & d3.__g) && d3.shouldComponentUpdate && false === d3.shouldComponentUpdate(M, d3.__s, L2)) {
          r3.__v != u3.__v && (d3.props = M, d3.state = d3.__s, d3.__g &= -9), r3.__e = u3.__e, r3.__k = u3.__k, r3.__k.some(function(n2) {
            n2 && (n2.__ = r3);
          }), y.push.apply(d3.__h, d3.__k), d3.__k = [], d3.__h.length && e3.push(d3), l3 = S(u3);
          break n;
        }
        d3.componentWillUpdate && d3.componentWillUpdate(M, d3.__s, L2), C3 && d3.componentDidUpdate && d3.__h.push(function() {
          d3.componentDidUpdate(k2, b, m3);
        });
      } else C3 && !V2.getDerivedStateFromProps && d3.componentWillMount && d3.componentWillMount(), C3 && d3.componentDidMount && d3.__h.push(d3.componentDidMount);
      d3.context = L2, d3.props = M, d3.__P = t3, d3.__g &= -5, H2 = n.__r, q2 = C3 ? 25 : 0;
      do {
        d3.__g &= -9, H2 && H2(r3), s3 = d3.render(d3.props, d3.state = d3.__s, d3.context);
      } while (8 & d3.__g && ++q2 < 25);
      C3 && (y.push.apply(d3.__h, d3.__k), d3.__k = []), d3.state = d3.__s, d3.getChildContext && (i3 = _({}, i3, d3.getChildContext())), C3 && u3.__c && d3.getSnapshotBeforeUpdate && (m3 = d3.getSnapshotBeforeUpdate(k2, b)), A3 = s3 && s3.type === $2 && null == s3.key ? s3.props.children : s3, M.__P && (s3 = l3, f4 = (t3 = M.__P).namespaceURI, c3 = o4 = null, u3.props && u3.props.__P != t3 && (u3.__k.some(function(n2) {
        n2 && J(n2, n2);
      }), u3.__k = null), l3 = u3.__k ? S(u3, 0) : null), l3 = I(t3, w(A3) ? A3 : [A3], r3, u3, i3, f4, o4, e3, l3, c3, a4), M.__P && (r3.__e = null, l3 = s3), r3.__u &= -161, p3 && p3.some(g), d3.__h.length && e3.push(d3), 1 & d3.__g && (d3.__g &= -4);
    } catch (t4) {
      if (e3.length = v3, r3.__v = null, c3 || o4) if (t4 && t4.then) {
        if (r3.__u |= 128 | c3, o4) {
          for (~(T3 = o4.indexOf(l3 || void 0)) || (T3 = o4.length); (N2 = o4[T3 - 1]) && 8 == N2.nodeType; ) T3--;
          for (; T3 < o4.length; T3++) if (N2 = o4[T3]) if (o4[T3] = null, O) {
            if (N2 == P2) break;
          } else {
            if (8 != N2.nodeType) break;
            N2.data.startsWith("$s") && (P2 = B(O = N2));
          }
        }
        if (!O) {
          for (; l3 && 8 == l3.nodeType && l3.nextSibling; ) l3 = l3.nextSibling;
          O = l3;
        }
        (s3 = B(O = r3.__c.__z || (r3.__c.__z = O))) ? (r3.__e = O, l3 = s3) : r3.__e = l3, l3 = l3 && l3.nextSibling;
      } else o4 && o4.some(g);
      else r3.__e = u3.__e;
      r3.__k || (r3.__k = u3.__k || []), t4 && t4.then || D(r3), n.__e(t4, r3, u3);
    }
  } else l3 = r3.__e = F(u3.__e, r3, u3, i3, f4, o4, e3, c3, a4, t3);
  return (s3 = n.diffed) && s3(r3), l3;
}
function B(n2, t3) {
  if (n2 && 8 == n2.nodeType && n2.data.startsWith("$s")) for (var r3 = 1; n2 = n2.nextSibling; ) {
    if (8 == n2.nodeType) {
      if (n2.data.startsWith("$s")) r3++;
      else if (n2.data.startsWith("/$s") && !--r3) return n2;
    }
    t3 && t3.push(n2);
  }
}
function D(n2) {
  n2 && (n2.__c && (n2.__c.__g |= 4), n2.__k && n2.__k.some(D));
}
function E(t3, r3, u3) {
  for (var i3 = 0; i3 < u3.length; ) G(u3[i3++], u3[i3++], u3[i3++]);
  n.__c && n.__c(r3, t3), t3.some(function(r4) {
    try {
      t3 = r4.__h, r4.__h = [], t3.some(function(n2) {
        n2.call(r4);
      });
    } catch (t4) {
      n.__e(t4, r4.__v);
    }
  });
}
function F(t3, r3, u3, i3, f4, o4, e3, l3, c3, a4) {
  var s3, h3, y3, _3, k2, b, m3, M, $3 = u3.props || p, x2 = r3.props, C3 = r3.type;
  if ("svg" == C3 ? f4 = "http://www.w3.org/2000/svg" : "math" == C3 ? f4 = "http://www.w3.org/1998/Math/MathML" : f4 || (f4 = "http://www.w3.org/1999/xhtml"), o4) {
    for (s3 = 0; s3 < o4.length; s3++) if ((k2 = o4[s3]) && (C3 ? k2.localName == C3 : 3 == k2.nodeType)) {
      t3 = k2, o4[s3] = null;
      break;
    }
  }
  if (!t3) {
    if (M = a4.ownerDocument || document, !C3) return M.createTextNode(x2);
    t3 = M.createElementNS(f4, C3, x2.is ? x2 : a4), l3 && (n.__m && n.__m(r3, o4), l3 = false), o4 = null;
  }
  if (C3) {
    if (a4 = "template" == C3 && t3.content || t3, o4 = "textarea" == C3 && null != x2.defaultValue ? null : o4 && d.call(a4.childNodes), !l3 && o4) for ($3 = {}, s3 = 0; s3 < t3.attributes.length; s3++) $3[(k2 = t3.attributes[s3]).name] = k2.value;
    for (s3 in $3) k2 = $3[s3], "dangerouslySetInnerHTML" == s3 ? y3 = k2 : "children" == s3 || s3 in x2 || "value" == s3 && "defaultValue" in x2 || "checked" == s3 && "defaultChecked" in x2 || N(t3, s3, null, k2, f4);
    for (s3 in x2) k2 = x2[s3], "children" == s3 ? _3 = k2 : "dangerouslySetInnerHTML" == s3 ? h3 = k2 : "value" == s3 ? b = k2 : "checked" == s3 ? m3 = k2 : l3 && "function" != typeof k2 || $3[s3] === k2 || N(t3, s3, k2, $3[s3], f4);
    h3 ? (l3 || y3 && (h3.__html == y3.__html || h3.__html == t3.innerHTML) || (t3.innerHTML = h3.__html), r3.__k = []) : (y3 && (t3.textContent = ""), ("foreignObject" == C3 || "http://www.w3.org/1998/Math/MathML" == f4 && v.test(C3)) && (f4 = "http://www.w3.org/1999/xhtml"), I(a4, w(_3) ? _3 : [_3], r3, u3, i3, f4, o4, e3, o4 ? o4[0] : u3.__k && S(u3, 0), l3, c3), o4 && o4.some(g)), l3 && "textarea" != C3 || (s3 = "value", "progress" == C3 && null == b ? t3.removeAttribute(s3) : null == b || b === t3[s3] && ("progress" != C3 || b) || N(t3, s3, b, $3[s3], f4), s3 = "checked", null != m3 && m3 != t3[s3] && N(t3, s3, m3, $3[s3], f4));
  } else $3 === x2 || l3 && t3.data == x2 || (t3.data = x2);
  return t3;
}
function G(t3, r3, u3, i3) {
  try {
    "function" == typeof t3 ? r3 ? r3.__x = t3(r3) || 1 : i3 && (i3 = i3.__c || i3.__e) && (r3 = i3.__x) && (i3.__x = null, "function" == typeof r3 ? r3() : t3(null)) : t3.current = r3;
  } catch (t4) {
    n.__e(t4, u3);
  }
}
function J(t3, r3, u3) {
  var i3, f4, o4, e3;
  if (n.unmount && n.unmount(t3), !(i3 = t3.ref) || i3.current && i3.current != t3.__e || G(i3, null, r3, t3), i3 = t3.__c) {
    if (i3.componentWillUnmount) try {
      i3.componentWillUnmount();
    } catch (t4) {
      n.__e(t4, r3);
    }
    i3.__P = i3.__n = null;
  }
  if (i3 = t3.__k) for (e3 = 0; e3 < i3.length; e3++) i3[e3] && J(i3[e3], r3, "function" != typeof t3.type || u3 && !t3.props.__P);
  !u3 && (i3 = t3.__c) && (i3 = i3.__z) && (f4 = B(i3, o4 = [])) && (i3 == t3.__e && o4.some(g), g(f4), g(i3)), u3 || g(t3.__e), t3.__e = t3.__c = t3.__ = null;
}
function K(n2, t3, r3) {
  return this.constructor(n2, r3);
}
function Q(t3, r3) {
  var u3, i3, f4, o4;
  n.__ && n.__(t3, r3), 9 == r3.nodeType && (r3 = r3.documentElement), i3 = (u3 = t3 && 32 & t3.__u) ? null : r3.__k, r3.__k = m($2, { children: [t3] }), f4 = [], o4 = [], z(r3, r3.__k, i3 || p, p, r3.namespaceURI, i3 ? null : r3.firstChild ? d.call(r3.childNodes) : null, f4, i3 ? i3.__e : r3.firstChild, u3, o4), E(f4, r3.__k, o4), r3.__k.props.children = null;
}
function U(n2) {
  function t3(n3) {
    var r3, u3;
    return this.getChildContext || (r3 = /* @__PURE__ */ new Set(), (u3 = {})[t3.__c] = this, this.getChildContext = function() {
      return u3;
    }, this.shouldComponentUpdate = function(n4) {
      this.props.value != n4.value && r3.forEach(function(n5) {
        n5.__g |= 4, L(n5);
      });
    }, this.sub = function(n4) {
      r3.add(n4);
      var t4 = n4.componentWillUnmount;
      n4.componentWillUnmount = function() {
        r3.delete(n4), t4 && t4.call(n4);
      };
    }), n3.children;
  }
  return t3.__c = "__cC" + s++, t3.__ = n2, t3.Provider = (t3.Consumer = function(n3, t4) {
    return n3.children(t4);
  }).contextType = t3, t3;
}
n = { __e: function(n2, t3, r3, u3) {
  for (var i3, o4, e3; t3 = t3.__; ) if ((i3 = t3.__c) && !(1 & i3.__g)) {
    i3.__g |= 4;
    try {
      if ((e3 = (o4 = i3.constructor) && o4.getDerivedStateFromError) && i3.setState(o4.getDerivedStateFromError(n2)), i3.componentDidCatch && (i3.componentDidCatch(n2, u3 || {}), e3 = 1), e3 && 8 & i3.__g) return void (i3.__g |= 2);
    } catch (t4) {
      n2 = t4;
    }
  }
  throw f = 0, n2;
} }, t = 0, r = function(n2) {
  return null != n2 && n2.constructor === h;
}, x.prototype.setState = function(n2, t3) {
  var r3 = this.__s;
  r3 && r3 != this.state || (r3 = this.__s = _({}, this.state)), "function" == typeof n2 && (n2 = n2(_({}, r3), this.props)), n2 && (_(r3, n2), this.__v && (t3 && this.__k.push(t3), L(this)));
}, x.prototype.forceUpdate = function(n2) {
  this.__v && (this.__g |= 4, n2 && this.__h.push(n2), L(this));
}, x.prototype.render = $2, u = [], f = 0, o = function(n2, t3) {
  return n2.__v.__b - t3.__v.__b;
}, e = /* @__PURE__ */ Symbol(), l = /(PointerCapture)$|Capture$/i, c = 0, a = {}, s = 0;

// node_modules/preact/hooks/dist/hooks.mjs
var t2;
var r2;
var u2;
var i2;
var o2 = Object.is;
var f2 = 0;
var c2 = [];
var e2 = [];
var a2 = n;
var v2 = a2.__b;
var l2 = a2.__r;
var m2 = a2.diffed;
var h2 = a2.__c;
var s2 = a2.unmount;
var p2 = a2.__;
function y2(n2, t3) {
  a2.__h && a2.__h(r2, n2, f2 || t3), f2 = 0;
  var u3 = r2.__H || (r2.__H = { __: [], __h: [] });
  return n2 >= u3.__.length && u3.__.push({}), u3.__[n2];
}
function d2(n2) {
  return f2 = 1, _2(G2, n2);
}
function _2(n2, u3, i3) {
  var f4 = y2(t2++, 2);
  if (f4.t = n2, !f4.__c && (f4.__ = [i3 ? i3(u3) : G2(void 0, u3), function(n3) {
    var t3 = (f4.__N || f4.__)[0], r3 = f4.t(t3, n3);
    o2(t3, r3) || (f4.__N = [r3, f4.__[1]], f4.__c.setState({}));
  }], f4.__c = r2, !r2.__f)) {
    r2.__f = true;
    var c3 = r2.shouldComponentUpdate;
    r2.shouldComponentUpdate = function(n3, t3, r3) {
      var u4 = this.__H;
      if (!u4) return true;
      var i4 = false, f5 = this.props != n3;
      if (u4.__.some(function(n4) {
        n4.__N && (i4 = true, o2(n4.__[0], n4.__N[0]) || (f5 = true));
      }), c3) {
        var e3 = c3.call(this, n3, t3, r3);
        return i4 ? e3 || f5 : e3;
      }
      return !i4 || f5;
    };
  }
  return f4.__;
}
function A2(n2, u3) {
  var i3 = y2(t2++, 3);
  !a2.__s && E2(i3.__H, u3) && (i3.__P = true, i3.__ = n2, i3.u = u3, r2.__H.__h.push(i3));
}
function F2(n2, u3) {
  var i3 = y2(t2++, 4);
  !a2.__s && E2(i3.__H, u3) && (i3.__P = false, i3.__ = n2, i3.u = u3, r2.__h.push(i3));
}
function T2(n2) {
  return f2 = 5, w2(function() {
    return { current: n2 };
  }, []);
}
function w2(n2, r3) {
  var u3 = y2(t2++, 7);
  return E2(u3.__H, r3) && (u3.__ = n2(), u3.__H = r3), u3.__;
}
function j2(n2) {
  var u3 = r2.context[n2.__c], i3 = y2(t2++, 9);
  return i3.c = n2, u3 ? (null == i3.__ && (i3.__ = true, u3.sub(r2)), u3.props.value) : n2.__;
}
function g2() {
  var n2;
  do {
    for (; n2 = e2.shift(); ) try {
      C2(n2);
    } catch (t4) {
      a2.__e(t4, { __: (n2 = n2.__P) && n2.__v });
    }
    for (; n2 = c2.shift(); ) {
      var t3 = n2.__H;
      if (n2.__P && t3) try {
        t3.__h.some(C2), t3.__h.some(D2), t3.__h = [];
      } catch (r3) {
        t3.__h = [], a2.__e(r3, n2.__v);
      }
    }
  } while (e2.length);
}
a2.__b = function(n2) {
  r2 = null, v2 && v2(n2);
}, a2.__ = function(n2, t3) {
  n2 && t3.__k && t3.__k.__m && (n2.__m = t3.__k.__m), p2 && p2(n2, t3);
}, a2.__r = function(n2) {
  l2 && l2(n2), t2 = 0;
  var i3 = (r2 = n2.__c).__H;
  i3 && (u2 == r2 ? r2.__h = [] : (i3.__h.some(C2), i3.__h.some(D2), t2 = 0), i3.__h = [], i3.__.some(function(n3) {
    n3.__N && (n3.__ = n3.__N), n3.u = n3.__N = void 0;
  })), u2 = r2;
}, a2.diffed = function(n2) {
  m2 && m2(n2);
  var t3 = n2.__c;
  t3 && t3.__H && (t3.__H.__h.length && B2(c2.push(t3)), t3.__H.__.some(function(n3) {
    n3.u && (n3.__H = n3.u);
  })), u2 = r2 = null;
}, a2.__c = function(n2, t3) {
  t3.some(function(n3) {
    try {
      n3.__h.some(C2), n3.__h = n3.__h.filter(function(n4) {
        return !n4.__ || D2(n4);
      });
    } catch (t4) {
      n3.__h = [function() {
        throw t4;
      }];
    }
  }), h2 && h2(n2, t3);
}, a2.unmount = function(n2) {
  s2 && s2(n2);
  var t3, r3, u3 = n2.__c;
  u3 && u3.__H && (u3.__H.__.some(function(u4) {
    try {
      if (u4.__P && u4.__c) {
        if (void 0 === r3) {
          for (r3 = n2.__; r3 && (!r3.__c || !r3.__c.__P); ) r3 = r3.__;
          r3 = r3 && r3.__c;
        }
        u4.__P = r3, B2(e2.push(u4));
      } else C2(u4);
    } catch (n3) {
      t3 = n3;
    }
  }), u3.__H = void 0, t3 && a2.__e(t3, u3.__v));
};
var k = "function" == typeof requestAnimationFrame;
function z2(n2) {
  var t3, r3 = function() {
    clearTimeout(u3), k && cancelAnimationFrame(t3), setTimeout(n2);
  }, u3 = setTimeout(r3, 35);
  k && (t3 = requestAnimationFrame(r3));
}
function B2(n2) {
  1 != n2 && i2 == a2.requestAnimationFrame || ((i2 = a2.requestAnimationFrame) || z2)(g2);
}
function C2(n2) {
  var t3 = r2, u3 = n2.__c;
  "function" == typeof u3 && (n2.__c = void 0, u3()), r2 = t3;
}
function D2(n2) {
  var t3 = r2;
  n2.__c = n2.__(), r2 = t3;
}
function E2(n2, t3) {
  return !n2 || n2.length != t3.length || t3.some(function(t4, r3) {
    return !o2(t4, n2[r3]);
  });
}
function G2(n2, t3) {
  return "function" == typeof t3 ? t3(n2) : t3;
}

// src/ui/context.js
var PanelContext = U(
  /** @type {PanelApi | null} */
  null
);
var usePanel = () => j2(PanelContext);

// node_modules/preact/jsx-runtime/dist/jsxRuntime.mjs
var f3 = /* @__PURE__ */ Symbol.for("pv");
var o3 = 0;
function a3(t3, e3, n2, u3, a4, i3) {
  e3 || (e3 = {});
  var c3, l3, p3 = e3;
  if ("ref" in p3 && "function" != typeof t3) for (l3 in p3 = {}, e3) "ref" == l3 ? c3 = e3[l3] : p3[l3] = e3[l3];
  var s3 = { type: t3, props: p3, key: n2, ref: c3, __k: null, __: null, __b: 0, __e: null, __c: null, constructor: f3, __v: --o3, __i: -1, __u: 0 };
  return (a4 || i3) && (s3.__source = a4, s3.__self = i3), n.vnode && n.vnode(s3), s3;
}

// src/ui/icons.jsx
var PATHS = {
  x: "M6 6l12 12M18 6L6 18",
  chev: "M6 9l6 6 6-6",
  chevUp: "M6 15l6-6 6 6",
  chevLeft: "M15 6l-6 6 6 6",
  chevRight: "M9 6l6 6-6 6",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  check: "M5 12l5 5 9-10",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  db: "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
  in: "M12 3v12M7 10l5 5 5-5M4 19h16",
  out: "M12 15V3M7 8l5-5 5 5M4 19h16",
  box: "M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10",
  history: "M12 7v5l3 2M3.5 9a9 9 0 1 1-.5 3M3 4v5h5",
  refresh: "M20 11a8 8 0 0 0-14.8-4L3 9M3 4v5h5M4 13a8 8 0 0 0 14.8 4L21 15M21 20v-5h-5",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
  broom: "M14 4l-4 8M6 13h10l2 7H4zM9 20v-3M13 20v-3",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12h2M3 12h2M12 3v2M12 19v2M17 7l1.4-1.4M5.6 18.4L7 17M17 17l1.4 1.4M5.6 5.6L7 7",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  warn: "M12 4l9 16H3zM12 10v4M12 17h.01",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01",
  error: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9 9l6 6M15 9l-6 6",
  ok: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6",
  undo: "M4 9h11a5 5 0 0 1 0 10H8M4 9l4-4M4 9l4 4",
  edit: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
  book: "M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h12",
  regex: "M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 6l-3 12",
  file: "M6 3h8l4 4v14H6zM14 3v4h4",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  braces: "M8 4H7a2 2 0 0 0-2 2v4l-2 2 2 2v4a2 2 0 0 0 2 2h1M16 4h1a2 2 0 0 1 2 2v4l2 2-2 2v4a2 2 0 0 1-2 2h-1",
  palette: "M12 21a9 9 0 1 1 9-9c0 2-1.5 3-3.5 3H15a2 2 0 0 0-1.4 3.4c.6.6.4 2.6-1.6 2.6zM7.5 11h.01M10 7h.01M15 7h.01M17.5 11h.01",
  layers: "M12 3l9 5-9 5-9-5zM3 13l9 5 9-5"
};
function Icon({ name, size = 16, class: className = "" }) {
  return /* @__PURE__ */ a3("svg", { class: `gvu-ico ${className}`, width: size, height: size, viewBox: "0 0 24 24", "aria-hidden": "true", focusable: "false", children: /* @__PURE__ */ a3("path", { d: PATHS[name] }) });
}

// src/ui/kit.jsx
var cx = (...names) => names.filter(Boolean).join(" ");
function IconButton({ icon, label, class: className = "", ...rest }) {
  return /* @__PURE__ */ a3("button", { type: "button", class: cx("icon-btn", className), "aria-label": label, title: label, ...rest, children: /* @__PURE__ */ a3(Icon, { name: icon }) });
}
function Switch({ checked, onChange, label, disabled = false }) {
  return /* @__PURE__ */ a3(
    "button",
    {
      type: "button",
      role: "switch",
      class: "switch",
      "aria-checked": checked ? "true" : "false",
      "aria-label": label,
      disabled,
      onClick: () => onChange(!checked)
    }
  );
}
function useReadyAfterFirstPaint(trigger) {
  const [ready, setReady] = d2(false);
  A2(() => {
    if (ready || !trigger) return void 0;
    const frame = hostWindow2.requestAnimationFrame(() => setReady(true));
    return () => hostWindow2.cancelAnimationFrame(frame);
  }, [trigger, ready]);
  return ready;
}
function useSlidingPill(containerRef, selector, deps) {
  const [pill, setPill] = d2(null);
  F2(() => {
    const container = containerRef.current;
    if (!container) return void 0;
    const measure = () => {
      const selected = container.querySelector(selector);
      setPill(selected ? { x: selected.offsetLeft, y: selected.offsetTop, w: selected.offsetWidth, h: selected.offsetHeight } : null);
    };
    measure();
    const observer = new hostWindow2.ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, deps);
  return pill;
}
function Segmented({ options, value, onChange, label, size = "", tabs = false, class: className = "" }) {
  const ref = T2(null);
  const pill = useSlidingPill(ref, '[data-on="true"]', [value, options.map((option) => option.label).join("\n")]);
  const ready = useReadyAfterFirstPaint(pill);
  const move = (event, step) => {
    const enabled = options.filter((option) => !option.disabled);
    const index = enabled.findIndex((option) => option.value === value);
    const next = enabled[(index + step + enabled.length) % enabled.length];
    if (!next) return;
    event.preventDefault();
    onChange(next.value);
    hostWindow2.requestAnimationFrame(() => ref.current?.querySelector('[data-on="true"]')?.focus());
  };
  return /* @__PURE__ */ a3("div", { ref, class: cx("seg", size && `is-${size}`, ready && "is-ready", className), role: tabs ? "tablist" : "radiogroup", "aria-label": label, children: [
    pill && /* @__PURE__ */ a3("span", { class: "seg-pill", style: { width: `${pill.w}px`, transform: `translateX(${pill.x}px)` } }),
    options.map((option) => {
      const on = option.value === value;
      return /* @__PURE__ */ a3(
        "button",
        {
          type: "button",
          role: tabs ? "tab" : "radio",
          "aria-selected": tabs ? String(on) : void 0,
          "aria-checked": tabs ? void 0 : String(on),
          "data-on": String(on),
          tabIndex: on ? 0 : -1,
          disabled: option.disabled,
          onClick: () => onChange(option.value),
          onKeyDown: (event) => {
            if (event.key === "ArrowRight") move(event, 1);
            else if (event.key === "ArrowLeft") move(event, -1);
          },
          children: [
            option.icon && /* @__PURE__ */ a3(Icon, { name: option.icon, size: 15 }),
            option.label
          ]
        },
        option.value
      );
    })
  ] });
}
function Empty({ icon = "db", title, children }) {
  return /* @__PURE__ */ a3("div", { class: "empty", children: [
    /* @__PURE__ */ a3(Icon, { name: icon, size: 28 }),
    /* @__PURE__ */ a3("div", { children: title }),
    children && /* @__PURE__ */ a3("div", { class: "acts", children })
  ] });
}
function Section({ title, children }) {
  return /* @__PURE__ */ a3("section", { class: "section", children: [
    title && /* @__PURE__ */ a3("h3", { class: "section-title", children: title }),
    children
  ] });
}
var Group = ({ children }) => /* @__PURE__ */ a3("div", { class: "group", children });
function Row({ label, hint, children }) {
  return /* @__PURE__ */ a3("div", { class: "row", children: [
    /* @__PURE__ */ a3("span", { class: "row-label", children: [
      /* @__PURE__ */ a3("span", { children: label }),
      hint && /* @__PURE__ */ a3("span", { class: "hint", children: hint })
    ] }),
    children && /* @__PURE__ */ a3("span", { class: "row-ctl", children })
  ] });
}

// src/ui/pages/data.jsx
function DataPage() {
  return /* @__PURE__ */ a3(Page, { crumb: ["数据"], children: /* @__PURE__ */ a3(Empty, { icon: "db", title: "数据页正在重写" }) });
}

// src/ui/pages/package.jsx
function PackagePage() {
  return /* @__PURE__ */ a3(Page, { crumb: ["包"], children: /* @__PURE__ */ a3(Empty, { icon: "box", title: "包页正在重写" }) });
}

// src/ui/themes.js
var THEMES = {
  fir: {
    name: "冷杉与海盐",
    scheme: "light",
    bg: "#f5f7f6",
    sunken: "#ebefed",
    surface: "#ffffff",
    hover: "#e4eae7",
    line: "#d8dfdb",
    lineStrong: "#b9c4be",
    fg: "#17231e",
    muted: "#4c5a54",
    faint: "#76847e",
    accent: "#2d5f4f",
    onAccent: "#ffffff",
    tint: "#dbe8e2",
    ok: "#1d7348",
    warn: "#875400",
    err: "#b3261e"
  },
  fig: {
    name: "暮色无花果",
    scheme: "dark",
    bg: "#1c1820",
    sunken: "#16131a",
    surface: "#241f29",
    hover: "#2e2834",
    line: "#363039",
    lineStrong: "#4f4656",
    fg: "#efe8f1",
    muted: "#b6aabb",
    faint: "#867b8c",
    accent: "#dba3c6",
    onAccent: "#1c1820",
    tint: "#3b2b38",
    ok: "#86d6a8",
    warn: "#ebc477",
    err: "#ff9191"
  },
  olive: {
    name: "橄榄盐与日光",
    scheme: "light",
    bg: "#f8f6ee",
    sunken: "#efece0",
    surface: "#fffefa",
    hover: "#e9e5d5",
    line: "#e0dbca",
    lineStrong: "#c6bfa8",
    fg: "#22241a",
    muted: "#56594a",
    faint: "#83846f",
    accent: "#55631c",
    onAccent: "#ffffff",
    tint: "#e5e9cd",
    ok: "#2b7034",
    warn: "#845300",
    err: "#ab2d1d"
  },
  dawn: {
    name: "柠檬暖橙晨曦",
    scheme: "light",
    bg: "#fff9ef",
    sunken: "#fbf0dc",
    surface: "#ffffff",
    hover: "#f8e9cf",
    line: "#efdfc1",
    lineStrong: "#dcc39a",
    fg: "#2a1d13",
    muted: "#675242",
    faint: "#977f6b",
    accent: "#ad4a16",
    onAccent: "#ffffff",
    tint: "#fbe8ad",
    ok: "#2a7340",
    warn: "#875400",
    err: "#b02117"
  },
  neon: {
    name: "霓虹夜城",
    scheme: "dark",
    bg: "#0e1120",
    sunken: "#0a0c18",
    surface: "#151a2e",
    hover: "#1d223c",
    line: "#252b48",
    lineStrong: "#363e64",
    fg: "#e9ebf9",
    muted: "#a4aad0",
    faint: "#6f77a3",
    accent: "#3fe6d4",
    onAccent: "#0a0e1c",
    tint: "#12333b",
    ok: "#5fe39e",
    warn: "#ffd36b",
    err: "#ff6f8f"
  }
};
var THEME_IDS = Object.keys(THEMES);
var AUTO_THEME = { light: "fir", dark: "fig" };
function luminance(hex) {
  const channels = hex.match(/[0-9a-f]{2}/gi).slice(0, 3).map((part) => parseInt(part, 16) / 255);
  const [r3, g3, b] = channels.map((v3) => v3 <= 0.04045 ? v3 / 12.92 : ((v3 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r3 + 0.7152 * g3 + 0.0722 * b;
}

// src/ui/pages/settings.jsx
function Swatch({ theme }) {
  return /* @__PURE__ */ a3("span", { class: "theme-swatch", style: { background: theme.bg }, "aria-hidden": "true", children: [
    /* @__PURE__ */ a3("span", { class: "line", style: { top: "12px", width: "46%", background: theme.fg } }),
    /* @__PURE__ */ a3("span", { class: "line", style: { top: "24px", width: "30%", background: theme.muted } }),
    /* @__PURE__ */ a3("span", { class: "dot", style: { background: theme.accent } })
  ] });
}
function AutoSwatch() {
  const light = THEMES[AUTO_THEME.light];
  const dark = THEMES[AUTO_THEME.dark];
  return /* @__PURE__ */ a3("span", { class: "theme-swatch", style: { background: `linear-gradient(105deg, ${light.bg} 0 50%, ${dark.bg} 50% 100%)` }, "aria-hidden": "true", children: [
    /* @__PURE__ */ a3("span", { class: "line", style: { top: "12px", width: "30%", background: light.fg } }),
    /* @__PURE__ */ a3("span", { class: "line", style: { top: "12px", left: "58%", width: "30%", background: dark.fg } }),
    /* @__PURE__ */ a3("span", { class: "dot", style: { background: dark.accent } })
  ] });
}
function ThemePicker() {
  const { themePref, setThemePref } = usePanel();
  const options = [{ id: "auto", name: "跟随酒馆" }, ...Object.entries(THEMES).map(([id, theme]) => ({ id, name: theme.name, theme }))];
  return /* @__PURE__ */ a3("div", { class: "theme-grid", role: "radiogroup", "aria-label": "主题", children: options.map((option) => /* @__PURE__ */ a3(
    "button",
    {
      type: "button",
      class: "theme-card",
      role: "radio",
      "aria-checked": String(themePref === option.id),
      onClick: () => setThemePref(option.id),
      children: [
        option.theme ? /* @__PURE__ */ a3(Swatch, { theme: option.theme }) : /* @__PURE__ */ a3(AutoSwatch, {}),
        /* @__PURE__ */ a3("span", { class: "theme-name", children: option.name })
      ]
    },
    option.id
  )) });
}
function ScriptButtons() {
  const [buttons, setButtons] = d2(() => getScriptButtons());
  const visible = (name) => buttons.find((entry) => entry.name === name)?.visible ?? false;
  const toggle = (name, on) => {
    const next = getScriptButtons().map((entry) => entry.name === name ? { ...entry, visible: on } : entry);
    replaceScriptButtons(next);
    setButtons(next);
  };
  return /* @__PURE__ */ a3(Group, { children: [BUTTON_NAME, ...MAINTENANCE_NAMES].map((name) => /* @__PURE__ */ a3(Row, { label: name, children: /* @__PURE__ */ a3(Switch, { label: name, checked: visible(name), onChange: (on) => toggle(name, on) }) }, name)) });
}
function SettingsPage() {
  const [display, setDisplay] = d2(isDataDisplayOn);
  return /* @__PURE__ */ a3(Page, { crumb: ["设置"], children: [
    /* @__PURE__ */ a3(Section, { title: "外观", children: /* @__PURE__ */ a3(ThemePicker, {}) }),
    /* @__PURE__ */ a3(Section, { title: "回复下方", children: /* @__PURE__ */ a3(Group, { children: /* @__PURE__ */ a3(Row, { label: "显示 GVU 数据", children: /* @__PURE__ */ a3(
      Switch,
      {
        label: "在回复下方显示 GVU 数据",
        checked: display,
        onChange: (on) => {
          setDataDisplay(on);
          setDisplay(on);
        }
      }
    ) }) }) }),
    /* @__PURE__ */ a3(Section, { title: "输入框上方的按钮", children: /* @__PURE__ */ a3(ScriptButtons, {}) }),
    /* @__PURE__ */ a3(Section, { title: "关于", children: /* @__PURE__ */ a3(Group, { children: /* @__PURE__ */ a3(Row, { label: "版本", children: /* @__PURE__ */ a3("span", { class: "muted num", children: "0.2.0" }) }) }) })
  ] });
}

// src/ui/prefs.js
var PREF_THEME = "gvu_theme";
var PREF_PAGE = "gvu_page";
var DARK_LUMINANCE = 0.3;
function readPref(key, fallback) {
  return getVariables({ type: "script" })?.[key] ?? fallback;
}
function writePref(key, value) {
  updateVariablesWith(
    (variables) => {
      variables[key] = value;
      return variables;
    },
    { type: "script" }
  );
}
function hostIsDark() {
  const probe = hostDocument.createElement("div");
  probe.style.color = "var(--SmartThemeBlurTintColor, rgb(23, 23, 23))";
  hostDocument.body.append(probe);
  const color = hostWindow2.getComputedStyle(probe).color;
  probe.remove();
  const numbers = (color.match(/[\d.]+/g) ?? []).map(Number);
  const channels = color.startsWith("color(") ? numbers.slice(0, 3).map((value) => value * 255) : numbers.slice(0, 3);
  if (channels.length < 3) return true;
  const hex = `#${channels.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;
  return luminance(hex) < DARK_LUMINANCE;
}
function resolveTheme(pref) {
  if (Object.hasOwn(THEMES, pref)) return pref;
  return hostIsDark() ? AUTO_THEME.dark : AUTO_THEME.light;
}

// src/ui/panel.jsx
var PANEL_TITLE = "GlobalVarUpdate";
var PANEL_CLOSE_MS = 200;
var PHONE_QUERY = "(max-width: 720px)";
var PAGES = [
  { id: "data", label: "数据", icon: "db", Component: DataPage },
  { id: "package", label: "包", icon: "box", Component: PackagePage },
  { id: "settings", label: "设置", icon: "gear", Component: SettingsPage }
];
var pageOf = (id) => PAGES.find((page) => page.id === id) ?? PAGES[0];
function useMedia(query) {
  const media = w2(() => hostWindow2.matchMedia(query), [query]);
  const [matches, setMatches] = d2(media.matches);
  A2(() => {
    const onChange = () => setMatches(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [media]);
  return matches;
}
function Page({ crumb, actions, footer, children }) {
  const { layout, close } = usePanel();
  const title = crumb.at(-1);
  if (layout === "desk") {
    return /* @__PURE__ */ a3($2, { children: [
      /* @__PURE__ */ a3("div", { class: "bar", children: [
        /* @__PURE__ */ a3("div", { class: "crumb", children: crumb.map(
          (part, index) => index === crumb.length - 1 ? /* @__PURE__ */ a3("strong", { children: part }, part) : /* @__PURE__ */ a3($2, { children: [
            /* @__PURE__ */ a3("span", { class: "is-parent", children: part }),
            /* @__PURE__ */ a3("span", { class: "sep", "aria-hidden": "true", children: "/" })
          ] }, part)
        ) }),
        /* @__PURE__ */ a3("span", { class: "spacer" }),
        actions,
        /* @__PURE__ */ a3(IconButton, { icon: "x", label: "关闭", onClick: close })
      ] }),
      /* @__PURE__ */ a3("div", { class: "body page-enter", children }),
      footer && /* @__PURE__ */ a3("div", { class: "foot", children: footer })
    ] });
  }
  return /* @__PURE__ */ a3($2, { children: [
    /* @__PURE__ */ a3("div", { class: "body page-enter", children: [
      (actions || crumb.length > 1) && /* @__PURE__ */ a3("div", { class: "toolbar", children: [
        /* @__PURE__ */ a3("span", { class: "title", children: crumb.length > 1 ? title : "" }),
        /* @__PURE__ */ a3("span", { class: "spacer" }),
        actions
      ] }),
      children
    ] }),
    footer && /* @__PURE__ */ a3("div", { class: "foot", children: footer })
  ] });
}
function SideNav({ page, subNav, navigate }) {
  const ref = T2(null);
  const subKey = subNav?.current;
  const pill = useSlidingPill(ref, '[data-on="true"]', [page, subKey, subNav?.items.map((item) => item.key).join("\n")]);
  const [ready, setReady] = d2(false);
  A2(() => {
    if (ready || !pill) return void 0;
    const frame = hostWindow2.requestAnimationFrame(() => setReady(true));
    return () => hostWindow2.cancelAnimationFrame(frame);
  }, [pill, ready]);
  return /* @__PURE__ */ a3("aside", { class: cx("side", ready && "is-ready"), children: [
    /* @__PURE__ */ a3("div", { class: "side-title", children: PANEL_TITLE }),
    /* @__PURE__ */ a3("nav", { class: "nav", ref, "aria-label": "页面", children: [
      pill && /* @__PURE__ */ a3("span", { class: "nav-pill", style: { height: `${pill.h}px`, transform: `translateY(${pill.y}px)` } }),
      PAGES.map((item) => {
        const current2 = item.id === page;
        const subs = current2 && subNav ? subNav.items : [];
        return /* @__PURE__ */ a3($2, { children: [
          /* @__PURE__ */ a3(
            "button",
            {
              type: "button",
              class: cx("nav-item", item.id === "settings" && "is-bottom"),
              "aria-current": current2 ? "page" : void 0,
              "data-on": String(current2 && !subs.some((sub) => sub.key === subKey)),
              onClick: () => navigate(item.id),
              children: [
                /* @__PURE__ */ a3(Icon, { name: item.icon }),
                item.label
              ]
            }
          ),
          subs.map((sub) => /* @__PURE__ */ a3(
            "button",
            {
              type: "button",
              class: "nav-item nav-sub",
              "aria-current": sub.key === subKey ? "true" : void 0,
              "data-on": String(sub.key === subKey),
              onClick: () => subNav.onSelect(sub.key),
              children: [
                /* @__PURE__ */ a3("span", { children: sub.label }),
                sub.meta && /* @__PURE__ */ a3("span", { class: "meta mono", children: sub.meta })
              ]
            },
            `${item.id}:${sub.key}`
          ))
        ] }, item.id);
      })
    ] })
  ] });
}
function Dialog({ dialog, finish }) {
  const { pushLayer } = usePanel();
  const confirmRef = T2(null);
  const cancelRef = T2(null);
  const inputRef = T2(null);
  const [text, setText] = d2(dialog.input?.value ?? "");
  const cancel = () => finish(dialog.input ? null : false);
  const accept = () => finish(dialog.input ? text : true);
  A2(() => {
    const pop = pushLayer(cancel);
    if (dialog.input) inputRef.current?.select();
    else (dialog.danger ? cancelRef : confirmRef).current?.focus();
    return pop;
  }, []);
  return /* @__PURE__ */ a3("div", { class: "dialog-bg", onClick: (event) => event.target === event.currentTarget && cancel(), children: /* @__PURE__ */ a3("div", { class: "dialog", role: "alertdialog", "aria-modal": "true", "aria-labelledby": "gvu-dialog-title", "aria-describedby": "gvu-dialog-body", children: [
    /* @__PURE__ */ a3("h2", { class: "dialog-title", id: "gvu-dialog-title", children: dialog.title }),
    dialog.body && /* @__PURE__ */ a3("p", { class: "dialog-body", id: "gvu-dialog-body", children: dialog.body }),
    dialog.input && /* @__PURE__ */ a3(
      "input",
      {
        ref: inputRef,
        class: "input",
        style: { marginTop: "12px" },
        type: dialog.input.type ?? "text",
        inputMode: dialog.input.type === "number" ? "numeric" : void 0,
        "aria-label": dialog.input.label ?? dialog.title,
        value: text,
        onInput: (event) => setText(event.currentTarget.value),
        onKeyDown: (event) => event.key === "Enter" && !event.isComposing && accept()
      }
    ),
    /* @__PURE__ */ a3("div", { class: "dialog-acts", children: [
      /* @__PURE__ */ a3("button", { type: "button", class: "btn", ref: cancelRef, onClick: cancel, children: dialog.cancelLabel ?? "取消" }),
      /* @__PURE__ */ a3("button", { type: "button", class: cx("btn", dialog.danger ? "is-danger" : "is-primary"), ref: confirmRef, onClick: accept, children: dialog.confirmLabel ?? "确定" })
    ] })
  ] }) });
}
function Panel({ initial, root, layers, onClosed, expose }) {
  const layout = useMedia(PHONE_QUERY) ? "phone" : "desk";
  const [open2, setOpen] = d2(false);
  const [route, setRoute] = d2(() => ({ page: pageOf(initial.page ?? readPref(PREF_PAGE, "data")).id, params: initial.params ?? {} }));
  const [subNav, setSubNav] = d2(null);
  const [dialog, setDialog] = d2(null);
  const [themePref, setThemePrefState] = d2(() => readPref(PREF_THEME, "auto"));
  const theme = w2(() => resolveTheme(themePref), [themePref]);
  const leaveGuard = T2(null);
  const closing = T2(false);
  const routeRef = T2(route);
  routeRef.current = route;
  A2(() => {
    const frame = hostWindow2.requestAnimationFrame(() => setOpen(true));
    return () => hostWindow2.cancelAnimationFrame(frame);
  }, []);
  const confirm = (options) => new Promise((resolve) => setDialog({ ...options, input: null, resolve }));
  const ask = ({ value = "", type = "text", label, ...options }) => new Promise((resolve) => setDialog({ ...options, input: { value, type, label }, resolve }));
  const finishDialog = (result) => {
    dialog?.resolve(result);
    setDialog(null);
  };
  const mayLeave = async () => leaveGuard.current ? leaveGuard.current() : true;
  const navigate = async (page, params = {}) => {
    const target = pageOf(page).id;
    const changing = target !== routeRef.current.page;
    if (changing && !await mayLeave()) return;
    if (changing) {
      leaveGuard.current = null;
      setSubNav(null);
      writePref(PREF_PAGE, target);
    }
    setRoute({ page: target, params });
  };
  const close = async () => {
    if (closing.current || !await mayLeave()) return;
    closing.current = true;
    setOpen(false);
    setTimeout(onClosed, reducedMotion() ? 0 : PANEL_CLOSE_MS);
  };
  expose({ close, navigate });
  const api = {
    layout,
    page: route.page,
    params: route.params,
    navigate,
    close,
    confirm,
    ask,
    pushLayer: layers.push,
    setLeaveGuard: (guard) => {
      leaveGuard.current = guard;
    },
    setSubNav,
    root,
    theme,
    themePref,
    setThemePref: (pref) => {
      setThemePrefState(pref);
      writePref(PREF_THEME, pref);
    }
  };
  const { Component } = pageOf(route.page);
  const content = /* @__PURE__ */ a3(Component, {}, route.page);
  return /* @__PURE__ */ a3(PanelContext.Provider, { value: api, children: /* @__PURE__ */ a3("div", { class: "gvu", "data-theme": theme, children: /* @__PURE__ */ a3(
    "div",
    {
      class: cx("overlay", open2 && "is-open", layout === "phone" && "is-phone"),
      onMouseDown: (event) => event.target === event.currentTarget && close(),
      children: [
        /* @__PURE__ */ a3("div", { class: cx("panel", layout === "desk" ? "is-desk" : "is-phone"), role: "dialog", "aria-modal": "true", "aria-label": PANEL_TITLE, tabIndex: -1, children: layout === "desk" ? /* @__PURE__ */ a3($2, { children: [
          /* @__PURE__ */ a3(SideNav, { page: route.page, subNav, navigate }),
          /* @__PURE__ */ a3("div", { class: "main", children: content })
        ] }) : /* @__PURE__ */ a3($2, { children: [
          /* @__PURE__ */ a3("div", { class: "phone-head", children: [
            /* @__PURE__ */ a3(
              Segmented,
              {
                tabs: true,
                label: "页面",
                options: PAGES.map((item) => ({ value: item.id, label: item.label })),
                value: route.page,
                onChange: navigate
              }
            ),
            /* @__PURE__ */ a3(IconButton, { icon: "x", label: "关闭", onClick: close })
          ] }),
          content
        ] }) }),
        dialog && /* @__PURE__ */ a3(Dialog, { dialog, finish: finishDialog })
      ]
    }
  ) }) });
}

// src/ui/pages/data-style.js
var DATA_PAGE_CSS = ``;

// src/ui/pages/package-style.js
var PACKAGE_PAGE_CSS = ``;

// src/ui/style.js
var toVar = (key) => `--${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
var themeRules = Object.entries(THEMES).map(([id, theme]) => {
  const vars = Object.entries(theme).filter(([key]) => key !== "name" && key !== "scheme").map(([key, value]) => `${toVar(key)}: ${value};`).join(" ");
  const shadow = theme.scheme === "dark" ? "0 24px 64px rgb(0 0 0 / 0.55), 0 0 0 1px rgb(255 255 255 / 0.04)" : "0 24px 64px rgb(20 24 22 / 0.22)";
  return `.gvu[data-theme="${id}"] { ${vars} --shadow: ${shadow}; color-scheme: ${theme.scheme}; }`;
}).join("\n");
var PANEL_CSS = `
${themeRules}

/* 根：断开从酒馆页面继承来的字体、颜色、文字阴影 */
.gvu {
  all: initial;
  display: block;
  position: fixed; inset: 0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif;
  font-size: 14px; line-height: 1.5; color: var(--fg);
  -webkit-font-smoothing: antialiased;
  --mono: ui-monospace, "SF Mono", Menlo, Consolas, "Noto Sans Mono CJK SC", monospace;
  --ease: cubic-bezier(0.2, 0.8, 0.2, 1);
  --t-fast: 120ms; --t-mid: 180ms; --t-slow: 240ms;
  --r: 8px; --r-card: 12px;
  --ctl: 30px;
}
.gvu *, .gvu *::before, .gvu *::after { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
.gvu :focus { outline: none; }
.gvu :focus-visible { outline: 2px solid var(--faint); outline-offset: 1px; }
.gvu ::selection { background: var(--tint); color: var(--fg); }
.gvu button, .gvu input, .gvu textarea { font: inherit; color: inherit; margin: 0; }
.gvu button { cursor: pointer; }
.gvu button:disabled { cursor: default; }
.gvu h1, .gvu h2, .gvu h3, .gvu p { margin: 0; font: inherit; }
.gvu-ico { flex: none; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
.gvu .num { font-variant-numeric: tabular-nums; }
.gvu .mono { font-family: var(--mono); font-size: 0.92em; }
.gvu .muted { color: var(--muted); }
.gvu .faint { color: var(--faint); }
.gvu .spacer { flex: 1; }
.gvu .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

/* 遮罩与面板 */
.overlay { position: absolute; inset: 0; display: grid; place-items: center; background: rgb(0 0 0 / 0.38); opacity: 0; transition: opacity var(--t-mid) ease; }
.overlay.is-open { opacity: 1; }
.panel { position: relative; display: flex; min-width: 0; min-height: 0; overflow: hidden; background: var(--bg); color: var(--fg); box-shadow: var(--shadow); }
.panel.is-desk {
  width: min(1000px, calc(100vw - 48px)); height: min(720px, calc(100dvh - 48px));
  border-radius: 14px; border: 1px solid var(--line);
  transform: scale(0.97); transition: transform var(--t-slow) var(--ease);
}
.overlay.is-open .panel { transform: none; }
.overlay.is-phone { place-items: end stretch; }
.panel.is-phone {
  flex-direction: column; width: 100%; height: 94dvh; border-radius: 16px 16px 0 0;
  transform: translateY(32px); transition: transform var(--t-slow) var(--ease);
}

/* 电脑端：侧栏 + 主区 */
.side { flex: none; width: 212px; display: flex; flex-direction: column; padding: 14px 8px 10px; background: var(--sunken); border-right: 1px solid var(--line); }
.side-title { padding: 4px 10px 16px; font-weight: 650; letter-spacing: 0.01em; }
.nav { position: relative; flex: 1; display: flex; flex-direction: column; gap: 1px; }
.nav-item.is-bottom { margin-top: auto; }
.nav-pill { position: absolute; left: 0; right: 0; top: 0; height: 0; border-radius: var(--r); background: var(--hover); pointer-events: none; }
.is-ready .nav-pill { transition: transform var(--t-slow) var(--ease), height var(--t-slow) var(--ease); }
.nav-item { position: relative; z-index: 1; display: flex; align-items: center; gap: 10px; height: 34px; padding: 0 10px; border: 0; border-radius: var(--r); background: none; color: var(--muted); text-align: left; transition: color var(--t-fast); }
.nav-item:hover { color: var(--fg); }
.nav-item[aria-current="page"], .nav-item[aria-current="true"] { color: var(--fg); font-weight: 560; }
.nav-item .meta { margin-left: auto; color: var(--faint); font-size: 0.82em; font-weight: 400; }
.nav-sub { height: 30px; margin-left: 18px; padding-left: 12px; font-size: 0.94em; }
.nav-sub::before { content: ""; position: absolute; left: 0; top: -1px; bottom: -1px; border-left: 1px solid var(--line-strong); }
.nav-sub span:first-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.main { flex: 1; display: flex; flex-direction: column; min-width: 0; min-height: 0; }
.bar { flex: none; display: flex; align-items: center; gap: 10px; height: 54px; padding: 0 12px 0 24px; border-bottom: 1px solid var(--line); }
.crumb { display: flex; align-items: center; gap: 7px; min-width: 0; white-space: nowrap; }
.crumb > * { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.crumb .sep { color: var(--faint); }
.crumb strong { font-weight: 600; }
.crumb .is-parent { color: var(--muted); }
.body { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 18px 24px 32px; scrollbar-width: thin; scrollbar-color: var(--line-strong) transparent; }
.page-enter { animation: gvu-fade var(--t-mid) ease both; }
.foot { flex: none; display: flex; align-items: center; gap: 8px; min-height: 56px; padding: 10px 14px 10px 24px; border-top: 1px solid var(--line); background: var(--bg); }
.foot-info { flex: 1; min-width: 0; color: var(--muted); }

/* 手机端：抓手 + 分段页签 + 卡片 */
.phone-head { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 6px 10px 10px 14px; }
.phone-head::before { content: ""; flex-basis: 100%; height: 5px; margin-bottom: 2px; background: radial-gradient(closest-side, var(--line-strong) 98%, transparent) center / 36px 5px no-repeat; }
.phone-head .seg { flex: 1; }
.phone-head .seg button { flex: 1; }
.is-phone .body { padding: 6px 14px 28px; }
.is-phone .foot { padding: 10px 14px max(10px, env(safe-area-inset-bottom)); }
.is-phone .foot .btn.is-primary { flex: 1; }
.toolbar { display: flex; align-items: center; gap: 8px; margin: 0 0 12px; min-height: 40px; }
.toolbar .title { font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* 按钮 */
.btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: var(--ctl); padding: 0 12px; border: 1px solid var(--line); border-radius: var(--r); background: var(--surface); color: var(--fg); white-space: nowrap; transition: background var(--t-fast), border-color var(--t-fast), color var(--t-fast); }
.btn:hover:not(:disabled) { background: var(--hover); }
.btn:disabled { opacity: 0.45; }
.btn.is-primary { border-color: transparent; background: var(--accent); color: var(--on-accent); font-weight: 600; }
.btn.is-primary:hover:not(:disabled) { background: var(--accent); filter: brightness(1.08); }
.btn.is-danger { border-color: transparent; background: var(--err); color: var(--bg); font-weight: 600; }
.btn.is-danger:hover:not(:disabled) { background: var(--err); filter: brightness(1.08); }
.btn.is-ghost { border-color: transparent; background: none; color: var(--muted); }
.btn.is-ghost:hover:not(:disabled) { background: var(--hover); color: var(--fg); }
.btn.is-sm { height: 26px; padding: 0 9px; font-size: 0.92em; }
.icon-btn { display: inline-grid; place-items: center; width: var(--ctl); height: var(--ctl); flex: none; border: 0; border-radius: var(--r); background: none; color: var(--muted); transition: background var(--t-fast), color var(--t-fast); }
.icon-btn:hover:not(:disabled) { background: var(--hover); color: var(--fg); }
.icon-btn:disabled { opacity: 0.4; }

/* 开关 */
.switch { position: relative; flex: none; width: 36px; height: 20px; padding: 0; border: 0; border-radius: 10px; background: var(--line-strong); transition: background var(--t-mid); }
.switch::after { content: ""; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: var(--surface); box-shadow: 0 1px 2px rgb(0 0 0 / 0.25); transition: transform var(--t-mid) var(--ease); }
.switch[aria-checked="true"] { background: var(--accent); }
.switch[aria-checked="true"]::after { transform: translateX(16px); }
.switch:disabled { opacity: 0.45; }

/* 分段控件：选中背景滑动 */
.seg { position: relative; display: inline-flex; padding: 3px; gap: 2px; border-radius: 10px; background: var(--hover); }
.seg-pill { position: absolute; top: 3px; left: 0; height: calc(100% - 6px); border-radius: 7px; background: var(--surface); box-shadow: 0 1px 2px rgb(0 0 0 / 0.16), 0 0 0 0.5px var(--line-strong); pointer-events: none; }
.seg.is-ready .seg-pill { transition: transform var(--t-slow) var(--ease), width var(--t-slow) var(--ease); }
.seg button { position: relative; z-index: 1; display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 28px; padding: 0 14px; border: 0; border-radius: 7px; background: none; color: var(--muted); white-space: nowrap; transition: color var(--t-fast); }
.seg button[aria-selected="true"], .seg button[aria-checked="true"] { color: var(--fg); font-weight: 560; }
.seg button:disabled { opacity: 0.4; }
.seg.is-sm button { height: 24px; padding: 0 10px; font-size: 0.92em; }

/* 输入框：聚焦只把边框加深 */
.input, .textarea { width: 100%; height: var(--ctl); padding: 0 10px; border: 1px solid var(--line); border-radius: var(--r); background: var(--surface); color: var(--fg); transition: border-color var(--t-fast); }
.textarea { height: auto; min-height: 72px; padding: 8px 10px; resize: vertical; line-height: 1.5; }
.input::placeholder, .textarea::placeholder { color: var(--faint); }
.input:hover, .textarea:hover { border-color: var(--line-strong); }
.input:focus, .textarea:focus, .input:focus-visible, .textarea:focus-visible { outline: none; border-color: var(--muted); }
.input.is-invalid, .textarea.is-invalid { border-color: var(--err); }
.input[type="number"] { font-variant-numeric: tabular-nums; }
.field-error { margin-top: 4px; color: var(--err); font-size: 0.88em; }
.search { position: relative; display: flex; align-items: center; }
.search .gvu-ico { position: absolute; left: 9px; color: var(--faint); pointer-events: none; }
.search .input { padding-left: 30px; }

/* 下拉：按钮 + 下方展开的列表 */
.dd { position: relative; display: inline-flex; min-width: 0; }
.dd-btn { display: inline-flex; align-items: center; gap: 8px; min-width: 0; height: var(--ctl); padding: 0 8px 0 10px; border: 1px solid var(--line); border-radius: var(--r); background: var(--surface); color: var(--fg); }
.dd-btn:hover { border-color: var(--line-strong); }
.dd-btn .label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; }
.dd-btn .gvu-ico { color: var(--faint); transition: transform var(--t-mid) var(--ease); }
.dd.is-open .dd-btn .gvu-ico { transform: rotate(180deg); }
.pop { position: absolute; z-index: 20; top: calc(100% + 4px); left: 0; min-width: 100%; max-width: 360px; max-height: 300px; overflow: auto; padding: 4px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); box-shadow: 0 10px 30px rgb(0 0 0 / 0.18); animation: gvu-pop var(--t-mid) var(--ease) both; scrollbar-width: thin; }
.pop.is-right { left: auto; right: 0; }
.pop-item { display: flex; align-items: center; gap: 9px; width: 100%; min-height: 32px; padding: 6px 10px; border: 0; border-radius: 7px; background: none; color: var(--fg); text-align: left; }
.pop-item:hover, .pop-item.is-active { background: var(--hover); }
.pop-item[aria-selected="true"] { color: var(--accent); font-weight: 560; }
.pop-item[aria-selected="true"]::after { content: ""; margin-left: auto; width: 6px; height: 6px; border-radius: 50%; background: var(--accent); }
.pop-item .hint { margin-left: auto; color: var(--faint); font-size: 0.86em; }
.pop-item.is-danger { color: var(--err); }
.pop-item:disabled { opacity: 0.45; }
.pop-sep { height: 1px; margin: 4px 6px; background: var(--line); }
.pop-label { padding: 6px 10px 2px; color: var(--faint); font-size: 0.82em; }

/* 底部弹出（手机端的菜单） */
.sheet-bg { position: absolute; inset: 0; z-index: 30; display: flex; align-items: flex-end; background: rgb(0 0 0 / 0.3); animation: gvu-fade var(--t-mid) ease both; }
.sheet { width: 100%; max-height: 80%; overflow: auto; padding: 8px 8px max(10px, env(safe-area-inset-bottom)); border-radius: 16px 16px 0 0; background: var(--surface); animation: gvu-up var(--t-slow) var(--ease) both; }
.sheet .pop-item { min-height: 46px; font-size: 1.02em; }
.sheet-title { padding: 8px 12px 6px; color: var(--muted); font-size: 0.9em; }

/* 居中确认框：淡入加轻微放大 */
.dialog-bg { position: absolute; inset: 0; z-index: 40; display: grid; place-items: center; padding: 20px; background: rgb(0 0 0 / 0.36); animation: gvu-fade var(--t-mid) ease both; }
.dialog { width: min(400px, 100%); padding: 20px 20px 16px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); box-shadow: var(--shadow); animation: gvu-zoom var(--t-mid) var(--ease) both; }
.dialog-title { font-size: 1.08em; font-weight: 650; }
.dialog-body { margin-top: 8px; color: var(--muted); white-space: pre-wrap; overflow-wrap: anywhere; }
.dialog-acts { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }
.is-phone .dialog-acts .btn { flex: 1; height: 40px; }

/* 提示条、空状态、徽章 */
.banner { display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--line); background: var(--surface); }
.banner > .gvu-ico { margin-top: 2px; }
.banner .text { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.banner .acts { display: flex; gap: 6px; margin-top: 8px; }
.banner.is-warn > .gvu-ico { color: var(--warn); }
.banner.is-err > .gvu-ico { color: var(--err); }
.banner.is-ok > .gvu-ico { color: var(--ok); }
.banner.is-info > .gvu-ico { color: var(--muted); }
.banner + .banner { margin-top: 8px; }
.empty { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 56px 16px; color: var(--muted); text-align: center; }
.empty > .gvu-ico { color: var(--faint); }
.empty .acts { display: flex; gap: 8px; margin-top: 6px; }
.badge { display: inline-flex; align-items: center; height: 20px; padding: 0 7px; border-radius: 6px; background: var(--hover); color: var(--muted); font-size: 0.8em; white-space: nowrap; }
.badge.is-accent { background: var(--tint); color: var(--fg); }
.badge.is-warn { color: var(--warn); }
.badge.is-err { color: var(--err); }
.badge.is-ok { color: var(--ok); }

/* 分组卡片（设置等列表） */
.section + .section { margin-top: 22px; }
.section-title { margin: 0 0 8px 2px; color: var(--muted); font-size: 0.86em; font-weight: 560; }
.group { border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); }
.row { position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; min-height: 46px; padding: 8px 14px; }
.row + .row::before { content: ""; position: absolute; top: 0; left: 14px; right: 0; border-top: 1px solid var(--line); }
.row-label { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; }
.row-label .hint { color: var(--faint); font-size: 0.86em; }
.row-ctl { display: flex; align-items: center; gap: 8px; margin-left: auto; }

/* 主题选择：每张卡片是该主题的缩略样张 */
.theme-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
.theme-card { display: flex; flex-direction: column; gap: 8px; padding: 8px; border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); color: var(--fg); text-align: left; transition: border-color var(--t-fast); }
.theme-card:hover { border-color: var(--line-strong); }
.theme-card[aria-checked="true"] { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
.theme-swatch { position: relative; height: 54px; border-radius: 8px; overflow: hidden; border: 1px solid rgb(127 127 127 / 0.18); }
.theme-swatch .line { position: absolute; left: 10px; height: 5px; border-radius: 3px; }
.theme-swatch .dot { position: absolute; right: 10px; bottom: 10px; width: 22px; height: 12px; border-radius: 6px; }
.theme-name { display: flex; align-items: center; gap: 6px; padding: 0 2px; font-size: 0.92em; }

/* 加载 */
.skel { height: 12px; border-radius: 4px; background: linear-gradient(90deg, var(--hover) 0 40%, var(--line) 50%, var(--hover) 60% 100%); background-size: 300% 100%; animation: gvu-shimmer 1.4s linear infinite; }
.spinner { width: 16px; height: 16px; border: 2px solid var(--line-strong); border-top-color: var(--fg); border-radius: 50%; animation: gvu-spin 0.8s linear infinite; }

@keyframes gvu-fade { from { opacity: 0; } }
@keyframes gvu-zoom { from { opacity: 0; transform: scale(0.96); } }
@keyframes gvu-pop { from { opacity: 0; transform: translateY(-4px); } }
@keyframes gvu-up { from { transform: translateY(100%); } }
@keyframes gvu-shimmer { from { background-position: 100% 0; } to { background-position: 0 0; } }
@keyframes gvu-spin { to { transform: rotate(360deg); } }

/* 粗指针：触控目标至少 40px */
@media (pointer: coarse) {
  .gvu { --ctl: 40px; }
  .icon-btn { width: 40px; height: 40px; }
  .btn.is-sm { height: 34px; }
  .seg button { height: 34px; }
  .switch { width: 44px; height: 26px; border-radius: 13px; }
  .switch::after { width: 22px; height: 22px; }
  .switch[aria-checked="true"]::after { transform: translateX(18px); }
  .pop-item { min-height: 42px; }
}

/* 各页自己的样式 */
${DATA_PAGE_CSS}
${PACKAGE_PAGE_CSS}

/* 系统开了“减弱动态效果”就全关 */
@media (prefers-reduced-motion: reduce) {
  .gvu *, .gvu *::before, .gvu *::after { transition: none !important; animation: none !important; }
}
`;

// src/ui/mount.jsx
var HOST_ID = "gvu-panel-host";
var HOST_Z_INDEX = 9999;
var FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
var current = null;
var isInHostDialog = (event) => event.composedPath().some((node) => node.tagName === "DIALOG");
function openPanel(initial = {}) {
  if (current) {
    if (initial.page) current.navigate(initial.page, initial.params);
    return;
  }
  hostDocument.getElementById(HOST_ID)?.remove();
  const host = hostDocument.createElement("div");
  host.id = HOST_ID;
  host.style.cssText = `position: fixed; inset: 0; z-index: ${HOST_Z_INDEX};`;
  const root = host.attachShadow({ mode: "open" });
  const style = hostDocument.createElement("style");
  style.textContent = PANEL_CSS;
  root.append(style);
  hostDocument.body.append(host);
  const previousFocus = hostDocument.activeElement;
  const layers = [];
  const pushLayer = (onEscape) => {
    const entry = { onEscape };
    layers.push(entry);
    return () => {
      const index = layers.indexOf(entry);
      if (index >= 0) layers.splice(index, 1);
    };
  };
  const panelElement = () => root.querySelector(".panel");
  const trapScope = () => [...root.querySelectorAll(".dialog, .sheet")].at(-1) ?? panelElement();
  const onKeyDown = (event) => {
    if (isInHostDialog(event)) return;
    if (event.key === "Tab") trapTab(event);
    if (event.key !== "Escape" || event.isComposing) return;
    event.stopPropagation();
    event.preventDefault();
    const top = layers.at(-1);
    if (top) top.onEscape();
    else if (root.activeElement?.matches?.("input, textarea")) panelElement()?.focus();
    else api.close();
  };
  const trapTab = (event) => {
    const scope = trapScope();
    if (!scope) return;
    const items = [...scope.querySelectorAll(FOCUSABLE)].filter((element) => element.getClientRects().length > 0);
    const active = root.activeElement;
    if (items.length === 0) {
      event.preventDefault();
      scope.focus();
      return;
    }
    const outside = !active || !scope.contains(active) || active === scope;
    if (event.shiftKey && (outside || active === items[0])) {
      event.preventDefault();
      items.at(-1).focus();
    } else if (!event.shiftKey && (outside || active === items.at(-1))) {
      event.preventDefault();
      items[0].focus();
    }
  };
  const onFocusIn = (event) => {
    if (!event.composedPath().includes(host) && !isInHostDialog(event)) (trapScope() ?? panelElement())?.focus();
  };
  const blockDrop = (event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  hostDocument.addEventListener("keydown", onKeyDown, true);
  hostDocument.addEventListener("focusin", onFocusIn, true);
  host.addEventListener("dragover", blockDrop);
  host.addEventListener("drop", blockDrop);
  const api = {
    close: () => {
    },
    navigate: () => {
    },
    teardown: () => {
      hostDocument.removeEventListener("keydown", onKeyDown, true);
      hostDocument.removeEventListener("focusin", onFocusIn, true);
      Q(null, root);
      host.remove();
      current = null;
      if (previousFocus instanceof hostWindow2.HTMLElement && previousFocus.isConnected) previousFocus.focus();
    }
  };
  current = api;
  Q(
    /* @__PURE__ */ a3(
      Panel,
      {
        initial,
        root,
        layers: { push: pushLayer },
        onClosed: () => api.teardown(),
        expose: ({ close, navigate }) => {
          api.close = close;
          api.navigate = navigate;
        }
      }
    ),
    root
  );
  hostWindow2.requestAnimationFrame(() => panelElement()?.focus());
}
function destroyPanel() {
  current?.teardown();
}

// src/ui/entry.js
var WAND_ITEM_ID = "gvu-wand-item";
var [REPROCESS, REPLAY, RELOAD, CLEAR_OLD] = MAINTENANCE_NAMES;
var MAINTENANCE_BUTTONS = {
  [REPROCESS]: () => reprocessLatest(hostConfirm),
  [REPLAY]: async () => {
    const start = await hostAskFloor();
    if (start !== null) await replayFrom(start, hostConfirm);
  },
  [RELOAD]: reloadInit,
  [CLEAR_OLD]: () => clearOld(hostConfirm)
};
var open = guarded("GVU 面板", () => openPanel());
appendInexistentScriptButtons([
  { name: BUTTON_NAME, visible: true },
  ...MAINTENANCE_NAMES.map((name) => ({ name, visible: false }))
]);
eventOn(getButtonEvent(BUTTON_NAME), open);
for (const [name, task] of Object.entries(MAINTENANCE_BUTTONS)) eventOn(getButtonEvent(name), runMaintenance(task));
hostDocument.getElementById(WAND_ITEM_ID)?.remove();
var wandItem = hostDocument.createElement("div");
wandItem.id = WAND_ITEM_ID;
wandItem.className = "list-group-item flex-container flexGap5 interactable";
wandItem.tabIndex = 0;
wandItem.setAttribute("role", "listitem");
var wandIcon = hostDocument.createElement("div");
wandIcon.className = "fa-fw fa-solid fa-globe extensionsMenuExtensionButton";
var wandLabel = hostDocument.createElement("span");
wandLabel.textContent = BUTTON_NAME;
wandItem.append(wandIcon, wandLabel);
wandItem.addEventListener("click", open);
hostDocument.getElementById("extensionsMenu")?.append(wandItem);
window.addEventListener("pagehide", () => {
  destroyPanel();
  wandItem.remove();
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
