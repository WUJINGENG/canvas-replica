var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// node_modules/react/cjs/react.production.js
var require_react_production = __commonJS({
  "node_modules/react/cjs/react.production.js"(exports) {
    "use strict";
    var REACT_ELEMENT_TYPE = /* @__PURE__ */ Symbol.for("react.transitional.element");
    var REACT_PORTAL_TYPE = /* @__PURE__ */ Symbol.for("react.portal");
    var REACT_FRAGMENT_TYPE = /* @__PURE__ */ Symbol.for("react.fragment");
    var REACT_STRICT_MODE_TYPE = /* @__PURE__ */ Symbol.for("react.strict_mode");
    var REACT_PROFILER_TYPE = /* @__PURE__ */ Symbol.for("react.profiler");
    var REACT_CONSUMER_TYPE = /* @__PURE__ */ Symbol.for("react.consumer");
    var REACT_CONTEXT_TYPE = /* @__PURE__ */ Symbol.for("react.context");
    var REACT_FORWARD_REF_TYPE = /* @__PURE__ */ Symbol.for("react.forward_ref");
    var REACT_SUSPENSE_TYPE = /* @__PURE__ */ Symbol.for("react.suspense");
    var REACT_MEMO_TYPE = /* @__PURE__ */ Symbol.for("react.memo");
    var REACT_LAZY_TYPE = /* @__PURE__ */ Symbol.for("react.lazy");
    var REACT_ACTIVITY_TYPE = /* @__PURE__ */ Symbol.for("react.activity");
    var MAYBE_ITERATOR_SYMBOL = Symbol.iterator;
    function getIteratorFn(maybeIterable) {
      if (null === maybeIterable || "object" !== typeof maybeIterable) return null;
      maybeIterable = MAYBE_ITERATOR_SYMBOL && maybeIterable[MAYBE_ITERATOR_SYMBOL] || maybeIterable["@@iterator"];
      return "function" === typeof maybeIterable ? maybeIterable : null;
    }
    var ReactNoopUpdateQueue = {
      isMounted: function() {
        return false;
      },
      enqueueForceUpdate: function() {
      },
      enqueueReplaceState: function() {
      },
      enqueueSetState: function() {
      }
    };
    var assign = Object.assign;
    var emptyObject = {};
    function Component(props, context, updater) {
      this.props = props;
      this.context = context;
      this.refs = emptyObject;
      this.updater = updater || ReactNoopUpdateQueue;
    }
    Component.prototype.isReactComponent = {};
    Component.prototype.setState = function(partialState, callback) {
      if ("object" !== typeof partialState && "function" !== typeof partialState && null != partialState)
        throw Error(
          "takes an object of state variables to update or a function which returns an object of state variables."
        );
      this.updater.enqueueSetState(this, partialState, callback, "setState");
    };
    Component.prototype.forceUpdate = function(callback) {
      this.updater.enqueueForceUpdate(this, callback, "forceUpdate");
    };
    function ComponentDummy() {
    }
    ComponentDummy.prototype = Component.prototype;
    function PureComponent(props, context, updater) {
      this.props = props;
      this.context = context;
      this.refs = emptyObject;
      this.updater = updater || ReactNoopUpdateQueue;
    }
    var pureComponentPrototype = PureComponent.prototype = new ComponentDummy();
    pureComponentPrototype.constructor = PureComponent;
    assign(pureComponentPrototype, Component.prototype);
    pureComponentPrototype.isPureReactComponent = true;
    var isArrayImpl = Array.isArray;
    function noop() {
    }
    var ReactSharedInternals = { H: null, A: null, T: null, S: null };
    var hasOwnProperty = Object.prototype.hasOwnProperty;
    function ReactElement(type, key, props) {
      var refProp = props.ref;
      return {
        $$typeof: REACT_ELEMENT_TYPE,
        type,
        key,
        ref: void 0 !== refProp ? refProp : null,
        props
      };
    }
    function cloneAndReplaceKey(oldElement, newKey) {
      return ReactElement(oldElement.type, newKey, oldElement.props);
    }
    function isValidElement(object) {
      return "object" === typeof object && null !== object && object.$$typeof === REACT_ELEMENT_TYPE;
    }
    function escape(key) {
      var escaperLookup = { "=": "=0", ":": "=2" };
      return "$" + key.replace(/[=:]/g, function(match) {
        return escaperLookup[match];
      });
    }
    var userProvidedKeyEscapeRegex = /\/+/g;
    function getElementKey(element, index) {
      return "object" === typeof element && null !== element && null != element.key ? escape("" + element.key) : index.toString(36);
    }
    function resolveThenable(thenable) {
      switch (thenable.status) {
        case "fulfilled":
          return thenable.value;
        case "rejected":
          throw thenable.reason;
        default:
          switch ("string" === typeof thenable.status ? thenable.then(noop, noop) : (thenable.status = "pending", thenable.then(
            function(fulfilledValue) {
              "pending" === thenable.status && (thenable.status = "fulfilled", thenable.value = fulfilledValue);
            },
            function(error) {
              "pending" === thenable.status && (thenable.status = "rejected", thenable.reason = error);
            }
          )), thenable.status) {
            case "fulfilled":
              return thenable.value;
            case "rejected":
              throw thenable.reason;
          }
      }
      throw thenable;
    }
    function mapIntoArray(children, array, escapedPrefix, nameSoFar, callback) {
      var type = typeof children;
      if ("undefined" === type || "boolean" === type) children = null;
      var invokeCallback = false;
      if (null === children) invokeCallback = true;
      else
        switch (type) {
          case "bigint":
          case "string":
          case "number":
            invokeCallback = true;
            break;
          case "object":
            switch (children.$$typeof) {
              case REACT_ELEMENT_TYPE:
              case REACT_PORTAL_TYPE:
                invokeCallback = true;
                break;
              case REACT_LAZY_TYPE:
                return invokeCallback = children._init, mapIntoArray(
                  invokeCallback(children._payload),
                  array,
                  escapedPrefix,
                  nameSoFar,
                  callback
                );
            }
        }
      if (invokeCallback)
        return callback = callback(children), invokeCallback = "" === nameSoFar ? "." + getElementKey(children, 0) : nameSoFar, isArrayImpl(callback) ? (escapedPrefix = "", null != invokeCallback && (escapedPrefix = invokeCallback.replace(userProvidedKeyEscapeRegex, "$&/") + "/"), mapIntoArray(callback, array, escapedPrefix, "", function(c) {
          return c;
        })) : null != callback && (isValidElement(callback) && (callback = cloneAndReplaceKey(
          callback,
          escapedPrefix + (null == callback.key || children && children.key === callback.key ? "" : ("" + callback.key).replace(
            userProvidedKeyEscapeRegex,
            "$&/"
          ) + "/") + invokeCallback
        )), array.push(callback)), 1;
      invokeCallback = 0;
      var nextNamePrefix = "" === nameSoFar ? "." : nameSoFar + ":";
      if (isArrayImpl(children))
        for (var i = 0; i < children.length; i++)
          nameSoFar = children[i], type = nextNamePrefix + getElementKey(nameSoFar, i), invokeCallback += mapIntoArray(
            nameSoFar,
            array,
            escapedPrefix,
            type,
            callback
          );
      else if (i = getIteratorFn(children), "function" === typeof i)
        for (children = i.call(children), i = 0; !(nameSoFar = children.next()).done; )
          nameSoFar = nameSoFar.value, type = nextNamePrefix + getElementKey(nameSoFar, i++), invokeCallback += mapIntoArray(
            nameSoFar,
            array,
            escapedPrefix,
            type,
            callback
          );
      else if ("object" === type) {
        if ("function" === typeof children.then)
          return mapIntoArray(
            resolveThenable(children),
            array,
            escapedPrefix,
            nameSoFar,
            callback
          );
        array = String(children);
        throw Error(
          "Objects are not valid as a React child (found: " + ("[object Object]" === array ? "object with keys {" + Object.keys(children).join(", ") + "}" : array) + "). If you meant to render a collection of children, use an array instead."
        );
      }
      return invokeCallback;
    }
    function mapChildren(children, func, context) {
      if (null == children) return children;
      var result = [], count = 0;
      mapIntoArray(children, result, "", "", function(child) {
        return func.call(context, child, count++);
      });
      return result;
    }
    function lazyInitializer(payload) {
      if (-1 === payload._status) {
        var ctor = payload._result;
        ctor = ctor();
        ctor.then(
          function(moduleObject) {
            if (0 === payload._status || -1 === payload._status)
              payload._status = 1, payload._result = moduleObject;
          },
          function(error) {
            if (0 === payload._status || -1 === payload._status)
              payload._status = 2, payload._result = error;
          }
        );
        -1 === payload._status && (payload._status = 0, payload._result = ctor);
      }
      if (1 === payload._status) return payload._result.default;
      throw payload._result;
    }
    var reportGlobalError = "function" === typeof reportError ? reportError : function(error) {
      if ("object" === typeof window && "function" === typeof window.ErrorEvent) {
        var event = new window.ErrorEvent("error", {
          bubbles: true,
          cancelable: true,
          message: "object" === typeof error && null !== error && "string" === typeof error.message ? String(error.message) : String(error),
          error
        });
        if (!window.dispatchEvent(event)) return;
      } else if ("object" === typeof process && "function" === typeof process.emit) {
        process.emit("uncaughtException", error);
        return;
      }
      console.error(error);
    };
    var Children = {
      map: mapChildren,
      forEach: function(children, forEachFunc, forEachContext) {
        mapChildren(
          children,
          function() {
            forEachFunc.apply(this, arguments);
          },
          forEachContext
        );
      },
      count: function(children) {
        var n = 0;
        mapChildren(children, function() {
          n++;
        });
        return n;
      },
      toArray: function(children) {
        return mapChildren(children, function(child) {
          return child;
        }) || [];
      },
      only: function(children) {
        if (!isValidElement(children))
          throw Error(
            "React.Children.only expected to receive a single React element child."
          );
        return children;
      }
    };
    exports.Activity = REACT_ACTIVITY_TYPE;
    exports.Children = Children;
    exports.Component = Component;
    exports.Fragment = REACT_FRAGMENT_TYPE;
    exports.Profiler = REACT_PROFILER_TYPE;
    exports.PureComponent = PureComponent;
    exports.StrictMode = REACT_STRICT_MODE_TYPE;
    exports.Suspense = REACT_SUSPENSE_TYPE;
    exports.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE = ReactSharedInternals;
    exports.__COMPILER_RUNTIME = {
      __proto__: null,
      c: function(size) {
        return ReactSharedInternals.H.useMemoCache(size);
      }
    };
    exports.cache = function(fn) {
      return function() {
        return fn.apply(null, arguments);
      };
    };
    exports.cacheSignal = function() {
      return null;
    };
    exports.cloneElement = function(element, config, children) {
      if (null === element || void 0 === element)
        throw Error(
          "The argument must be a React element, but you passed " + element + "."
        );
      var props = assign({}, element.props), key = element.key;
      if (null != config)
        for (propName in void 0 !== config.key && (key = "" + config.key), config)
          !hasOwnProperty.call(config, propName) || "key" === propName || "__self" === propName || "__source" === propName || "ref" === propName && void 0 === config.ref || (props[propName] = config[propName]);
      var propName = arguments.length - 2;
      if (1 === propName) props.children = children;
      else if (1 < propName) {
        for (var childArray = Array(propName), i = 0; i < propName; i++)
          childArray[i] = arguments[i + 2];
        props.children = childArray;
      }
      return ReactElement(element.type, key, props);
    };
    exports.createContext = function(defaultValue) {
      defaultValue = {
        $$typeof: REACT_CONTEXT_TYPE,
        _currentValue: defaultValue,
        _currentValue2: defaultValue,
        _threadCount: 0,
        Provider: null,
        Consumer: null
      };
      defaultValue.Provider = defaultValue;
      defaultValue.Consumer = {
        $$typeof: REACT_CONSUMER_TYPE,
        _context: defaultValue
      };
      return defaultValue;
    };
    exports.createElement = function(type, config, children) {
      var propName, props = {}, key = null;
      if (null != config)
        for (propName in void 0 !== config.key && (key = "" + config.key), config)
          hasOwnProperty.call(config, propName) && "key" !== propName && "__self" !== propName && "__source" !== propName && (props[propName] = config[propName]);
      var childrenLength = arguments.length - 2;
      if (1 === childrenLength) props.children = children;
      else if (1 < childrenLength) {
        for (var childArray = Array(childrenLength), i = 0; i < childrenLength; i++)
          childArray[i] = arguments[i + 2];
        props.children = childArray;
      }
      if (type && type.defaultProps)
        for (propName in childrenLength = type.defaultProps, childrenLength)
          void 0 === props[propName] && (props[propName] = childrenLength[propName]);
      return ReactElement(type, key, props);
    };
    exports.createRef = function() {
      return { current: null };
    };
    exports.forwardRef = function(render) {
      return { $$typeof: REACT_FORWARD_REF_TYPE, render };
    };
    exports.isValidElement = isValidElement;
    exports.lazy = function(ctor) {
      return {
        $$typeof: REACT_LAZY_TYPE,
        _payload: { _status: -1, _result: ctor },
        _init: lazyInitializer
      };
    };
    exports.memo = function(type, compare) {
      return {
        $$typeof: REACT_MEMO_TYPE,
        type,
        compare: void 0 === compare ? null : compare
      };
    };
    exports.startTransition = function(scope) {
      var prevTransition = ReactSharedInternals.T, currentTransition = {};
      ReactSharedInternals.T = currentTransition;
      try {
        var returnValue = scope(), onStartTransitionFinish = ReactSharedInternals.S;
        null !== onStartTransitionFinish && onStartTransitionFinish(currentTransition, returnValue);
        "object" === typeof returnValue && null !== returnValue && "function" === typeof returnValue.then && returnValue.then(noop, reportGlobalError);
      } catch (error) {
        reportGlobalError(error);
      } finally {
        null !== prevTransition && null !== currentTransition.types && (prevTransition.types = currentTransition.types), ReactSharedInternals.T = prevTransition;
      }
    };
    exports.unstable_useCacheRefresh = function() {
      return ReactSharedInternals.H.useCacheRefresh();
    };
    exports.use = function(usable) {
      return ReactSharedInternals.H.use(usable);
    };
    exports.useActionState = function(action, initialState, permalink) {
      return ReactSharedInternals.H.useActionState(action, initialState, permalink);
    };
    exports.useCallback = function(callback, deps) {
      return ReactSharedInternals.H.useCallback(callback, deps);
    };
    exports.useContext = function(Context) {
      return ReactSharedInternals.H.useContext(Context);
    };
    exports.useDebugValue = function() {
    };
    exports.useDeferredValue = function(value, initialValue) {
      return ReactSharedInternals.H.useDeferredValue(value, initialValue);
    };
    exports.useEffect = function(create, deps) {
      return ReactSharedInternals.H.useEffect(create, deps);
    };
    exports.useEffectEvent = function(callback) {
      return ReactSharedInternals.H.useEffectEvent(callback);
    };
    exports.useId = function() {
      return ReactSharedInternals.H.useId();
    };
    exports.useImperativeHandle = function(ref, create, deps) {
      return ReactSharedInternals.H.useImperativeHandle(ref, create, deps);
    };
    exports.useInsertionEffect = function(create, deps) {
      return ReactSharedInternals.H.useInsertionEffect(create, deps);
    };
    exports.useLayoutEffect = function(create, deps) {
      return ReactSharedInternals.H.useLayoutEffect(create, deps);
    };
    exports.useMemo = function(create, deps) {
      return ReactSharedInternals.H.useMemo(create, deps);
    };
    exports.useOptimistic = function(passthrough, reducer) {
      return ReactSharedInternals.H.useOptimistic(passthrough, reducer);
    };
    exports.useReducer = function(reducer, initialArg, init) {
      return ReactSharedInternals.H.useReducer(reducer, initialArg, init);
    };
    exports.useRef = function(initialValue) {
      return ReactSharedInternals.H.useRef(initialValue);
    };
    exports.useState = function(initialState) {
      return ReactSharedInternals.H.useState(initialState);
    };
    exports.useSyncExternalStore = function(subscribe, getSnapshot, getServerSnapshot) {
      return ReactSharedInternals.H.useSyncExternalStore(
        subscribe,
        getSnapshot,
        getServerSnapshot
      );
    };
    exports.useTransition = function() {
      return ReactSharedInternals.H.useTransition();
    };
    exports.version = "19.2.5";
  }
});

// node_modules/react/cjs/react.development.js
var require_react_development = __commonJS({
  "node_modules/react/cjs/react.development.js"(exports, module) {
    "use strict";
    "production" !== process.env.NODE_ENV && (function() {
      function defineDeprecationWarning(methodName, info) {
        Object.defineProperty(Component.prototype, methodName, {
          get: function() {
            console.warn(
              "%s(...) is deprecated in plain JavaScript React classes. %s",
              info[0],
              info[1]
            );
          }
        });
      }
      function getIteratorFn(maybeIterable) {
        if (null === maybeIterable || "object" !== typeof maybeIterable)
          return null;
        maybeIterable = MAYBE_ITERATOR_SYMBOL && maybeIterable[MAYBE_ITERATOR_SYMBOL] || maybeIterable["@@iterator"];
        return "function" === typeof maybeIterable ? maybeIterable : null;
      }
      function warnNoop(publicInstance, callerName) {
        publicInstance = (publicInstance = publicInstance.constructor) && (publicInstance.displayName || publicInstance.name) || "ReactClass";
        var warningKey = publicInstance + "." + callerName;
        didWarnStateUpdateForUnmountedComponent[warningKey] || (console.error(
          "Can't call %s on a component that is not yet mounted. This is a no-op, but it might indicate a bug in your application. Instead, assign to `this.state` directly or define a `state = {};` class property with the desired state in the %s component.",
          callerName,
          publicInstance
        ), didWarnStateUpdateForUnmountedComponent[warningKey] = true);
      }
      function Component(props, context, updater) {
        this.props = props;
        this.context = context;
        this.refs = emptyObject;
        this.updater = updater || ReactNoopUpdateQueue;
      }
      function ComponentDummy() {
      }
      function PureComponent(props, context, updater) {
        this.props = props;
        this.context = context;
        this.refs = emptyObject;
        this.updater = updater || ReactNoopUpdateQueue;
      }
      function noop() {
      }
      function testStringCoercion(value) {
        return "" + value;
      }
      function checkKeyStringCoercion(value) {
        try {
          testStringCoercion(value);
          var JSCompiler_inline_result = false;
        } catch (e) {
          JSCompiler_inline_result = true;
        }
        if (JSCompiler_inline_result) {
          JSCompiler_inline_result = console;
          var JSCompiler_temp_const = JSCompiler_inline_result.error;
          var JSCompiler_inline_result$jscomp$0 = "function" === typeof Symbol && Symbol.toStringTag && value[Symbol.toStringTag] || value.constructor.name || "Object";
          JSCompiler_temp_const.call(
            JSCompiler_inline_result,
            "The provided key is an unsupported type %s. This value must be coerced to a string before using it here.",
            JSCompiler_inline_result$jscomp$0
          );
          return testStringCoercion(value);
        }
      }
      function getComponentNameFromType(type) {
        if (null == type) return null;
        if ("function" === typeof type)
          return type.$$typeof === REACT_CLIENT_REFERENCE ? null : type.displayName || type.name || null;
        if ("string" === typeof type) return type;
        switch (type) {
          case REACT_FRAGMENT_TYPE:
            return "Fragment";
          case REACT_PROFILER_TYPE:
            return "Profiler";
          case REACT_STRICT_MODE_TYPE:
            return "StrictMode";
          case REACT_SUSPENSE_TYPE:
            return "Suspense";
          case REACT_SUSPENSE_LIST_TYPE:
            return "SuspenseList";
          case REACT_ACTIVITY_TYPE:
            return "Activity";
        }
        if ("object" === typeof type)
          switch ("number" === typeof type.tag && console.error(
            "Received an unexpected object in getComponentNameFromType(). This is likely a bug in React. Please file an issue."
          ), type.$$typeof) {
            case REACT_PORTAL_TYPE:
              return "Portal";
            case REACT_CONTEXT_TYPE:
              return type.displayName || "Context";
            case REACT_CONSUMER_TYPE:
              return (type._context.displayName || "Context") + ".Consumer";
            case REACT_FORWARD_REF_TYPE:
              var innerType = type.render;
              type = type.displayName;
              type || (type = innerType.displayName || innerType.name || "", type = "" !== type ? "ForwardRef(" + type + ")" : "ForwardRef");
              return type;
            case REACT_MEMO_TYPE:
              return innerType = type.displayName || null, null !== innerType ? innerType : getComponentNameFromType(type.type) || "Memo";
            case REACT_LAZY_TYPE:
              innerType = type._payload;
              type = type._init;
              try {
                return getComponentNameFromType(type(innerType));
              } catch (x) {
              }
          }
        return null;
      }
      function getTaskName(type) {
        if (type === REACT_FRAGMENT_TYPE) return "<>";
        if ("object" === typeof type && null !== type && type.$$typeof === REACT_LAZY_TYPE)
          return "<...>";
        try {
          var name = getComponentNameFromType(type);
          return name ? "<" + name + ">" : "<...>";
        } catch (x) {
          return "<...>";
        }
      }
      function getOwner() {
        var dispatcher = ReactSharedInternals.A;
        return null === dispatcher ? null : dispatcher.getOwner();
      }
      function UnknownOwner() {
        return Error("react-stack-top-frame");
      }
      function hasValidKey(config) {
        if (hasOwnProperty.call(config, "key")) {
          var getter = Object.getOwnPropertyDescriptor(config, "key").get;
          if (getter && getter.isReactWarning) return false;
        }
        return void 0 !== config.key;
      }
      function defineKeyPropWarningGetter(props, displayName) {
        function warnAboutAccessingKey() {
          specialPropKeyWarningShown || (specialPropKeyWarningShown = true, console.error(
            "%s: `key` is not a prop. Trying to access it will result in `undefined` being returned. If you need to access the same value within the child component, you should pass it as a different prop. (https://react.dev/link/special-props)",
            displayName
          ));
        }
        warnAboutAccessingKey.isReactWarning = true;
        Object.defineProperty(props, "key", {
          get: warnAboutAccessingKey,
          configurable: true
        });
      }
      function elementRefGetterWithDeprecationWarning() {
        var componentName = getComponentNameFromType(this.type);
        didWarnAboutElementRef[componentName] || (didWarnAboutElementRef[componentName] = true, console.error(
          "Accessing element.ref was removed in React 19. ref is now a regular prop. It will be removed from the JSX Element type in a future release."
        ));
        componentName = this.props.ref;
        return void 0 !== componentName ? componentName : null;
      }
      function ReactElement(type, key, props, owner, debugStack, debugTask) {
        var refProp = props.ref;
        type = {
          $$typeof: REACT_ELEMENT_TYPE,
          type,
          key,
          props,
          _owner: owner
        };
        null !== (void 0 !== refProp ? refProp : null) ? Object.defineProperty(type, "ref", {
          enumerable: false,
          get: elementRefGetterWithDeprecationWarning
        }) : Object.defineProperty(type, "ref", { enumerable: false, value: null });
        type._store = {};
        Object.defineProperty(type._store, "validated", {
          configurable: false,
          enumerable: false,
          writable: true,
          value: 0
        });
        Object.defineProperty(type, "_debugInfo", {
          configurable: false,
          enumerable: false,
          writable: true,
          value: null
        });
        Object.defineProperty(type, "_debugStack", {
          configurable: false,
          enumerable: false,
          writable: true,
          value: debugStack
        });
        Object.defineProperty(type, "_debugTask", {
          configurable: false,
          enumerable: false,
          writable: true,
          value: debugTask
        });
        Object.freeze && (Object.freeze(type.props), Object.freeze(type));
        return type;
      }
      function cloneAndReplaceKey(oldElement, newKey) {
        newKey = ReactElement(
          oldElement.type,
          newKey,
          oldElement.props,
          oldElement._owner,
          oldElement._debugStack,
          oldElement._debugTask
        );
        oldElement._store && (newKey._store.validated = oldElement._store.validated);
        return newKey;
      }
      function validateChildKeys(node) {
        isValidElement(node) ? node._store && (node._store.validated = 1) : "object" === typeof node && null !== node && node.$$typeof === REACT_LAZY_TYPE && ("fulfilled" === node._payload.status ? isValidElement(node._payload.value) && node._payload.value._store && (node._payload.value._store.validated = 1) : node._store && (node._store.validated = 1));
      }
      function isValidElement(object) {
        return "object" === typeof object && null !== object && object.$$typeof === REACT_ELEMENT_TYPE;
      }
      function escape(key) {
        var escaperLookup = { "=": "=0", ":": "=2" };
        return "$" + key.replace(/[=:]/g, function(match) {
          return escaperLookup[match];
        });
      }
      function getElementKey(element, index) {
        return "object" === typeof element && null !== element && null != element.key ? (checkKeyStringCoercion(element.key), escape("" + element.key)) : index.toString(36);
      }
      function resolveThenable(thenable) {
        switch (thenable.status) {
          case "fulfilled":
            return thenable.value;
          case "rejected":
            throw thenable.reason;
          default:
            switch ("string" === typeof thenable.status ? thenable.then(noop, noop) : (thenable.status = "pending", thenable.then(
              function(fulfilledValue) {
                "pending" === thenable.status && (thenable.status = "fulfilled", thenable.value = fulfilledValue);
              },
              function(error) {
                "pending" === thenable.status && (thenable.status = "rejected", thenable.reason = error);
              }
            )), thenable.status) {
              case "fulfilled":
                return thenable.value;
              case "rejected":
                throw thenable.reason;
            }
        }
        throw thenable;
      }
      function mapIntoArray(children, array, escapedPrefix, nameSoFar, callback) {
        var type = typeof children;
        if ("undefined" === type || "boolean" === type) children = null;
        var invokeCallback = false;
        if (null === children) invokeCallback = true;
        else
          switch (type) {
            case "bigint":
            case "string":
            case "number":
              invokeCallback = true;
              break;
            case "object":
              switch (children.$$typeof) {
                case REACT_ELEMENT_TYPE:
                case REACT_PORTAL_TYPE:
                  invokeCallback = true;
                  break;
                case REACT_LAZY_TYPE:
                  return invokeCallback = children._init, mapIntoArray(
                    invokeCallback(children._payload),
                    array,
                    escapedPrefix,
                    nameSoFar,
                    callback
                  );
              }
          }
        if (invokeCallback) {
          invokeCallback = children;
          callback = callback(invokeCallback);
          var childKey = "" === nameSoFar ? "." + getElementKey(invokeCallback, 0) : nameSoFar;
          isArrayImpl(callback) ? (escapedPrefix = "", null != childKey && (escapedPrefix = childKey.replace(userProvidedKeyEscapeRegex, "$&/") + "/"), mapIntoArray(callback, array, escapedPrefix, "", function(c) {
            return c;
          })) : null != callback && (isValidElement(callback) && (null != callback.key && (invokeCallback && invokeCallback.key === callback.key || checkKeyStringCoercion(callback.key)), escapedPrefix = cloneAndReplaceKey(
            callback,
            escapedPrefix + (null == callback.key || invokeCallback && invokeCallback.key === callback.key ? "" : ("" + callback.key).replace(
              userProvidedKeyEscapeRegex,
              "$&/"
            ) + "/") + childKey
          ), "" !== nameSoFar && null != invokeCallback && isValidElement(invokeCallback) && null == invokeCallback.key && invokeCallback._store && !invokeCallback._store.validated && (escapedPrefix._store.validated = 2), callback = escapedPrefix), array.push(callback));
          return 1;
        }
        invokeCallback = 0;
        childKey = "" === nameSoFar ? "." : nameSoFar + ":";
        if (isArrayImpl(children))
          for (var i = 0; i < children.length; i++)
            nameSoFar = children[i], type = childKey + getElementKey(nameSoFar, i), invokeCallback += mapIntoArray(
              nameSoFar,
              array,
              escapedPrefix,
              type,
              callback
            );
        else if (i = getIteratorFn(children), "function" === typeof i)
          for (i === children.entries && (didWarnAboutMaps || console.warn(
            "Using Maps as children is not supported. Use an array of keyed ReactElements instead."
          ), didWarnAboutMaps = true), children = i.call(children), i = 0; !(nameSoFar = children.next()).done; )
            nameSoFar = nameSoFar.value, type = childKey + getElementKey(nameSoFar, i++), invokeCallback += mapIntoArray(
              nameSoFar,
              array,
              escapedPrefix,
              type,
              callback
            );
        else if ("object" === type) {
          if ("function" === typeof children.then)
            return mapIntoArray(
              resolveThenable(children),
              array,
              escapedPrefix,
              nameSoFar,
              callback
            );
          array = String(children);
          throw Error(
            "Objects are not valid as a React child (found: " + ("[object Object]" === array ? "object with keys {" + Object.keys(children).join(", ") + "}" : array) + "). If you meant to render a collection of children, use an array instead."
          );
        }
        return invokeCallback;
      }
      function mapChildren(children, func, context) {
        if (null == children) return children;
        var result = [], count = 0;
        mapIntoArray(children, result, "", "", function(child) {
          return func.call(context, child, count++);
        });
        return result;
      }
      function lazyInitializer(payload) {
        if (-1 === payload._status) {
          var ioInfo = payload._ioInfo;
          null != ioInfo && (ioInfo.start = ioInfo.end = performance.now());
          ioInfo = payload._result;
          var thenable = ioInfo();
          thenable.then(
            function(moduleObject) {
              if (0 === payload._status || -1 === payload._status) {
                payload._status = 1;
                payload._result = moduleObject;
                var _ioInfo = payload._ioInfo;
                null != _ioInfo && (_ioInfo.end = performance.now());
                void 0 === thenable.status && (thenable.status = "fulfilled", thenable.value = moduleObject);
              }
            },
            function(error) {
              if (0 === payload._status || -1 === payload._status) {
                payload._status = 2;
                payload._result = error;
                var _ioInfo2 = payload._ioInfo;
                null != _ioInfo2 && (_ioInfo2.end = performance.now());
                void 0 === thenable.status && (thenable.status = "rejected", thenable.reason = error);
              }
            }
          );
          ioInfo = payload._ioInfo;
          if (null != ioInfo) {
            ioInfo.value = thenable;
            var displayName = thenable.displayName;
            "string" === typeof displayName && (ioInfo.name = displayName);
          }
          -1 === payload._status && (payload._status = 0, payload._result = thenable);
        }
        if (1 === payload._status)
          return ioInfo = payload._result, void 0 === ioInfo && console.error(
            "lazy: Expected the result of a dynamic import() call. Instead received: %s\n\nYour code should look like: \n  const MyComponent = lazy(() => import('./MyComponent'))\n\nDid you accidentally put curly braces around the import?",
            ioInfo
          ), "default" in ioInfo || console.error(
            "lazy: Expected the result of a dynamic import() call. Instead received: %s\n\nYour code should look like: \n  const MyComponent = lazy(() => import('./MyComponent'))",
            ioInfo
          ), ioInfo.default;
        throw payload._result;
      }
      function resolveDispatcher() {
        var dispatcher = ReactSharedInternals.H;
        null === dispatcher && console.error(
          "Invalid hook call. Hooks can only be called inside of the body of a function component. This could happen for one of the following reasons:\n1. You might have mismatching versions of React and the renderer (such as React DOM)\n2. You might be breaking the Rules of Hooks\n3. You might have more than one copy of React in the same app\nSee https://react.dev/link/invalid-hook-call for tips about how to debug and fix this problem."
        );
        return dispatcher;
      }
      function releaseAsyncTransition() {
        ReactSharedInternals.asyncTransitions--;
      }
      function enqueueTask(task) {
        if (null === enqueueTaskImpl)
          try {
            var requireString = ("require" + Math.random()).slice(0, 7);
            enqueueTaskImpl = (module && module[requireString]).call(
              module,
              "timers"
            ).setImmediate;
          } catch (_err) {
            enqueueTaskImpl = function(callback) {
              false === didWarnAboutMessageChannel && (didWarnAboutMessageChannel = true, "undefined" === typeof MessageChannel && console.error(
                "This browser does not have a MessageChannel implementation, so enqueuing tasks via await act(async () => ...) will fail. Please file an issue at https://github.com/facebook/react/issues if you encounter this warning."
              ));
              var channel = new MessageChannel();
              channel.port1.onmessage = callback;
              channel.port2.postMessage(void 0);
            };
          }
        return enqueueTaskImpl(task);
      }
      function aggregateErrors(errors) {
        return 1 < errors.length && "function" === typeof AggregateError ? new AggregateError(errors) : errors[0];
      }
      function popActScope(prevActQueue, prevActScopeDepth) {
        prevActScopeDepth !== actScopeDepth - 1 && console.error(
          "You seem to have overlapping act() calls, this is not supported. Be sure to await previous act() calls before making a new one. "
        );
        actScopeDepth = prevActScopeDepth;
      }
      function recursivelyFlushAsyncActWork(returnValue, resolve, reject) {
        var queue = ReactSharedInternals.actQueue;
        if (null !== queue)
          if (0 !== queue.length)
            try {
              flushActQueue(queue);
              enqueueTask(function() {
                return recursivelyFlushAsyncActWork(returnValue, resolve, reject);
              });
              return;
            } catch (error) {
              ReactSharedInternals.thrownErrors.push(error);
            }
          else ReactSharedInternals.actQueue = null;
        0 < ReactSharedInternals.thrownErrors.length ? (queue = aggregateErrors(ReactSharedInternals.thrownErrors), ReactSharedInternals.thrownErrors.length = 0, reject(queue)) : resolve(returnValue);
      }
      function flushActQueue(queue) {
        if (!isFlushing) {
          isFlushing = true;
          var i = 0;
          try {
            for (; i < queue.length; i++) {
              var callback = queue[i];
              do {
                ReactSharedInternals.didUsePromise = false;
                var continuation = callback(false);
                if (null !== continuation) {
                  if (ReactSharedInternals.didUsePromise) {
                    queue[i] = callback;
                    queue.splice(0, i);
                    return;
                  }
                  callback = continuation;
                } else break;
              } while (1);
            }
            queue.length = 0;
          } catch (error) {
            queue.splice(0, i + 1), ReactSharedInternals.thrownErrors.push(error);
          } finally {
            isFlushing = false;
          }
        }
      }
      "undefined" !== typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ && "function" === typeof __REACT_DEVTOOLS_GLOBAL_HOOK__.registerInternalModuleStart && __REACT_DEVTOOLS_GLOBAL_HOOK__.registerInternalModuleStart(Error());
      var REACT_ELEMENT_TYPE = /* @__PURE__ */ Symbol.for("react.transitional.element"), REACT_PORTAL_TYPE = /* @__PURE__ */ Symbol.for("react.portal"), REACT_FRAGMENT_TYPE = /* @__PURE__ */ Symbol.for("react.fragment"), REACT_STRICT_MODE_TYPE = /* @__PURE__ */ Symbol.for("react.strict_mode"), REACT_PROFILER_TYPE = /* @__PURE__ */ Symbol.for("react.profiler"), REACT_CONSUMER_TYPE = /* @__PURE__ */ Symbol.for("react.consumer"), REACT_CONTEXT_TYPE = /* @__PURE__ */ Symbol.for("react.context"), REACT_FORWARD_REF_TYPE = /* @__PURE__ */ Symbol.for("react.forward_ref"), REACT_SUSPENSE_TYPE = /* @__PURE__ */ Symbol.for("react.suspense"), REACT_SUSPENSE_LIST_TYPE = /* @__PURE__ */ Symbol.for("react.suspense_list"), REACT_MEMO_TYPE = /* @__PURE__ */ Symbol.for("react.memo"), REACT_LAZY_TYPE = /* @__PURE__ */ Symbol.for("react.lazy"), REACT_ACTIVITY_TYPE = /* @__PURE__ */ Symbol.for("react.activity"), MAYBE_ITERATOR_SYMBOL = Symbol.iterator, didWarnStateUpdateForUnmountedComponent = {}, ReactNoopUpdateQueue = {
        isMounted: function() {
          return false;
        },
        enqueueForceUpdate: function(publicInstance) {
          warnNoop(publicInstance, "forceUpdate");
        },
        enqueueReplaceState: function(publicInstance) {
          warnNoop(publicInstance, "replaceState");
        },
        enqueueSetState: function(publicInstance) {
          warnNoop(publicInstance, "setState");
        }
      }, assign = Object.assign, emptyObject = {};
      Object.freeze(emptyObject);
      Component.prototype.isReactComponent = {};
      Component.prototype.setState = function(partialState, callback) {
        if ("object" !== typeof partialState && "function" !== typeof partialState && null != partialState)
          throw Error(
            "takes an object of state variables to update or a function which returns an object of state variables."
          );
        this.updater.enqueueSetState(this, partialState, callback, "setState");
      };
      Component.prototype.forceUpdate = function(callback) {
        this.updater.enqueueForceUpdate(this, callback, "forceUpdate");
      };
      var deprecatedAPIs = {
        isMounted: [
          "isMounted",
          "Instead, make sure to clean up subscriptions and pending requests in componentWillUnmount to prevent memory leaks."
        ],
        replaceState: [
          "replaceState",
          "Refactor your code to use setState instead (see https://github.com/facebook/react/issues/3236)."
        ]
      };
      for (fnName in deprecatedAPIs)
        deprecatedAPIs.hasOwnProperty(fnName) && defineDeprecationWarning(fnName, deprecatedAPIs[fnName]);
      ComponentDummy.prototype = Component.prototype;
      deprecatedAPIs = PureComponent.prototype = new ComponentDummy();
      deprecatedAPIs.constructor = PureComponent;
      assign(deprecatedAPIs, Component.prototype);
      deprecatedAPIs.isPureReactComponent = true;
      var isArrayImpl = Array.isArray, REACT_CLIENT_REFERENCE = /* @__PURE__ */ Symbol.for("react.client.reference"), ReactSharedInternals = {
        H: null,
        A: null,
        T: null,
        S: null,
        actQueue: null,
        asyncTransitions: 0,
        isBatchingLegacy: false,
        didScheduleLegacyUpdate: false,
        didUsePromise: false,
        thrownErrors: [],
        getCurrentStack: null,
        recentlyCreatedOwnerStacks: 0
      }, hasOwnProperty = Object.prototype.hasOwnProperty, createTask = console.createTask ? console.createTask : function() {
        return null;
      };
      deprecatedAPIs = {
        react_stack_bottom_frame: function(callStackForError) {
          return callStackForError();
        }
      };
      var specialPropKeyWarningShown, didWarnAboutOldJSXRuntime;
      var didWarnAboutElementRef = {};
      var unknownOwnerDebugStack = deprecatedAPIs.react_stack_bottom_frame.bind(
        deprecatedAPIs,
        UnknownOwner
      )();
      var unknownOwnerDebugTask = createTask(getTaskName(UnknownOwner));
      var didWarnAboutMaps = false, userProvidedKeyEscapeRegex = /\/+/g, reportGlobalError = "function" === typeof reportError ? reportError : function(error) {
        if ("object" === typeof window && "function" === typeof window.ErrorEvent) {
          var event = new window.ErrorEvent("error", {
            bubbles: true,
            cancelable: true,
            message: "object" === typeof error && null !== error && "string" === typeof error.message ? String(error.message) : String(error),
            error
          });
          if (!window.dispatchEvent(event)) return;
        } else if ("object" === typeof process && "function" === typeof process.emit) {
          process.emit("uncaughtException", error);
          return;
        }
        console.error(error);
      }, didWarnAboutMessageChannel = false, enqueueTaskImpl = null, actScopeDepth = 0, didWarnNoAwaitAct = false, isFlushing = false, queueSeveralMicrotasks = "function" === typeof queueMicrotask ? function(callback) {
        queueMicrotask(function() {
          return queueMicrotask(callback);
        });
      } : enqueueTask;
      deprecatedAPIs = Object.freeze({
        __proto__: null,
        c: function(size) {
          return resolveDispatcher().useMemoCache(size);
        }
      });
      var fnName = {
        map: mapChildren,
        forEach: function(children, forEachFunc, forEachContext) {
          mapChildren(
            children,
            function() {
              forEachFunc.apply(this, arguments);
            },
            forEachContext
          );
        },
        count: function(children) {
          var n = 0;
          mapChildren(children, function() {
            n++;
          });
          return n;
        },
        toArray: function(children) {
          return mapChildren(children, function(child) {
            return child;
          }) || [];
        },
        only: function(children) {
          if (!isValidElement(children))
            throw Error(
              "React.Children.only expected to receive a single React element child."
            );
          return children;
        }
      };
      exports.Activity = REACT_ACTIVITY_TYPE;
      exports.Children = fnName;
      exports.Component = Component;
      exports.Fragment = REACT_FRAGMENT_TYPE;
      exports.Profiler = REACT_PROFILER_TYPE;
      exports.PureComponent = PureComponent;
      exports.StrictMode = REACT_STRICT_MODE_TYPE;
      exports.Suspense = REACT_SUSPENSE_TYPE;
      exports.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE = ReactSharedInternals;
      exports.__COMPILER_RUNTIME = deprecatedAPIs;
      exports.act = function(callback) {
        var prevActQueue = ReactSharedInternals.actQueue, prevActScopeDepth = actScopeDepth;
        actScopeDepth++;
        var queue = ReactSharedInternals.actQueue = null !== prevActQueue ? prevActQueue : [], didAwaitActCall = false;
        try {
          var result = callback();
        } catch (error) {
          ReactSharedInternals.thrownErrors.push(error);
        }
        if (0 < ReactSharedInternals.thrownErrors.length)
          throw popActScope(prevActQueue, prevActScopeDepth), callback = aggregateErrors(ReactSharedInternals.thrownErrors), ReactSharedInternals.thrownErrors.length = 0, callback;
        if (null !== result && "object" === typeof result && "function" === typeof result.then) {
          var thenable = result;
          queueSeveralMicrotasks(function() {
            didAwaitActCall || didWarnNoAwaitAct || (didWarnNoAwaitAct = true, console.error(
              "You called act(async () => ...) without await. This could lead to unexpected testing behaviour, interleaving multiple act calls and mixing their scopes. You should - await act(async () => ...);"
            ));
          });
          return {
            then: function(resolve, reject) {
              didAwaitActCall = true;
              thenable.then(
                function(returnValue) {
                  popActScope(prevActQueue, prevActScopeDepth);
                  if (0 === prevActScopeDepth) {
                    try {
                      flushActQueue(queue), enqueueTask(function() {
                        return recursivelyFlushAsyncActWork(
                          returnValue,
                          resolve,
                          reject
                        );
                      });
                    } catch (error$0) {
                      ReactSharedInternals.thrownErrors.push(error$0);
                    }
                    if (0 < ReactSharedInternals.thrownErrors.length) {
                      var _thrownError = aggregateErrors(
                        ReactSharedInternals.thrownErrors
                      );
                      ReactSharedInternals.thrownErrors.length = 0;
                      reject(_thrownError);
                    }
                  } else resolve(returnValue);
                },
                function(error) {
                  popActScope(prevActQueue, prevActScopeDepth);
                  0 < ReactSharedInternals.thrownErrors.length ? (error = aggregateErrors(
                    ReactSharedInternals.thrownErrors
                  ), ReactSharedInternals.thrownErrors.length = 0, reject(error)) : reject(error);
                }
              );
            }
          };
        }
        var returnValue$jscomp$0 = result;
        popActScope(prevActQueue, prevActScopeDepth);
        0 === prevActScopeDepth && (flushActQueue(queue), 0 !== queue.length && queueSeveralMicrotasks(function() {
          didAwaitActCall || didWarnNoAwaitAct || (didWarnNoAwaitAct = true, console.error(
            "A component suspended inside an `act` scope, but the `act` call was not awaited. When testing React components that depend on asynchronous data, you must await the result:\n\nawait act(() => ...)"
          ));
        }), ReactSharedInternals.actQueue = null);
        if (0 < ReactSharedInternals.thrownErrors.length)
          throw callback = aggregateErrors(ReactSharedInternals.thrownErrors), ReactSharedInternals.thrownErrors.length = 0, callback;
        return {
          then: function(resolve, reject) {
            didAwaitActCall = true;
            0 === prevActScopeDepth ? (ReactSharedInternals.actQueue = queue, enqueueTask(function() {
              return recursivelyFlushAsyncActWork(
                returnValue$jscomp$0,
                resolve,
                reject
              );
            })) : resolve(returnValue$jscomp$0);
          }
        };
      };
      exports.cache = function(fn) {
        return function() {
          return fn.apply(null, arguments);
        };
      };
      exports.cacheSignal = function() {
        return null;
      };
      exports.captureOwnerStack = function() {
        var getCurrentStack = ReactSharedInternals.getCurrentStack;
        return null === getCurrentStack ? null : getCurrentStack();
      };
      exports.cloneElement = function(element, config, children) {
        if (null === element || void 0 === element)
          throw Error(
            "The argument must be a React element, but you passed " + element + "."
          );
        var props = assign({}, element.props), key = element.key, owner = element._owner;
        if (null != config) {
          var JSCompiler_inline_result;
          a: {
            if (hasOwnProperty.call(config, "ref") && (JSCompiler_inline_result = Object.getOwnPropertyDescriptor(
              config,
              "ref"
            ).get) && JSCompiler_inline_result.isReactWarning) {
              JSCompiler_inline_result = false;
              break a;
            }
            JSCompiler_inline_result = void 0 !== config.ref;
          }
          JSCompiler_inline_result && (owner = getOwner());
          hasValidKey(config) && (checkKeyStringCoercion(config.key), key = "" + config.key);
          for (propName in config)
            !hasOwnProperty.call(config, propName) || "key" === propName || "__self" === propName || "__source" === propName || "ref" === propName && void 0 === config.ref || (props[propName] = config[propName]);
        }
        var propName = arguments.length - 2;
        if (1 === propName) props.children = children;
        else if (1 < propName) {
          JSCompiler_inline_result = Array(propName);
          for (var i = 0; i < propName; i++)
            JSCompiler_inline_result[i] = arguments[i + 2];
          props.children = JSCompiler_inline_result;
        }
        props = ReactElement(
          element.type,
          key,
          props,
          owner,
          element._debugStack,
          element._debugTask
        );
        for (key = 2; key < arguments.length; key++)
          validateChildKeys(arguments[key]);
        return props;
      };
      exports.createContext = function(defaultValue) {
        defaultValue = {
          $$typeof: REACT_CONTEXT_TYPE,
          _currentValue: defaultValue,
          _currentValue2: defaultValue,
          _threadCount: 0,
          Provider: null,
          Consumer: null
        };
        defaultValue.Provider = defaultValue;
        defaultValue.Consumer = {
          $$typeof: REACT_CONSUMER_TYPE,
          _context: defaultValue
        };
        defaultValue._currentRenderer = null;
        defaultValue._currentRenderer2 = null;
        return defaultValue;
      };
      exports.createElement = function(type, config, children) {
        for (var i = 2; i < arguments.length; i++)
          validateChildKeys(arguments[i]);
        i = {};
        var key = null;
        if (null != config)
          for (propName in didWarnAboutOldJSXRuntime || !("__self" in config) || "key" in config || (didWarnAboutOldJSXRuntime = true, console.warn(
            "Your app (or one of its dependencies) is using an outdated JSX transform. Update to the modern JSX transform for faster performance: https://react.dev/link/new-jsx-transform"
          )), hasValidKey(config) && (checkKeyStringCoercion(config.key), key = "" + config.key), config)
            hasOwnProperty.call(config, propName) && "key" !== propName && "__self" !== propName && "__source" !== propName && (i[propName] = config[propName]);
        var childrenLength = arguments.length - 2;
        if (1 === childrenLength) i.children = children;
        else if (1 < childrenLength) {
          for (var childArray = Array(childrenLength), _i = 0; _i < childrenLength; _i++)
            childArray[_i] = arguments[_i + 2];
          Object.freeze && Object.freeze(childArray);
          i.children = childArray;
        }
        if (type && type.defaultProps)
          for (propName in childrenLength = type.defaultProps, childrenLength)
            void 0 === i[propName] && (i[propName] = childrenLength[propName]);
        key && defineKeyPropWarningGetter(
          i,
          "function" === typeof type ? type.displayName || type.name || "Unknown" : type
        );
        var propName = 1e4 > ReactSharedInternals.recentlyCreatedOwnerStacks++;
        return ReactElement(
          type,
          key,
          i,
          getOwner(),
          propName ? Error("react-stack-top-frame") : unknownOwnerDebugStack,
          propName ? createTask(getTaskName(type)) : unknownOwnerDebugTask
        );
      };
      exports.createRef = function() {
        var refObject = { current: null };
        Object.seal(refObject);
        return refObject;
      };
      exports.forwardRef = function(render) {
        null != render && render.$$typeof === REACT_MEMO_TYPE ? console.error(
          "forwardRef requires a render function but received a `memo` component. Instead of forwardRef(memo(...)), use memo(forwardRef(...))."
        ) : "function" !== typeof render ? console.error(
          "forwardRef requires a render function but was given %s.",
          null === render ? "null" : typeof render
        ) : 0 !== render.length && 2 !== render.length && console.error(
          "forwardRef render functions accept exactly two parameters: props and ref. %s",
          1 === render.length ? "Did you forget to use the ref parameter?" : "Any additional parameter will be undefined."
        );
        null != render && null != render.defaultProps && console.error(
          "forwardRef render functions do not support defaultProps. Did you accidentally pass a React component?"
        );
        var elementType = { $$typeof: REACT_FORWARD_REF_TYPE, render }, ownName;
        Object.defineProperty(elementType, "displayName", {
          enumerable: false,
          configurable: true,
          get: function() {
            return ownName;
          },
          set: function(name) {
            ownName = name;
            render.name || render.displayName || (Object.defineProperty(render, "name", { value: name }), render.displayName = name);
          }
        });
        return elementType;
      };
      exports.isValidElement = isValidElement;
      exports.lazy = function(ctor) {
        ctor = { _status: -1, _result: ctor };
        var lazyType = {
          $$typeof: REACT_LAZY_TYPE,
          _payload: ctor,
          _init: lazyInitializer
        }, ioInfo = {
          name: "lazy",
          start: -1,
          end: -1,
          value: null,
          owner: null,
          debugStack: Error("react-stack-top-frame"),
          debugTask: console.createTask ? console.createTask("lazy()") : null
        };
        ctor._ioInfo = ioInfo;
        lazyType._debugInfo = [{ awaited: ioInfo }];
        return lazyType;
      };
      exports.memo = function(type, compare) {
        null == type && console.error(
          "memo: The first argument must be a component. Instead received: %s",
          null === type ? "null" : typeof type
        );
        compare = {
          $$typeof: REACT_MEMO_TYPE,
          type,
          compare: void 0 === compare ? null : compare
        };
        var ownName;
        Object.defineProperty(compare, "displayName", {
          enumerable: false,
          configurable: true,
          get: function() {
            return ownName;
          },
          set: function(name) {
            ownName = name;
            type.name || type.displayName || (Object.defineProperty(type, "name", { value: name }), type.displayName = name);
          }
        });
        return compare;
      };
      exports.startTransition = function(scope) {
        var prevTransition = ReactSharedInternals.T, currentTransition = {};
        currentTransition._updatedFibers = /* @__PURE__ */ new Set();
        ReactSharedInternals.T = currentTransition;
        try {
          var returnValue = scope(), onStartTransitionFinish = ReactSharedInternals.S;
          null !== onStartTransitionFinish && onStartTransitionFinish(currentTransition, returnValue);
          "object" === typeof returnValue && null !== returnValue && "function" === typeof returnValue.then && (ReactSharedInternals.asyncTransitions++, returnValue.then(releaseAsyncTransition, releaseAsyncTransition), returnValue.then(noop, reportGlobalError));
        } catch (error) {
          reportGlobalError(error);
        } finally {
          null === prevTransition && currentTransition._updatedFibers && (scope = currentTransition._updatedFibers.size, currentTransition._updatedFibers.clear(), 10 < scope && console.warn(
            "Detected a large number of updates inside startTransition. If this is due to a subscription please re-write it to use React provided hooks. Otherwise concurrent mode guarantees are off the table."
          )), null !== prevTransition && null !== currentTransition.types && (null !== prevTransition.types && prevTransition.types !== currentTransition.types && console.error(
            "We expected inner Transitions to have transferred the outer types set and that you cannot add to the outer Transition while inside the inner.This is a bug in React."
          ), prevTransition.types = currentTransition.types), ReactSharedInternals.T = prevTransition;
        }
      };
      exports.unstable_useCacheRefresh = function() {
        return resolveDispatcher().useCacheRefresh();
      };
      exports.use = function(usable) {
        return resolveDispatcher().use(usable);
      };
      exports.useActionState = function(action, initialState, permalink) {
        return resolveDispatcher().useActionState(
          action,
          initialState,
          permalink
        );
      };
      exports.useCallback = function(callback, deps) {
        return resolveDispatcher().useCallback(callback, deps);
      };
      exports.useContext = function(Context) {
        var dispatcher = resolveDispatcher();
        Context.$$typeof === REACT_CONSUMER_TYPE && console.error(
          "Calling useContext(Context.Consumer) is not supported and will cause bugs. Did you mean to call useContext(Context) instead?"
        );
        return dispatcher.useContext(Context);
      };
      exports.useDebugValue = function(value, formatterFn) {
        return resolveDispatcher().useDebugValue(value, formatterFn);
      };
      exports.useDeferredValue = function(value, initialValue) {
        return resolveDispatcher().useDeferredValue(value, initialValue);
      };
      exports.useEffect = function(create, deps) {
        null == create && console.warn(
          "React Hook useEffect requires an effect callback. Did you forget to pass a callback to the hook?"
        );
        return resolveDispatcher().useEffect(create, deps);
      };
      exports.useEffectEvent = function(callback) {
        return resolveDispatcher().useEffectEvent(callback);
      };
      exports.useId = function() {
        return resolveDispatcher().useId();
      };
      exports.useImperativeHandle = function(ref, create, deps) {
        return resolveDispatcher().useImperativeHandle(ref, create, deps);
      };
      exports.useInsertionEffect = function(create, deps) {
        null == create && console.warn(
          "React Hook useInsertionEffect requires an effect callback. Did you forget to pass a callback to the hook?"
        );
        return resolveDispatcher().useInsertionEffect(create, deps);
      };
      exports.useLayoutEffect = function(create, deps) {
        null == create && console.warn(
          "React Hook useLayoutEffect requires an effect callback. Did you forget to pass a callback to the hook?"
        );
        return resolveDispatcher().useLayoutEffect(create, deps);
      };
      exports.useMemo = function(create, deps) {
        return resolveDispatcher().useMemo(create, deps);
      };
      exports.useOptimistic = function(passthrough, reducer) {
        return resolveDispatcher().useOptimistic(passthrough, reducer);
      };
      exports.useReducer = function(reducer, initialArg, init) {
        return resolveDispatcher().useReducer(reducer, initialArg, init);
      };
      exports.useRef = function(initialValue) {
        return resolveDispatcher().useRef(initialValue);
      };
      exports.useState = function(initialState) {
        return resolveDispatcher().useState(initialState);
      };
      exports.useSyncExternalStore = function(subscribe, getSnapshot, getServerSnapshot) {
        return resolveDispatcher().useSyncExternalStore(
          subscribe,
          getSnapshot,
          getServerSnapshot
        );
      };
      exports.useTransition = function() {
        return resolveDispatcher().useTransition();
      };
      exports.version = "19.2.5";
      "undefined" !== typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ && "function" === typeof __REACT_DEVTOOLS_GLOBAL_HOOK__.registerInternalModuleStop && __REACT_DEVTOOLS_GLOBAL_HOOK__.registerInternalModuleStop(Error());
    })();
  }
});

// node_modules/react/index.js
var require_react = __commonJS({
  "node_modules/react/index.js"(exports, module) {
    "use strict";
    if (process.env.NODE_ENV === "production") {
      module.exports = require_react_production();
    } else {
      module.exports = require_react_development();
    }
  }
});

// scripts/assert-flow-clear.ts
import { readFileSync } from "node:fs";

// src/app/editor/nodes/table/tableModel.ts
var TABLE_MAX_COLUMNS = 200;
var TABLE_MAX_ROWS = 5e3;
var TABLE_MAX_CELL_CHARS = 2e4;
function taskKeyOf(taskId) {
  const s = String(taskId || "");
  if (!s) return "notask";
  let h = 5381;
  for (let i = 0; i < s.length; i += 1) {
    h = (h << 5) + h + s.charCodeAt(i) >>> 0;
  }
  return h.toString(36).padStart(7, "0").slice(0, 8);
}
function ridOfTaskRow(taskId, rowIndex) {
  return `r${rowIndex}-p${taskKeyOf(taskId)}x${rowIndex}`;
}
function protocolParamsOf(node) {
  return node.params?.protocolParams ?? {};
}
function normalizeBox(raw) {
  if (!Array.isArray(raw) || raw.length !== 4) return void 0;
  const nums = raw.map((v) => Number(v));
  if (nums.some((n) => !Number.isFinite(n))) return void 0;
  const c = (n) => Math.min(Math.max(n, 0), 1);
  const box = [c(nums[0]), c(nums[1]), c(nums[2]), c(nums[3])];
  if (box[2] - box[0] <= 1e-3 || box[3] - box[1] <= 1e-3) return void 0;
  return box;
}
function tableConfigOf(node) {
  const raw = protocolParamsOf(node).table;
  const fromData = node.data;
  const usable = (cand) => !!cand && Array.isArray(cand.columns) && Array.isArray(cand.rowCards);
  const src = usable(raw) ? raw : usable(fromData) ? fromData : { columns: [], rowCards: [] };
  const columns = src.columns.slice(0, TABLE_MAX_COLUMNS).map((c) => String(c ?? "").trim() || "\u672A\u547D\u540D\u5217");
  const normalizeCells = (cells) => columns.map((_x, i) => String(cells[i] ?? "").slice(0, TABLE_MAX_CELL_CHARS));
  const rawCards = Array.isArray(src.rowCards) ? src.rowCards : [];
  const rowCards = [];
  const used = /* @__PURE__ */ new Set();
  for (const card of rawCards.slice(0, TABLE_MAX_ROWS)) {
    const o = card && typeof card === "object" ? card : {};
    const rid = String(o.rid ?? "").trim();
    if (!rid) continue;
    if (used.has(rid)) continue;
    used.add(rid);
    const box = normalizeBox(card.box);
    const srcRaw = card.src;
    const src2 = srcRaw && typeof srcRaw === "object" ? {
      nodeId: String(srcRaw.nodeId ?? ""),
      identity: String(srcRaw.identity ?? "")
    } : void 0;
    const originRaw = card.origin;
    const origin = originRaw && typeof originRaw === "object" ? {
      reviewNodeId: String(originRaw.reviewNodeId ?? ""),
      rid: String(originRaw.rid ?? "")
    } : void 0;
    rowCards.push({
      rid,
      c: normalizeCells(Array.isArray(o.c) ? o.c : []),
      ...box ? { box } : {},
      ...src2 && src2.nodeId && src2.identity ? { src: src2 } : {},
      ...origin && origin.reviewNodeId && origin.rid ? { origin } : {}
    });
  }
  return {
    kind: "table",
    version: 1,
    columns,
    rows: rowCards.map((card) => card.c),
    rowCards,
    columnWidths: src.columnWidths,
    inputColumnWidths: src.inputColumnWidths,
    rowHeights: src.rowHeights,
    selectedRows: Array.isArray(src.selectedRows) ? src.selectedRows : [],
    mergedGroups: Array.isArray(src.mergedGroups) ? src.mergedGroups : []
  };
}

// src/app/editor/business/reviewRows.ts
var REVIEW_COLUMNS = [
  // 列顺序 = **老项目（CostPro-AI）的 12 列口径**（`AIAssistant.jsx:224`）：
  // 类别 名称 子部件名称 尺寸 数量 包板 等份 备注 利用率 单价 拆分 **工艺**
  // 工艺必须放最后一列 —— 后面核算函数按这个顺序取值（用户口径 2026-11-02：顺序不能改，老项目就是这个）。
  { key: "category", zh: "\u7C7B\u522B", recognized: true },
  { key: "name", zh: "\u540D\u79F0", recognized: true },
  { key: "subPart", zh: "\u5B50\u90E8\u4EF6\u540D\u79F0", recognized: true },
  { key: "size", zh: "\u5C3A\u5BF8", recognized: true },
  { key: "qty", zh: "\u6570\u91CF", recognized: true },
  { key: "board", zh: "\u5305\u677F", recognized: false },
  { key: "portions", zh: "\u7B49\u4EFD", recognized: false },
  { key: "remark", zh: "\u5907\u6CE8", recognized: false },
  { key: "utilization", zh: "\u5229\u7528\u7387", recognized: false },
  { key: "unitPrice", zh: "\u5355\u4EF7", recognized: false },
  { key: "split", zh: "\u62C6\u5206", recognized: false },
  { key: "process", zh: "\u5DE5\u827A", recognized: true }
];
var REVIEW_COLUMN_COUNT = REVIEW_COLUMNS.length;
var COL = Object.fromEntries(REVIEW_COLUMNS.map((column, index) => [column.key, index]));
var REVIEW_HEADERS = REVIEW_COLUMNS.map((column) => column.zh);
var FIELD_ORDER = REVIEW_COLUMNS.filter((column) => column.recognized).map((column) => column.key);
function pickMaterials(parsed) {
  if (!parsed || typeof parsed !== "object") return [];
  const record = parsed;
  const list = record.materials ?? record.rows ?? record.items;
  if (Array.isArray(list)) return list.filter((item) => Boolean(item) && typeof item === "object");
  if (Array.isArray(parsed)) return parsed.filter((item) => Boolean(item) && typeof item === "object");
  return [];
}
function boxFromRaw(raw) {
  return normalizeBox(raw);
}
function rowsFromRawText(rawText, taskId = "", rowUids = []) {
  const text = String(rawText || "").trim();
  if (!text) return [];
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        parsed = JSON.parse(text.slice(start, end + 1));
      } catch {
        return [];
      }
    } else {
      return [];
    }
  }
  return pickMaterials(parsed).map((material, rowIndex) => {
    const c = new Array(REVIEW_COLUMN_COUNT).fill("");
    FIELD_ORDER.forEach((field, index) => {
      const value = material[field];
      c[index] = value === null || value === void 0 ? "" : String(value);
    });
    const box = boxFromRaw(material.text_bbox);
    const issued = typeof rowUids?.[rowIndex] === "string" ? rowUids[rowIndex] : "";
    const rid = issued || ridOfTaskRow(taskId, rowIndex);
    return { rid, c, ...box ? { box } : {} };
  });
}
function rowsFromRecognition(items, taskId = "") {
  if (!Array.isArray(items)) return [];
  const rows = [];
  for (const item of items) {
    const record = item;
    const rawText = record?.rawText;
    if (typeof rawText !== "string") continue;
    const rowUids = Array.isArray(record?.rowUids) ? record.rowUids : [];
    rows.push(...rowsFromRawText(rawText, taskId, rowUids));
  }
  return rows;
}

// src/app/editor/nodes/table/tableOps.ts
function writeCards(node, columns, cards, patch = {}) {
  const pp = node.params?.protocolParams ?? {};
  const table = pp.table ?? {};
  const { rows: _legacyRows, rowRids: _legacyRids, ...tableRest } = table;
  void _legacyRows;
  void _legacyRids;
  const data = { ...node.data ?? {} };
  delete data.rows;
  delete data.columns;
  return {
    ...node,
    params: {
      ...node.params ?? {},
      protocolParams: {
        ...pp,
        table: { ...tableRest, kind: "table", version: 1, columns, rowCards: cards, ...patch }
      }
    },
    data
  };
}
function setTableShape(node, columns, cards) {
  return writeCards(
    node,
    columns,
    // 整条复制（含 box 等特征）：只换定位、不丢行身上的任何东西
    cards.map((card) => ({ ...card, c: card.c.slice() }))
  );
}

// src/app/editor/business/flow/source.ts
function inboundConnections(connections, nodeId) {
  return connections.filter((c) => c.to === nodeId);
}
function collectInboundSources(nodes, connections, nodeId, producers) {
  const ctx2 = { nodes, connections, producers };
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out = [];
  for (const conn of inboundConnections(connections, nodeId)) {
    const upstream = byId.get(conn.from);
    if (!upstream) continue;
    const produce = producers.get(nodeTypeOf(upstream));
    if (!produce) continue;
    for (const source of produce(upstream, ctx2)) {
      out.push({
        ...source,
        // 端口记录**这条线**的端口（同一节点被不同端口连时语义不同）
        fromPort: String(conn.fromPort || source.fromPort || ""),
        // 落在接收方的哪个入口（端口契约据此过滤）
        toPort: String(conn.toPort ?? "")
      });
    }
  }
  return out;
}
function sourcesOfPort(sources, portId) {
  return sources.filter((s) => String(s.toPort ?? "") === portId);
}
function sourcesAtPort(nodes, connections, nodeId, producers, portId) {
  return sourcesOfPort(collectInboundSources(nodes, connections, nodeId, producers), portId);
}
function nodeTypeOf(node) {
  return String(node.nodeType || "").split(".").pop() ?? "";
}

// src/app/editor/business/flow/derive.ts
var DERIVERS = /* @__PURE__ */ new Map();
function registerDeriver(nodeType, derive4) {
  DERIVERS.set(nodeType, derive4);
}
function hasDeriver(node) {
  return DERIVERS.has(nodeTypeOf(node));
}
function deriveNode(node, sources, ctx2) {
  const derive4 = DERIVERS.get(nodeTypeOf(node));
  if (!derive4) return null;
  return derive4(node, sources, ctx2);
}

// src/app/editor/business/flow/derivers/review.ts
function sameRows(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i];
    const y = b[i];
    if (x.rid !== y.rid) return false;
    if (x.src?.nodeId !== y.src?.nodeId || x.src?.identity !== y.src?.identity) return false;
    if (x.c.join("") !== y.c.join("")) return false;
    if (!!x.box !== !!y.box) return false;
  }
  return true;
}
var derive = (node, sources, _ctx) => {
  const columns = REVIEW_HEADERS.slice();
  const existing = tableConfigOf(node).rowCards;
  const selfId = node.id;
  const live = /* @__PURE__ */ new Set();
  const seeds = [];
  for (const source of sources) {
    if (source.sourceKind === "rows") {
      live.add(`${source.fromNodeId}|${source.identity}`);
      const payload = source.payload;
      seeds.push({
        rid: String(payload.rid ?? source.identity),
        c: (payload.c ?? []).map((x) => String(x ?? "")),
        fromNodeId: source.fromNodeId,
        rowId: String(payload.rid ?? source.identity),
        ...Array.isArray(payload.box) && payload.box.length === 4 ? { box: [payload.box[0], payload.box[1], payload.box[2], payload.box[3]] } : {}
      });
    } else if (source.sourceKind === "dxf") {
      const payload = source.payload;
      (payload.rows ?? []).forEach((cells, index) => {
        const rowId = `dxf-${index}`;
        live.add(`${source.fromNodeId}|${rowId}`);
        seeds.push({
          rid: ridOfTaskRow(source.identity, index),
          c: Array.isArray(cells) ? cells.map((x) => String(x ?? "")) : [],
          fromNodeId: source.fromNodeId,
          rowId
        });
      });
    }
  }
  const next = [];
  const usedRids = /* @__PURE__ */ new Set();
  for (const card of existing) {
    const src = card.src;
    if (!src) {
      next.push({ ...card, src: { nodeId: selfId, identity: `${selfId}|${card.rid}` } });
      usedRids.add(card.rid);
      continue;
    }
    const isOwn = src.nodeId === selfId;
    if (!isOwn && !live.has(src.identity)) continue;
    next.push(card);
    usedRids.add(card.rid);
  }
  for (const seed of seeds) {
    const src = { nodeId: seed.fromNodeId, identity: `${seed.fromNodeId}|${seed.rowId}` };
    const at = next.findIndex((x) => x.rid === seed.rid);
    if (at >= 0) {
      const cur = next[at];
      const nextCard = {
        ...cur,
        src,
        ...cur.box ? {} : seed.box ? { box: seed.box } : {}
      };
      next[at] = nextCard;
      usedRids.add(seed.rid);
    } else {
      next.push({
        rid: seed.rid,
        c: columns.map((_c, i) => String(seed.c[i] ?? "")),
        src,
        ...seed.box ? { box: seed.box } : {}
      });
    }
    usedRids.add(seed.rid);
  }
  if (sameRows(existing, next) && existing.length === next.length) return { node };
  return { node: setTableShape(node, columns, next) };
};
registerDeriver("review", derive);

// src/app/editor/business/flow/derivers/sheet.ts
var SHEET_ROW_PREFIX = "s-";
function hash16(text) {
  const s = String(text ?? "");
  const fnv = (seed) => {
    let h = seed >>> 0;
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i) & 255;
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h.toString(16).padStart(8, "0");
  };
  return fnv(2166136261) + fnv(2654435769);
}
function sheetRowIdOf(sourceNodeId, sourceRowId) {
  return `${SHEET_ROW_PREFIX}${hash16(sourceNodeId)}-${hash16(sourceRowId)}`;
}
function sameRows2(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].rid !== b[i].rid) return false;
    if (a[i].src?.nodeId !== b[i].src?.nodeId || a[i].src?.identity !== b[i].src?.identity) return false;
    if (a[i].c.join("") !== b[i].c.join("")) return false;
  }
  return true;
}
var derive2 = (node, sources, _ctx) => {
  const cfg = tableConfigOf(node);
  const columns = cfg.columns.length ? cfg.columns : REVIEW_HEADERS.slice();
  const existing = cfg.rowCards;
  const rowSources = sources.filter((s) => s.sourceKind === "rows" || s.sourceKind === "dxf");
  const wanted = /* @__PURE__ */ new Set();
  const next = [];
  const selfId = node.id;
  for (const card of existing) {
    if (card.src && card.src.nodeId === selfId) {
      next.push(card);
      continue;
    }
    if (!card.src) {
      if (String(card.rid).startsWith(SHEET_ROW_PREFIX)) continue;
      next.push(card);
      continue;
    }
    const [srcNodeId, srcRowId] = String(card.src.identity).split("|");
    if (!srcNodeId || !srcRowId) continue;
    const rid = sheetRowIdOf(srcNodeId, srcRowId);
    const hit = rowSources.find((s) => s.fromNodeId === srcNodeId && s.identity === srcRowId);
    if (!hit) continue;
    wanted.add(rid);
    next.push({
      ...card,
      rid,
      c: columns.map((_c, i) => {
        const cells = hit.payload.c ?? [];
        return String(cells[i] ?? "");
      }),
      src: { nodeId: srcNodeId, identity: `${srcNodeId}|${srcRowId}` }
    });
  }
  for (const source of rowSources) {
    const rid = sheetRowIdOf(source.fromNodeId, source.identity);
    if (wanted.has(rid) || next.some((c) => c.rid === rid)) continue;
    wanted.add(rid);
    const cells = source.payload.c ?? [];
    const card = {
      rid,
      c: columns.map((_c, i) => String(cells[i] ?? "")),
      src: { nodeId: source.fromNodeId, identity: `${source.fromNodeId}|${source.identity}` }
    };
    const box = source.payload.box;
    if (Array.isArray(box) && box.length === 4) card.box = box;
    next.push(card);
  }
  const columnsChanged = cfg.columns.length !== columns.length || cfg.columns.some((c, i) => c !== columns[i]);
  if (!columnsChanged && sameRows2(existing, next)) return { node };
  return { node: setTableShape(node, columns, next) };
};
registerDeriver("sheet", derive2);

// src/app/editor/business/types.ts
function businessOf(node) {
  const params = node.params;
  const biz = params?.business;
  if (!biz || typeof biz !== "object" || Array.isArray(biz)) return null;
  const data = biz;
  return typeof data.role === "string" && data.role ? data : null;
}
function withBusiness(node, patch) {
  const params = node.params ?? {};
  assertNoLegacyBusinessKeys(params, "withBusiness");
  const prev = businessOf(node) ?? {};
  const next = { ...prev, ...patch };
  const cleanParams = { ...params, business: next };
  for (const k of LEGACY_BUSINESS_KEYS) delete cleanParams[k];
  return {
    ...node,
    params: cleanParams,
    updatedAt: Date.now()
  };
}
var LEGACY_BUSINESS_KEYS = ["businessRole", "businessAttachment", "businessDxf", "businessReviewRows"];
function assertNoLegacyBusinessKeys(params, where) {
  if (!params) return;
  for (const k of LEGACY_BUSINESS_KEYS) {
    if (k in params) {
      throw new Error(
        `[\u4E1A\u52A1\u5951\u7EA6] ${where} \u5F80 params \u4E0A\u5199\u4E86\u65E7\u5B57\u6BB5 "${k}"\u3002\u4E1A\u52A1\u6570\u636E\u5FC5\u987B\u5199\u5728 params.business \u91CC\uFF08\u7528 withBusiness\uFF09\uFF0C\u65E7\u5B57\u6BB5\u4E0D\u4F1A\u88AB\u4EFB\u4F55\u8BFB\u53D6\u65B9\u8BFB\u5230\u3002`
      );
    }
  }
}

// src/app/editor/business/contour/frames.ts
function framesKeyOf(sources) {
  return JSON.stringify(sources.map((s) => s.path));
}
function shortHash(value) {
  let h = 5381;
  for (let i = 0; i < value.length; i += 1) h = (h << 5) + h + value.charCodeAt(i) | 0;
  return (h >>> 0).toString(36);
}
function frameIdOf(source) {
  return `f-${source.nodeId}-${shortHash(source.path)}`;
}
function framesOf(data) {
  const frames = data?.frames;
  return Array.isArray(frames) ? frames : [];
}
function withSources(node, sources) {
  const data = businessOf(node)?.contour;
  const prevFrames = framesOf(data);
  const nextKey = framesKeyOf(sources);
  const prevKey = String(data?.framesKey ?? "");
  const byId = new Map(prevFrames.map((f) => [f.id, f]));
  const nextFrames = sources.map((source) => {
    const kept = byId.get(frameIdOf(source));
    if (kept) return kept;
    return {
      id: frameIdOf(source),
      source,
      imageWidth: 0,
      imageHeight: 0,
      contours: [],
      status: "idle",
      bindSummary: null,
      alignSummary: null
    };
  });
  const sameShape = nextKey === prevKey && nextFrames.length === prevFrames.length && nextFrames.every((f, i) => f === prevFrames[i]);
  if (sameShape) return { node, changed: false };
  return {
    node: withBusiness(node, {
      contour: {
        ...data ?? {},
        frames: nextFrames,
        framesKey: nextKey,
        // 选中的轮廓/帧若已消失，就地清掉（不留悬空 id）
        activeFrameId: nextFrames.some((f) => f.id === data?.activeFrameId) ? data?.activeFrameId ?? null : nextFrames[0]?.id ?? null,
        activeId: nextFrames.some((f) => (f.contours ?? []).some((c) => c.id === data?.activeId)) ? data?.activeId ?? null : null
      }
    }),
    changed: true
  };
}
function withFrameContours(node, frameId, contours2, patch) {
  const data = businessOf(node)?.contour;
  const frames = framesOf(data).map((f) => f.id === frameId ? { ...f, ...patch, contours: contours2 } : f);
  return withBusiness(node, { contour: { ...data ?? {}, frames } });
}
function withFramePatch(node, frameId, patch) {
  const data = businessOf(node)?.contour;
  const frames = framesOf(data).map((f) => f.id === frameId ? { ...f, ...patch } : f);
  return withBusiness(node, { contour: { ...data ?? {}, frames } });
}

// src/app/editor/business/layout/materialRules.ts
var REMARK_DEFAULTS = {
  \u73AF\u4FDD\u677F\u6750: { v1: 1220, v2: 2440 },
  \u5C01\u677F: { v1: 1920, v2: 920 },
  \u5939\u677F: { v1: 1920, v2: 920 },
  \u6728\u65B9: { v1: 2e3 },
  \u5934\u5C42\u725B\u76AE: { v1: 95 },
  \u4EBA\u9020\u9769: { v1: 1.4 },
  \u5E03\u7C7B: { v1: 1.42 },
  \u8F85\u5E03: { v1: 1.55 },
  \u5377\u68C9: { v1: 2.16 },
  \u5305\u88C5\u7EB8: { v1: 2.16 },
  \u4E1D\u68C9: { v1: 2.16 },
  /* ② 内联默认值（materials[] 块内，不是全局表）*/
  \u6D77\u7EF5: { v1: 1500 },
  \u4E73\u80F6: { v1: 1500 },
  \u8BB0\u5FC6\u68C9: { v1: 1500 }
};
var num = (v) => {
  const n = parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};
function parenthesisContent(remark) {
  const s = String(remark ?? "");
  const m = s.match(/[（(]([^（）()]*)[）)]/);
  return m ? m[1] : "";
}
function parseRemarkParams(remark, category) {
  const text = parenthesisContent(remark);
  const nums = text.match(/\d+(\.\d+)?/g) ?? [];
  const d = REMARK_DEFAULTS[String(category ?? "").trim()] ?? {};
  const v1 = nums.length > 0 ? parseFloat(nums[0] ?? "") : 0;
  const v2 = nums.length > 1 ? parseFloat(nums[1] ?? "") : 0;
  return { v1: v1 || d.v1 || 0, v2: v2 || d.v2 || 0, text };
}
function placeholdersOf(v1, v2) {
  return {
    fabricCoeff: (v1 || 1.4) - 0.01,
    boardCoeff: (v1 || 1220) * (v2 || 2440) / 1e6,
    spongeDivisor: 2e3 * (v1 || 1500) / 1e6,
    leatherCoeff: 825 / ((v1 || 95) * 10),
    woodLengthDiv: (v1 || 2e3) / 10
  };
}
function materialKindOf(category) {
  const c = String(category ?? "").trim();
  if (/板材|封板|夹板/.test(c)) return "board";
  if (/海绵|乳胶|记忆棉/.test(c)) return "sponge";
  if (/头层牛皮/.test(c)) return "leather";
  if (/人造革|布类|辅布/.test(c)) return "fabric";
  if (c === "\u6728\u65B9") return "wood";
  return "generic";
}
function splitSize(size) {
  return String(size ?? "").replace(/\s/g, "").split(/[*×/]/);
}
function netUsageOf(kind, row, ph) {
  const seg = splitSize(String(row[COL.size] ?? ""));
  const lenCm = num(seg[0]);
  const widCm = num(seg[1]);
  const qty = num(row[COL.qty]);
  if (!(qty > 0)) return 0;
  if (kind === "wood") {
    if (!(lenCm > 0) || !(ph.woodLengthDiv > 0)) return 0;
    return lenCm * qty / ph.woodLengthDiv;
  }
  if (kind === "generic") return qty;
  if (!(lenCm > 0) || !(widCm > 0)) return 0;
  return lenCm * widCm * qty / 1e4;
}
function actualUsageOf(kind, row, ph) {
  const net = netUsageOf(kind, row, ph);
  if (!(net > 0)) return 0;
  const u = num(row[COL.utilization]);
  const util = u > 0 ? u : 1;
  switch (kind) {
    case "board":
      return ph.boardCoeff > 0 ? net / ph.boardCoeff / util : 0;
    case "sponge":
      return ph.spongeDivisor > 0 ? net / ph.spongeDivisor / util : 0;
    case "leather":
      return ph.leatherCoeff > 0 ? net * 10.7 / ph.leatherCoeff / util : 0;
    case "fabric":
      return ph.fabricCoeff > 0 ? net / ph.fabricCoeff / util : 0;
    case "wood":
      return net / util;
    default:
      return net / util;
  }
}
function materialDescOf(kind, row, ph) {
  const seg = splitSize(String(row[COL.size] ?? ""));
  const widCm = num(seg[1]);
  const thickCm = num(seg[2]);
  if (kind === "board") {
    const nameNum = String(row[COL.name] ?? "").match(/\d+(\.\d+)?/);
    const thick = nameNum ? nameNum[0] : "";
    return [ph.v1, ph.v2, thick].filter((x) => String(x ?? "") !== "").join("*");
  }
  if (kind === "sponge") return `2000*${ph.v1}*${thickCm * 10}`;
  if (kind === "wood") return `${ph.v1}*${widthOrZero(widCm) * 10}*${thickCm * 10}`;
  return String(ph.text ?? "").trim();
}
function widthOrZero(w) {
  return Number.isFinite(w) ? w : 0;
}

// src/app/editor/business/layout/metrics.ts
var NUL = String.fromCharCode(0);
function utilIdentityKey(category, name, desc) {
  return `${String(category ?? "").trim()}${NUL}${String(name ?? "").trim()}${NUL}${String(desc ?? "").trim()}`;
}

// src/app/editor/business/layout/wood1d.ts
var DEFAULT_STOCK_CM = 200;
var DEFAULT_KERF_MM = 3;
var num2 = (v) => {
  const n = parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};
var safeString = (v) => v === null || v === void 0 ? "" : String(v);
var SHEET_CATEGORY = COL.category;
var SHEET_NAME = COL.name;
var SHEET_SIZE = COL.size;
var SHEET_QTY = COL.qty;
var SHEET_REMARK = COL.remark;
var SHEET_UTIL = COL.utilization;
function splitSize2(size) {
  return safeString(size).replace(/\s/g, "").split(/[*×/]/);
}
function remarkStockMm(remark) {
  const raw = safeString(remark);
  const m = raw.match(/[（(]([^）)]*)[）)]/);
  const content = m ? m[1] : raw;
  const nums = content.match(/\d+(?:\.\d+)?/g);
  const v1 = nums && nums.length ? parseFloat(nums[0]) : 0;
  return v1 > 0 ? v1 : DEFAULT_STOCK_CM * 10;
}
function buildWoodGroups(rows) {
  const map = /* @__PURE__ */ new Map();
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;
    if (safeString(row[SHEET_CATEGORY]) !== "\u6728\u65B9") continue;
    const seg = splitSize2(safeString(row[SHEET_SIZE]));
    const lenCm = num2(seg[0]);
    const qty = num2(row[SHEET_QTY]);
    if (!(lenCm > 0) || !(qty > 0)) continue;
    const widthMm = num2(seg[1]) * 10;
    const heightMm = num2(seg[2]) * 10;
    const stockMm = remarkStockMm(safeString(row[SHEET_REMARK]));
    const key = `${stockMm}*${widthMm}*${heightMm}`;
    const desc = key;
    if (!map.has(key)) {
      map.set(key, {
        key,
        desc,
        /* 显示名用原始「名称」（落叶松3.7×3.7），用户认这个 */
        name: safeString(row[SHEET_NAME]),
        lenRaw: stockMm,
        widthMm,
        heightMm,
        /* 截面缺失（尺寸只写了一段）→ 界面提示，不静默兜底 */
        sectionMissing: !(widthMm > 0) || !(heightMm > 0),
        partsMap: /* @__PURE__ */ new Map(),
        lines: [],
        maxLenCm: 0
      });
    }
    const g = map.get(key);
    g.partsMap.set(lenCm, (g.partsMap.get(lenCm) || 0) + qty);
    g.lines.push({ lenCm, qty, util: num2(row[SHEET_UTIL]) });
    if (lenCm > g.maxLenCm) g.maxLenCm = lenCm;
  }
  const out = [];
  for (const g of map.values()) {
    let stockCm = g.lenRaw / 10;
    if (!(stockCm >= g.maxLenCm) && g.lenRaw > 0 && g.lenRaw <= 1e3) stockCm = g.lenRaw;
    let stockFromDefault = false;
    if (!(stockCm >= g.maxLenCm)) {
      stockCm = DEFAULT_STOCK_CM;
      stockFromDefault = true;
    }
    const parts = [...g.partsMap.entries()].map(([lenCm, qty]) => ({ lenCm, qty })).sort((a, b) => b.lenCm - a.lenCm);
    out.push({
      key: g.key,
      desc: g.desc,
      name: g.name,
      stockCm,
      stockFromDefault,
      widthMm: g.widthMm,
      heightMm: g.heightMm,
      sectionMissing: g.sectionMissing,
      maxLenCm: g.maxLenCm,
      parts,
      lines: g.lines
    });
  }
  return out;
}
function piecesOf(qty, sets) {
  const n = num2(qty) * (sets > 0 ? sets : 1);
  return Math.max(0, Math.round(n));
}
function packGroup(parts, setsToCut, stockCm, kerfCm) {
  const list = [];
  for (const p of parts) {
    const n = piecesOf(p.qty, setsToCut);
    for (let i = 0; i < n; i += 1) list.push(p.lenCm);
  }
  list.sort((a, b) => b - a);
  const stocks = [];
  let oversizeCount = 0;
  for (const lenCm of list) {
    if (lenCm > stockCm) oversizeCount += 1;
    let bestIdx = -1;
    let minFree = Number.MAX_VALUE;
    for (let i = 0; i < stocks.length; i += 1) {
      if (stocks[i].free >= lenCm) {
        const freeAfter = stocks[i].free - lenCm - kerfCm;
        if (freeAfter < minFree) {
          minFree = freeAfter;
          bestIdx = i;
        }
      }
    }
    if (bestIdx >= 0) {
      const s = stocks[bestIdx];
      s.cuts.push(lenCm);
      s.used += lenCm + kerfCm;
      s.free -= lenCm + kerfCm;
    } else {
      stocks.push({ cuts: [lenCm], used: lenCm + kerfCm, free: stockCm - lenCm - kerfCm });
    }
  }
  return { stocks, oversizeCount };
}
function solveUtilization(netQty, targetQty) {
  const net = num2(netQty);
  const target = num2(targetQty);
  if (!(net > 0)) return { ok: false, reason: "\u8BE5\u89C4\u683C\u51C0\u7528\u91CF\u4E3A 0\uFF0C\u7B97\u4E0D\u51FA\u5229\u7528\u7387" };
  if (!(target > 0)) return { ok: false, reason: "\u6392\u7248\u7528\u91CF\u5FC5\u987B\u5927\u4E8E 0" };
  const util = net / target;
  if (!(util > 0)) return { ok: false, reason: "\u7B97\u4E0D\u51FA\u6709\u6548\u5229\u7528\u7387" };
  return { ok: true, util };
}
function woodActualQtyPerSet(lines, stockCm) {
  if (!(stockCm > 0)) return 0;
  return lines.reduce((s, l) => {
    const net = num2(l.lenCm) * num2(l.qty) / stockCm;
    return s + net / (num2(l.util) > 0 ? num2(l.util) : 1);
  }, 0);
}
function woodAvgUtil(lines) {
  let sum = 0;
  let n = 0;
  for (const l of lines) {
    const q = num2(l.qty);
    const u = num2(l.util);
    if (q > 0 && u > 0) {
      sum += u;
      n += 1;
    }
  }
  return n > 0 ? sum / n : 0;
}
function layoutWood(groups, sets, kerfMm = DEFAULT_KERF_MM) {
  const kerfCm = num2(kerfMm) / 10;
  const nSets = num2(sets) > 0 ? num2(sets) : 1;
  const out = [];
  for (const g of groups) {
    const { stocks, oversizeCount } = packGroup(g.parts, nSets, g.stockCm, kerfCm);
    const totalStockCm = stocks.length * g.stockCm;
    const usedLengthCm = stocks.reduce((n, s) => n + s.used, 0);
    const layoutQtyPerSet = stocks.length / nSets;
    const actualQtyPerSet = woodActualQtyPerSet(g.lines, g.stockCm);
    const avgUtil = woodAvgUtil(g.lines);
    const solved = solveUtilization(actualQtyPerSet * avgUtil, layoutQtyPerSet);
    out.push({
      key: g.key,
      desc: g.desc,
      name: g.name,
      stockCm: g.stockCm,
      stockCount: stocks.length,
      utilization: solved.ok ? solved.util : 0,
      fillRate: totalStockCm > 0 ? usedLengthCm / totalStockCm : 0,
      actualQtyPerSet,
      avgUtil,
      layoutQtyPerSet,
      stocks,
      usedLengthCm,
      oversizeCount
    });
  }
  return out;
}

// src/app/editor/business/layout/util2d.ts
var num3 = (v) => {
  const n = parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};
function polygonAreaMm2(points) {
  if (!points || points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(sum / 2);
}
function rowUtil(row) {
  return num3(row[COL.utilization]);
}
function avgUtilOf(rows) {
  let sum = 0;
  let n = 0;
  for (const r of rows) {
    if (num3(r[COL.qty]) > 0 && rowUtil(r) > 0) {
      sum += rowUtil(r);
      n += 1;
    }
  }
  return n > 0 ? sum / n : 0;
}
function actualUsageSumOf(category, rows) {
  const kind = materialKindOf(category);
  let sum = 0;
  for (const row of rows) {
    const p = parseRemarkParams(String(row[COL.remark] ?? ""), category);
    const ph = placeholdersOf(p.v1, p.v2);
    sum += actualUsageOf(kind, row, ph);
  }
  return sum;
}
function solveUtilization2D(input) {
  const rows = input.rows ?? [];
  const actualSum = actualUsageSumOf(input.category, rows);
  if (!(actualSum > 0)) {
    return { ok: false, reason: "\u8BE5\u6876\u51C0\u7528\u91CF\u4E3A 0\uFF08\u5C3A\u5BF8\u7F3A\u5BBD/\u7F3A\u957F\u6216\u6570\u91CF\u4E3A 0\uFF09\uFF0C\u7B97\u4E0D\u51FA\u5229\u7528\u7387", actualSum };
  }
  const consume = num3(input.usage?.value);
  if (!(consume > 0)) {
    return { ok: false, reason: "\u6392\u7248\u7528\u91CF\u4E3A 0\uFF08\u62FF\u4E0D\u5230\u5F20\u6570/\u957F\u5EA6/\u9762\u79EF\uFF09\uFF0C\u7B97\u4E0D\u51FA\u5229\u7528\u7387", actualSum };
  }
  const avgRaw = avgUtilOf(rows);
  const avgFallback = !(avgRaw > 0);
  const avg = avgFallback ? 1 : avgRaw;
  const util = actualSum * avg / consume;
  if (!(util > 0)) return { ok: false, reason: "\u7B97\u4E0D\u51FA\u6709\u6548\u5229\u7528\u7387", actualSum };
  return { ok: true, util, actualSum, ...avgFallback ? { avgFallback } : {} };
}

// src/app/editor/business/layout/usage.ts
var STRIP_LENGTH_CATEGORIES = ["\u4EBA\u9020\u9769", "\u5E03\u7C7B", "\u8F85\u5E03"];
var HIDE_BASE = 825;
var HIDE_VERSION_SCALE = 10;
var M2_TO_SF = 10.76;
function genericUsage(input) {
  if (input.mode === "strip") {
    const used = Number(input.stripUsedMm) || 0;
    if (!(used > 0)) return null;
    return {
      value: used / 1e3,
      formula: `\u5377\u6750\u6392\u7248\u957F\u5EA6 ${Math.round(used)} mm \u2192 ${(used / 1e3).toFixed(3)} \u7C73\uFF08\xF71000 \u662F\u6BEB\u7C73\u6362\u7C73\uFF0C\u4E0D\u662F\u5BBD\u5E45\uFF1B\u5BBD\u5E45\u4E0D\u53C2\u4E0E\uFF09`
    };
  }
  const L = Number(input.plateL) || 0;
  if (!(L > 0)) return null;
  const n = Number(input.sheets) || input.plates.length || 0;
  if (n <= 0) return null;
  const last = input.plates.length ? Number(input.plates[input.plates.length - 1].usedMm) || 0 : 0;
  return {
    value: n - 1 + last / L,
    formula: `${n} \u5F20 = \u524D ${Math.max(0, n - 1)} \u5F20\u6574\u5F20 + \u672B\u5F20\u5B9E\u6392 ${Math.round(last)} mm \xF7 \u677F\u957F ${Math.round(L)} mm`
  };
}
function layoutUsageOf(input) {
  const n = Number(input.sets) > 0 ? Number(input.sets) : 1;
  if (input.category === "\u5934\u5C42\u725B\u76AE" && input.mode === "sheets") {
    const plates = input.plates;
    const areas = input.containersAreaM2;
    const version = Number(input.hideVersion) || 0;
    if (plates.length && areas && areas.length === plates.length && version > 0) {
      const full = HIDE_BASE / (version * HIDE_VERSION_SCALE);
      let sum = 0;
      let ok2 = true;
      const flags = [];
      plates.forEach((p, i) => {
        const areaM22 = Number(areas[i]) || 0;
        if (!(areaM22 > 0)) {
          ok2 = false;
          return;
        }
        const last = typeof p.isLast === "boolean" ? p.isLast : i === plates.length - 1;
        const fill = Number(p.fillDensity) || 0;
        const denom = last && fill > 0 ? full / (fill / 100) : full;
        sum += areaM22 * M2_TO_SF / denom;
        flags[i] = last && fill > 0;
      });
      if (ok2 && sum > 0) {
        return {
          value: sum / n,
          formula: `\u725B\u76AE\u9010\u5F20\uFF1A\u7248\u672C\u6570 ${version}\uFF5C\u6EE1\u76AE\u5F53\u91CF ${full.toFixed(4)}\uFF5C` + plates.map(
            (p, i) => `#${i + 1} ${(Number(areas[i]) || 0).toFixed(3)}m\xB2${flags[i] ? `\xD7\u5BC6\u5EA6${Number(p.fillDensity).toFixed(1)}%\uFF08\u5B98\u65B9\u6700\u540E\u4E00\u5F20\uFF09` : "\uFF08\u6EE1\u76AE\uFF09"}`
          ).join(" ")
        };
      }
    }
  }
  if (STRIP_LENGTH_CATEGORIES.includes(input.category)) {
    let usedMm = 0;
    let how = "";
    if (input.mode === "strip") {
      usedMm = Number(input.stripUsedMm) || 0;
      how = "\u5377\u6750\u6392\u7248\u957F\u5EA6";
    } else {
      const L = Number(input.plateL) || 0;
      const sheetN = Number(input.sheets) || input.plates.length || 0;
      if (L > 0 && sheetN > 0) {
        const lastUsed = input.plates.length ? Number(input.plates[input.plates.length - 1].usedMm) || 0 : 0;
        usedMm = (sheetN - 1) * L + lastUsed;
        how = `\u56FA\u5B9A\u677F\u6750 ${sheetN} \u5F20 \xD7 \u677F\u957F ${Math.round(L)} mm\uFF08\u672B\u5F20\u5B9E\u6392 ${Math.round(lastUsed)} mm\uFF09`;
      }
    }
    if (usedMm > 0) {
      return {
        value: usedMm / 1e3 / n,
        formula: `${input.category} \u6392\u7248\u957F\u5EA6 ${Math.round(usedMm)} mm \u2192 ${(usedMm / 1e3).toFixed(3)} \u7C73\uFF08${how}\uFF1B\xF71000 \u662F\u6BEB\u7C73\u6362\u7C73\uFF0C\u4E0D\u662F\u5BBD\u5E45\uFF1B\u5BBD\u5E45\u4E0D\u53C2\u4E0E\uFF09`
      };
    }
  }
  const u = genericUsage(input);
  if (!u || !(u.value > 0)) return { value: 0, formula: "" };
  return { value: u.value / n, formula: `${u.formula}\uFF5C\xF7 \u5957\u6570 ${n}` };
}

// src/app/editor/business/transform/transformSpec.ts
var trim = (s) => String(s == null ? "" : s).trim();
var joinLenBase = (len, base) => Number(base) > 0 ? `${len}#${base}` : String(len);
var SPEC_SPLIT_RE = /\s*[+、,，]\s*/;
function splitSpecs(splitField) {
  return String(splitField == null ? "" : splitField).split(SPEC_SPLIT_RE).map((s) => s.replace(/\s+/g, "")).filter(Boolean);
}
var specRank = (s) => /左/.test(s) ? 0 : /中/.test(s) ? 1 : /右/.test(s) ? 2 : -1;
var rankNoMid = (s) => /左/.test(s) ? 0 : /右/.test(s) ? 2 : 3;
function sortLeftRight(list) {
  const slots = [];
  const keyed = [];
  list.forEach((s, i) => {
    if (rankNoMid(s) <= 2) {
      slots.push(i);
      keyed.push(s);
    }
  });
  if (keyed.length < 2) return list.slice();
  const sorted = keyed.slice().sort((a, b) => rankNoMid(a) - rankNoMid(b));
  const out = list.slice();
  slots.forEach((pos, i) => {
    out[pos] = sorted[i];
  });
  return out;
}
function sortSpecs(list) {
  const src = Array.isArray(list) ? list : [];
  if (src.length < 2) return src.slice();
  const mids = src.filter((s) => specRank(s) === 1);
  if (mids.length) {
    const others = sortLeftRight(src.filter((s) => specRank(s) !== 1));
    const p = Math.floor(others.length / 2);
    return [...others.slice(0, p), ...mids, ...others.slice(p)];
  }
  return sortLeftRight(src);
}
function expandSpecList(list, spec, factor, overrideSpecs) {
  const src = Array.isArray(list) ? list.slice() : [];
  const idx = src.indexOf(spec);
  if (idx < 0) return { list: src, matched: false, changed: false };
  const before = src.join("");
  const f = Number.isFinite(Number(factor)) && Number(factor) > 1 ? Math.floor(Number(factor)) : 1;
  let insertion;
  if (Array.isArray(overrideSpecs) && overrideSpecs.length) {
    insertion = overrideSpecs.slice();
  } else if (f <= 1) {
    insertion = [spec];
  } else if (/左|右/.test(spec)) {
    const partner = /左/.test(spec) ? spec.replace("\u5DE6", "\u53F3") : spec.replace("\u53F3", "\u5DE6");
    insertion = f === 2 ? /左/.test(spec) ? [spec, partner] : [partner, spec] : Array(f).fill(spec);
  } else {
    insertion = Array(f).fill(spec);
  }
  const rest = src.filter((_, i) => i !== idx);
  const merged = [...rest.slice(0, idx), ...insertion, ...rest.slice(idx)];
  const next = sortSpecs(merged);
  return { list: next, matched: true, changed: next.join("") !== before };
}
var SPEC_COL = {
  /** 拆分字段（规格列表所在列）*/
  split: COL.split,
  /** 尺寸 */
  size: COL.size,
  /** 数量 */
  qty: COL.qty,
  /** 包板 */
  board: COL.board,
  /** 等份 */
  portions: COL.portions,
  /** 利用率 */
  utilization: COL.utilization,
  /** 单价 */
  unitPrice: COL.unitPrice,
  /** 类别 */
  category: COL.category,
  /** 名称 */
  name: COL.name,
  /** 子部件名称 */
  subPart: COL.subPart
};

// src/app/editor/business/transform/transformModel.ts
var PROP_SCALE_CATEGORIES = /* @__PURE__ */ new Set([
  "\u5145\u5305\u68C9",
  "\u8BB0\u53F7\u7B14",
  "\u8F66\u7F1D\u7EBF",
  "\u8017\u6750",
  "\u9489\u67B6\u67AA\u9489",
  "\u6253\u5E95\u67AA\u9489",
  "\u626A\u5DE5\u67AA\u9489",
  "\u80F6\u6C34",
  "\u87BA\u4E1D",
  "\u5F39\u7C27"
]);
var isPassthroughRow = (r, i) => i === 0 || !r || r.length < 10;
function mapDataRows(data, fn) {
  const out = [];
  for (let i = 0; i < data.length; i += 1) {
    const r = data[i];
    if (isPassthroughRow(r, i)) {
      out.push(r);
      continue;
    }
    const next = fn(r);
    if (next) out.push(next);
  }
  return out;
}
var cloneRow = (r) => r.slice();
function expandSpecRows(data) {
  const out = [];
  for (let i = 0; i < data.length; i += 1) {
    const r = data[i];
    if (isPassthroughRow(r, i)) {
      out.push(r);
      continue;
    }
    const splits = splitSpecs(r[COL.split]);
    if (splits.length <= 1) {
      out.push(r);
      continue;
    }
    const Q = parseFloat(r[COL.qty]) || 0;
    const per = Q / splits.length;
    for (const s of splits) {
      const row = cloneRow(r);
      row[COL.qty] = String(per);
      row[COL.split] = s;
      out.push(row);
    }
  }
  return out;
}
function classifyPart(subPartName) {
  const sub = trim(subPartName);
  if (sub.includes("\u5C4F") || sub.includes("\u62FC") || sub.includes("\u5E76") || sub.includes("\u5934\u6795") || sub.includes("\u5E8A\u5934")) return "\u5C4F\u67B6";
  if (sub.includes("\u5EA7") || sub.includes("\u5750") || sub.includes("\u5E95\u67B6")) return "\u5EA7\u67B6";
  if (sub.includes("\u624B") || sub.includes("\u6276")) return "\u624B\u67B6";
  return "";
}
function deleteSpec(data, spec) {
  return mapDataRows(data, (r) => {
    const splits = splitSpecs(r[COL.split]);
    if (splits.length === 0 || !splits.includes(spec)) return r;
    const rest = splits.filter((s) => s !== spec);
    if (rest.length === 0) return null;
    const row = cloneRow(r);
    const Q = parseFloat(row[COL.qty]) || 0;
    if (Q > 0 && splits.length > 1) row[COL.qty] = String(Q * (rest.length / splits.length));
    row[COL.split] = sortSpecs(rest).join("\uFF0C");
    return row;
  });
}
function multiplySpec(data, spec, factor, overrideSpecs) {
  return mapDataRows(data, (r) => {
    const splits = splitSpecs(r[COL.split]);
    if (!splits.includes(spec)) return r;
    const grown = expandSpecList(splits, spec, factor, overrideSpecs);
    if (!grown.matched || !grown.changed) return r;
    const Q = parseFloat(r[COL.qty]) || 0;
    const row = cloneRow(r);
    row[COL.split] = grown.list.join("\uFF0C");
    row[COL.qty] = String(Q / splits.length * grown.list.length);
    return row;
  });
}
function filterPart(data, part) {
  if (!part) return data;
  return mapDataRows(data, (r) => {
    const splits = splitSpecs(r[COL.split]);
    if (splits.includes("\u5168\u5957")) return r;
    if (classifyPart(r[COL.subPart]) === part) return r;
    return null;
  });
}
function adjustSize(data, delta, spec) {
  if (!delta) return data;
  const source = spec ? expandSpecRows(data) : data;
  return mapDataRows(source, (r) => {
    if (spec && !splitSpecs(r[COL.split]).includes(spec)) return r;
    const bb = trim(r[COL.board]);
    if (bb === "G" || !bb) return r;
    const row = cloneRow(r);
    const fen = parseFloat(row[COL.portions]) || 1;
    const unifyLen = parseFloat(bb) || 83;
    const E = -delta;
    const cat = trim(row[COL.category]);
    const size = String(row[COL.size] == null ? "" : row[COL.size]);
    if (PROP_SCALE_CATEGORIES.has(cat)) {
      row[COL.size] = size.replace(
        /^(\d+(?:\.\d+)?)(#\d+(?:\.\d+)?)?/,
        (_m, cur, marked) => {
          const curLen = parseFloat(cur);
          const srcLen = parseFloat(marked ? marked.slice(1) : cur);
          const newLen = curLen / unifyLen * (unifyLen - E / fen);
          return joinLenBase(newLen, srcLen);
        }
      );
    } else {
      row[COL.size] = size.replace(/^(\d+(?:\.\d+)?)/, (m) => String(parseFloat(m) + delta / fen));
    }
    return row;
  });
}
function setPrice(data, category, name, price) {
  const cat = trim(category);
  const nm = trim(name);
  const p = parseFloat(String(price));
  if (!cat || !Number.isFinite(p)) return data;
  return mapDataRows(data, (r) => {
    if (trim(r[COL.category]) !== cat) return r;
    if (nm && trim(r[COL.name]) !== nm) return r;
    const row = cloneRow(r);
    row[COL.unitPrice] = String(p);
    return row;
  });
}
function setUtilization(data, category, util, name, desc) {
  const cat = trim(category);
  const nm = trim(name ?? "");
  const ds = trim(desc ?? "");
  const u = parseFloat(String(util));
  if (!cat || !Number.isFinite(u)) return data;
  return mapDataRows(data, (r) => {
    if (trim(r[COL.category]) !== cat) return r;
    if (nm && trim(r[COL.name]) !== nm) return r;
    if (ds) {
      const rp = parseRemarkParams(String(r[COL.remark] ?? ""), cat);
      if (materialDescOf(materialKindOf(cat), r, rp) !== ds) return r;
    }
    const row = cloneRow(r);
    row[COL.utilization] = String(u);
    return row;
  });
}
function applyTransforms(table1Data, transforms) {
  let data = table1Data;
  for (const t of transforms ?? []) {
    if (!t) continue;
    if (t.type === "deleteSpec" && t.spec) data = deleteSpec(data, t.spec);
    else if (t.type === "multiplySpec" && t.spec) data = multiplySpec(data, t.spec, t.factor, t.overrideSpecs);
    else if (t.type === "filterPart" && t.part) data = filterPart(data, t.part);
    else if (t.type === "adjustSize" && t.delta) data = adjustSize(data, t.delta, t.spec);
    else if (t.type === "adjustSizeBySpec" && t.delta) data = adjustSize(data, t.delta, t.spec);
    else if (t.type === "setPrice" && t.category) data = setPrice(data, t.category, t.name, t.price);
    else if (t.type === "setUtil" && t.category) data = setUtilization(data, t.category, t.util, t.name, t.desc);
  }
  return data;
}

// src/app/editor/business/transform/transformParams.ts
function transformOpsOf(node) {
  const data = businessOf(node);
  const ops = data?.transform?.ops;
  return Array.isArray(ops) ? ops : [];
}

// src/app/editor/business/flow/transformProducer.ts
function rowsOf(sources) {
  const table = [];
  const rids = [];
  for (const s of sources) {
    if (s.sourceKind !== "rows") continue;
    const payload = s.payload;
    table.push((payload.c ?? []).slice());
    rids.push(String(payload.rid ?? s.identity ?? ""));
  }
  if (!table.length) return null;
  return { table, rids };
}
function reattachRids(transformed, original) {
  const fp = (r) => `${r[0] ?? ""}\0${r[1] ?? ""}\0${r[2] ?? ""}`;
  const pool = /* @__PURE__ */ new Map();
  for (let i = 0; i < original.table.length; i += 1) {
    const k = fp(original.table[i]);
    if (!pool.has(k)) pool.set(k, []);
    pool.get(k).push(original.rids[i] ?? "");
  }
  const out = [];
  let fresh = 0;
  for (const row of transformed) {
    const q = pool.get(fp(row));
    if (q && q.length) out.push(q.shift());
    else {
      out.push(`t-new-${fresh}`);
      fresh += 1;
    }
  }
  return out;
}
var transformProducer = (node, ctx2) => {
  const rowSources = ctx2 ? sourcesAtPort(ctx2.nodes, ctx2.connections, node.id, ctx2.producers, "rows") : [];
  const ops = transformOpsOf(node);
  const upstream = rowsOf(rowSources);
  if (!upstream) return [];
  const HEAD = new Array(12).fill("");
  const transformedAll = applyTransforms([HEAD, ...upstream.table], ops);
  const transformed = transformedAll.slice(1);
  const rids = reattachRids(transformed, upstream);
  return transformed.map((cells, i) => ({
    fromNodeId: node.id,
    fromPort: "",
    sourceKind: "rows",
    identity: rids[i],
    payload: { rid: rids[i], c: cells.slice() }
  }));
};

// src/app/editor/business/dxf/use-dxf-parts.ts
var import_react = __toESM(require_react(), 1);

// src/shared/canvasGraphWire.ts
function toWireGraph(graph) {
  return {
    nodes: graph.cards,
    connections: graph.connections,
    viewport: graph.viewport
  };
}
function fromWireGraph(wire) {
  const w = wire && typeof wire === "object" ? wire : {};
  const vp = w.viewport;
  const validViewport = vp && typeof vp === "object" && Number.isFinite(Number(vp.scale)) ? { x: Number(vp.x) || 0, y: Number(vp.y) || 0, scale: Number(vp.scale) || 1 } : void 0;
  return {
    cards: Array.isArray(w.nodes) ? w.nodes : [],
    connections: Array.isArray(w.connections) ? w.connections : [],
    viewport: validViewport
  };
}
var DEFAULT_VIEWPORT = { x: 0, y: 0, scale: 1 };

// src/app/editor/state/canvasDocContract.ts
function graphToWire(graph) {
  return toWireGraph(graph);
}
function graphFromWire(wire) {
  return fromWireGraph(wire);
}
function graphFromUnknown(raw) {
  if (!raw || typeof raw !== "object") return emptyCanvasGraph();
  return graphFromWire(raw);
}
function emptyCanvasGraph() {
  return { cards: [], connections: [], viewport: { ...DEFAULT_VIEWPORT } };
}

// src/app/platform/backend.ts
var CanvasApiError = class extends Error {
  constructor(message, status, currentRevision) {
    super(message);
    this.name = "CanvasApiError";
    this.status = status;
    this.currentRevision = currentRevision;
  }
};
var URL_KEY = "canvas-backend-url";
var TOKEN_KEY = "canvas-backend-token";
var DEFAULT_BACKEND_URL = "http://127.0.0.1:3001";
function getBackendUrl() {
  const saved = localStorage.getItem(URL_KEY);
  return saved && saved.trim() || DEFAULT_BACKEND_URL;
}
function getToken() {
  return localStorage.getItem(TOKEN_KEY) || "";
}
function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token.trim());
}
function toAttachmentRelPath(path) {
  return String(path || "").trim().replace(/^\/?uploads\//, "").replace(/^\/+/, "");
}
async function fetchAttachmentBytes(path) {
  const token = getToken();
  if (!token) throw new CanvasApiError("\u672A\u767B\u5F55\uFF1A\u8BF7\u5148\u767B\u5F55", 401);
  const rel = toAttachmentRelPath(path);
  if (!rel) throw new CanvasApiError("\u9644\u4EF6\u8DEF\u5F84\u4E3A\u7A7A", 400);
  const res = await fetch(`${getBackendUrl()}/uploads/${rel}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) throw new CanvasApiError(`\u9644\u4EF6\u8BFB\u53D6\u5931\u8D25\uFF08HTTP ${res.status}\uFF09`, res.status);
  return new Uint8Array(await res.arrayBuffer());
}
async function requestBase(base, path, init = {}) {
  const token = getToken();
  if (!token) throw new CanvasApiError("\u672A\u767B\u5F55\uFF1A\u8BF7\u5148\u767B\u5F55", 401);
  const res = await fetch(`${getBackendUrl()}${base}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...init.headers || {}
    }
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok) {
    const rec = json;
    throw new CanvasApiError(rec?.message || `\u8BF7\u6C42\u5931\u8D25\uFF08HTTP ${res.status}\uFF09`, res.status, rec?.currentRevision);
  }
  return json;
}
async function subscribeRecognitionTask(taskId, onEvent, signal) {
  const token = getToken();
  if (!token) throw new CanvasApiError("\u672A\u767B\u5F55\uFF1A\u8BF7\u5148\u767B\u5F55", 401);
  const res = await fetch(`${getBackendUrl()}/api/ai/recognize/${encodeURIComponent(taskId)}/events`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "text/event-stream" },
    ...signal ? { signal } : {}
  });
  if (!res.ok || !res.body) {
    throw new CanvasApiError(`\u8BA2\u9605\u8BC6\u522B\u8FDB\u5EA6\u5931\u8D25\uFF08HTTP ${res.status}\uFF09`, res.status);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  try {
    for (; ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let cut = buf.indexOf("\n\n");
      while (cut >= 0) {
        const frame = buf.slice(0, cut);
        buf = buf.slice(cut + 2);
        cut = buf.indexOf("\n\n");
        if (!frame || frame.startsWith(":")) continue;
        let name = "message";
        const dataLines = [];
        for (const line of frame.split("\n")) {
          if (line.startsWith("event:")) name = line.slice(6).trim();
          else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
        }
        if (!dataLines.length) continue;
        let payload;
        try {
          payload = JSON.parse(dataLines.join("\n"));
        } catch {
          continue;
        }
        const common = {
          id: String(payload.id ?? taskId),
          status: String(payload.status ?? ""),
          done: Number(payload.done ?? 0),
          total: Number(payload.total ?? 0),
          failed: Number(payload.failed ?? 0),
          error: String(payload.error ?? ""),
          serverAgeMs: Number(payload.server_age_ms ?? 0)
        };
        if (name === "progress") onEvent({ type: "progress", ...common });
        else if (name === "done") {
          onEvent({
            type: "done",
            ...common,
            items: Array.isArray(payload.items) ? payload.items : []
          });
        } else if (name === "error") {
          onEvent({ type: "error", message: String(payload.message ?? "\u8BC6\u522B\u8FDB\u5EA6\u8FDE\u63A5\u51FA\u9519") });
        }
      }
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
    }
  }
}
async function requestUpload(path, file, field = "file") {
  const token = getToken();
  if (!token) throw new CanvasApiError("\u672A\u767B\u5F55\uFF1A\u8BF7\u5148\u767B\u5F55", 401);
  const fd = new FormData();
  fd.append(field, file);
  const res = await fetch(`${getBackendUrl()}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: fd
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok) {
    const rec = json;
    throw new CanvasApiError(rec?.message || `\u4E0A\u4F20\u5931\u8D25\uFF08HTTP ${res.status}\uFF09`, res.status);
  }
  return json;
}
function createCostProBackend(fetchImpl = fetch) {
  const v2 = "/api/v2";
  const api = (path, init) => requestBase(v2, path, init);
  void fetchImpl;
  return {
    async listProjects() {
      const res = await api("/canvas");
      const rows = res.data ?? [];
      return rows.map((r) => ({
        id: r.id,
        name: r.title,
        mine: true,
        updatedAt: r.updated_at,
        // 后端只给数量（不含 graph）；拿不到就当 0，不猜
        cardCount: Number(r.card_count) || 0,
        // 封面 = 该画布的产品主图路径；没有就是空（列表渲染占位）
        thumbnailPath: String(r.thumbnail_path ?? ""),
        groupId: String(r.group_id ?? "")
      }));
    },
    /* ── 画布分组（后端表 canvas_groups；口径见 controllers/v2/canvasController.js）── */
    async listGroups() {
      const res = await api("/canvas/groups");
      return (res?.data ?? []).map((g) => ({
        id: g.id,
        name: g.name,
        isDefault: Boolean(g.is_default),
        canvasCount: Number(g.canvas_count) || 0
      }));
    },
    async createGroup(name) {
      const res = await api("/canvas/groups", { method: "POST", body: JSON.stringify({ name }) });
      const g = res?.data;
      if (!g?.id) throw new CanvasApiError("\u65B0\u5EFA\u5206\u7EC4\u6CA1\u62FF\u5230 id", 500);
      return {
        id: g.id,
        name: g.name,
        isDefault: Boolean(g.is_default),
        canvasCount: Number(g.canvas_count) || 0
      };
    },
    async renameGroup(groupId, name) {
      await api(`/canvas/groups/${encodeURIComponent(groupId)}`, {
        method: "PUT",
        body: JSON.stringify({ name })
      });
    },
    async deleteGroup(groupId, mode) {
      const q = mode ? `?mode=${mode}` : "";
      await api(`/canvas/groups/${encodeURIComponent(groupId)}${q}`, { method: "DELETE" });
    },
    async moveCanvases(canvasIds, groupId) {
      const res = await api("/canvas/move", {
        method: "POST",
        body: JSON.stringify({ ids: canvasIds, groupId })
      });
      return { moved: Number(res?.data?.moved) || 0 };
    },
    async listCanvasAssets() {
      const res = await api("/canvas/assets");
      return (res?.data ?? []).map((g) => ({
        canvasId: g.canvasId,
        canvasTitle: g.canvasTitle || "\u672A\u547D\u540D\u753B\u5E03",
        updatedAt: g.updatedAt,
        files: g.files ?? []
      }));
    },
    async createCanvas(input) {
      const res = await api("/canvas", {
        method: "POST",
        body: JSON.stringify({
          title: input.title ?? "",
          modelNumber: input.modelNumber ?? "",
          supplier: input.supplier ?? ""
        })
      });
      const doc = res?.data ?? {};
      return {
        id: String(doc.id ?? ""),
        projectId: "",
        title: String(doc.title ?? ""),
        revision: Number(doc.revision) || 0,
        access: "owner",
        data: graphFromUnknown(doc.graph),
        modelNumber: String(doc.model_number ?? ""),
        supplier: doc.supplier || void 0,
        meta: doc.meta ?? void 0
      };
    },
    async loadCanvas(canvasId) {
      const res = await api(`/canvas/${encodeURIComponent(canvasId)}`);
      const doc = res?.data ?? {};
      return {
        id: String(doc.id ?? canvasId),
        projectId: String(doc.project_id ?? ""),
        title: String(doc.title ?? ""),
        revision: Number(doc.revision) || 0,
        access: "owner",
        data: graphFromUnknown(doc.graph),
        modelNumber: String(doc.model_number ?? ""),
        supplier: doc.supplier || void 0,
        meta: doc.meta ?? void 0
      };
    },
    async saveCanvas(doc) {
      const res = await api(`/canvas/${encodeURIComponent(doc.id)}`, {
        method: "PUT",
        body: JSON.stringify({
          // ★ 乐观锁：后端缺这个字段直接 400，与库里不一致 409
          revision: doc.revision ?? 0,
          title: doc.title,
          modelNumber: doc.modelNumber ?? "",
          supplier: doc.supplier ?? "",
          meta: doc.meta ?? {},
          graph: graphToWire(doc.data)
        })
      });
      return { revision: Number(res?.data?.revision) || (doc.revision ?? 0) + 1 };
    },
    async cloneCanvas(canvasId) {
      await api(`/canvas/${encodeURIComponent(canvasId)}/clone`, { method: "POST" });
      const list = await api("/canvas");
      const rows = Array.isArray(list?.data) ? list.data : [];
      const newId = String(rows[0]?.id ?? "");
      if (!newId) throw new CanvasApiError("\u590D\u5236\u6210\u529F\u4F46\u62FF\u4E0D\u5230\u65B0\u753B\u5E03 id", 500);
      const self = this;
      return self.loadCanvas(newId);
    },
    async deleteCanvas(canvasId) {
      await api(`/canvas/${encodeURIComponent(canvasId)}`, { method: "DELETE" });
    },
    async listTrash() {
      const res = await api("/canvas/trash");
      const rows = res?.canvases ?? res?.data ?? [];
      return rows.map((r) => ({
        id: r.id,
        name: r.title,
        mine: true,
        updatedAt: r.updated_at,
        cardCount: Number(r.card_count) || 0,
        thumbnailPath: ""
      }));
    },
    async restoreCanvas(canvasId) {
      await api(`/canvas/${encodeURIComponent(canvasId)}/restore`, { method: "POST" });
    },
    async purgeCanvas(canvasId) {
      await api(`/canvas/${encodeURIComponent(canvasId)}/purge`, { method: "DELETE" });
    },
    async renameCanvas(canvasId, title) {
      const self = this;
      const doc = await self.loadCanvas(canvasId);
      await self.saveCanvas({ ...doc, title });
    },
    async listAssets(scope) {
      void scope;
      return [];
    },
    async uploadAsset(file) {
      const res = await requestUpload("/api/ai/attachments", file);
      return {
        id: res.path ?? file.name,
        kind: "image",
        name: res.name ?? file.name,
        url: res.path ?? "",
        scope: "local"
      };
    },
    async submitGeneration() {
      throw new CanvasApiError("\u672C\u9879\u76EE\u6682\u672A\u63A5\u5165\u751F\u6210\u63A5\u53E3", 501);
    },
    async getGeneration() {
      throw new CanvasApiError("\u672C\u9879\u76EE\u6682\u672A\u63A5\u5165\u751F\u6210\u63A5\u53E3", 501);
    },
    async invoke(command, args) {
      void command;
      void args;
      return void 0;
    },
    /* ── 登录 ── */
    async login(username, password) {
      const res = await fetch(`${getBackendUrl()}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password })
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.data?.token) {
        throw new CanvasApiError(json?.message || `\u767B\u5F55\u5931\u8D25\uFF08HTTP ${res.status}\uFF09`, res.status);
      }
      return json.data.token;
    },
    isLoggedIn() {
      return Boolean(getToken());
    },
    logout() {
      setToken("");
    },
    /* ── 业务链路 ── */
    async uploadAttachment(file) {
      const res = await requestUpload("/api/ai/attachments", file);
      const path = res.data?.path ?? res.path ?? "";
      return { path, ...res.data ?? {} };
    },
    async uploadReviewReport(canvasId, file) {
      const res = await requestUpload(
        `${v2}/canvas/${encodeURIComponent(canvasId)}/review-report`,
        file
      );
      if (!res?.data?.canvas) throw new Error("\u8BC4\u5BA1\u62A5\u544A\u63A5\u53E3\u6CA1\u6709\u8FD4\u56DE\u753B\u5E03\u6570\u636E");
      return res.data;
    },
    async parseSheetFile(file) {
      const res = await requestUpload(`${v2}/sheet/parse-file`, file);
      if (!res?.success) throw new Error("\u8868\u683C\u89E3\u6790\u5931\u8D25\uFF08\u540E\u7AEF\u672A\u8FD4\u56DE success\uFF09");
      return String(res.data?.text ?? "");
    },
    async listCategorySystems() {
      const res = await api("/category-systems");
      return Array.isArray(res?.data) ? res.data : [];
    },
    async cancelRecognitionItem(taskId, itemId) {
      await requestBase("/api", `/ai/recognize/${encodeURIComponent(taskId)}/cancel-item`, {
        method: "POST",
        body: JSON.stringify({ itemId })
      });
    },
    async startRecognition(payload) {
      const res = await requestBase("/api", "/ai/recognize", {
        method: "POST",
        body: JSON.stringify({
          canvasId: payload.canvasId ?? null,
          modelNumber: payload.modelNumber,
          prompt: payload.prompt ?? "",
          images: payload.images,
          reExtractOf: payload.reExtractOf ?? null
        })
      });
      return res.data ?? { id: "", status: "pending" };
    },
    async getRecognitionTask(taskId) {
      const res = await requestBase("/api", `/ai/recognize/${encodeURIComponent(taskId)}?full=1`);
      return res.data ?? { id: taskId, status: "unknown" };
    },
    async getAiConfig() {
      const res = await requestBase("/api", "/ai/config");
      return res.data ?? {
        vision_model: "",
        text_model: "",
        api_base_url: "",
        temperature: 0.3,
        max_tokens: 8e3,
        has_api_key: false
      };
    },
    async saveAiConfig(input) {
      await requestBase("/api", "/ai/config", {
        method: "POST",
        body: JSON.stringify({
          vision_model: input.vision_model,
          text_model: input.text_model,
          api_key: input.api_key ?? "",
          api_base_url: input.api_base_url,
          temperature: input.temperature ?? 0.3,
          max_tokens: input.max_tokens ?? 8e3
        })
      });
    },
    async listAiModels() {
      const res = await requestBase("/api", "/ai/models", {
        method: "POST",
        body: JSON.stringify({})
      });
      return res.data?.models ?? [];
    },
    async fetchAttachmentBytes(path) {
      return fetchAttachmentBytes(path);
    },
    async cancelRecognition(taskId) {
      await requestBase("/api", `/ai/recognize/${encodeURIComponent(taskId)}/cancel`, { method: "POST" });
    },
    async listMaterials() {
      const res = await api("/materials");
      return Array.isArray(res?.data) ? res.data : [];
    }
  };
}
var current = null;
function getBackend() {
  if (!current) {
    current = createCostProBackend();
  }
  return current;
}

// src/app/editor/business/dxf/name-category.js
var CATEGORY_RULES = [
  [/木方|方木|木条|木料|落叶松/, "\u6728\u65B9"],
  [/夹板|板材|密度板|多层板|纤维板|封板|厘|\d+(?:\.\d+)?\s*(?:mm|毫米|cm|厘米)/i, "\u73AF\u4FDD\u677F\u6750"],
  [/海绵|海棉|泡棉|乳胶|记忆棉|棉毡|丝绵/, "\u6D77\u7EF5"],
  [/仿|人造革|超纤|西皮|生态皮|pu|pvc/i, "\u4EBA\u9020\u9769"],
  [/真皮|头层|牛皮/, "\u5934\u5C42\u725B\u76AE"],
  [/无纺布|毛里布|网布|酷布|拉布|辅布|里布|衬布|羽绒布|喷胶棉|魔术布|粘扣|白布|内袋/, "\u8F85\u5E03"],
  [/面布|绒布|棉麻|布/, "\u5E03\u7C7B"]
];
var fileNameOf = (pathOrName) => String(pathOrName || "").split(/[\\/]/).pop() || "";
var baseNameOf = (fileName) => String(fileName || "").replace(/\.(dxf|svg|plt|hpgl|nc|tap|gcode|ncg|jpg|jpeg|png|webp|bmp|gif|heic|heif|tif|tiff)$/i, "").trim();
function categoryFromText(text) {
  const s = String(text || "");
  if (!s) return "";
  for (const [re, category] of CATEGORY_RULES) {
    if (re.test(s)) return category;
  }
  return "";
}
function categoryFromFileName(fileName) {
  return categoryFromText(baseNameOf(fileNameOf(fileName)));
}
function nameFromFileName(fileName) {
  const base = baseNameOf(fileNameOf(fileName));
  if (!base) return "";
  const m = base.match(/(\d+(?:\.\d+)?)\s*厘/);
  if (m) return `${m[1]}MM`;
  return base.replace(/[-_\s（(]*\d+[)）]?$/, "").replace(/[（(]\s*(副本|复件|copy)\s*[)）]/gi, "").trim() || base;
}
function detectFromFileName(fileName) {
  return {
    category: categoryFromFileName(fileName),
    name: nameFromFileName(fileName)
  };
}

// src/app/editor/business/dxf/use-dxf-parts.ts
var cache = /* @__PURE__ */ new Map();
function cachedDxfParts(path) {
  if (!path) return null;
  return cache.get(path) ?? null;
}

// src/app/editor/business/flow/producers.ts
var WOOD_CATEGORY = "\u6728\u65B9";
var imageProducer = (node) => {
  const biz = businessOf(node);
  const out = [];
  const path = String(biz?.attachment?.path ?? "").trim();
  if (path) {
    out.push({
      fromNodeId: node.id,
      fromPort: "",
      sourceKind: "image",
      identity: path,
      payload: { path, mimeType: String(biz?.attachment?.mimeType ?? "image/png") }
    });
  }
  for (const row of biz?.rows ?? []) {
    const rid = String(row?.rid ?? "").trim();
    if (!rid) continue;
    out.push({
      fromNodeId: node.id,
      fromPort: "",
      sourceKind: "rows",
      identity: rid,
      payload: {
        rid,
        c: (row.c ?? []).map((x) => String(x ?? "")),
        ...Array.isArray(row.box) && row.box.length === 4 ? { box: row.box } : {}
      }
    });
  }
  return out;
};
var dxfProducer = (node) => {
  const biz = businessOf(node);
  const sha = String(biz?.dxf?.sourceSha256 ?? "").trim();
  if (!sha) return [];
  const rows = (biz?.rows ?? []).map((r) => Array.isArray(r?.c) ? r.c.map((x) => String(x ?? "")) : []);
  const path = String(biz?.attachment?.path ?? "");
  const parts = path ? cachedDxfParts(path) : null;
  return [
    {
      fromNodeId: node.id,
      fromPort: "",
      sourceKind: "dxf",
      identity: sha,
      payload: { sha256: sha, rows, path, parts: parts ?? [] }
    }
  ];
};
var contourProducer = (node) => {
  const biz = businessOf(node);
  const frames = biz?.contour?.frames ?? [];
  const out = [];
  for (const frame of frames) {
    const path = String(frame?.source?.path ?? "").trim();
    const contours2 = frame?.contours;
    if (!path || !Array.isArray(contours2) || contours2.length === 0) continue;
    out.push({
      fromNodeId: node.id,
      fromPort: "",
      sourceKind: "parts",
      identity: String(frame?.id ?? path),
      payload: {
        path,
        imageWidth: Number(frame?.imageWidth) || 0,
        imageHeight: Number(frame?.imageHeight) || 0,
        contours: contours2
      }
    });
  }
  return out;
};
var rowsProducer = (node) => {
  const cards = tableConfigOf(node).rowCards;
  return cards.map((card) => ({
    fromNodeId: node.id,
    fromPort: "",
    sourceKind: "rows",
    identity: String(card.rid ?? ""),
    payload: { rid: String(card.rid ?? ""), c: card.c.slice(), ...card.box ? { box: card.box } : {} }
  }));
};
var nestingProducer = (node, ctx2) => {
  if (!ctx2) return [];
  const layout = businessOf(node)?.layout;
  const out = [];
  const wood = layout?.wood;
  const sets = Math.max(1, Math.round(Number(wood?.sets) || 1));
  const kerfMm = Number(wood?.kerfMm) > 0 ? Number(wood?.kerfMm) : DEFAULT_KERF_MM;
  const woodRows = sourcesAtPort(ctx2.nodes, ctx2.connections, node.id, ctx2.producers, "sheet").filter((s) => s.sourceKind === "rows").map((s) => (s.payload.c ?? []).slice());
  if (woodRows.length) {
    for (const r of layoutWood(buildWoodGroups(woodRows), sets, kerfMm)) {
      if (!(r.utilization > 0)) continue;
      const name = String(r.name ?? "").trim();
      out.push({
        fromNodeId: node.id,
        fromPort: "",
        sourceKind: "layoutUtil",
        /* 身份 = 类别+名称+描述（用户 2026-11-12 定稿，与分桶键同一把尺子）。
           一维的 desc = 组键 = 备注解析出的物料描述（woodGroupKey 同源）。 */
        identity: utilIdentityKey(WOOD_CATEGORY, name, String(r.desc ?? "")),
        payload: {
          category: WOOD_CATEGORY,
          ...name ? { name } : {},
          ...String(r.desc ?? "").trim() ? { desc: String(r.desc).trim() } : {},
          util: r.utilization,
          /*
           * 排版用量（条）= 总根数 ÷ 套数 —— 利用率就是用它反推的（上面那行
           * solveUtilization 的第二个参数），用户 2026-11-12 要求把它一起带出来显示，
           * 这样下游能看到"这个百分比是从多少用量算的"，不只是一个孤立的数。
           */
          usage: r.layoutQtyPerSet,
          usageFormula: `\u6392\u7248\u7528\u91CF = \u603B\u6839\u6570 ${r.stocks.length} \u6839 \xF7 \u5957\u6570 ${sets} = ${r.layoutQtyPerSet.toFixed(4)} \u6761`
        }
      });
    }
  }
  const results = layout?.results ?? {};
  const bucketKeys = Object.keys(results);
  if (bucketKeys.length) {
    const tableRows = sourcesAtPort(ctx2.nodes, ctx2.connections, node.id, ctx2.producers, "rows").filter((s) => s.sourceKind === "rows").map((s) => (s.payload.c ?? []).slice());
    const materialLengthMm = Number(layout?.params?.binLength) || 0;
    const globalContainerAreasM2 = (layout?.containers ?? []).map(
      (c) => polygonAreaMm2(c?.points ?? []) / 1e6
    );
    const containerAreasOfBucket = (result) => {
      const raw = result.costproContainers;
      if (Array.isArray(raw) && raw.length) {
        const list = raw.map((c) => {
          const o = c;
          if (Array.isArray(o?.points)) return polygonAreaMm2(o.points) / 1e6;
          const w = Number(o?.w) || 0;
          const h = Number(o?.h) || 0;
          return w > 0 && h > 0 ? w * h / 1e6 : 0;
        }).filter((v) => v > 0);
        if (list.length) return list;
      }
      return globalContainerAreasM2;
    };
    for (const rawKey of bucketKeys) {
      const result = results[rawKey];
      if (!result) continue;
      const bCategory = String(result.category ?? rawKey).trim();
      const bName = String(result.name ?? "").trim();
      const bDesc = String(result.desc ?? "").trim();
      const category = bCategory;
      const rowsOfBucket = tableRows.filter((r) => {
        if (String(r[COL.category] ?? "").trim() !== bCategory) return false;
        if (!bName && !bDesc) return true;
        if (bName && String(r[COL.name] ?? "").trim() !== bName) return false;
        if (bDesc) {
          const rp = parseRemarkParams(String(r[COL.remark] ?? ""), bCategory);
          const rowDesc = materialDescOf(materialKindOf(bCategory), r, rp);
          if (rowDesc !== bDesc) return false;
        }
        return true;
      });
      if (!rowsOfBucket.length) continue;
      const vers = rowsOfBucket.map((r) => parseRemarkParams(String(r[COL.remark] ?? ""), category).v1).filter((v) => v > 0);
      const hideVersion = vers.length ? vers.reduce((a, b) => a + b, 0) / vers.length : 0;
      const bucketContainerAreas = containerAreasOfBucket(result);
      const bucketPlates = Array.isArray(result.costproPlates) ? result.costproPlates : [];
      const usage = layoutUsageOf({
        category,
        mode: result.mode === "strip" ? "strip" : "sheets",
        stripUsedMm: Number(result.stripWidth) || 0,
        plateL: materialLengthMm || Number(result.costproPlateL) || 0,
        sheets: Number(result.sheets) || Number(result.costproSheets) || bucketPlates.length,
        plates: bucketPlates,
        ...bucketContainerAreas.length ? { containersAreaM2: bucketContainerAreas } : {},
        hideVersion,
        sets: 1
      });
      const solved = solveUtilization2D({ category, rows: rowsOfBucket, usage });
      if (!solved.ok || !(solved.util > 0)) continue;
      out.push({
        fromNodeId: node.id,
        fromPort: "",
        sourceKind: "layoutUtil",
        /*
         * 身份 = 类别 + 名称 + 描述（用户 2026-11-12 定稿）：
         * 二维一个桶一料，同类别同名称、板规格不同（描述不同）也是不同的桶，
         * 必须分开登记 —— 与分桶键同一把尺子。
         * payload 与身份一致（之前 payload 丢了 name/desc → 下游去重把不同桶顶掉、
         * 胶囊也显示不出是哪种料）。
         */
        identity: utilIdentityKey(category, bName, bDesc),
        payload: {
          category,
          ...bName ? { name: bName } : {},
          ...bDesc ? { desc: bDesc } : {},
          util: solved.util,
          /*
           * 排版用量（采购单位：张 / 米 / SF，随类别口径变）+ 它的算式。
           * 利用率就是 solveUtilization2D 用它反推的，一起带给下游（用户 2026-11-12）。
           */
          usage: usage.value,
          usageFormula: usage.formula
        }
      });
    }
  }
  return out;
};
var SOURCE_PRODUCERS = /* @__PURE__ */ new Map([
  ["product-image", imageProducer],
  ["template-image", imageProducer],
  ["dxf", dxfProducer],
  ["review", rowsProducer],
  ["sheet", rowsProducer],
  ["contour", contourProducer],
  /* 排版：产出每类物料的利用率（用户 2026-11-10 定稿，接入变换）*/
  ["nesting", nestingProducer],
  /*
   * 变换：产出「变换后的用料表行」（用料表 → 变换 → BOM 的唯一通路）。
   * 用户 2026-11-11 定稿：变换只作用在用料表上，输出仍是用料表 → BOM 调引擎。
   */
  ["transform", transformProducer]
]);

// src/app/editor/business/flow/queries.ts
function baseImagePathOf(nodes, connections, nodeId) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const attachmentPathOf = (target) => {
    const biz2 = businessOf(target ?? {});
    return String(biz2?.attachment?.path ?? "").replace(/^\/uploads\//, "");
  };
  const node = byId.get(nodeId);
  if (!node) return "";
  const own = attachmentPathOf(node);
  if (own) return own;
  for (const conn of connections) {
    if (conn.to !== nodeId) continue;
    const path = attachmentPathOf(byId.get(conn.from));
    if (path) return path;
  }
  const biz = businessOf(node);
  return String(biz?.sync?.fromSha ?? "").replace(/^\/uploads\//, "");
}

// src/app/editor/business/flow/derivers/contour.ts
function frameNeedsExtract(frame) {
  const status = String(frame.status ?? "");
  const hasGeometry = (frame.contours ?? []).length > 0;
  if (status === "done" || status === "failed" || status === "extracting") return false;
  return !hasGeometry;
}
var derive3 = (node, sources, _ctx) => {
  const contour = businessOf(node)?.contour ?? {};
  void contour;
  const imageSources = [];
  const seenPath = /* @__PURE__ */ new Set();
  for (const s of sources) {
    if (s.sourceKind === "image") {
      if (seenPath.has(s.identity)) continue;
      seenPath.add(s.identity);
      imageSources.push({
        nodeId: s.fromNodeId,
        path: s.identity,
        mimeType: String(s.payload.mimeType ?? "image/png")
      });
      continue;
    }
    if (s.sourceKind !== "rows") continue;
    const path = baseImagePathOf(_ctx.nodes, _ctx.connections, s.fromNodeId);
    if (!path || seenPath.has(path)) continue;
    seenPath.add(path);
    imageSources.push({
      nodeId: s.fromNodeId,
      // 核对表的 id（帧身份因此稳定）
      path,
      mimeType: "image/png"
      // 底图 MIME 由显示端按扩展名判断；这里不猜
    });
  }
  const adopted = withSources(node, imageSources);
  const aliveRowIds = new Set(
    sources.filter((s) => s.sourceKind === "rows" || s.sourceKind === "dxf").map((s) => s.identity)
  );
  let next = adopted.node;
  const frames = framesOf(businessOf(next)?.contour);
  let bindingsChanged = false;
  const framesAfter = frames.map((frame) => {
    const contours2 = (frame.contours ?? []).map((c) => {
      const partRowId = String(c.partRowId ?? "");
      if (!partRowId || aliveRowIds.has(partRowId)) return c;
      bindingsChanged = true;
      const { partRowId: _drop, ...rest } = c;
      void _drop;
      return rest;
    });
    return { ...frame, contours: contours2 };
  });
  if (bindingsChanged) {
    next = withBusiness(next, {
      contour: { ...businessOf(next)?.contour ?? {}, frames: framesAfter }
    });
  }
  const tasks = framesOf(businessOf(next)?.contour).filter((f) => !!f.source?.path && frameNeedsExtract(f)).map((f) => ({
    kind: "extract-contours",
    fromNodeId: String(f.source?.nodeId ?? ""),
    imagePath: String(f.source?.path ?? ""),
    targetNodeId: node.id
  }));
  return { node: next, ...tasks.length ? { tasks } : {} };
};
registerDeriver("contour", derive3);

// src/app/editor/business/flow/derivers/layout.ts
registerDeriver("nesting", (node, sources) => {
  const rowSources = sourcesOfPort(sources, "rows");
  const geoSources = sourcesOfPort(sources, "parts");
  const hasData = rowSources.some((s) => s.sourceKind === "rows");
  const hasContainers = (businessOf(node)?.layout?.containers?.length ?? 0) > 0;
  const hasGeo = hasContainers || geoSources.some((s) => s.sourceKind === "dxf" || s.sourceKind === "parts");
  if (hasData && hasGeo) return { node };
  const layout = businessOf(node)?.layout;
  if (!layout?.results || !Object.keys(layout.results).length) return { node };
  return {
    node: withBusiness(node, {
      role: businessOf(node)?.role ?? "nesting",
      layout: { ...layout, results: {} }
    })
  };
});

// src/app/editor/business/bom/bomBusiness.ts
var BOM_ROLE = "bom";
function withBom(node, patch) {
  return withBusiness(node, { role: BOM_ROLE, ...patch });
}

// src/app/editor/business/flow/derivers/bom.ts
function clearedBom(prev) {
  return {
    scheme: prev?.scheme === "A" ? "A" : "B",
    at: 0,
    sourceCount: 0,
    items: [],
    anomalies: [],
    errors: [],
    stats: []
  };
}
function isEmptyResult(bom) {
  if (!bom) return true;
  return bom.at === 0 && bom.items.length === 0 && bom.anomalies.length === 0 && bom.errors.length === 0;
}
registerDeriver("bom", (node, sources) => {
  if (sourcesOfPort(sources, "rows").some((s) => s.sourceKind === "rows")) return { node };
  const bom = businessOf(node)?.bom;
  if (isEmptyResult(bom)) return { node };
  return { node: withBom(node, { bom: clearedBom(bom) }) };
});

// src/app/editor/business/plugin.ts
var BUSINESS_PLUGIN_ID = "infinite-canvas";
var BUSINESS_NODE_TYPES = {
  productImage: `${BUSINESS_PLUGIN_ID}.product-image`,
  templateImage: `${BUSINESS_PLUGIN_ID}.template-image`,
  dxf: `${BUSINESS_PLUGIN_ID}.dxf`,
  review: `${BUSINESS_PLUGIN_ID}.review`,
  /** 用料表：多张核对表的汇总（拼接，一行对一行；行带 origin 回指来源） */
  sheet: `${BUSINESS_PLUGIN_ID}.sheet`,
  /**
   * 轮廓（**自动提取专用**）。
   * 用户 2026-11-08 裁定拆成两个节点：
   *   · 轮廓节点 = 机器从图纸提轮廓（本类型）
   *   · 手绘轮廓 = 钢笔工具画（另一个节点类型，本轮不做）
   * 所以本节点**不带任何手绘/挖孔/矩形/布尔能力**。
   */
  contour: `${BUSINESS_PLUGIN_ID}.contour`,
  /**
   * 排版（排样工作台）。
   * 接两条线：核对表（数据：分类/数量/rid）+ DXF 或轮廓（几何）。
   * 一次排一组（按核对表「类别」列分组）；结果可反写利用率到用料表。
   * 连线规则见 businessFlow.ts（dxf/sheet/contour → nesting → costing）。
   */
  nesting: `${BUSINESS_PLUGIN_ID}.nesting`,
  /**
   * 变换（改规格 / 尺寸 / 单价 / 利用率）。
   * 用户 2026-11-10 定稿：独立业务节点，连线 用料表 → 变换 → BOM。
   * 算法逐字移植自 CostPro-AI/src/labor-test/costingTransform.js。
   */
  transform: `${BUSINESS_PLUGIN_ID}.transform`
};

// src/app/editor/canvasNodeRegistry.ts
var textInput = { id: "prompt", title: "\u6587\u672C", type: "text", required: false, multiple: true };
var mediaInputs = [
  { id: "images", title: "\u56FE\u7247", type: "media.image[]", multiple: true },
  { id: "videos", title: "\u89C6\u9891", type: "media.video[]", multiple: true },
  { id: "audios", title: "\u97F3\u9891", type: "media.audio[]", multiple: true }
];
var generationInputs = [
  textInput,
  ...mediaInputs,
  { id: "table", title: "\u8868\u683C", type: "table" },
  { id: "artifacts", title: "\u901A\u7528\u8F93\u5165", type: "artifact", multiple: true }
];
var CANVAS_NODE_DEFINITIONS = [
  // L16–L21 图片
  {
    type: "builtin.image-asset",
    version: 1,
    stateVersion: 1,
    title: "\u56FE\u7247",
    category: "asset",
    defaultSize: { width: 500, height: 500 },
    inputs: [],
    outputs: [{ id: "image", title: "\u56FE\u7247", type: "media.image" }],
    executor: { type: "builtin", id: "canvas.asset.image" }
  },
  // L22–L27 视频
  {
    type: "builtin.video-asset",
    version: 1,
    stateVersion: 1,
    title: "\u89C6\u9891",
    category: "asset",
    defaultSize: { width: 600, height: 338 },
    inputs: [],
    outputs: [{ id: "video", title: "\u89C6\u9891", type: "media.video" }],
    executor: { type: "builtin", id: "canvas.asset.video" }
  },
  // L28–L33 音频
  {
    type: "builtin.audio-asset",
    version: 1,
    stateVersion: 1,
    title: "\u97F3\u9891",
    category: "asset",
    defaultSize: { width: 500, height: 180 },
    inputs: [],
    outputs: [{ id: "audio", title: "\u97F3\u9891", type: "media.audio" }],
    executor: { type: "builtin", id: "canvas.asset.audio" }
  },
  // L34–L39 文件
  {
    type: "builtin.file-asset",
    version: 1,
    stateVersion: 1,
    title: "\u6587\u4EF6",
    category: "asset",
    defaultSize: { width: 360, height: 180 },
    inputs: [],
    outputs: [{ id: "file", title: "\u6587\u4EF6", type: "file" }],
    executor: { type: "builtin", id: "canvas.asset.file" }
  },
  // L40–L47 图片生成
  {
    type: "builtin.image-generator",
    version: 1,
    stateVersion: 1,
    title: "\u56FE\u7247\u751F\u6210",
    category: "generation",
    capabilityVersion: 2,
    semanticRoles: ["generator"],
    defaultSize: { width: 300, height: 380 },
    inputs: generationInputs,
    outputs: [{ id: "images", title: "\u56FE\u7247\u7ED3\u679C", type: "media.image[]", multiple: true }],
    executor: { type: "builtin", id: "canvas.generate.image" },
    agent: { aliases: ["\u56FE\u7247\u751F\u6210\u5668", "\u6587\u751F\u56FE", "\u56FE\u751F\u56FE"] }
  },
  // L48–L54 Midjourney
  {
    type: "builtin.midjourney-generator",
    version: 1,
    stateVersion: 1,
    title: "Midjourney",
    category: "generation",
    defaultSize: { width: 360, height: 420 },
    inputs: [textInput, { id: "images", title: "\u53C2\u8003\u56FE\u7247 / \u906E\u7F69", type: "media.image[]", multiple: true }],
    outputs: [{ id: "images", title: "Midjourney \u56FE\u7247", type: "media.image[]", multiple: true }],
    executor: { type: "builtin", id: "canvas.generate.midjourney" },
    agent: { aliases: ["Midjourney", "MJ"] }
  },
  // L55–L62 视频生成
  {
    type: "builtin.video-generator",
    version: 1,
    stateVersion: 1,
    title: "\u89C6\u9891\u751F\u6210",
    category: "generation",
    capabilityVersion: 2,
    semanticRoles: ["generator"],
    defaultSize: { width: 360, height: 380 },
    inputs: generationInputs,
    outputs: [{ id: "videos", title: "\u89C6\u9891\u7ED3\u679C", type: "media.video[]", multiple: true }],
    executor: { type: "builtin", id: "canvas.generate.video" },
    agent: { aliases: ["\u89C6\u9891\u751F\u6210\u5668", "\u6587\u751F\u89C6\u9891", "\u56FE\u751F\u89C6\u9891"] }
  },
  // L63–L69 音频生成
  {
    type: "builtin.audio-generator",
    version: 1,
    stateVersion: 1,
    title: "\u97F3\u9891\u751F\u6210",
    category: "generation",
    defaultSize: { width: 360, height: 380 },
    inputs: generationInputs,
    outputs: [{ id: "audios", title: "\u97F3\u9891\u7ED3\u679C", type: "media.audio[]", multiple: true }],
    executor: { type: "builtin", id: "canvas.generate.audio" },
    agent: { aliases: ["\u97F3\u9891\u751F\u6210\u5668", "\u8BED\u97F3\u751F\u6210", "\u97F3\u4E50\u751F\u6210"] }
  },
  // L70–L76 Agent / LLM
  {
    type: "builtin.llm",
    version: 1,
    stateVersion: 1,
    title: "Agent",
    category: "ai",
    defaultSize: { width: 360, height: 310 },
    inputs: generationInputs,
    outputs: [{ id: "text", title: "\u6587\u672C", type: "text" }, { id: "table", title: "\u8868\u683C", type: "table" }],
    executor: { type: "builtin", id: "canvas.llm" },
    agent: { aliases: ["Agent", "LLM", "\u8BED\u8A00\u6A21\u578B"] }
  },
  // L77–L93 多维表格
  {
    type: "builtin.table",
    version: 1,
    stateVersion: 1,
    title: "\u591A\u7EF4\u8868\u683C",
    category: "data",
    capabilityVersion: 2,
    semanticRoles: ["data"],
    defaultSize: { width: 520, height: 320 },
    inputs: [{ id: "rows", title: "\u8F93\u5165", type: "artifact", multiple: true }],
    outputs: [{ id: "table", title: "\u8868\u683C", type: "table" }, { id: "rows", title: "\u884C", type: "json", multiple: true }],
    executor: { type: "builtin", id: "canvas.table" },
    agent: { aliases: ["\u591A\u7EF4\u8868\u683C", "\u8868\u683C"] }
  },
  // L94–L100 图像对比
  {
    type: "builtin.image-compare",
    version: 1,
    stateVersion: 1,
    title: "\u56FE\u50CF\u5BF9\u6BD4",
    category: "image",
    defaultSize: { width: 520, height: 340 },
    inputs: [{ id: "images", title: "\u56FE\u7247\u8F93\u5165", type: "media.image[]", multiple: true }],
    outputs: [],
    executor: { type: "builtin", id: "canvas.image.compare" }
  },
  // L101–L107 图片拼接
  {
    type: "builtin.mosaic",
    version: 1,
    stateVersion: 1,
    title: "\u56FE\u7247\u62FC\u63A5",
    category: "image",
    defaultSize: { width: 380, height: 300 },
    inputs: [{ id: "images", title: "\u56FE\u7247", type: "media.image[]", multiple: true }, { id: "texts", title: "\u9010\u56FE\u6587\u5B57", type: "text", multiple: true }],
    outputs: [{ id: "image", title: "\u62FC\u63A5\u56FE\u7247", type: "media.image" }],
    executor: { type: "builtin", id: "canvas.image.mosaic" }
  },
  // L108–L114 修复色调
  {
    type: "builtin.color-restore",
    version: 1,
    stateVersion: 1,
    title: "\u4FEE\u590D\u8272\u8C03",
    category: "image",
    defaultSize: { width: 400, height: 440 },
    inputs: [{ id: "images", title: "\u56FE\u7247 A / B", type: "media.image[]", multiple: true }],
    outputs: [{ id: "image", title: "\u4FEE\u590D\u7ED3\u679C", type: "media.image" }],
    executor: { type: "builtin", id: "canvas.image.color-restore" }
  },
  // L115–L119 分组
  {
    type: "builtin.group",
    version: 1,
    stateVersion: 1,
    title: "\u5206\u7EC4",
    category: "layout",
    defaultSize: { width: 560, height: 380 },
    inputs: [],
    outputs: [],
    executor: { type: "builtin", id: "canvas.group" }
  },
  // L120–L132 提示词
  {
    type: "builtin.prompt",
    version: 1,
    stateVersion: 1,
    title: "\u63D0\u793A\u8BCD",
    category: "text",
    capabilityVersion: 2,
    semanticRoles: ["source"],
    defaultSize: { width: 300, height: 180 },
    inputs: [{ id: "text", title: "\u6587\u672C\u8F93\u5165", type: "text" }],
    outputs: [{ id: "text", title: "\u6587\u672C", type: "text" }],
    executor: { type: "builtin", id: "canvas.prompt" }
  },
  // L133–L145 便签
  {
    type: "builtin.sticky",
    version: 1,
    stateVersion: 1,
    title: "\u4FBF\u7B7E",
    category: "text",
    capabilityVersion: 2,
    semanticRoles: ["source"],
    defaultSize: { width: 240, height: 220 },
    inputs: [],
    outputs: [{ id: "text", title: "\u6587\u672C", type: "text" }],
    executor: { type: "builtin", id: "canvas.sticky" }
  },
  // L146–L152 转接点
  {
    type: "builtin.junction",
    version: 1,
    stateVersion: 1,
    title: "\u8F6C\u63A5\u70B9",
    category: "flow",
    defaultSize: { width: 68, height: 42 },
    inputs: [{ id: "in", title: "\u8F93\u5165", type: "artifact", multiple: true }],
    outputs: [{ id: "out", title: "\u8F93\u51FA", type: "artifact", multiple: true }],
    executor: { type: "builtin", id: "canvas.junction" }
  },
  // 3D 导演台：标的另有一份定义文件 nodes/director3d/definition.ts（builtinCanvasNodes.ts L15 引用），
  // 该文件不在「可读源码」抽出的目录里 → 这里按反编译侧实测补：Jp.defaultSize = {350,350}（L29052），title「3D 导演台」
  // 登记为「定义来源不同，已注明」，不当成同源抄写。
  {
    type: "builtin.director-3d",
    version: 1,
    stateVersion: 1,
    title: "3D \u5BFC\u6F14\u53F0",
    category: "generation",
    defaultSize: { width: 350, height: 350 },
    inputs: [],
    outputs: []
  }
];
function assertRegisterable(definition, owner) {
  const { type } = definition;
  if (!/^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+$/.test(type)) {
    throw new Error(`\u753B\u5E03\u8282\u70B9\u7C7B\u578B\u4E0D\u5408\u6CD5\uFF1A${type}`);
  }
  if (owner.kind === "builtin" && !type.startsWith("builtin.")) {
    throw new Error(`\u5185\u7F6E\u8282\u70B9\u5FC5\u987B\u4F7F\u7528 builtin.* \u547D\u540D\u7A7A\u95F4\uFF1A${type}`);
  }
  if (owner.kind === "plugin" && !type.startsWith(`${owner.pluginId}.`)) {
    throw new Error(`\u63D2\u4EF6\u8282\u70B9\u5FC5\u987B\u4F7F\u7528 ${owner.pluginId}.* \u547D\u540D\u7A7A\u95F4\uFF1A${type}`);
  }
  if (!Number.isSafeInteger(definition.version) || definition.version < 1) throw new Error(`${type} \u7684 version \u5FC5\u987B\u662F\u6B63\u6574\u6570`);
  if (!Number.isSafeInteger(definition.stateVersion) || definition.stateVersion < 1) throw new Error(`${type} \u7684 stateVersion \u5FC5\u987B\u662F\u6B63\u6574\u6570`);
  if (!definition.title?.trim()) throw new Error(`${type} \u7F3A\u5C11\u6807\u9898`);
  if (!Number.isFinite(definition.defaultSize?.width) || !Number.isFinite(definition.defaultSize?.height)) {
    throw new Error(`${type} \u7684\u9ED8\u8BA4\u5C3A\u5BF8\u65E0\u6548`);
  }
  for (const ports of [definition.inputs ?? [], definition.outputs ?? []]) {
    const ids = /* @__PURE__ */ new Set();
    for (const port of ports) {
      if (!/^[a-z][a-z0-9-]{0,63}$/.test(port.id)) throw new Error(`${type} \u5B58\u5728\u65E0\u6548\u7AEF\u53E3\uFF1A${port.id}`);
      if (ids.has(port.id)) throw new Error(`${type} \u7AEF\u53E3 id \u91CD\u590D\uFF1A${port.id}`);
      ids.add(port.id);
    }
  }
}
var CanvasNodeRegistry = class {
  constructor() {
    this.table = /* @__PURE__ */ new Map();
  }
  register(definition, owner) {
    if (!definition?.type) throw new Error("\u8282\u70B9\u5B9A\u4E49\u7F3A\u5C11 type");
    assertRegisterable(definition, owner);
    const existing = this.table.get(definition.type);
    if (existing && existing.owner.kind === "builtin" && owner.kind !== "builtin") {
      throw new Error(`\u8282\u70B9\u7C7B\u578B ${definition.type} \u5DF2\u88AB\u5185\u7F6E\u7C7B\u578B\u5360\u7528`);
    }
    this.table.set(definition.type, { definition, owner });
  }
  get(type) {
    return type ? this.table.get(type)?.definition : void 0;
  }
  /** 取「定义 + owner」—— P3 需要 owner 才能决定是否写 pluginState/nodeSnapshot */
  entry(type) {
    return type ? this.table.get(type) : void 0;
  }
  list() {
    return [...this.table.values()].map((entry) => entry.definition);
  }
  has(type) {
    return this.table.has(type);
  }
};
var canvasNodeRegistry = new CanvasNodeRegistry();
for (const definition of CANVAS_NODE_DEFINITIONS) canvasNodeRegistry.register(definition, { kind: "builtin" });

// src/app/editor/creation.ts
var BN_PARAMS = {
  prompt: "",
  mode: "t2i",
  platform: "api",
  engine: "",
  model: "",
  sizeMode: "system",
  ratio: "1:1",
  resolution: "1k",
  quality: "auto"
};
var CREATE_SPEC = {
  // n4：sticky/prompt
  sticky: { kind: "sticky", title: "\u4FBF\u7B7E", w: 240, h: 220, params: { ...BN_PARAMS } },
  prompt: { kind: "prompt", title: "\u6587\u672C", w: 300, h: 180, params: { ...BN_PARAMS } },
  // s4
  image: { kind: "image", title: "\u4E0A\u4F20\u6587\u4EF6", w: 300, h: 220, params: { ...BN_PARAMS } },
  // f4
  "image-compare": {
    kind: "image-compare",
    nodeType: "builtin.image-compare",
    title: "\u56FE\u50CF\u5BF9\u6BD4",
    w: 520,
    h: 340,
    params: {
      prompt: "",
      mode: "i2i",
      platform: "api",
      engine: "",
      model: "",
      protocolParams: { imageComparePercent: 50, imageCompareSlots: {} }
    }
  },
  // v4
  mosaic: {
    kind: "mosaic",
    nodeType: "builtin.mosaic",
    title: "\u56FE\u7247\u62FC\u63A5",
    w: 380,
    h: 300,
    params: {
      prompt: "",
      mode: "i2i",
      platform: "api",
      engine: "",
      model: "",
      protocolParams: { mosaicLayout: { rows: 3, columns: 3, position: "none", order: [], captions: {} } }
    }
  },
  // GA
  group: { kind: "group", title: "\u65B0\u5EFA\u5206\u7EC4", w: 560, h: 380, params: { ...BN_PARAMS } },
  // m4
  junction: {
    kind: "junction",
    title: "\u8F6C\u63A5\u70B9",
    w: 68,
    h: 42,
    params: { ...BN_PARAMS },
    hub: { kind: "junction", outputCardIds: [] }
  },
  // $a("image")：生成卡片实际是 kind generator + appId
  generator: {
    kind: "generator",
    appId: "canvas.generate.image",
    title: "\u751F\u6210\u5361\u7247",
    w: 300,
    h: 380,
    params: { ...BN_PARAMS }
  },
  // Ip
  llm: {
    kind: "llm",
    appId: "llm.text-generate",
    title: "Agent",
    w: 360,
    h: 310,
    params: {
      prompt: "",
      mode: "t2i",
      platform: "api",
      engine: "",
      model: "",
      protocolParams: { llmMode: "agent", llmOutputMode: "text" }
    }
  },
  // tc
  table: {
    kind: "table",
    title: "\u591A\u7EF4\u8868\u683C",
    w: 520,
    h: 320,
    params: {
      prompt: "",
      mode: "t2i",
      platform: "api",
      engine: "",
      model: "",
      protocolParams: {
        table: {
          kind: "table",
          version: 1,
          columns: ["\u8F93\u5165 1", "\u5B57\u6BB5 2", "\u5B57\u6BB5 3"],
          /**
           * ★ 2026-11-07 卡片化：默认模板**不再预置行**。
           * 为什么：行必须"出生地发号"（每行一个唯一 rid），而这里是**模块级常量**
           * ——只能算一次，所有新建表格会共用同一批 rid → 跨表撞号。
           * 所以新建的多维表格是空表，加行时由 tableOps.addRow 正常发号。
           */
          rowCards: [],
          selectedRows: [],
          mergedGroups: []
        },
        tableInputColumn: true,
        tableInputChannels: [{ id: "input-1", items: [] }]
      }
    }
  }
};

// src/app/editor/business/relations.ts
var LINKABLE_TYPES = /* @__PURE__ */ new Set([BUSINESS_NODE_TYPES.templateImage, BUSINESS_NODE_TYPES.dxf]);

// src/app/editor/business/recognition.ts
function dispatchRecognitionItems(args) {
  const { items, taskId, reviewByPath, imageByPath, ops, total, onImageResult } = args;
  void total;
  const settled = /* @__PURE__ */ new Map();
  const written = {};
  for (const raw of items) {
    const item = raw;
    const itemId = String(item?.itemId ?? "");
    if (!itemId.startsWith("p|")) continue;
    const path = itemId.slice(2);
    const reviewId = String(reviewByPath.get(path) ?? "");
    const imageNodeId = String(imageByPath.get(path) ?? "");
    if (!imageNodeId) continue;
    if (item.error) {
      const detail = typeof item.error === "string" ? item.error : JSON.stringify(item.error).slice(0, 200);
      settled.set(reviewId, "failed");
      onImageResult?.(imageNodeId, { ok: false, rows: 0, error: detail });
      continue;
    }
    if (typeof item.rawText !== "string" || !item.rawText.trim()) {
      settled.set(reviewId, "failed");
      onImageResult?.(imageNodeId, {
        ok: false,
        rows: 0,
        error: "\u6A21\u578B\u6CA1\u6709\u8FD4\u56DE\u5185\u5BB9\uFF08\u53EF\u80FD\u662F\u601D\u8003\u628A token \u989D\u5EA6\u7528\u5149\uFF1B\u53EF\u8C03\u5927 max_tokens \u6216\u6362\u6A21\u578B\uFF09"
      });
      continue;
    }
    const rows = rowsFromRecognition([item], taskId);
    const imageAlive = !!imageNodeId && ops.getNodes().some((n) => n.id === imageNodeId);
    const linkedOk = reviewId ? ops.getConnections().some((c) => c.from === imageNodeId && c.to === reviewId) : true;
    if (!imageAlive || !linkedOk) {
      if (reviewId) settled.set(reviewId, "failed");
      onImageResult?.(imageNodeId, {
        ok: false,
        rows: 0,
        error: linkedOk ? "\u56FE\u7247\u6765\u6E90\u5DF2\u4E0D\u5728\u753B\u5E03\u4E0A\uFF0C\u7ED3\u679C\u4F5C\u5E9F" : "\u6765\u6E90\u7EBF\u5DF2\u65AD\u5F00\uFF0C\u7ED3\u679C\u4F5C\u5E9F\uFF08\u91CD\u65B0\u8FDE\u7EBF\u540E\u518D\u8BC6\u522B\uFF09"
      });
      continue;
    }
    ops.patchNodes(
      (prev) => prev.map((n) => n.id === imageNodeId ? writeRecognitionRowsIntoImageNode(n, rows, { fromSha: path }) : n)
    );
    settled.set(reviewId, "ok");
    written[reviewId] = rows.length;
    onImageResult?.(imageNodeId, { ok: true, rows: rows.length });
  }
  return { settled, written };
}
function imageInputOfNode(node) {
  const biz = businessOf(node);
  const ref = String(biz?.attachment?.path || "");
  if (!ref) return null;
  const category = detectFromFileName(String(biz?.attachment?.fileName || node.title || "")).category;
  return { node, ref, category };
}
function writeRecognitionRowsIntoImageNode(node, rows, sync) {
  const stored = rows.map((row) => ({
    rid: row.rid,
    c: row.c.map((x) => String(x ?? "")),
    ...row.box ? { box: row.box } : {}
  }));
  return withBusiness(node, {
    // 真身：这张图的识别结果（一份，唯一）
    rows: stored,
    // 记录识别自哪份附件（换图时据此判断是否要重识别）
    sync: { fromCardId: node.id, fromSha: String(sync.fromSha ?? ""), kind: "image", at: Date.now() }
  });
}
async function runBatchRecognition(args) {
  const { images, ops, canvasId, modelNumber = "", notes = {}, targets, onProgress, onImageResult, signal } = args;
  if (!images.length) return { ok: 0, failed: 0, rows: 0, message: "\u6CA1\u6709\u53EF\u8BC6\u522B\u7684\u56FE\u7247" };
  const targetByImage = new Map((targets ?? []).map((t) => [t.imageNodeId, t.reviewNodeId]));
  const pairs = [];
  for (const img of images) {
    const targetId = targetByImage.get(img.node.id);
    const review = targetId ? ops.getNodes().find((n) => n.id === targetId) ?? null : null;
    if (!review) {
      pairs.push({
        reviewId: "",
        imageNodeId: img.node.id,
        source: {
          ref: img.ref,
          kind: "path",
          ...img.category ? { category: img.category } : {},
          ...notes[img.ref] ? { note: notes[img.ref] } : {}
        }
      });
      continue;
    }
    pairs.push({
      reviewId: review.id,
      imageNodeId: img.node.id,
      source: {
        ref: img.ref,
        kind: "path",
        ...img.category ? { category: img.category } : {},
        ...notes[img.ref] ? { note: notes[img.ref] } : {}
      }
    });
  }
  if (!pairs.length) return { ok: 0, failed: 0, rows: 0, message: "\u6CA1\u6709\u53EF\u8BC6\u522B\u7684\u56FE\u7247\uFF08\u56FE\u7247\u8282\u70B9\u6216\u6838\u5BF9\u8868\u521B\u5EFA\u5931\u8D25\uFF09" };
  let taskId = "";
  try {
    const task = await getBackend().startRecognition({
      modelNumber,
      images: pairs.map((p) => p.source),
      canvasId
    });
    taskId = String(task.id || "");
    if (!taskId) throw new Error("\u540E\u7AEF\u6CA1\u6709\u8FD4\u56DE\u8BC6\u522B\u4EFB\u52A1 id");
  } catch (reason) {
    const detail = reason instanceof Error ? reason.message : String(reason);
    for (const p of pairs) onImageResult?.(p.imageNodeId, { ok: false, rows: 0, error: detail });
    return { ok: 0, failed: pairs.length, rows: 0, message: detail };
  }
  const reviewByPath = /* @__PURE__ */ new Map();
  const imageByPath = /* @__PURE__ */ new Map();
  for (const p of pairs) {
    reviewByPath.set(String(p.source.ref).replace(/^\/uploads\//, ""), p.reviewId);
    imageByPath.set(String(p.source.ref).replace(/^\/uploads\//, ""), p.imageNodeId);
  }
  const imageNodeIds = pairs.map((p) => p.imageNodeId);
  const settled = /* @__PURE__ */ new Map();
  let rowTotal = 0;
  const emit = (status, done, total, failed, error) => onProgress?.({ status, done, total, failed, ...error ? { error } : {}, imageNodeIds });
  emit("running", 0, pairs.length, 0);
  try {
    await subscribeRecognitionTask(
      taskId,
      (event) => {
        if (event.type === "progress") {
          emit(
            event.status === "pending" ? "pending" : "running",
            event.done,
            event.total,
            event.failed,
            event.error || void 0
          );
          return;
        }
        if (event.type === "error") {
          emit("failed", 0, pairs.length, pairs.length, event.message);
          return;
        }
        const handled = /* @__PURE__ */ new Set();
        const res = dispatchRecognitionItems({
          items: event.items,
          taskId,
          reviewByPath,
          imageByPath,
          ops,
          total: pairs.length,
          onImageResult: (imageNodeId, result) => {
            handled.add(imageNodeId);
            rowTotal += result.rows;
            onImageResult?.(imageNodeId, result);
          }
        });
        for (const [rid, state] of res.settled) settled.set(rid, state);
        for (const p of pairs) {
          if (handled.has(p.imageNodeId)) continue;
          onImageResult?.(p.imageNodeId, {
            ok: false,
            rows: 0,
            error: event.error || "\u8BC6\u522B\u672A\u5B8C\u6210\uFF1A\u6A21\u578B\u6CA1\u6709\u8FD4\u56DE\u53EF\u7528\u5185\u5BB9\uFF08\u5E38\u89C1\u539F\u56E0\uFF1A\u601D\u8003\u628A token \u989D\u5EA6\u7528\u5149\uFF0C\u53EF\u8C03\u5927 max_tokens \u6216\u6362\u6A21\u578B\uFF09"
          });
        }
        emit(
          event.status === "done" ? "done" : "failed",
          event.done,
          event.total,
          event.failed,
          event.status === "done" ? void 0 : event.error || void 0
        );
      },
      signal
    );
  } catch (reason) {
    const detail = reason instanceof Error ? reason.message : String(reason);
    emit("failed", 0, pairs.length, pairs.length, detail);
    return { ok: 0, failed: pairs.length, rows: rowTotal, message: detail };
  }
  const okCount = [...settled.values()].filter((x) => x === "ok").length;
  return {
    ok: okCount,
    failed: pairs.length - okCount,
    rows: rowTotal,
    message: okCount === pairs.length ? `\u8BC6\u522B\u5B8C\u6210\uFF1A${pairs.length} \u5F20\u56FE\uFF0C\u5171 ${rowTotal} \u884C\u3002` : `\u8BC6\u522B\u5B8C\u6210\uFF1A${okCount}/${pairs.length} \u5F20\u6210\u529F\uFF0C\u5171 ${rowTotal} \u884C\u3002`
  };
}

// src/app/editor/business/flow/tasks.ts
var RUNNERS = /* @__PURE__ */ new Map();
function registerTaskRunner(kind, runner) {
  RUNNERS.set(kind, runner);
}

// src/app/editor/business/flow/runners/recognize.ts
registerTaskRunner("recognize-image", async (raw, ctx2) => {
  const task = raw;
  const image = ctx2.ops.getNodes().find((n) => n.id === task.fromNodeId);
  if (!image) return;
  const input = imageInputOfNode(image);
  if (!input) return;
  await runBatchRecognition({
    images: [input],
    ops: ctx2.ops,
    canvasId: ctx2.canvasId,
    ...ctx2.modelNumber ? { modelNumber: ctx2.modelNumber } : {},
    /**
     * 目标表由**原始数据的接收方**决定（derive 声明的），这里不推断、不建表、不猜。
     */
    targets: [{ imageNodeId: task.fromNodeId, reviewNodeId: task.targetNodeId }]
  });
});

// src/app/editor/business/run.ts
function setRun(node, patch) {
  return {
    ...node,
    run: { ...node.run ?? { status: "idle" }, ...patch },
    updatedAt: Date.now()
  };
}

// src/app/editor/business/upload.ts
async function attachmentPreviewUrl(path, mimeType = "image/png") {
  const bytes = await fetchAttachmentBytes(path);
  const buf = new Uint8Array(bytes);
  const blob = new Blob([buf], { type: mimeType || "image/png" });
  return URL.createObjectURL(blob);
}

// src/app/editor/business/contour/algo/d3-contour-lite.ts
function countValues(values) {
  let total = 0;
  for (let i = 0; i < values.length; i += 1) {
    const raw = values[i];
    if (raw != null && +raw >= +raw) ++total;
  }
  return total;
}
var finite = (value) => isFinite(value);
function extentValues(values, valueof) {
  let min;
  let max;
  for (let i = 0; i < values.length; i += 1) {
    let value = valueof(values[i]);
    if (value != null && (value = +value) >= value) {
      if (min === void 0) {
        min = value;
        max = value;
      } else {
        if (value < min) min = value;
        if (value > max) max = value;
      }
    }
  }
  return [min ?? 0, max ?? 0];
}
function thresholdSturges(values) {
  return Math.max(1, Math.ceil(Math.log(countValues(values)) / Math.LN2) + 1);
}
var e10 = Math.sqrt(50);
var e5 = Math.sqrt(10);
var e2 = Math.sqrt(2);
function tickSpec(start, stop, count) {
  const step = (stop - start) / Math.max(0, count);
  const power = Math.floor(Math.log10(step));
  const error = step / Math.pow(10, power);
  const factor = error >= e10 ? 10 : error >= e5 ? 5 : error >= e2 ? 2 : 1;
  let i1;
  let i2;
  let inc;
  if (power < 0) {
    inc = Math.pow(10, -power) / factor;
    i1 = Math.round(start * inc);
    i2 = Math.round(stop * inc);
    if (i1 / inc < start) ++i1;
    if (i2 / inc > stop) --i2;
    inc = -inc;
  } else {
    inc = Math.pow(10, power) * factor;
    i1 = Math.round(start / inc);
    i2 = Math.round(stop / inc);
    if (i1 * inc < start) ++i1;
    if (i2 * inc > stop) --i2;
  }
  if (i2 < i1 && 0.5 <= count && count < 2) return tickSpec(start, stop, count * 2);
  return [i1, i2, inc];
}
function tickIncrement(start, stop, count) {
  return tickSpec(+start, +stop, +count)[2];
}
function ticks(start, stop, count) {
  stop = +stop;
  start = +start;
  count = +count;
  if (!(count > 0)) return [];
  if (start === stop) return [start];
  const reverse = stop < start;
  const [i1, i2, inc] = reverse ? tickSpec(stop, start, count) : tickSpec(start, stop, count);
  if (!(i2 >= i1)) return [];
  const n = i2 - i1 + 1;
  const result = new Array(n);
  if (reverse) {
    if (inc < 0) for (let i = 0; i < n; ++i) result[i] = (i2 - i) / -inc;
    else for (let i = 0; i < n; ++i) result[i] = (i2 - i) * inc;
  } else {
    if (inc < 0) for (let i = 0; i < n; ++i) result[i] = (i1 + i) / -inc;
    else for (let i = 0; i < n; ++i) result[i] = (i1 + i) * inc;
  }
  return result;
}
function niceRange(start, stop, count) {
  let prestep;
  while (true) {
    const step = tickIncrement(start, stop, count);
    if (step === prestep) return [start, stop];
    if (step > 0) {
      start = Math.floor(start / step) * step;
      stop = Math.ceil(stop / step) * step;
    } else if (step < 0) {
      start = Math.ceil(start * step) / step;
      stop = Math.floor(stop * step) / step;
    } else {
      return [start, stop];
    }
    prestep = step;
  }
}
var ascending = (a, b) => a - b;
var constant = (value) => () => value;
function ringArea(ring) {
  let i = -1;
  const n = ring.length;
  let a;
  let b = ring[n - 1];
  let area = 0;
  while (++i < n) {
    a = b;
    b = ring[i];
    area += a[1] * b[0] - a[0] * b[1];
  }
  return area / 2;
}
function ringContains(ring, hole) {
  let i = -1;
  const n = ring.length;
  let a;
  let b = ring[n - 1];
  const x = hole[0];
  const y = hole[1];
  let inside = false;
  while (++i < n) {
    a = b;
    b = ring[i];
    if (a[1] > y !== b[1] > y && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) {
      inside = !inside;
    }
  }
  return inside ? 1 : -1;
}
var cases = [
  [],
  [[[1, 1.5], [0.5, 1]]],
  [[[1.5, 1], [1, 1.5]]],
  [[[1.5, 1], [0.5, 1]]],
  [[[1, 0.5], [1.5, 1]]],
  [[[1, 1.5], [0.5, 1]], [[1, 0.5], [1.5, 1]]],
  [[[1, 0.5], [1, 1.5]]],
  [[[1, 0.5], [0.5, 1]]],
  [[[0.5, 1], [1, 0.5]]],
  [[[1, 1.5], [1, 0.5]]],
  [[[0.5, 1], [1, 0.5]], [[1.5, 1], [1, 1.5]]],
  [[[1.5, 1], [1, 0.5]]],
  [[[0.5, 1], [1.5, 1]]],
  [[[1, 1.5], [1.5, 1]]],
  [[[0.5, 1], [1, 1.5]]],
  []
];
function contours() {
  let dx = 1;
  let dy = 1;
  let threshold = thresholdSturges;
  let smoothEnabled = false;
  function index(point) {
    return point[0] * 2 + point[1] * (dx + 1) * 4;
  }
  function above(a, value) {
    return a - value > 0 ? 1 : 0;
  }
  function smoothLinear(ring, values, value) {
    ring.forEach((point) => {
      const x = point[0];
      const y = point[1];
      const xt = x | 0;
      const yt = y | 0;
      const v1 = values[yt * dx + xt];
      if (x > 0 && x < dx && xt === x) {
        point[0] = smooth1(x, values[yt * dx + xt - 1], v1, value);
      }
      if (y > 0 && y < dy && yt === y) {
        point[1] = smooth1(y, values[(yt - 1) * dx + xt], v1, value);
      }
    });
  }
  function smooth1(x, v0, v1, value) {
    const a = value - v0;
    const b = v1 - v0;
    return isNaN(b) ? x : x + a / b;
  }
  function isorings(values, value, callback) {
    const fragmentByStart = {};
    const fragmentByEnd = {};
    let x;
    let y;
    let t0;
    let t1;
    let t2;
    let t3;
    function stitch(line) {
      const start = [line[0][0] + x, line[0][1] + y];
      const end = [line[1][0] + x, line[1][1] + y];
      const startIndex = index(start);
      const endIndex = index(end);
      const fragAtEndStart = fragmentByEnd[startIndex];
      if (fragAtEndStart) {
        const f = fragAtEndStart;
        const fragAtStartEnd2 = fragmentByStart[endIndex];
        if (fragAtStartEnd2) {
          const g = fragAtStartEnd2;
          delete fragmentByEnd[f.end];
          delete fragmentByStart[g.start];
          if (f === g) {
            f.ring.push(end);
            callback(f.ring);
          } else {
            const merged = { start: f.start, end: g.end, ring: f.ring.concat(g.ring) };
            fragmentByStart[f.start] = merged;
            fragmentByEnd[g.end] = merged;
          }
        } else {
          delete fragmentByEnd[f.end];
          f.ring.push(end);
          f.end = endIndex;
          fragmentByEnd[f.end] = f;
        }
        return;
      }
      const fragAtStartEnd = fragmentByStart[endIndex];
      if (fragAtStartEnd) {
        const f = fragAtStartEnd;
        const fragAtEndStart2 = fragmentByEnd[startIndex];
        if (fragAtEndStart2) {
          const g = fragAtEndStart2;
          delete fragmentByStart[f.start];
          delete fragmentByEnd[g.end];
          if (f === g) {
            f.ring.push(end);
            callback(f.ring);
          } else {
            const merged = { start: g.start, end: f.end, ring: g.ring.concat(f.ring) };
            fragmentByStart[g.start] = merged;
            fragmentByEnd[f.end] = merged;
          }
        } else {
          delete fragmentByStart[f.start];
          f.ring.unshift(start);
          f.start = startIndex;
          fragmentByStart[f.start] = f;
        }
        return;
      }
      {
        const fragment = { start: startIndex, end: endIndex, ring: [start, end] };
        fragmentByStart[startIndex] = fragment;
        fragmentByEnd[endIndex] = fragment;
      }
    }
    x = y = -1;
    t1 = above(values[0], value);
    cases[t1 << 1].forEach(stitch);
    while (++x < dx - 1) {
      t0 = t1;
      t1 = above(values[x + 1], value);
      cases[t0 | t1 << 1].forEach(stitch);
    }
    cases[t1 << 0].forEach(stitch);
    while (++y < dy - 1) {
      x = -1;
      t1 = above(values[y * dx + dx], value);
      t2 = above(values[y * dx], value);
      cases[t1 << 1 | t2 << 2].forEach(stitch);
      while (++x < dx - 1) {
        t0 = t1;
        t1 = above(values[y * dx + dx + x + 1], value);
        t3 = t2;
        t2 = above(values[y * dx + x + 1], value);
        cases[t0 | t1 << 1 | t2 << 2 | t3 << 3].forEach(stitch);
      }
      cases[t1 | t2 << 3].forEach(stitch);
    }
    x = -1;
    t2 = values[y * dx] >= value ? 1 : 0;
    cases[t2 << 2].forEach(stitch);
    while (++x < dx - 1) {
      t3 = t2;
      t2 = above(values[y * dx + x + 1], value);
      cases[t2 << 2 | t3 << 3].forEach(stitch);
    }
    cases[t2 << 3].forEach(stitch);
  }
  function contourAt(values, value) {
    const v = value == null ? NaN : +value;
    if (isNaN(v)) throw new Error(`invalid value: ${value}`);
    const polygons = [];
    const holes = [];
    isorings(values, v, (ring) => {
      if (smoothEnabled) smoothLinear(ring, values, v);
      if (ringArea(ring) > 0) polygons.push([ring]);
      else holes.push(ring);
    });
    holes.forEach((hole) => {
      for (let i = 0, n = polygons.length, polygon; i < n; ++i) {
        if (ringContains((polygon = polygons[i])[0], hole[0]) !== -1) {
          polygon.push(hole);
          return;
        }
      }
    });
    return { type: "MultiPolygon", value, coordinates: polygons };
  }
  const generator = ((values) => {
    const thresholdInput = typeof threshold === "function" ? threshold(values) : threshold;
    let tz;
    if (!Array.isArray(thresholdInput)) {
      const e = extentValues(values, finite);
      tz = ticks(...niceRange(e[0], e[1], thresholdInput), thresholdInput);
      while (tz[tz.length - 1] >= e[1]) tz.pop();
      while (tz[1] < e[0]) tz.shift();
    } else {
      tz = thresholdInput.slice().sort(ascending);
    }
    return tz.map((value) => contourAt(values, value));
  });
  generator.contour = contourAt;
  generator.size = function(next) {
    if (next === void 0) return [dx, dy];
    const nextDx = Math.floor(next[0]);
    const nextDy = Math.floor(next[1]);
    if (!(nextDx >= 0 && nextDy >= 0)) throw new Error("invalid size");
    dx = nextDx;
    dy = nextDy;
    return generator;
  };
  generator.thresholds = function(next) {
    if (next === void 0) return threshold;
    threshold = Array.isArray(next) ? constant(next.slice()) : next;
    return generator;
  };
  generator.smooth = function(next) {
    if (next === void 0) return smoothEnabled;
    smoothEnabled = Boolean(next);
    return generator;
  };
  return generator;
}

// src/app/editor/business/contour/algo/boxBlur.ts
var scratchTemp = null;
var scratchOut = null;
var scratchSize = 0;
var ensureScratch = (size) => {
  if (scratchSize < size) {
    scratchTemp = new Float64Array(size);
    scratchOut = new Float64Array(size);
    scratchSize = size;
  }
};
function boxBlurChannel(src, width, height, opts = {}) {
  const { stride = 1, offset = 0, divisor = 1, radius = 2 } = opts;
  const size = width * height;
  if (size <= 0) return new Float64Array(0);
  ensureScratch(size);
  const temp = scratchTemp;
  const out = scratchOut;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    const base = row * stride + offset;
    for (let x = 0; x < width; x++) {
      let sum = 0, count = 0;
      for (let k = -radius; k <= radius; k++) {
        const nx = x + k;
        if (nx >= 0 && nx < width) {
          sum += divisor === 1 ? src[base + nx * stride] : src[base + nx * stride] / divisor;
          count++;
        }
      }
      temp[row + x] = sum / count;
    }
  }
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      let sum = 0, count = 0;
      for (let k = -radius; k <= radius; k++) {
        const ny = y + k;
        if (ny >= 0 && ny < height) {
          sum += temp[ny * width + x];
          count++;
        }
      }
      out[y * width + x] = sum / count;
    }
  }
  return out;
}

// src/app/editor/business/contour/algo/vision.ts
function pointLineDistance(p, p1, p2) {
  const num4 = Math.abs((p2.y - p1.y) * p.x - (p2.x - p1.x) * p.y + p2.x * p1.y - p2.y * p1.x);
  const den = Math.sqrt(Math.pow(p2.y - p1.y, 2) + Math.pow(p2.x - p1.x, 2));
  return den === 0 ? Math.sqrt(Math.pow(p.x - p1.x, 2) + Math.pow(p.y - p1.y, 2)) : num4 / den;
}
function simplifyPoints(points, epsilon) {
  if (points.length < 3) return points;
  let dmax = 0, index = 0;
  const end = points.length - 1;
  for (let i = 1; i < end; i++) {
    const d = pointLineDistance(points[i], points[0], points[end]);
    if (d > dmax) {
      index = i;
      dmax = d;
    }
  }
  if (dmax > epsilon) {
    const recResults1 = simplifyPoints(points.slice(0, index + 1), epsilon);
    const recResults2 = simplifyPoints(points.slice(index, end + 1), epsilon);
    return recResults1.slice(0, recResults1.length - 1).concat(recResults2);
  } else {
    return [points[0], points[end]];
  }
}
function extractContourGroups(imageData, threshold = 128, minArea = 200) {
  const width = imageData.width;
  const height = imageData.height;
  const data = imageData.data;
  const smoothed = boxBlurChannel(data, width, height, { stride: 4, offset: 3, divisor: 255 });
  const isoLevel = (threshold - 0.5) / 255;
  const generatedContours = contours().size([width, height]).thresholds([isoLevel])(smoothed);
  const groups = [];
  for (const multiPolygon of generatedContours) {
    if (!multiPolygon.coordinates) continue;
    for (const polygon of multiPolygon.coordinates) {
      if (!polygon || polygon.length === 0) continue;
      const exteriorRing = polygon[0];
      if (!exteriorRing || exteriorRing.length < 10) continue;
      let area = 0;
      for (let i = 0; i < exteriorRing.length - 1; i++) {
        const p1 = exteriorRing[i];
        const p2 = exteriorRing[i + 1];
        area += p1[0] * p2[1] - p2[0] * p1[1];
      }
      area = Math.abs(area / 2);
      if (area < minArea) continue;
      const exterior = simplifyContour(
        exteriorRing.map((p) => ({ x: p[0], y: p[1] })),
        0.3
      );
      if (exterior.length < 3) continue;
      const holes = [];
      for (let i = 1; i < polygon.length; i++) {
        const holeRing = polygon[i];
        if (!holeRing || holeRing.length < 10) continue;
        let holeArea = 0;
        for (let j = 0; j < holeRing.length - 1; j++) {
          const p1 = holeRing[j];
          const p2 = holeRing[j + 1];
          holeArea += p1[0] * p2[1] - p2[0] * p1[1];
        }
        holeArea = Math.abs(holeArea / 2);
        if (holeArea < minArea) continue;
        const hole = simplifyContour(
          holeRing.map((p) => ({ x: p[0], y: p[1] })),
          0.3
        );
        if (hole.length >= 3) {
          holes.push(hole);
        }
      }
      groups.push({ exterior, holes });
    }
  }
  groups.sort((a, b) => {
    let areaA = 0, areaB = 0;
    for (let i = 0; i < a.exterior.length - 1; i++) areaA += a.exterior[i].x * a.exterior[i + 1].y - a.exterior[i + 1].x * a.exterior[i].y;
    for (let i = 0; i < b.exterior.length - 1; i++) areaB += b.exterior[i].x * b.exterior[i + 1].y - b.exterior[i + 1].x * b.exterior[i].y;
    return Math.abs(areaB) - Math.abs(areaA);
  });
  return groups;
}
function simplifyContour(points, epsilon = 0.7) {
  if (points.length < 3) return points;
  let maxDist = 0, splitIdx = 0;
  for (let i = 1; i < points.length; i++) {
    const d = Math.sqrt(Math.pow(points[i].x - points[0].x, 2) + Math.pow(points[i].y - points[0].y, 2));
    if (d > maxDist) {
      maxDist = d;
      splitIdx = i;
    }
  }
  if (splitIdx === 0) return points;
  const half1 = simplifyPoints(points.slice(0, splitIdx + 1), epsilon);
  const half2 = simplifyPoints(points.slice(splitIdx), epsilon);
  let result = half1.slice(0, half1.length - 1).concat(half2);
  if (result.length > 0) {
    const first = result[0];
    const last = result[result.length - 1];
    if (first.x !== last.x || first.y !== last.y) {
      result.push({ x: first.x, y: first.y });
    }
  }
  return result;
}
function getMinAreaRect(points) {
  if (points.length < 3) return null;
  let minArea = Infinity;
  let bestRect = null;
  const step = Math.max(1, Math.floor(points.length / 200));
  const sampled = points.filter((_, i) => i % step === 0);
  for (let angle = 0; angle < 90; angle++) {
    const rad = angle * Math.PI / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    for (const p of sampled) {
      const rx = p.x * cos - p.y * sin;
      const ry = p.x * sin + p.y * cos;
      if (rx < minX) minX = rx;
      if (rx > maxX) maxX = rx;
      if (ry < minY) minY = ry;
      if (ry > maxY) maxY = ry;
    }
    const w = maxX - minX;
    const h = maxY - minY;
    const area = w * h;
    if (area < minArea) {
      minArea = area;
      const cx_rot = (minX + maxX) / 2;
      const cy_rot = (minY + maxY) / 2;
      const cx = cx_rot * cos + cy_rot * sin;
      const cy = -cx_rot * sin + cy_rot * cos;
      bestRect = {
        cx,
        cy,
        width: w,
        height: h,
        angle
      };
    }
  }
  return bestRect;
}

// src/app/editor/business/contour/algo/spline.ts
function smoothContourGlobal(contour, smoothingIterations = 2, cornerDeg = DEFAULT_CORNER_DEG) {
  return smoothContourPreserveCorners(contour, smoothingIterations, cornerDeg);
}
var DEFAULT_CORNER_DEG = 30;
function smoothContourPreserveCorners(contour, smoothingIterations = 2, cornerDeg = DEFAULT_CORNER_DEG) {
  if (contour.length < 3) return contour;
  let newContour = contour.map((p) => ({ x: p.x, y: p.y }));
  for (let iter = 0; iter < smoothingIterations; iter++) {
    const isCorner = new Array(newContour.length).fill(false);
    for (let i = 0; i < newContour.length; i++) {
      const prev = newContour[(i - 1 + newContour.length) % newContour.length];
      const curr = newContour[i];
      const next = newContour[(i + 1) % newContour.length];
      const v1x = curr.x - prev.x;
      const v1y = curr.y - prev.y;
      const v2x = next.x - curr.x;
      const v2y = next.y - curr.y;
      const len1 = Math.hypot(v1x, v1y);
      const len2 = Math.hypot(v2x, v2y);
      if (len1 < 1e-3 || len2 < 1e-3) {
        isCorner[i] = true;
        continue;
      }
      const dot = v1x * v2x + v1y * v2y;
      const cosAngle = dot / (len1 * len2);
      const angle = Math.acos(Math.max(-1, Math.min(1, cosAngle)));
      const angleDeg = angle * 180 / Math.PI;
      if (angleDeg > cornerDeg) {
        isCorner[i] = true;
      }
    }
    const temp = newContour.map((p) => ({ x: p.x, y: p.y }));
    for (let i = 0; i < newContour.length; i++) {
      if (isCorner[i]) continue;
      let sumX = newContour[i].x;
      let sumY = newContour[i].y;
      let count = 1;
      for (const offset of [-2, -1, 1, 2]) {
        const idx = (i + offset + newContour.length) % newContour.length;
        if (!isCorner[idx]) {
          sumX += newContour[idx].x;
          sumY += newContour[idx].y;
          count++;
        }
      }
      temp[i].x = sumX / count;
      temp[i].y = sumY / count;
    }
    newContour = temp;
  }
  return newContour;
}

// src/app/editor/business/contour/algo/bezier-utils.ts
var HANDLE_EPS = 1e-6;
function hasHandle(v) {
  return !!v && Math.hypot(v.x, v.y) > HANDLE_EPS;
}
function typeToSmooth(t) {
  return t === "smooth" || t === "smooth";
}
function toSmoothFlags(points) {
  return points.map((p) => {
    if (p.type === "corner") return false;
    if (typeToSmooth(p.type)) return true;
    return hasHandle(p.cpIn) || hasHandle(p.cpOut);
  });
}
function angleBetween(p1, p2) {
  return Math.atan2(p2.y - p1.y, p2.x - p1.x);
}
function normalizeAngle(angle) {
  while (angle > Math.PI) angle -= 2 * Math.PI;
  while (angle < -Math.PI) angle += 2 * Math.PI;
  return angle;
}
function generateSmartHandles(point, prev, next, handleLength = 0.3) {
  const toPrev = { x: prev.x - point.x, y: prev.y - point.y };
  const toNext = { x: next.x - point.x, y: next.y - point.y };
  const distPrev = Math.hypot(toPrev.x, toPrev.y);
  const distNext = Math.hypot(toNext.x, toNext.y);
  if (distPrev < 1e-3 || distNext < 1e-3) {
    return {
      cpIn: { x: 0, y: 0 },
      cpOut: { x: 0, y: 0 }
    };
  }
  const tangentX = (toNext.x / distNext - toPrev.x / distPrev) / 2;
  const tangentY = (toNext.y / distNext - toPrev.y / distPrev) / 2;
  const tangentLen = Math.hypot(tangentX, tangentY);
  if (tangentLen < 1e-3) {
    const angle = Math.atan2(toNext.y, toNext.x);
    const lenIn = distPrev * handleLength;
    const lenOut = distNext * handleLength;
    return {
      cpIn: { x: -Math.cos(angle) * lenIn, y: -Math.sin(angle) * lenIn },
      cpOut: { x: Math.cos(angle) * lenOut, y: Math.sin(angle) * lenOut }
    };
  }
  const normTangentX = tangentX / tangentLen;
  const normTangentY = tangentY / tangentLen;
  const cpInLen = distPrev * handleLength;
  const cpOutLen = distNext * handleLength;
  return {
    cpIn: {
      x: -normTangentX * cpInLen,
      y: -normTangentY * cpInLen
    },
    cpOut: {
      x: normTangentX * cpOutLen,
      y: normTangentY * cpOutLen
    }
  };
}
function determineAnchorType(prev, current2, next) {
  const angle1 = angleBetween(prev, current2);
  const angle2 = angleBetween(current2, next);
  const angleDiff = Math.abs(normalizeAngle(angle2 - angle1));
  const angleDegrees = angleDiff * 180 / Math.PI;
  if (angleDegrees > 150) {
    return "corner";
  }
  if (angleDegrees < 15) {
    return "symmetric";
  }
  return "smooth";
}
function convertToBezierPoints(points, autoGenerateHandles = true) {
  if (points.length < 2) {
    return points.map((p) => ({
      x: p.x,
      y: p.y,
      type: "corner"
    }));
  }
  return points.map((point, i) => {
    const prev = points[(i - 1 + points.length) % points.length];
    const next = points[(i + 1) % points.length];
    const bezierPoint = {
      x: point.x,
      y: point.y,
      type: "corner"
    };
    if (autoGenerateHandles) {
      const type = determineAnchorType(prev, point, next);
      bezierPoint.type = type;
      if (type !== "corner") {
        const handles = generateSmartHandles(point, prev, next);
        bezierPoint.cpIn = handles.cpIn;
        bezierPoint.cpOut = handles.cpOut;
      }
    }
    return bezierPoint;
  });
}
function convertToSimplePoints(bezierPoints) {
  return bezierPoints.map((bp) => ({ x: bp.x, y: bp.y }));
}

// src/app/editor/business/contour/algo/pathModel.ts
var COINCIDENCE_EPS = 1e-8;
var HANDLE_EPS2 = 1e-6;
function hasHandle2(v) {
  return !!v && Math.hypot(v.x, v.y) > HANDLE_EPS2;
}
function isCoincident(a, b) {
  return Math.abs(a.x - b.x) < COINCIDENCE_EPS && Math.abs(a.y - b.y) < COINCIDENCE_EPS;
}
function anchorsToCommands(anchors, closed) {
  if (anchors.length === 0) return [];
  const cmds = [{ command: "move-to", params: { x: anchors[0].x, y: anchors[0].y } }];
  const push = (a, b) => {
    const aOut = hasHandle2(a.cpOut);
    const bIn = hasHandle2(b.cpIn);
    if (!aOut && !bIn) {
      cmds.push({ command: "line-to", params: { x: b.x, y: b.y } });
      return;
    }
    cmds.push({
      command: "curve-to",
      params: {
        x: b.x,
        y: b.y,
        c1x: aOut ? a.x + a.cpOut.x : a.x,
        c1y: aOut ? a.y + a.cpOut.y : a.y,
        c2x: bIn ? b.x + b.cpIn.x : b.x,
        c2y: bIn ? b.y + b.cpIn.y : b.y
      }
    });
  };
  for (let i = 1; i < anchors.length; i++) push(anchors[i - 1], anchors[i]);
  const last = anchors[anchors.length - 1];
  const first = anchors[0];
  if (closed && !isCoincident(last, first)) push(last, first);
  return cmds;
}
function anchorsFromPoints(points) {
  return points.map((p) => ({
    x: p.x,
    y: p.y,
    cpIn: p.cpIn ? { x: p.cpIn.x, y: p.cpIn.y } : { x: 0, y: 0 },
    cpOut: p.cpOut ? { x: p.cpOut.x, y: p.cpOut.y } : { x: 0, y: 0 },
    smooth: false
  }));
}
var PATH_EPS = 1e-6;
var commandEnd = (c) => ({ x: c.params.x, y: c.params.y });
var pointsEqual = (a, b) => Math.abs(a.x - b.x) < PATH_EPS && Math.abs(a.y - b.y) < PATH_EPS;
function isCommandsClosed(cmds) {
  if (cmds.length === 0) return false;
  let start = null;
  for (const c of cmds) if (c.command === "move-to") start = commandEnd(c);
  if (!start) return false;
  const end = commandEnd(cmds[cmds.length - 1]);
  return pointsEqual(start, end);
}

// src/app/editor/business/contour/algo/aiRead.ts
var NEAR_THRESHOLD_RATIO = 0.03;
var ASPECT_TOLERANCE = 0.15;
var PAIR_DEFAULTS = {
  /** 覆盖率采样网格 K×K（框内格子中心取样）→ 覆盖率最小刻度 = 1/K² */
  covGrid: 5,
  /** 覆盖率 ≥ 该值才算"压上了"（低于它就当没压上、只看距离）—— 防"擦到一角"就被当成归属 */
  minCov: 0.2,
  /** 覆盖率 ≥ 该值 → 认定「框主要落在这个轮廓里」（how='inside'） */
  insideCov: 0.5,
  /** 「不配」的代价：比任何真实候选都差 → 只有真的没有候选时才留空（宁缺毋滥） */
  unpairedCost: 2,
  /** 并列时「面积最小者优先」的权重（同一框中被多个轮廓同时包住 → 取最贴合的那个） */
  areaEps: 1e-3,
  /** 再并列时「置信度高者优先」的权重（沿用旧口径：争抢决胜） */
  confEps: 1e-6,
  /** 最后按行序决胜（权重，保证结果确定、不随遍历顺序变） */
  idxEps: 1e-9
};
function gridPoints(px, k) {
  const pts = [];
  for (let a = 0; a < k; a++) {
    for (let b = 0; b < k; b++) {
      pts.push({
        x: px.x0 + (px.x1 - px.x0) * ((a + 0.5) / k),
        y: px.y0 + (px.y1 - px.y0) * ((b + 0.5) / k)
      });
    }
  }
  return pts;
}
function rectToBBoxDist(px, bb) {
  if (!Number.isFinite(bb.minX)) return Infinity;
  const dx = Math.max(bb.minX - px.x1, px.x0 - bb.maxX, 0);
  const dy = Math.max(bb.minY - px.y1, px.y0 - bb.maxY, 0);
  return Math.hypot(dx, dy);
}
function minCostAssignment(a) {
  const n = a.length;
  if (n === 0) return [];
  const u = new Array(n + 1).fill(0);
  const v = new Array(n + 1).fill(0);
  const p = new Array(n + 1).fill(0);
  const way = new Array(n + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Array(n + 1).fill(Infinity);
    const used = new Array(n + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= n; j++) {
        if (used[j]) continue;
        const cur = a[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }
      for (let j = 0; j <= n; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else if (minv[j] !== Infinity) minv[j] -= delta;
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0);
  }
  const res = new Array(n).fill(-1);
  for (let j = 1; j <= n; j++) if (p[j]) res[p[j] - 1] = j - 1;
  return res;
}
var C_CAT = 0;
var C_NAME = 1;
var C_SUB = 2;
var C_SIZE = 3;
var C_QTY = 4;
function parseSizeNums(text) {
  const main = String(text || "").split("\u7A7A")[0].replace(/[（(][^)）]*[)）]/g, " ").replace(/(厘米|毫米|cm|mm)/gi, " ").replace(/[×✕✖╳＊Xx]/g, "*").replace(/[、，,／/]/g, "*");
  const m = main.match(/(\d+(?:\.\d+)?)\s*(?:\*|\s)\s*(\d+(?:\.\d+)?)/);
  return m ? [parseFloat(m[1]), parseFloat(m[2])] : null;
}
function parseQty(v) {
  const n = parseInt(String(v ?? "").replace(/[^\d]/g, ""), 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}
function regularSizeText(text) {
  return String(text || "").split("\u7A7A")[0].replace(/[\s、，,]+$/g, "").replace(/[*×✕✖╳＊／/]+$/g, "").trim();
}
function toMm(value, unit) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round((unit === "mm" ? n : n * 10) * 100) / 100;
}
function polygonArea(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % poly.length];
    a += p1.x * p2.y - p2.x * p1.y;
  }
  return Math.abs(a / 2);
}
function bboxOf(poly) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}
function pointInPolygon(pt, poly) {
  if (!poly || poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = yi > pt.y !== yj > pt.y && pt.x < (xj - xi) * (pt.y - yi) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}
function distToSegment(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
function distToPolygon(pt, poly) {
  if (!poly || poly.length < 2) return Infinity;
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const d = distToSegment(pt, poly[i], poly[(i + 1) % poly.length]);
    if (d < best) best = d;
  }
  return best;
}
function aspectMismatchOf(part, contour, fallback, tol) {
  const nums = parseSizeNums(part.sizeText);
  if (!nums || nums[0] <= 0 || nums[1] <= 0) return false;
  const rect = contour.rect;
  const aw = rect && rect.width ? rect.width : fallback.width;
  const ah = rect && rect.height ? rect.height : fallback.height;
  if (!aw || !ah) return false;
  const got = Math.max(aw, ah) / Math.min(aw, ah);
  const want = Math.max(nums[0], nums[1]) / Math.min(nums[0], nums[1]);
  return Math.abs(want - got) / got > tol;
}
function pairPartsToContours({
  parts,
  contours: contours2,
  imageW,
  imageH,
  nearThresholdRatio = NEAR_THRESHOLD_RATIO,
  aspectTolerance = ASPECT_TOLERANCE,
  covGrid = PAIR_DEFAULTS.covGrid
}) {
  const w = imageW || 1;
  const h = imageH || 1;
  const nearTol = Math.hypot(w, h) * nearThresholdRatio;
  const K = Math.max(2, Math.round(covGrid));
  const geo = contours2.map((c) => {
    const poly = c.points || [];
    return { c, poly, bb: bboxOf(poly), area: polygonArea(poly) };
  });
  const maxArea = geo.reduce((m, g) => Math.max(m, g.area), 0) || 1;
  const cand = [];
  parts.forEach((part, i) => {
    const list = [];
    if (part.bbox && geo.length) {
      const px = {
        x0: part.bbox[0] * w,
        y0: part.bbox[1] * h,
        x1: part.bbox[2] * w,
        y1: part.bbox[3] * h
      };
      const cx = (px.x0 + px.x1) / 2;
      const cy = (px.y0 + px.y1) / 2;
      const center = { x: cx, y: cy };
      const pts = gridPoints(px, K);
      geo.forEach((g, j) => {
        let cov = 0;
        if (g.poly.length >= 3 && rectToBBoxDist(px, g.bb) === 0) {
          let hit = 0;
          for (const p of pts) if (pointInPolygon(p, g.poly)) hit += 1;
          cov = hit / pts.length;
        }
        const pressed = cov >= PAIR_DEFAULTS.minCov;
        let dist;
        if (pressed) {
          dist = pointInPolygon(center, g.poly) ? 0 : distToPolygon(center, g.poly);
        } else {
          if (rectToBBoxDist(px, g.bb) > nearTol) return;
          dist = distToPolygon(center, g.poly);
          if (!(dist <= nearTol)) return;
        }
        const base = pressed ? 1 - cov : 1 + dist / nearTol;
        const cost = base + PAIR_DEFAULTS.areaEps * (g.area / maxArea) - PAIR_DEFAULTS.confEps * (part.confidence ?? 0.5) + PAIR_DEFAULTS.idxEps * i;
        list.push({ j, cov, dist, cost });
      });
    }
    cand.push(list);
  });
  const P = parts.length;
  const C = geo.length;
  const n = P + C;
  const matrix = [];
  for (let i = 0; i < n; i++) {
    const row = new Array(n).fill(0);
    for (let j = 0; j < n; j++) {
      if (i < P && j < C) {
        const hit = cand[i].find((x) => x.j === j);
        row[j] = hit ? hit.cost : PAIR_DEFAULTS.unpairedCost;
      } else if (i < P) {
        row[j] = PAIR_DEFAULTS.unpairedCost;
      }
    }
    matrix.push(row);
  }
  const assign = n > 0 ? minCostAssignment(matrix) : [];
  const rows = parts.map((part, i) => {
    const base = { part, contourId: null, how: "none", dist: Infinity, conflict: false, aspectMismatch: false };
    const j = i < assign.length ? assign[i] : -1;
    if (j < 0 || j >= C) return base;
    const hit = cand[i].find((x) => x.j === j);
    if (!hit) return base;
    const g = geo[j];
    const how = hit.cov >= PAIR_DEFAULTS.insideCov ? "inside" : hit.cov >= PAIR_DEFAULTS.minCov ? "partial" : "nearest";
    return {
      part,
      contourId: g.c.id,
      how,
      dist: hit.dist,
      conflict: false,
      aspectMismatch: aspectMismatchOf(part, g.c, g.bb, aspectTolerance)
    };
  });
  rows.forEach((r, i) => {
    if (!cand[i].length) return;
    let best = cand[i][0];
    for (const x of cand[i]) if (x.cost < best.cost) best = x;
    const bestId = geo[best.j].c.id;
    if (r.contourId !== bestId) rows[i] = { ...r, conflict: true };
  });
  const claimed = new Set(rows.map((r) => r.contourId).filter(Boolean));
  if (parts.length === contours2.length && parts.some((p) => !p.bbox)) {
    const order = geo.map((_, i) => i).sort((a, b) => geo[a].bb.minY - geo[b].bb.minY || geo[a].bb.minX - geo[b].bb.minX);
    let oi = 0;
    rows.forEach((r, i) => {
      if (r.contourId || parts[i].bbox) return;
      while (oi < order.length && claimed.has(geo[order[oi]].c.id)) oi++;
      if (oi >= order.length) return;
      const g = geo[order[oi]];
      rows[i] = {
        part: parts[i],
        contourId: g.c.id,
        how: "order",
        dist: 0,
        conflict: false,
        aspectMismatch: aspectMismatchOf(parts[i], g.c, g.bb, aspectTolerance)
      };
      claimed.add(g.c.id);
      oi++;
    });
  }
  const unpairedContourIds = contours2.filter((c) => !claimed.has(c.id)).map((c) => c.id);
  return { rows, unpairedContourIds };
}
function buildApplyPatch(input) {
  const patch = {};
  const name = String(input?.name || "").trim();
  const sub = String(input?.subName || "").trim();
  const label = sub || name;
  if (label) patch.label = label;
  if (name) patch.partName = name;
  const category = String(input?.category || "").trim();
  if (category) patch.partCategory = category;
  const rowId = String(input?.rowId || "").trim();
  if (rowId) patch.partRowId = rowId;
  const size = regularSizeText(input?.sizeText || "");
  if (size) patch.sizeText = size;
  const hint = String(input?.hint || "").trim();
  if (hint) patch.sizeHint = hint;
  const sizeOnly = input?.sizeOnly === true;
  if (sizeOnly) {
    const numsOnly = parseSizeNums(input?.sizeText || "");
    if (numsOnly && numsOnly[0] > 0 && numsOnly[1] > 0) {
      const u = input?.unit === "mm" ? "mm" : "cm";
      patch.physicalWidth = toMm(numsOnly[0], u);
      patch.physicalHeight = toMm(numsOnly[1], u);
    }
    return patch;
  }
  const unit = input?.unit === "mm" ? "mm" : "cm";
  const nums = parseSizeNums(input?.sizeText || "");
  if (nums && nums[0] > 0 && nums[1] > 0) {
    patch.physicalWidth = toMm(nums[0], unit);
    patch.physicalHeight = toMm(nums[1], unit);
  }
  patch.copyCount = parseQty(input?.qty);
  return patch;
}

// src/app/editor/business/contour/algo/box.ts
var clamp01 = (value) => Math.min(1, Math.max(0, value));
function normalizeBox2(raw) {
  if (!Array.isArray(raw) || raw.length < 4) return null;
  const nums = raw.slice(0, 4).map(Number);
  if (nums.some((n) => !Number.isFinite(n))) return null;
  let [x0, y0, x1, y1] = nums;
  if (x1 < x0 || y1 < y0) {
    x1 = x0 + Math.abs(x1);
    y1 = y0 + Math.abs(y1);
  }
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  const box = [r4(clamp01(x0)), r4(clamp01(y0)), r4(clamp01(x1)), r4(clamp01(y1))];
  if (box[2] - box[0] <= 0 || box[3] - box[1] <= 0) return null;
  return box;
}

// src/app/editor/business/contour/algo/autoFillRun.ts
function rowToPart(row, bbox, idx, unit = "cm", rowId = "") {
  const r = Array.isArray(row) ? row : [];
  const name = String(r[C_NAME] || "").trim();
  return {
    idx,
    row: r,
    // ★ 用料表**行身份**（rid）：从交接一路带到这里 —— 导出时用它把「轮廓 ↔ 用料表行」绑死。
    //   为什么不能用名称：用料表里的名称会被用户改（实测：9MM夹板 → 8MM），一改就断。
    rowId: String(rowId || ""),
    name,
    // 物料名称
    category: String(r[C_CAT] || "").trim(),
    // 物料类别（导出文件名模板变量用）
    subName: String(r[C_SUB] || "").trim() || name,
    // 子部件名称（空则退回物料名称）
    sizeText: regularSizeText(String(r[C_SIZE] || "").trim()),
    // 常规尺寸（去掉"空…"挖空段）
    unit,
    qty: parseQty(r[C_QTY]),
    bbox: normalizeBox2(bbox),
    confidence: null
    // 不再调模型，没有置信度这个概念（配对用不上）
  };
}
function rowsToParts({ rows = [], boxes = [], rowIds = [], unit = "cm" } = {}) {
  return (Array.isArray(rows) ? rows : []).map((row, i) => rowToPart(row, boxes?.[i], i, unit, rowIds?.[i] || ""));
}
function buildFillRows({ jobId, parts, contours: contours2, imageW, imageH, lockedIds }) {
  const locked = lockedIds || new Set(contours2.filter((c) => c.locked).map((c) => c.id));
  const { rows: paired, unpairedContourIds } = pairPartsToContours({ parts, contours: contours2, imageW, imageH });
  const rows = paired.map((p, i) => {
    const row = {
      key: `${jobId}-${i}`,
      jobId,
      rowId: String(p.part.rowId || ""),
      // ★ 行身份透传（配对不改变身份）
      checked: !!p.contourId && !locked.has(p.contourId),
      name: p.part.subName,
      partName: p.part.name,
      partCategory: p.part.category,
      subName: p.part.subName,
      sizeText: p.part.sizeText,
      sizeHint: "",
      swapped: false,
      qty: p.part.qty,
      contourId: p.contourId,
      how: p.how,
      conflict: p.conflict,
      aspectMismatch: p.aspectMismatch
    };
    let note = noteOf(row);
    if (p.aspectMismatch && p.contourId && !p.conflict) {
      note = { text: "\u8F6E\u5ED3\u4E0E\u5C3A\u5BF8\u6BD4\u4F8B\u4E0D\u7B26\uFF0C\u8BF7\u6838\u5BF9\u914D\u5BF9", warn: true };
    }
    row.sizeHint = note.text === "\u2713" ? "" : note.text;
    return row;
  });
  return { rows, unpaired: unpairedContourIds };
}
function applyItemsOf(rows, unit = "cm") {
  return (Array.isArray(rows) ? rows : []).filter((r) => r && r.contourId && (r.checked || r.swapped)).map((r) => ({
    jobId: r.jobId,
    contourId: r.contourId,
    sizeFixOnly: !r.checked,
    patch: buildApplyPatch({
      rowId: r.rowId,
      // ★ 行身份 → 写进轮廓 partRowId（导出时按身份绑定用料表行）
      name: r.partName,
      // 物料名称 → 轮廓字段 + DXF TEXT
      category: r.partCategory,
      // 物料类别 → 导出文件名（模板变量）
      subName: r.subName,
      // 子部件名称 → 轮廓 label + DXF 图层名
      sizeText: r.sizeText,
      // 常规尺寸
      hint: r.sizeHint,
      // 轻量提示（正常为空）
      sizeOnly: !r.checked,
      // 未勾中（含锁定轮廓）→ 只修尺寸
      unit,
      qty: r.qty
    })
  }));
}
function noteOf(row) {
  if (!row) return { text: "", warn: false };
  if (row.conflict) return { text: "\u8F6E\u5ED3\u88AB\u62A2\u5360\uFF0C\u8BF7\u6539\u9009", warn: true };
  if (row.how === "none") return { text: "\u672A\u914D\u5BF9", warn: true };
  if (row.aspectMismatch) return { text: "\u8F6E\u5ED3\u4E0E\u5C3A\u5BF8\u6BD4\u4F8B\u4E0D\u7B26\uFF0C\u8BF7\u6838\u5BF9\u914D\u5BF9", warn: true };
  if (row.how === "order") return { text: "\u6309\u987A\u5E8F\u914D\u5BF9", warn: false };
  if (row.how === "partial") return { text: "\u90E8\u5206\u843D\u5728\u8F6E\u5ED3\u5185\uFF0C\u8BF7\u6838\u5BF9\u914D\u5BF9", warn: false };
  return { text: row.how === "nearest" ? "\u5C31\u8FD1\u914D\u5BF9" : "\u2713", warn: false };
}

// src/app/editor/business/contour/algo/fingerprint.ts
var textSig = (value) => {
  if (typeof value !== "string" || value.length === 0) return "";
  const length = value.length;
  if (length <= 192) return `${length}|${value}`;
  const mid = (length >> 1) - 32;
  return `${length}|${value.slice(0, 64)}|${value.slice(mid, mid + 64)}|${value.slice(-64)}`;
};
var imageSig = (value) => textSig(value);
function itemFingerprint(item) {
  if (!item) return "";
  const image = typeof item.image === "string" ? item.image : "";
  const sig = imageSig(image);
  if (sig) {
    const rows = Array.isArray(item.rows) ? item.rows : [];
    const rowText = rows.map((row) => Array.isArray(row) ? row.join("") : "").join("");
    return `i|${sig}|${rows.length}~${textSig(rowText)}~${textSig(item.rawText)}`;
  }
  return `t|${textSig(item.rawText)}`;
}

// src/app/editor/business/contour/algo/contourPipeline.ts
var DEFAULT_SMOOTHING_ITERATIONS = 2;
var DEFAULT_THRESHOLD = 128;
var DEFAULT_MIN_AREA = 200;
var THUMB_MAX_SIDE = 96;
function makeThumb(img, max = THUMB_MAX_SIDE) {
  try {
    const w = Number(img?.width || 0);
    const h = Number(img?.height || 0);
    if (!img || w <= 0 || h <= 0) return "";
    const s = Math.min(1, max / Math.max(w, h));
    const tw = Math.max(1, Math.round(w * s));
    const th = Math.max(1, Math.round(h * s));
    const c = document.createElement("canvas");
    c.width = tw;
    c.height = th;
    const ctx2 = c.getContext("2d");
    if (!ctx2) return "";
    ctx2.drawImage(img, 0, 0, tw, th);
    const url = c.toDataURL("image/png");
    return typeof url === "string" && url.startsWith("data:image") ? url : "";
  } catch (e) {
    return "";
  }
}
var maskSig = /* @__PURE__ */ new WeakMap();
var maskSignature = (job) => `${Number(job?.imageElement?.width || 0)}x${Number(job?.imageElement?.height || 0)}`;
function generateMask(job) {
  const w = job.imageElement.width;
  const h = job.imageElement.height;
  if (job.maskCanvas.width !== w || job.maskCanvas.height !== h) {
    job.maskCanvas.width = w;
    job.maskCanvas.height = h;
  }
  const mCtx = job.maskCanvas.getContext("2d", { willReadFrequently: true });
  if (!mCtx) return;
  mCtx.drawImage(job.imageElement, 0, 0);
  const imgData = mCtx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const size = w * h;
  const blurred = boxBlurChannel(data, w, h, { stride: 4, offset: 3, divisor: 1 });
  for (let i = 0; i < size; i++) {
    const v = Math.round(blurred[i]);
    const idx = i * 4;
    data[idx] = v;
    data[idx + 1] = v;
    data[idx + 2] = v;
    data[idx + 3] = v;
  }
  mCtx.putImageData(imgData, 0, 0);
  if (size > 0) maskSig.set(job.maskCanvas, maskSignature(job));
}
function ensureMask(job) {
  const cv = job?.maskCanvas;
  if (!cv || !job?.imageElement) return false;
  const sig = maskSignature(job);
  if (cv.width > 0 && cv.height > 0 && maskSig.get(cv) === sig) return true;
  generateMask(job);
  return maskSig.get(cv) === sig;
}
function buildPathContent(points, holes, closed) {
  const cmds = anchorsToCommands(anchorsFromPoints(points), closed);
  for (const h of holes ?? []) {
    if (!h || h.length < 2) continue;
    cmds.push(...anchorsToCommands(anchorsFromPoints(h), true));
  }
  return cmds;
}
function buildContoursFromMask(job) {
  ensureMask(job);
  if (!job.maskCanvas.width || !job.maskCanvas.height) return [];
  const mCtx = job.maskCanvas.getContext("2d");
  if (!mCtx) return [];
  const imgData = mCtx.getImageData(0, 0, job.maskCanvas.width, job.maskCanvas.height);
  const groups = extractContourGroups(
    imgData,
    Number(job.threshold ?? DEFAULT_THRESHOLD),
    Number(job.minArea ?? DEFAULT_MIN_AREA)
  );
  if (groups.length === 0) return [];
  const smoothIt = Number(job.smoothingIterations ?? DEFAULT_SMOOTHING_ITERATIONS);
  const cornerDeg = Number(job.cornerDeg ?? DEFAULT_CORNER_DEG);
  return groups.map((group, idx) => {
    const ext = smoothIt > 0 ? smoothContourGlobal(group.exterior, smoothIt, cornerDeg) : group.exterior;
    const holes = group.holes.map(
      (h) => smoothIt > 0 ? smoothContourGlobal(h, smoothIt, cornerDeg) : h
    );
    const rect = getMinAreaRect(ext);
    const bezierPts = convertToBezierPoints(ext, false);
    const bezierHoles = holes.map((h) => convertToBezierPoints(h, false));
    return {
      id: Math.random().toString(36).substring(7),
      label: `\u8F6E\u5ED3 ${idx + 1}`,
      points: bezierPts,
      holes: bezierHoles,
      // ★ 主数据源（源码 fyt L211340）：提取出来的环天然闭合，故 closed=true
      _pathContent: buildPathContent(bezierPts, bezierHoles, true),
      pointsHistory: [],
      rect,
      selectedAnchorIndices: [],
      primarySelectedIdx: null,
      visible: true,
      locked: false,
      /**
       * 初始颜色 = 空串（= 渲染层用令牌默认色 var(--accent)）。
       * 用户 2026-11-08：「初始状态，颜色对齐我们令牌，不要搞花里胡哨的」
       * —— 原来按彩虹表逐条分配红/蓝/绿/橙，一张图纸提出来像调色盘。
       * 空串而不是写死 hex：改令牌自动生效，数据里不复制令牌值。
       */
      color: "",
      physicalWidth: 100,
      physicalHeight: 80,
      copyCount: 1
    };
  });
}
async function buildHandoffJob(item, index) {
  const img = new Image();
  await new Promise((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("\u56FE\u7247\u89E3\u7801\u5931\u8D25\uFF08\u4EA4\u63A5\u6570\u636E\u53EF\u80FD\u5DF2\u635F\u574F\uFF09"));
    img.src = String(item?.image || "");
  });
  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = img.width;
  maskCanvas.height = img.height;
  const job = {
    id: Math.random().toString(36).substring(7),
    name: item?.name || `\u56FE ${index + 1}`,
    url: String(item?.image || ""),
    imageElement: img,
    maskCanvas,
    threshold: DEFAULT_THRESHOLD,
    invertMask: true,
    smoothingIterations: DEFAULT_SMOOTHING_ITERATIONS,
    minArea: DEFAULT_MIN_AREA,
    cornerDeg: DEFAULT_CORNER_DEG,
    // 图片指纹（内容指纹）：判定"这张图之前提过轮廓没有" —— 图没变就不该重提（用户口径）
    srcFingerprint: itemFingerprint({ image: item?.image }),
    status: "selection",
    areaUnit: "m2",
    contours: [],
    activeContourId: null,
    imgW: img.width,
    imgH: img.height,
    // 记住"我是交接里的哪一项"：以后取底图按 id 精确取，不按名字（撞名会串格）
    itemId: handoffItemId(item, index),
    // 缩略图小图：原图已经解码好了，顺手算一张（缩略图条只解码它，不再解码整幅原图）
    thumb: makeThumb(img)
  };
  generateMask(job);
  return job;
}
var handoffItemId = (item, index = 0) => item?.id != null ? String(item.id) : `it${index}`;
function applyPatchItems(jobs, items) {
  if (!items || items.length === 0) return jobs;
  const byJob = /* @__PURE__ */ new Map();
  for (const it of items) {
    const m = byJob.get(it.jobId) || /* @__PURE__ */ new Map();
    m.set(it.contourId, { patch: it.patch, sizeFixOnly: it.sizeFixOnly });
    byJob.set(it.jobId, m);
  }
  return jobs.map((job) => {
    const m = byJob.get(job.id);
    if (!m) return job;
    return {
      ...job,
      contours: job.contours.map((c) => {
        const hit = m.get(c.id);
        if (!hit || c.locked && !hit.sizeFixOnly) return c;
        return { ...c, ...hit.patch };
      })
    };
  });
}

// src/app/editor/business/contour/params.ts
var CONTOUR_PARAM_SPECS = [
  {
    key: "threshold",
    label: "\u524D\u666F\u5224\u5B9A",
    hint: "\u56FE\u4E0A\u591A\u6697\u7684\u50CF\u7D20\u7B97\u201C\u96F6\u4EF6\u672C\u8EAB\u201D\u3002\u8C03\u9AD8\u2192\u8F6E\u5ED3\u5F80\u5185\u6536\uFF08\u53EA\u8BA4\u5B9E\u5FC3\u90E8\u5206\uFF09\uFF1B\u8C03\u4F4E\u2192\u8FDE\u6DE1\u8FB9\u3001\u9634\u5F71\u4E5F\u7B97\u8FDB\u6765\u3002",
    default: DEFAULT_THRESHOLD,
    min: 1,
    max: 255,
    step: 1,
    control: "slider"
  },
  {
    key: "minArea",
    label: "\u6700\u5C0F\u788E\u7247",
    hint: "\u5C0F\u4E8E\u8FD9\u4E2A\u9762\u79EF\u7684\u788E\u5757\u76F4\u63A5\u4E22\u6389\uFF08\u87BA\u4E1D\u5B54\u5C51\u3001\u6807\u6CE8\u7EBF\u5934\u6700\u5BB9\u6613\u8BEF\u68C0\uFF09\u3002\u8C03\u5927\u2192\u56FE\u7EB8\u4E0A\u7684\u5C0F\u96F6\u4EF6\u4F1A\u6D88\u5931\uFF0C\u614E\u7528\u3002",
    default: DEFAULT_MIN_AREA,
    min: 0,
    max: 5e3,
    step: 50,
    control: "slider",
    unit: "px\xB2"
  },
  {
    key: "cornerDeg",
    label: "\u89D2\u70B9\u4E25\u683C\u5EA6",
    hint: "\u8F6C\u89D2\u591A\u5927\u7B97\u201C\u5C16\u89D2\u201D\u3002\u5C16\u89D2\u4F1A\u88AB\u4FDD\u62A4\u3001\u4E0D\u88AB\u5E73\u6ED1\u78E8\u5706\u3002\u9ED8\u8BA4 30\xB0 \u65F6\u50CF\u7D20\u5316\u8F6E\u5ED3\u7684\u6BCF\u4E2A\u70B9\u90FD\u7B97\u5C16\u89D2\uFF0C\u6240\u4EE5\u5E73\u6ED1\u7B49\u4E8E\u6CA1\u505A\uFF1B\u8C03\u5230 120\xB0 \u4EE5\u4E0A\uFF0C\u8F6E\u5ED3\u624D\u4F1A\u771F\u7684\u88AB\u78E8\u6ED1\u3002",
    default: DEFAULT_CORNER_DEG,
    min: 1,
    max: 179,
    step: 1,
    control: "slider",
    unit: "\xB0"
  },
  {
    key: "smoothingIterations",
    label: "\u5E73\u6ED1\u6B21\u6570",
    hint: "\u78E8\u51E0\u6B21\u3002\u5FC5\u987B\u914D\u5408\u4E0A\u9762\u7684\u201C\u89D2\u70B9\u4E25\u683C\u5EA6\u201D\u8C03\u9AD8\u624D\u6709\u610F\u4E49\u3002",
    default: DEFAULT_SMOOTHING_ITERATIONS,
    min: 0,
    max: 8,
    step: 1,
    control: "select",
    options: [0, 1, 2, 3, 4, 6, 8]
  }
];
function defaultContourParams() {
  const out = {};
  for (const spec of CONTOUR_PARAM_SPECS) out[spec.key] = spec.default;
  return out;
}
function clampContourParam(spec, raw) {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return spec.default;
  const stepped = Math.round(n / spec.step) * spec.step;
  return Math.min(spec.max, Math.max(spec.min, stepped));
}
function contourParamsOf(contour) {
  const base = defaultContourParams();
  const stored = contour?.params ?? {};
  for (const spec of CONTOUR_PARAM_SPECS) {
    if (stored[spec.key] !== void 0) base[spec.key] = clampContourParam(spec, stored[spec.key]);
  }
  return base;
}
function contourParamsFingerprint(p) {
  return CONTOUR_PARAM_SPECS.map((s) => `${s.key}=${p[s.key]}`).join("|");
}

// src/app/editor/business/contour/row-binding.ts
var ROW_UNIT = "cm";
function hasUsableBox(row) {
  return normalizeBox2(row?.box) !== null;
}
function cellsOf(row) {
  const cells = Array.isArray(row.c) ? row.c : [];
  const out = new Array(REVIEW_COLUMN_COUNT);
  for (let i = 0; i < REVIEW_COLUMN_COUNT; i += 1) {
    const v = cells[i];
    out[i] = v === void 0 || v === null ? "" : String(v);
  }
  return out;
}
function boundRidOf(contour) {
  const rid = String(contour?.partRowId ?? "").trim();
  return rid || null;
}
function bindRowsToContours(input) {
  const allRows = Array.isArray(input.rows) ? input.rows : [];
  const contours2 = Array.isArray(input.contours) ? input.contours : [];
  const preserveBound = input.preserveBound !== false;
  const keptRows = [];
  const keptBoxes = [];
  const keptRids = [];
  const skippedRids = [];
  for (const row of allRows) {
    if (!row) continue;
    if (!hasUsableBox(row)) {
      if (row.rid) skippedRids.push(String(row.rid));
      continue;
    }
    keptRows.push(cellsOf(row));
    keptBoxes.push(row.box);
    keptRids.push(String(row.rid || ""));
  }
  const protectedIds = /* @__PURE__ */ new Set();
  const boundByContour = /* @__PURE__ */ new Map();
  for (const contour of contours2) {
    const rid = boundRidOf(contour);
    if (rid) boundByContour.set(contour.id, rid);
    if (contour.locked || preserveBound && rid) {
      protectedIds.add(contour.id);
    }
  }
  const emptyResult = {
    contours: contours2,
    pairs: [],
    preserved: [...boundByContour.entries()].map(([contourId, rid]) => ({ contourId, rid, how: "nearest" })),
    lockedSkipped: [],
    unpairedContourIds: contours2.map((c) => c.id),
    skippedRids,
    stats: {
      rows: allRows.length,
      withBox: keptRows.length,
      paired: 0,
      preserved: boundByContour.size,
      locked: 0
    }
  };
  if (!keptRows.length || !contours2.length) return emptyResult;
  const parts = rowsToParts({
    rows: keptRows,
    boxes: keptBoxes,
    rowIds: keptRids,
    unit: ROW_UNIT
  });
  const fill = buildFillRows({
    jobId: "",
    parts,
    contours: contours2,
    imageW: input.imageWidth,
    imageH: input.imageHeight,
    // 被保护的轮廓 → checked=false → applyItemsOf 里被过滤 → 完全不写补丁
    lockedIds: protectedIds
  });
  const items = applyItemsOf(fill.rows, ROW_UNIT);
  const patched = applyPatchItems([{ id: "", contours: contours2 }], items)[0].contours;
  const patchByContour = new Map(items.map((it) => [it.contourId, it.patch]));
  const pairs = [];
  const preserved = [];
  const lockedSkipped = [];
  for (const row of fill.rows) {
    if (!row.contourId) continue;
    const rid = String(row.rowId || "").trim();
    if (!rid) continue;
    const patch = patchByContour.get(row.contourId);
    if (patch && String(patch.partRowId || "") === rid) {
      pairs.push({ contourId: row.contourId, rid, how: row.how });
      continue;
    }
    const existing = boundByContour.get(row.contourId);
    if (existing) {
      preserved.push({ contourId: row.contourId, rid: existing, how: row.how });
    } else {
      lockedSkipped.push({ contourId: row.contourId, rid, how: row.how });
    }
  }
  const touched = new Set([...pairs, ...preserved, ...lockedSkipped].map((x) => x.contourId));
  for (const [contourId, rid] of boundByContour) {
    if (!touched.has(contourId)) preserved.push({ contourId, rid, how: "nearest" });
  }
  return {
    contours: patched,
    pairs,
    preserved,
    lockedSkipped,
    unpairedContourIds: fill.unpaired.filter((id) => !boundByContour.has(id)),
    skippedRids,
    stats: {
      rows: allRows.length,
      withBox: keptRows.length,
      paired: pairs.length,
      preserved: preserved.length,
      locked: lockedSkipped.length
    }
  };
}
function bindSummaryOf(binding) {
  return {
    rows: binding.stats.rows,
    withBox: binding.stats.withBox,
    paired: binding.stats.paired,
    locked: binding.stats.locked,
    skipped: binding.skippedRids.length,
    unpaired: binding.unpairedContourIds.length,
    preserved: binding.stats.preserved
  };
}

// src/app/editor/business/contour/algo/autoAlign.ts
function polygonArea2(poly) {
  if (!poly || poly.length < 3) return 0;
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % poly.length];
    a += p1.x * p2.y - p2.x * p1.y;
  }
  return Math.abs(a / 2);
}
function polygonSignedArea(poly) {
  if (!poly || poly.length < 3) return 0;
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % poly.length];
    a += p1.x * p2.y - p2.x * p1.y;
  }
  return a / 2;
}
function bboxOf2(poly) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}
function rotatePoints(points, rotationDeg, cx, cy) {
  const rad = rotationDeg * Math.PI / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return points.map((p) => {
    const nx = p.x - cx;
    const ny = p.y - cy;
    const out = { ...p, x: nx * cos - ny * sin + cx, y: nx * sin + ny * cos + cy };
    if (p.cpIn) {
      out.cpIn = { x: p.cpIn.x * cos - p.cpIn.y * sin, y: p.cpIn.x * sin + p.cpIn.y * cos };
    }
    if (p.cpOut) {
      out.cpOut = { x: p.cpOut.x * cos - p.cpOut.y * sin, y: p.cpOut.x * sin + p.cpOut.y * cos };
    }
    return out;
  });
}
function resampleClosed(poly, count) {
  const n = poly.length;
  if (n < 2 || count < 3) return poly.slice();
  const cum = [0];
  for (let i = 1; i <= n; i++) {
    const a = poly[i - 1];
    const b = poly[i % n];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const perim = cum[n];
  if (!(perim > 0)) return poly.slice();
  const out = [];
  let seg = 0;
  for (let k = 0; k < count; k++) {
    const target = perim * k / count;
    while (seg < n - 1 && cum[seg + 1] < target) seg += 1;
    const segLen = cum[seg + 1] - cum[seg];
    const t = segLen > 0 ? (target - cum[seg]) / segLen : 0;
    const a = poly[seg];
    const b = poly[(seg + 1) % n];
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  return out;
}
function rotationFromDirections(d1, d2) {
  const a1 = Math.atan2(d1.y, d1.x);
  const a2 = Math.atan2(d2.y, d2.x);
  const c = Math.cos(a1 * 4) + Math.cos(a2 * 4);
  const s = Math.sin(a1 * 4) + Math.sin(a2 * 4);
  const meanA = Math.atan2(s, c) / 4;
  return ((-meanA * 180 / Math.PI + 45) % 90 + 90) % 90 - 45;
}
function alignByRightAngle(points, opts = {}) {
  const probeFrac = opts.probeFrac ?? 0.08;
  const maxErr = opts.maxCornerErrorDeg ?? 20;
  const bulgeMax = opts.bulgeMax ?? 0.02;
  const coverMin = opts.coverMin ?? 0.99;
  const bendMax = opts.bendMax ?? 0.01;
  const emptyRect = { cx: 0, cy: 0, width: 0, height: 0, angle: 0 };
  const anchors = (Array.isArray(points) ? points : []).map((p) => ({ x: p.x, y: p.y }));
  if (anchors.length < 4) {
    return { aligned: false, reason: "degenerate", corner: null, rotationDeg: 0, fillRatio: 0, coverRatio: 0, bendRatio: 0, snapped: false, points, rect: emptyRect };
  }
  const clean = [];
  for (const p of anchors) {
    const last = clean[clean.length - 1];
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 1e-6) clean.push(p);
  }
  if (clean.length < 4) {
    return { aligned: false, reason: "degenerate", corner: null, rotationDeg: 0, fillRatio: 0, coverRatio: 0, bendRatio: 0, snapped: false, points, rect: emptyRect };
  }
  const rs = resampleClosed(clean, 360);
  const k = Math.max(2, Math.round(rs.length * probeFrac));
  const errOf = new Array(rs.length).fill(Infinity);
  const dirOf = new Array(rs.length).fill(null);
  for (let i = 0; i < rs.length; i++) {
    const p = rs[i];
    const a = rs[(i - k + rs.length) % rs.length];
    const b = rs[(i + k) % rs.length];
    const v1 = { x: p.x - a.x, y: p.y - a.y };
    const v2 = { x: b.x - p.x, y: b.y - p.y };
    const l1 = Math.hypot(v1.x, v1.y);
    const l2 = Math.hypot(v2.x, v2.y);
    if (l1 < 1e-6 || l2 < 1e-6) continue;
    const cosT = (v1.x * v2.x + v1.y * v2.y) / (l1 * l2);
    const turnDeg = Math.acos(Math.max(-1, Math.min(1, cosT))) * 180 / Math.PI;
    errOf[i] = Math.abs(turnDeg - 90);
    dirOf[i] = { p, d1: v1, d2: v2 };
  }
  const cands = [];
  for (let i = 0; i < rs.length; i++) {
    if (!(errOf[i] <= maxErr) || !dirOf[i]) continue;
    const last = cands[cands.length - 1];
    const d = dirOf[i];
    if (last && i - last.i <= 2 * k) {
      if (errOf[i] < last.err) {
        last.i = i;
        last.err = errOf[i];
        last.p = d.p;
        last.d1 = d.d1;
        last.d2 = d.d2;
      }
    } else {
      cands.push({ i, err: errOf[i], p: d.p, d1: d.d1, d2: d.d2 });
    }
  }
  if (cands.length > 1) {
    const first = cands[0];
    const last = cands[cands.length - 1];
    if (first.i + rs.length - last.i <= 2 * k) {
      if (last.err < first.err) cands[0] = last;
      cands.pop();
    }
  }
  if (!cands.length) {
    let near = null;
    for (let i = 0; i < rs.length; i++) {
      if (!dirOf[i] || !Number.isFinite(errOf[i])) continue;
      if (!near || errOf[i] < near.errorDeg) near = { x: rs[i].x, y: rs[i].y, errorDeg: errOf[i] };
    }
    return {
      aligned: false,
      reason: "no-right-angle",
      corner: near,
      rotationDeg: 0,
      fillRatio: 0,
      coverRatio: 0,
      bendRatio: 0,
      snapped: false,
      points,
      rect: emptyRect
    };
  }
  let best = cands[0];
  let rotationDeg = rotationFromDirections(best.d1, best.d2);
  let bestArea = Infinity;
  for (const cand of cands) {
    const rot = rotationFromDirections(cand.d1, cand.d2);
    const rotatedRs = rotatePoints(rs, rot, cand.p.x, cand.p.y);
    const bb2 = bboxOf2(rotatedRs);
    const area = bb2.width * bb2.height;
    if (area < bestArea - 1e-9 || area <= bestArea + 1e-9 && cand.err < best.err) {
      bestArea = area;
      best = cand;
      rotationDeg = rot;
    }
  }
  for (let d = -2; d <= 2 + 1e-9; d += 0.05) {
    const rot = rotationDeg + d;
    const rotatedRs = rotatePoints(rs, rot, best.p.x, best.p.y);
    const bb2 = bboxOf2(rotatedRs);
    const area = bb2.width * bb2.height;
    if (area < bestArea - 1e-9) {
      bestArea = area;
      rotationDeg = rot;
    }
  }
  rotationDeg = ((rotationDeg + 45) % 90 + 90) % 90 - 45;
  const rotated = rotatePoints(points, rotationDeg, best.p.x, best.p.y);
  const bb = bboxOf2(rotated);
  const boxW = bb.width;
  const boxH = bb.height;
  const boxArea = boxW * boxH;
  const fillRatio = boxArea > 0 ? Math.min(1, polygonArea2(rotated) / boxArea) : 0;
  const groups = { L: [], R: [], T: [], B: [] };
  const nearLimit = Math.max(1, Math.min(boxW, boxH) * 0.12);
  for (const p of rotated) {
    const dl = p.x - bb.minX;
    const dr = bb.maxX - p.x;
    const dt = p.y - bb.minY;
    const db = bb.maxY - p.y;
    const m = Math.min(dl, dr, dt, db);
    if (m > nearLimit) continue;
    if (m === dl) groups.L.push(p.x);
    else if (m === dr) groups.R.push(p.x);
    else if (m === dt) groups.T.push(p.y);
    else groups.B.push(p.y);
  }
  const quant = (arr, q) => {
    if (!arr.length) return NaN;
    const sorted = [...arr].sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * q)));
    return sorted[idx];
  };
  const qL = quant(groups.L, 0.99);
  const qR = quant(groups.R, 0.01);
  const qT = quant(groups.T, 0.99);
  const qB = quant(groups.B, 0.01);
  const x0 = Number.isFinite(qL) ? qL : bb.minX;
  const x1 = Number.isFinite(qR) ? qR : bb.maxX;
  const y0 = Number.isFinite(qT) ? qT : bb.minY;
  const y1 = Number.isFinite(qB) ? qB : bb.maxY;
  const bulge = Math.max(x0 - bb.minX, bb.maxX - x1, y0 - bb.minY, bb.maxY - y1);
  const refSpan = Math.max(1, Math.min(boxW, boxH));
  const devMedian = (arr, robust) => {
    if (!arr.length) return 0;
    const devs = arr.map((v) => Math.abs(v - robust));
    return quant(devs, 0.5) ?? 0;
  };
  const bend = Math.max(
    devMedian(groups.L, x0),
    devMedian(groups.R, x1),
    devMedian(groups.T, y0),
    devMedian(groups.B, y1)
  );
  const bendRatio = bend / refSpan;
  const robustW = Math.max(0, x1 - x0);
  const robustH = Math.max(0, y1 - y0);
  const robustArea = robustW * robustH;
  const coverRatio = robustArea > 0 ? Math.min(1, polygonArea2(rotated) / robustArea) : 0;
  const bulgeLimit = Math.max(bulgeMax * refSpan, 2);
  const bendLimit = Math.max(bendMax * refSpan, 0.5);
  const snapped = bulge <= bulgeLimit && bend <= bendLimit && coverRatio >= coverMin;
  let rect;
  let outPoints;
  if (snapped) {
    rect = {
      cx: (x0 + x1) / 2,
      cy: (y0 + y1) / 2,
      width: robustW,
      height: robustH,
      angle: 0
    };
    const tmpl = rotated[0];
    const ccw = polygonSignedArea(rotated) >= 0;
    const pairs = ccw ? [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] : [[x0, y0], [x0, y1], [x1, y1], [x1, y0]];
    outPoints = pairs.map(([x, y]) => {
      const p = { ...tmpl, x, y, type: "corner" };
      delete p.cpIn;
      delete p.cpOut;
      return p;
    });
  } else {
    rect = { cx: (bb.minX + bb.maxX) / 2, cy: (bb.minY + bb.maxY) / 2, width: boxW, height: boxH, angle: 0 };
    outPoints = rotated;
  }
  return {
    aligned: true,
    reason: "ok",
    corner: { x: best.p.x, y: best.p.y, errorDeg: best.err },
    rotationDeg,
    fillRatio,
    coverRatio,
    bendRatio,
    snapped,
    points: outPoints,
    rect
  };
}
function autoAlignContours(contours2, opts = {}) {
  let aligned = 0;
  let rotated = 0;
  let skipped = 0;
  const list = Array.isArray(contours2) ? contours2 : [];
  const out = list.map((c) => {
    if (!c || c.locked || !Array.isArray(c.points) || c.points.length < 4) {
      skipped += 1;
      return c;
    }
    const res = alignByRightAngle(c.points, opts);
    if (!res.aligned) {
      skipped += 1;
      return c;
    }
    if (res.snapped) aligned += 1;
    else rotated += 1;
    return { ...c, points: res.points, rect: res.rect };
  });
  return { contours: out, aligned, rotated, skipped };
}

// src/app/editor/business/contour/writeback.ts
function contourIsClosed(contour) {
  const cmds = contour?._pathContent;
  if (Array.isArray(cmds) && cmds.length > 0) return isCommandsClosed(cmds);
  return true;
}
function withSyncedGeometry(prev, next) {
  const points = next.points ?? [];
  const holes = next.holes ?? [];
  const derivedRect = points.length >= 3 ? getMinAreaRect(convertToSimplePoints(points)) : null;
  return {
    ...next,
    // 不变量 2：平滑标记与 points 等长，由 point.type 派生
    _penSmoothPoints: toSmoothFlags(points),
    // 不变量 1：命令流必须跟着点重算
    _pathContent: buildPathContent(points, holes, contourIsClosed(prev)),
    // 不变量 3：最小外接矩形纯由 points 派生
    rect: derivedRect ?? next.rect ?? prev?.rect ?? null
  };
}

// src/app/editor/business/contour/align.ts
function autoAlignAndSync(contours2) {
  const result = autoAlignContours(contours2);
  const synced = result.contours.map((contour, index) => {
    const prev = contours2[index];
    if (!prev || contour === prev) return contour;
    return withSyncedGeometry(prev, contour);
  });
  return { contours: synced, aligned: result.aligned, rotated: result.rotated, skipped: result.skipped };
}

// src/app/editor/business/contour/extract.ts
async function extractContoursIntoNode(args) {
  const { node, port, rows, reviewImagePath } = args;
  const params = args.params ?? defaultContourParams();
  const data = businessOf(node)?.contour;
  const frames = framesOf(data);
  if (!frames.length) return { kind: "no-source" };
  const pairPath = String(reviewImagePath ?? "").trim();
  const pairFrameIds = new Set(
    pairPath ? frames.filter((f) => f.source?.path === pairPath).map((f) => f.id) : frames.length === 1 ? [frames[0].id] : []
  );
  const alignMode = String(data?.alignMode ?? "auto") === "manual" ? "manual" : "auto";
  port.updateNode(node.id, (n) => setRun(n, { status: "running", done: 0, total: frames.length, startedAt: Date.now() }));
  port.updateNode(
    node.id,
    (n) => withBusiness(n, {
      contour: { ...businessOf(n)?.contour ?? {}, params, paramsKey: contourParamsFingerprint(params) }
    })
  );
  let totalContours = 0;
  let totalPaired = 0;
  let totalPreserved = 0;
  let totalSkipped = 0;
  let doneFrames = 0;
  let lastError = "";
  let firstActiveId = null;
  for (const frame of frames) {
    const frameId = frame.id;
    port.updateNode(node.id, (n) => withFramePatch(n, frameId, { status: "extracting", error: "" }));
    let objectUrl = "";
    try {
      objectUrl = await attachmentPreviewUrl(frame.source.path, frame.source.mimeType);
      const job = await buildHandoffJob({ image: objectUrl, name: frame.source.path }, 0);
      job.threshold = params.threshold;
      job.minArea = params.minArea;
      job.smoothingIterations = params.smoothingIterations;
      job.cornerDeg = params.cornerDeg;
      const contours2 = buildContoursFromMask(job);
      const imageWidth = Number(job.imgW || 0);
      const imageHeight = Number(job.imgH || 0);
      if (contours2.length === 0) {
        port.updateNode(
          node.id,
          (n) => withFrameContours(n, frameId, [], { status: "done", error: "", imageWidth, imageHeight, bindSummary: null, alignSummary: null })
        );
        doneFrames += 1;
        continue;
      }
      let nextContours = contours2;
      let summary = null;
      const isPairFrame = pairFrameIds.has(frameId);
      if (isPairFrame && Array.isArray(rows) && rows.length) {
        const binding = bindRowsToContours({
          rows,
          contours: contours2,
          imageWidth,
          imageHeight,
          // 重跑不抢占：已绑定的（含复制出来的继承绑定）一律不动
          preserveBound: true
        });
        nextContours = binding.contours;
        summary = bindSummaryOf(binding);
        totalPaired += binding.stats.paired;
        totalPreserved += binding.stats.preserved;
        totalSkipped += binding.skippedRids.length;
      }
      let alignSummary = null;
      if (alignMode === "auto" && nextContours.length) {
        const aligned = autoAlignAndSync(nextContours);
        nextContours = aligned.contours;
        alignSummary = { aligned: aligned.aligned, rotated: aligned.rotated, skipped: aligned.skipped };
      }
      port.updateNode(
        node.id,
        (n) => withFrameContours(n, frameId, nextContours, { status: "done", error: "", imageWidth, imageHeight, bindSummary: summary, alignSummary })
      );
      totalContours += nextContours.length;
      doneFrames += 1;
      if (!firstActiveId) firstActiveId = nextContours[0]?.id ?? null;
    } catch (reason) {
      const detail = reason instanceof Error ? reason.message : String(reason);
      lastError = detail;
      port.updateNode(node.id, (n) => withFramePatch(n, frameId, { status: "failed", error: detail }));
      port.updateNode(node.id, (n) => setRun(n, { status: "error", done: doneFrames, total: frames.length, error: detail }));
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
  }
  port.updateNode(node.id, (n) => {
    const cur = businessOf(n)?.contour;
    const alive = framesOf(cur).some((f) => (f.contours ?? []).some((c) => c.id === cur?.activeId));
    return withBusiness(n, {
      contour: {
        ...cur ?? {},
        activeId: alive ? cur?.activeId ?? null : firstActiveId,
        activeFrameId: framesOf(cur).some((f) => f.id === cur?.activeFrameId) ? cur?.activeFrameId ?? null : frames[0]?.id ?? null
      }
    });
  });
  if (lastError && doneFrames === 0) {
    port.updateNode(node.id, (n) => setRun(n, { status: "error", done: 0, total: frames.length, error: lastError }));
    return { kind: "failed", reason: lastError };
  }
  port.updateNode(node.id, (n) => setRun(n, { status: "ready", done: doneFrames, total: frames.length }));
  return { kind: "done", frames: doneFrames, contours: totalContours, paired: totalPaired, preserved: totalPreserved, skippedRows: totalSkipped };
}

// src/app/editor/business/flow/runners/contours.ts
registerTaskRunner("extract-contours", async (raw, ctx2) => {
  const task = raw;
  const nodes = ctx2.ops.getNodes();
  const connections = ctx2.ops.getConnections();
  const node = nodes.find((n) => n.id === task.targetNodeId);
  if (!node) return;
  const sources = collectInboundSources(nodes, connections, node.id, SOURCE_PRODUCERS);
  const rowSources = sources.filter((s) => s.sourceKind === "rows" || s.sourceKind === "dxf");
  const rows = rowSources.map((s) => {
    const payload = s.payload;
    return {
      rid: String(payload.rid ?? s.identity),
      c: (payload.c ?? []).slice(),
      ...Array.isArray(payload.box) && payload.box.length === 4 ? { box: payload.box } : {}
    };
  });
  const reviewNode = rowSources.length ? nodes.find((n) => n.id === rowSources[0].fromNodeId) : null;
  const reviewImagePath = String(
    businessOf(reviewNode ?? {})?.sync?.fromSha ?? ""
  );
  await extractContoursIntoNode({
    node,
    port: { updateNode: ctx2.updateNode },
    params: contourParamsOf(businessOf(node)?.contour),
    rows: rows.length ? rows : null,
    reviewImagePath
  });
});

// scripts/assert-flow-clear.ts
var pass = 0;
var fail = 0;
var ok = (n, c, extra) => {
  if (c) pass += 1;
  else {
    fail += 1;
    console.log(`  \u2717 ${n}${extra !== void 0 ? "  " + JSON.stringify(extra) : ""}`);
  }
};
var eq = (n, a, b) => ok(n, JSON.stringify(a) === JSON.stringify(b), { actual: a, expect: b });
{
  const idx = readFileSync("src/app/editor/business/flow/index.ts", "utf8");
  ok("A1 index \u5F15\u5165 layout deriver", /import "\.\/derivers\/layout"/.test(idx));
  ok("A2 index \u5F15\u5165 bom deriver", /import "\.\/derivers\/bom"/.test(idx));
}
var mkNode = (nodeType, business) => ({ id: "n1", nodeType, params: { business } });
var rowsSource = () => ({
  fromNodeId: "up",
  fromPort: "",
  /* ★ 2026-11-11 端口契约：源必须声明自己落在接收方的哪个入口，
     否则派生器按口筛时会认不出它（这正是端口契约的意义）。 */
  toPort: "rows",
  sourceKind: "rows",
  identity: "r1",
  payload: { rid: "r1", c: [] }
});
var ctx = { nodes: [], connections: [] };
{
  const withResult = mkNode("infinite-canvas.bom", {
    role: "bom",
    bom: { scheme: "A", at: 123, sourceCount: 40, items: [{ index: 1 }], anomalies: [], errors: [], stats: [] }
  });
  const r1 = deriveNode(withResult, [rowsSource()], ctx);
  ok("B1 \u6709\u4E0A\u6E38 \u2192 \u7ED3\u679C\u4E0D\u52A8", r1?.node === withResult);
  const r2 = deriveNode(withResult, [], ctx);
  const bom2 = r2?.node?.params?.business?.bom;
  eq("B2 \u65E0\u4E0A\u6E38 \u2192 at \u5F52\u96F6", bom2?.at, 0);
  eq("B3 \u65E0\u4E0A\u6E38 \u2192 items \u6E05\u7A7A", bom2?.items, []);
  ok("B4 \u65E0\u4E0A\u6E38 \u2192 \u4EA7\u751F\u4E86\u65B0\u8282\u70B9", r2?.node !== withResult);
  const alreadyEmpty = mkNode("infinite-canvas.bom", {
    role: "bom",
    bom: { scheme: "A", at: 0, sourceCount: 0, items: [], anomalies: [], errors: [], stats: [] }
  });
  const r3 = deriveNode(alreadyEmpty, [], ctx);
  ok("B5 \u5DF2\u6E05\u7A7A \u2192 \u540C\u4E00\u5F15\u7528\uFF08\u4E0D\u81EA\u6FC0\uFF09", r3?.node === alreadyEmpty);
}
{
  const n = mkNode("infinite-canvas.bom", {
    role: "bom",
    bom: { scheme: "A", at: 9, sourceCount: 1, items: [{}], anomalies: [], errors: [], stats: [] }
  });
  const r = deriveNode(n, [], ctx);
  const bom = r?.node?.params?.business?.bom;
  eq("C1 \u6E05\u7A7A\u540E\u4FDD\u7559 scheme=A", bom?.scheme, "A");
}
{
  const layoutNode = mkNode("infinite-canvas.nesting", {
    role: "nesting",
    layout: {
      params: { engine: "nestfab", binWidth: 1220 },
      containers: [],
      results: { \u73AF\u4FDD\u677F\u6750: { category: "\u73AF\u4FDD\u677F\u6750", sheets: 2 } }
    }
  });
  const partsSource = {
    fromNodeId: "up2",
    fromPort: "",
    toPort: "parts",
    sourceKind: "parts",
    identity: "p1",
    payload: {}
  };
  const r1 = deriveNode(layoutNode, [rowsSource()], ctx);
  const lay1 = r1?.node?.params?.business?.layout;
  eq("D1 \u53EA\u6709\u884C\u3001\u7F3A\u51E0\u4F55 \u2192 results \u6E05\u7A7A", lay1?.results, {});
  const r2 = deriveNode(layoutNode, [partsSource], ctx);
  const lay2 = r2?.node?.params?.business?.layout;
  eq("D2 \u53EA\u6709\u51E0\u4F55\u3001\u7F3A\u884C \u2192 results \u6E05\u7A7A", lay2?.results, {});
  const r2b = deriveNode(layoutNode, [rowsSource(), partsSource], ctx);
  ok("D2b \u884C + \u51E0\u4F55\u90FD\u5728 \u2192 \u7ED3\u679C\u4E0D\u52A8", r2b?.node === layoutNode);
  const r3 = deriveNode(layoutNode, [], ctx);
  const lay = r3?.node?.params?.business?.layout;
  eq("D3 \u65E0\u4E0A\u6E38 \u2192 results \u6E05\u7A7A", lay?.results, {});
  ok("D4 \u65E0\u4E0A\u6E38 \u2192 \u4EA7\u751F\u4E86\u65B0\u8282\u70B9", r3?.node !== layoutNode);
  const sheetSource = {
    fromNodeId: "up3",
    fromPort: "",
    toPort: "sheet",
    sourceKind: "rows",
    identity: "s1",
    payload: { rid: "s1", c: [] }
  };
  const r4 = deriveNode(layoutNode, [sheetSource, partsSource], ctx);
  const lay4 = r4?.node?.params?.business?.layout;
  eq("D5 \u7528\u6599\u8868\u63A5 sheet \u53E3 \u2192 \u4E0D\u7B97\u4E8C\u7EF4\u7684\u884C\uFF0Cresults \u6E05\u7A7A", lay4?.results, {});
  const withContainers = mkNode("infinite-canvas.nesting", {
    role: "nesting",
    layout: {
      params: { engine: "nestfab", binWidth: 1220 },
      containers: [{ points: [[0, 0], [100, 0], [100, 100]] }],
      results: { \u73AF\u4FDD\u677F\u6750: { category: "\u73AF\u4FDD\u677F\u6750", sheets: 2 } }
    }
  });
  const r5 = deriveNode(withContainers, [rowsSource()], ctx);
  ok("D6 \u6709\u884C + \u5BB9\u5668\u8F6E\u5ED3\uFF08\u672A\u8FDE\u51E0\u4F55\u53E3\uFF09\u2192 \u7ED3\u679C\u4E0D\u52A8", r5?.node === withContainers);
  const noGeo = mkNode("infinite-canvas.nesting", {
    role: "nesting",
    layout: {
      params: { engine: "nestfab", binWidth: 1220 },
      containers: [],
      results: { \u73AF\u4FDD\u677F\u6750: { category: "\u73AF\u4FDD\u677F\u6750", sheets: 2 } }
    }
  });
  const r6 = deriveNode(noGeo, [rowsSource()], ctx);
  const lay6 = r6?.node?.params?.business?.layout;
  eq("D7 \u6709\u884C\u3001\u4F46\u65E0\u51E0\u4F55\u4E14\u65E0\u5BB9\u5668 \u2192 results \u6E05\u7A7A", lay6?.results, {});
  const r7 = deriveNode(withContainers, [], ctx);
  const lay7 = r7?.node?.params?.business?.layout;
  eq("D8 \u65AD\u7EBF\u6E05\u7ED3\u679C\u65F6 containers \u4FDD\u7559", lay7?.containers?.length, 1);
  eq("D8b \u540C\u65F6 results \u88AB\u6E05\u7A7A", lay7?.results, {});
}
{
  const layoutNode = mkNode("infinite-canvas.nesting", {
    role: "nesting",
    layout: {
      params: { engine: "nestfab", binWidth: 1220 },
      containers: [{ points: [[0, 0]] }],
      results: { \u73AF\u4FDD\u677F\u6750: { category: "\u73AF\u4FDD\u677F\u6750" } }
    }
  });
  const r = deriveNode(layoutNode, [], ctx);
  const lay = r?.node?.params?.business?.layout;
  eq("E1 params \u4FDD\u7559", lay?.params?.engine, "nestfab");
  eq("E2 containers\uFF08\u7528\u6237\u624B\u753B\uFF09\u4FDD\u7559", (lay?.containers ?? []).length, 1);
  eq("E3 results \u5DF2\u6E05", Object.keys(lay?.results ?? {}).length, 0);
}
{
  ok("F1 bom \u6709 deriver", hasDeriver(mkNode("infinite-canvas.bom", {})));
  ok("F2 nesting \u6709 deriver", hasDeriver(mkNode("infinite-canvas.nesting", {})));
}
console.log(`
[\u65AD\u7EBF\u6E05\u9664] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
/*! Bundled license information:

react/cjs/react.production.js:
  (**
   * @license React
   * react.production.js
   *
   * Copyright (c) Meta Platforms, Inc. and affiliates.
   *
   * This source code is licensed under the MIT license found in the
   * LICENSE file in the root directory of this source tree.
   *)

react/cjs/react.development.js:
  (**
   * @license React
   * react.development.js
   *
   * Copyright (c) Meta Platforms, Inc. and affiliates.
   *
   * This source code is licensed under the MIT license found in the
   * LICENSE file in the root directory of this source tree.
   *)
*/
