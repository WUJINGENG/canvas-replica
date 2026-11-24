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

// scripts/assert-row-split.ts
import { readFileSync } from "node:fs";

// src/app/editor/nodes/table/tableModel.ts
var TABLE_MAX_COLUMNS = 200;
var TABLE_MAX_ROWS = 5e3;
var TABLE_MAX_CELL_CHARS = 2e4;
function rowKeyOf(nodeId, rowId) {
  return `${nodeId}|${rowId}`;
}
function rowKeyParse(key) {
  const s = String(key ?? "");
  const bar = s.indexOf("|");
  if (bar <= 0) return null;
  const nodeId = s.slice(0, bar);
  const rowId = s.slice(bar + 1);
  return nodeId && rowId ? { nodeId, rowId } : null;
}
function rowIdOf(src) {
  if (!src) return null;
  if (src.rowId) return src.rowId;
  return rowKeyParse(src.identity)?.rowId ?? null;
}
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
var USER_ROW_PREFIX = "r-1-";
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
  const normalizeCells = (cells2) => columns.map((_x, i) => String(cells2[i] ?? "").slice(0, TABLE_MAX_CELL_CHARS));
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
      identity: String(srcRaw.identity ?? ""),
      /*
       * ★ 2026-11-15：`rowId` 必须一起带出来。
       *   本函数一直是"挑字段"的写法 —— 上面注释就写着当年丢过 src/box 的教训。
       *   这次加语义字段 rowId 时我又漏了它：读一次就丢，
       *   判据退回比 identity 整串，等于白改（断言抓到）。
       *   规则：**src 加字段，这里必须同步加**，不许漏。
       */
      ...(srcRaw.rowId ?? "") !== "" ? { rowId: String(srcRaw.rowId) } : {}
    } : void 0;
    const originRaw = card.origin;
    const origin = originRaw && typeof originRaw === "object" ? {
      reviewNodeId: String(originRaw.reviewNodeId ?? ""),
      rid: String(originRaw.rid ?? "")
    } : void 0;
    const touchedRaw = card.touched;
    const touched = Array.isArray(touchedRaw) ? touchedRaw.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n >= 0) : void 0;
    rowCards.push({
      rid,
      c: normalizeCells(Array.isArray(o.c) ? o.c : []),
      ...box ? { box } : {},
      ...touched && touched.length ? { touched } : {},
      /* ★ 2026-11-24 拆分来源（同上，挑字段写法必须同步加）*/
      ...typeof card.splitOf === "string" && card.splitOf.trim() ? { splitOf: card.splitOf.trim() } : {},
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
  contours: contours3,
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
  const geo = contours3.map((c) => {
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
    const row2 = new Array(n).fill(0);
    for (let j = 0; j < n; j++) {
      if (i < P && j < C) {
        const hit = cand[i].find((x) => x.j === j);
        row2[j] = hit ? hit.cost : PAIR_DEFAULTS.unpairedCost;
      } else if (i < P) {
        row2[j] = PAIR_DEFAULTS.unpairedCost;
      }
    }
    matrix.push(row2);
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
  if (parts.length === contours3.length && parts.some((p) => !p.bbox)) {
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
  const unpairedContourIds = contours3.filter((c) => !claimed.has(c.id)).map((c) => c.id);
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

// src/app/editor/business/rowParts.ts
var cell = (row2, col) => String(row2.c?.[col] ?? "").trim();
var sameIdentityCells = (a, b) => cell(a, COL.name) === cell(b, COL.name) && cell(a, COL.subPart) === cell(b, COL.subPart) && cell(a, COL.size) === cell(b, COL.size);
var boxKeyOf = (row2) => {
  const box = normalizeBox2(row2.box);
  return box ? box.join(",") : "";
};
var isUserMadeRow = (row2) => row2.rid.startsWith(USER_ROW_PREFIX) || (rowIdOf(row2.src) ?? "").startsWith(USER_ROW_PREFIX);
function rowPartsOf(rows) {
  const byRid = new Map(rows.map((r) => [r.rid, r]));
  const out = /* @__PURE__ */ new Map();
  const earlier = [];
  for (const row2 of rows) {
    const own = { partKey: row2.rid, inferred: false };
    let info = own;
    const splitOf = String(row2.splitOf ?? "").trim();
    if (splitOf && splitOf !== row2.rid) {
      const root = byRid.get(splitOf);
      if (root) {
        info = sameIdentityCells(row2, root) ? { partKey: out.get(root.rid)?.partKey ?? root.rid, inferred: false } : own;
      } else {
        const sibling = earlier.find((r) => String(r.splitOf ?? "") === splitOf);
        info = !sibling || sameIdentityCells(row2, sibling) ? { partKey: splitOf, inferred: false } : own;
      }
    } else if (!splitOf && isUserMadeRow(row2)) {
      const key = boxKeyOf(row2);
      const twin = key ? earlier.find((r) => boxKeyOf(r) === key && cell(r, COL.subPart) === cell(row2, COL.subPart) && cell(r, COL.size) === cell(row2, COL.size)) : void 0;
      if (twin) info = { partKey: out.get(twin.rid)?.partKey ?? twin.rid, inferred: true };
    }
    out.set(row2.rid, info);
    earlier.push(row2);
  }
  return out;
}
function mergePartRows(rows) {
  const order = [];
  const groups = /* @__PURE__ */ new Map();
  for (const r of rows) {
    const key = String(r.partKey || r.rid);
    const list = groups.get(key);
    if (list) list.push(r);
    else {
      groups.set(key, [r]);
      order.push(key);
    }
  }
  return order.map((partKey) => {
    const members = groups.get(partKey);
    const rep = members.find((r) => r.rid === partKey) ?? members[0];
    const qtys = members.map((r) => parseQty(r.c?.[COL.qty]));
    const total = qtys.reduce((a, b) => a + b, 0);
    const box = (normalizeBox2(rep.box) ? rep : members.find((r) => normalizeBox2(r.box)))?.box;
    const c = (rep.c ?? []).slice();
    if (members.length > 1) c[COL.qty] = String(total);
    return {
      partKey,
      row: { rid: partKey, c, ...box ? { box } : {}, partKey },
      rows: members,
      qtys,
      total,
      inferred: members.some((r) => r.partInferred)
    };
  });
}
function findPart(parts, rid) {
  const id = String(rid ?? "").trim();
  if (!id) return null;
  return parts.find((p) => p.partKey === id) ?? parts.find((p) => p.rows.some((r) => r.rid === id)) ?? null;
}
function partBreakdownText(part) {
  if (part.rows.length <= 1) return "";
  return `\xD7${part.total}\uFF08${part.qtys.join("+")}\uFF0C\u5171 ${part.rows.length} \u884C\uFF09`;
}
function splitCopyOf(source, rows, rid) {
  const partKey = rowPartsOf(rows).get(source.rid)?.partKey ?? source.rid;
  const copy = { ...source, rid, c: [...source.c], splitOf: partKey };
  delete copy.src;
  return copy;
}

// src/app/editor/business/contour/algo/d3-contour-lite.ts
var e10 = Math.sqrt(50);
var e5 = Math.sqrt(10);
var e2 = Math.sqrt(2);

// src/app/editor/business/contour/algo/autoFillRun.ts
function rowToPart(row2, bbox, idx, unit = "cm", rowId = "") {
  const r = Array.isArray(row2) ? row2 : [];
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
  return (Array.isArray(rows) ? rows : []).map((row2, i) => rowToPart(row2, boxes?.[i], i, unit, rowIds?.[i] || ""));
}
function buildFillRows({ jobId, parts, contours: contours3, imageW, imageH, lockedIds }) {
  const locked = lockedIds || new Set(contours3.filter((c) => c.locked).map((c) => c.id));
  const { rows: paired, unpairedContourIds } = pairPartsToContours({ parts, contours: contours3, imageW, imageH });
  const rows = paired.map((p, i) => {
    const row2 = {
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
    let note = noteOf(row2);
    if (p.aspectMismatch && p.contourId && !p.conflict) {
      note = { text: "\u8F6E\u5ED3\u4E0E\u5C3A\u5BF8\u6BD4\u4F8B\u4E0D\u7B26\uFF0C\u8BF7\u6838\u5BF9\u914D\u5BF9", warn: true };
    }
    row2.sizeHint = note.text === "\u2713" ? "" : note.text;
    return row2;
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
function noteOf(row2) {
  if (!row2) return { text: "", warn: false };
  if (row2.conflict) return { text: "\u8F6E\u5ED3\u88AB\u62A2\u5360\uFF0C\u8BF7\u6539\u9009", warn: true };
  if (row2.how === "none") return { text: "\u672A\u914D\u5BF9", warn: true };
  if (row2.aspectMismatch) return { text: "\u8F6E\u5ED3\u4E0E\u5C3A\u5BF8\u6BD4\u4F8B\u4E0D\u7B26\uFF0C\u8BF7\u6838\u5BF9\u914D\u5BF9", warn: true };
  if (row2.how === "order") return { text: "\u6309\u987A\u5E8F\u914D\u5BF9", warn: false };
  if (row2.how === "partial") return { text: "\u90E8\u5206\u843D\u5728\u8F6E\u5ED3\u5185\uFF0C\u8BF7\u6838\u5BF9\u914D\u5BF9", warn: false };
  return { text: row2.how === "nearest" ? "\u5C31\u8FD1\u914D\u5BF9" : "\u2713", warn: false };
}

// src/app/editor/business/contour/algo/contourPipeline.ts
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

// src/app/editor/business/contour/row-binding.ts
var ROW_UNIT = "cm";
function hasUsableBox(row2) {
  return normalizeBox2(row2?.box) !== null;
}
function cellsOf(row2) {
  const cells2 = Array.isArray(row2.c) ? row2.c : [];
  const out = new Array(REVIEW_COLUMN_COUNT);
  for (let i = 0; i < REVIEW_COLUMN_COUNT; i += 1) {
    const v = cells2[i];
    out[i] = v === void 0 || v === null ? "" : String(v);
  }
  return out;
}
function boundRidOf(contour) {
  const rid = String(contour?.partRowId ?? "").trim();
  return rid || null;
}
function bindRowsToContours(input) {
  const allRows = (Array.isArray(input.rows) ? input.rows : []).filter(Boolean);
  const contours3 = Array.isArray(input.contours) ? input.contours : [];
  const preserveBound = input.preserveBound !== false;
  const rowParts = mergePartRows(allRows);
  const keptRows = [];
  const keptBoxes = [];
  const keptRids = [];
  const skippedRids = [];
  for (const part of rowParts) {
    if (!hasUsableBox(part.row)) {
      for (const r of part.rows) if (r.rid) skippedRids.push(String(r.rid));
      continue;
    }
    keptRows.push(cellsOf(part.row));
    keptBoxes.push(part.row.box);
    keptRids.push(String(part.partKey || ""));
  }
  const protectedIds = /* @__PURE__ */ new Set();
  const boundByContour = /* @__PURE__ */ new Map();
  for (const contour of contours3) {
    const rid = boundRidOf(contour);
    if (rid) boundByContour.set(contour.id, rid);
    if (contour.locked || preserveBound && rid) {
      protectedIds.add(contour.id);
    }
  }
  const emptyResult = {
    contours: contours3,
    pairs: [],
    preserved: [...boundByContour.entries()].map(([contourId, rid]) => ({ contourId, rid, how: "nearest" })),
    lockedSkipped: [],
    unpairedContourIds: contours3.map((c) => c.id),
    skippedRids,
    stats: {
      rows: allRows.length,
      parts: rowParts.length,
      withBox: keptRows.length,
      paired: 0,
      preserved: boundByContour.size,
      locked: 0
    }
  };
  if (!keptRows.length || !contours3.length) return emptyResult;
  const parts = rowsToParts({
    rows: keptRows,
    boxes: keptBoxes,
    rowIds: keptRids,
    unit: ROW_UNIT
  });
  const fill = buildFillRows({
    jobId: "",
    parts,
    contours: contours3,
    imageW: input.imageWidth,
    imageH: input.imageHeight,
    // 被保护的轮廓 → checked=false → applyItemsOf 里被过滤 → 完全不写补丁
    lockedIds: protectedIds
  });
  const items = applyItemsOf(fill.rows, ROW_UNIT);
  const patched = applyPatchItems([{ id: "", contours: contours3 }], items)[0].contours;
  const patchByContour = new Map(items.map((it) => [it.contourId, it.patch]));
  const pairs = [];
  const preserved = [];
  const lockedSkipped = [];
  for (const row2 of fill.rows) {
    if (!row2.contourId) continue;
    const rid = String(row2.rowId || "").trim();
    if (!rid) continue;
    const patch = patchByContour.get(row2.contourId);
    if (patch && String(patch.partRowId || "") === rid) {
      pairs.push({ contourId: row2.contourId, rid, how: row2.how });
      continue;
    }
    const existing = boundByContour.get(row2.contourId);
    if (existing) {
      preserved.push({ contourId: row2.contourId, rid: existing, how: row2.how });
    } else {
      lockedSkipped.push({ contourId: row2.contourId, rid, how: row2.how });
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
      parts: rowParts.length,
      withBox: keptRows.length,
      paired: pairs.length,
      preserved: preserved.length,
      locked: lockedSkipped.length
    }
  };
}
function bindingStateOf(contour, rows) {
  const rid = boundRidOf(contour);
  if (!rid) return { state: "unbound", row: null, part: null };
  const part = findPart(mergePartRows(Array.isArray(rows) ? rows : []), rid);
  return part ? { state: "ok", row: part.row, part } : { state: "stale", row: null, part: null };
}
function bindTotalOf(summary) {
  if (!summary) return 0;
  return typeof summary.parts === "number" ? summary.parts : summary.rows;
}

// src/app/editor/business/flow/source.ts
function inboundConnections(connections, nodeId) {
  return connections.filter((c) => c.to === nodeId);
}
function collectInboundSources(nodes, connections, nodeId, producers) {
  const ctx = { nodes, connections, producers };
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out = [];
  for (const conn2 of inboundConnections(connections, nodeId)) {
    const upstream = byId.get(conn2.from);
    if (!upstream) continue;
    const produce = producers.get(nodeTypeOf(upstream));
    if (!produce) continue;
    for (const source of produce(upstream, ctx)) {
      out.push({
        ...source,
        /*
         * ★ 2026-11-24 改为**来源自己的口优先**。
         *
         * 原来连线优先（`conn.fromPort || source.fromPort`）：
         *   直连时两者本来就一致，没问题；但**组线**不是 ——
         *   组卡是容器，没有自己的端口语义，用户画一条「组 → 下游」的线时
         *   `fromPort` 可能被标成 image（实测：组里图片产出的 rows 被标成 image，
         *   见 2026-11-24 的 KS1315 画布诊断 `b9d00224@image`）。
         *   于是「这份数据从哪个口出来」这个字段被污染成组线的口。
         *
         * 字段定义就是「从产出者哪个口出来」→ 必须由产出者说了算。
         * 目前没有任何代码读取 FlowSource.fromPort（读 .fromPort 的地方
         * 全是 ConnectionModel / 画线 UI），所以这个修正不改变现有行为，
         * 只是把契约修回自洽，避免以后有人读它时被组线误导。
         */
        fromPort: String(source.fromPort || conn2.fromPort || ""),
        // 落在接收方的哪个入口（端口契约据此过滤）
        toPort: String(conn2.toPort ?? "")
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
function sourcesOfPorts(sources, portIds) {
  const wanted = new Set(portIds);
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const s of sources) {
    if (!wanted.has(String(s.toPort ?? ""))) continue;
    const key = `${s.fromNodeId}|${s.sourceKind}|${s.identity}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}
function sourcesAtPorts(nodes, connections, nodeId, producers, portIds) {
  return sourcesOfPorts(collectInboundSources(nodes, connections, nodeId, producers), portIds);
}
var LAYOUT_ROW_PORTS = ["rows", "sheet"];
function nodeTypeOf(node) {
  return String(node.nodeType || "").split(".").pop() ?? "";
}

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

// src/app/editor/business/businessFlow.ts
var FUTURE_NODE_TYPES = {
  contour: BUSINESS_NODE_TYPES.contour,
  nesting: BUSINESS_NODE_TYPES.nesting,
  costing: "infinite-canvas.costing",
  bom: "infinite-canvas.bom"
};
var BUSINESS_ROLE_OF_TYPE = {
  [BUSINESS_NODE_TYPES.productImage]: "product",
  [BUSINESS_NODE_TYPES.templateImage]: "template",
  [BUSINESS_NODE_TYPES.dxf]: "dxf",
  [BUSINESS_NODE_TYPES.review]: "review",
  [BUSINESS_NODE_TYPES.sheet]: "sheet",
  [FUTURE_NODE_TYPES.contour]: "contour",
  [FUTURE_NODE_TYPES.nesting]: "nesting",
  /** 变换：改规格/尺寸/单价/利用率，下游只有 BOM（用户 2026-11-10 定稿） */
  [BUSINESS_NODE_TYPES.transform]: "transform",
  /**
   * ★ 2026-11-17 补漏：`BusinessRole` 声明了 `bom`、`BUSINESS_FLOW` 里也有 `Bom → []`，
   *   但这张映射表当初漏了 bom —— 后果是 `businessRoleOfType(bom)` 返回 null，
   *   BOM 卡被判成"非业务节点"：不能打组、不参与业务判定、连线契约也不校验它。
   *   （由「BOM 是终点没有下游，但两张 BOM 打组完全合理」这条口径测出来的。）
   */
  [FUTURE_NODE_TYPES.bom]: "bom"
};
var BUSINESS_FLOW = {
  [BUSINESS_NODE_TYPES.productImage]: [BUSINESS_NODE_TYPES.templateImage, BUSINESS_NODE_TYPES.dxf],
  [BUSINESS_NODE_TYPES.templateImage]: [BUSINESS_NODE_TYPES.review, FUTURE_NODE_TYPES.contour],
  /**
   * DXF 的下游。
   *
   * ★2026-11-14 撤销一次错误改动：这里曾补过 `contour`，**已退回**。
   *   理由见 contourNodes.tsx 的注释 —— DXF 连到轮廓卡在代码链路上不建帧、
   *   不产轮廓、也不影响绑定，给它开路只会多一条"连上但什么都不发生"的死路。
   *   本项目最忌讳的就是这种：用户连了线、界面没报错、数据却没动。
   */
  [BUSINESS_NODE_TYPES.dxf]: [BUSINESS_NODE_TYPES.review, FUTURE_NODE_TYPES.nesting],
  /**
   * ★ 2026-11-09 用户口径：**核对表也要能直连排版**。
   *   源项目是 Review → [Contour, Sheet]（排版只从用料表来）；
   *   本项目的业务流是「DXF/轮廓 都过核对表，再由核对表把 分类+数量 交给排版」，
   *   所以把 nesting 加进核对表的下游。
   */
  [BUSINESS_NODE_TYPES.review]: [FUTURE_NODE_TYPES.contour, BUSINESS_NODE_TYPES.sheet, FUTURE_NODE_TYPES.nesting],
  /**
   * ★ 2026-11-10 用户定稿：**用料表不再是排版的上游**。
   *   依据（代码本来就是这样，只是连线没摆对）：queries.ts:273-278
   *     「数据（分类/名称/尺寸/数量/行身份）来自核对表的行；几何来自 DXF 或轮廓」
   *     —— layoutModelOf 根本不读用料表。
   *   用料表的下游只有 BOM（将来加「变换」后是 变换 → BOM）。
   */
  /*
   * 用料表的下游：变换 / BOM / **排版**。
   * ★ 排版是 2026-11-11 补回来的 —— 原先只剩 [transform, bom]：
   *   做「用料表→变换→BOM」那条链时把 nesting 覆盖掉了（不是新增，是替换），
   *   结果从用料表拉线到空白处，菜单里根本不出现「排版」，用户接不上一维排版的数据源。
   *
   * ⚠ 这里只修「菜单给不给建」；「数据进哪个口」由节点声明的 ports 契约管
   *   （见 register.ts 的 BusinessPortSemantics）。
   */
  [BUSINESS_NODE_TYPES.sheet]: [
    BUSINESS_NODE_TYPES.transform,
    FUTURE_NODE_TYPES.bom,
    FUTURE_NODE_TYPES.nesting,
    /**
     * ★ 2026-11-14 补：用料表 → **轮廓**。
     *
     * 用户原话："端口只有核对表，但是连核对表也能实现，语义模糊"。
     * 实际是两处不一致：
     *   · 轮廓卡的 rows 口 accepts 只写 review（拉线吸附时用料表没候选）
     *   · 这里用料表的下游又没有 contour（下拉菜单里根本不给建这条线）
     * 而轮廓卡读行看的是 `sourceKind === "rows"`（contour.ts:60 起），
     * 核对表与用料表产的是**同一套 12 列行** → 数据侧本来就通，只是声明挡住了。
     *
     * 为什么必须允许：用料表 = 多张核对表的汇总，占位规划/矩形轮廓直接从汇总走
     * 才不用一张张核对表去连（用户 2026-11-14 要的"用料表直接自动创建矩形轮廓"）。
     */
    FUTURE_NODE_TYPES.contour
  ],
  /**
   * ★ 2026-11-10 用户定稿：变换 → BOM。
   *   变换的输出是与用料表**同构的 12 列行**（bomNodes.tsx 注释：
   *   「BOM 输入允许来自用料表 或 变换，同一套 12 列行契约，下游不用关心是谁」），
   *   所以 BOM 卡一行都不用改。
   *   用料表仍然可以直连 BOM（保留两条路）。
   */
  [BUSINESS_NODE_TYPES.transform]: [FUTURE_NODE_TYPES.bom],
  /**
   * ⚠ 这一条是**我们新增**，源项目 BUSINESS_FLOW 里没有 Contour 作为 key。
   * 理由（合理但是推断，不是抄）：轮廓的产物是排版/算料的输入。
   * 用户尚未裁定要不要留（已上报）；留着不会造成错误行为（nesting 未注册 → 菜单过滤掉），
   * 但**不能假装它是源项目口径**，所以在这里明写。
   */
  [FUTURE_NODE_TYPES.contour]: [FUTURE_NODE_TYPES.nesting],
  /**
   * ★ 2026-11-10 用户定稿：排版 → 变换（**利用率注入链首**）。
   *
   * 这里原本是"排版直连 BOM 的中间状态"，注释写着"等变换节点建好就改成指向变换，
   * 利用率注入的唯一入口是变换节点（甲方案）" —— 变换节点已建好，按定稿落地。
   *
   * 数据怎么走（用户 2026-11-10 第二轮确认「反写利用率属于变换一种」）：
   *   排版产出「每类物料的材料利用率」→（见 flow/producers.ts 的 nestingProducer）
   *   → 变换自动变成 setUtil 操作 → BOM。
   *   不再跨节点改用料表：断线即失效、每一类可单独撤销、上游不被污染。
   */
  [FUTURE_NODE_TYPES.nesting]: [BUSINESS_NODE_TYPES.transform],
  [FUTURE_NODE_TYPES.bom]: []
};

// src/app/editor/business/groupRules.ts
var GROUP_ROW_TOLERANCE = 24;
function groupOrderOf(members) {
  const rest = [...members].sort((a, b) => a.y - b.y || a.x - b.x || a.id.localeCompare(b.id));
  const out = [];
  while (rest.length) {
    const rowTop = rest[0].y;
    let take = 1;
    while (take < rest.length && rest[take].y - rowTop <= GROUP_ROW_TOLERANCE) take += 1;
    out.push(...rest.splice(0, take).sort((a, b) => a.x - b.x || a.y - b.y || a.id.localeCompare(b.id)));
  }
  return out;
}

// src/app/editor/business/layout/metrics.ts
var NUL = String.fromCharCode(0);
function utilIdentityKey(category, name, desc) {
  return `${String(category ?? "").trim()}${NUL}${String(name ?? "").trim()}${NUL}${String(desc ?? "").trim()}`;
}
function plateHasParts(p) {
  return Number(p.items) > 0 || Number(p.partAreaMm2) > 0;
}
function lastSheetOf(plates) {
  const list = plates ?? [];
  const used = list.map((p, pos) => ({ p, pos })).filter(({ p }) => plateHasParts(p));
  if (!used.length) return { ok: false, reason: "\u7ED3\u679C\u91CC\u6CA1\u6709\u6392\u4E86\u4EF6\u7684\u677F" };
  if (used.length === 1) return { ok: true, pos: used[0].pos };
  const flagged = used.filter(({ p }) => p.isLast === true && Number.isFinite(p.nestOrder));
  if (flagged.length === 1) return { ok: true, pos: flagged[0].pos };
  if (flagged.length > 1) return { ok: false, reason: "\u7ED3\u679C\u91CC\u6807\u4E86\u4E0D\u6B62\u4E00\u5F20\u6700\u540E\u4E00\u5F20\uFF0C\u6570\u636E\u5F02\u5E38\uFF0C\u8BF7\u91CD\u6392" };
  return { ok: false, reason: "\u8FD9\u4EFD\u6392\u7248\u7ED3\u679C\u6CA1\u6709 NestFab \u5B9E\u9645\u51FA\u677F\u987A\u5E8F\uFF08\u65E7\u7ED3\u679C\uFF09\uFF0C\u5206\u4E0D\u51FA\u54EA\u5F20\u6CA1\u6392\u6EE1\uFF0C\u8BF7\u91CD\u6392" };
}
function sheetNoOf(p, i = 0) {
  if (p && Number.isFinite(Number(p.nestOrder))) return Number(p.nestOrder);
  if (p && Number.isFinite(Number(p.index))) return Number(p.index);
  return i + 1;
}

// src/app/editor/business/layout/wood1d.ts
var DEFAULT_STOCK_CM = 200;
var DEFAULT_KERF_MM = 3;
var num = (v) => {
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
function splitSize(size) {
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
    const row2 = rows[i];
    if (!Array.isArray(row2)) continue;
    if (safeString(row2[SHEET_CATEGORY]) !== "\u6728\u65B9") continue;
    const seg = splitSize(safeString(row2[SHEET_SIZE]));
    const lenCm = num(seg[0]);
    const qty = num(row2[SHEET_QTY]);
    if (!(lenCm > 0) || !(qty > 0)) continue;
    const widthMm = num(seg[1]) * 10;
    const heightMm = num(seg[2]) * 10;
    const stockMm = remarkStockMm(safeString(row2[SHEET_REMARK]));
    const key = `${stockMm}*${widthMm}*${heightMm}`;
    const desc = key;
    if (!map.has(key)) {
      map.set(key, {
        key,
        desc,
        /* 显示名用原始「名称」（落叶松3.7×3.7），用户认这个 */
        name: safeString(row2[SHEET_NAME]),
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
    g.lines.push({ lenCm, qty, util: num(row2[SHEET_UTIL]) });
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
  const n = num(qty) * (sets > 0 ? sets : 1);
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
  const net = num(netQty);
  const target = num(targetQty);
  if (!(net > 0)) return { ok: false, reason: "\u8BE5\u89C4\u683C\u51C0\u7528\u91CF\u4E3A 0\uFF0C\u7B97\u4E0D\u51FA\u5229\u7528\u7387" };
  if (!(target > 0)) return { ok: false, reason: "\u6392\u7248\u7528\u91CF\u5FC5\u987B\u5927\u4E8E 0" };
  const util = net / target;
  if (!(util > 0)) return { ok: false, reason: "\u7B97\u4E0D\u51FA\u6709\u6548\u5229\u7528\u7387" };
  return { ok: true, util };
}
function woodActualQtyPerSet(lines, stockCm) {
  if (!(stockCm > 0)) return 0;
  return lines.reduce((s, l) => {
    const net = num(l.lenCm) * num(l.qty) / stockCm;
    return s + net / (num(l.util) > 0 ? num(l.util) : 1);
  }, 0);
}
function woodActualWeightedQtyPerSet(lines, stockCm) {
  if (!(stockCm > 0)) return 0;
  return lines.reduce((s, l) => {
    const net = num(l.lenCm) * num(l.qty) / stockCm;
    const u = num(l.util) > 0 ? num(l.util) : 1;
    return s + net / u * u;
  }, 0);
}
function woodAvgUtil(lines) {
  let sum = 0;
  let n = 0;
  for (const l of lines) {
    const q = num(l.qty);
    const u = num(l.util);
    if (q > 0 && u > 0) {
      sum += u;
      n += 1;
    }
  }
  return n > 0 ? sum / n : 0;
}
function layoutWood(groups, sets, kerfMm = DEFAULT_KERF_MM) {
  const kerfCm = num(kerfMm) / 10;
  const nSets = num(sets) > 0 ? num(sets) : 1;
  const out = [];
  for (const g of groups) {
    const { stocks, oversizeCount } = packGroup(g.parts, nSets, g.stockCm, kerfCm);
    const totalStockCm = stocks.length * g.stockCm;
    const usedLengthCm = stocks.reduce((n, s) => n + s.used, 0);
    const layoutQtyPerSet = stocks.length / nSets;
    const actualQtyPerSet = woodActualQtyPerSet(g.lines, g.stockCm);
    const weightedQtyPerSet = woodActualWeightedQtyPerSet(g.lines, g.stockCm);
    const avgUtil = woodAvgUtil(g.lines);
    const solved = solveUtilization(weightedQtyPerSet, layoutQtyPerSet);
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
var num2 = (v) => {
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
function splitSize2(size) {
  return String(size ?? "").replace(/\s/g, "").split(/[*×/]/);
}
function netUsageOf(kind, row2, ph) {
  const seg = splitSize2(String(row2[COL.size] ?? ""));
  const lenCm = num2(seg[0]);
  const widCm = num2(seg[1]);
  const qty = num2(row2[COL.qty]);
  if (!(qty > 0)) return 0;
  if (kind === "wood") {
    if (!(lenCm > 0) || !(ph.woodLengthDiv > 0)) return 0;
    return lenCm * qty / ph.woodLengthDiv;
  }
  if (kind === "generic") return qty;
  if (!(lenCm > 0) || !(widCm > 0)) return 0;
  return lenCm * widCm * qty / 1e4;
}
function actualUsageOf(kind, row2, ph) {
  const net = netUsageOf(kind, row2, ph);
  if (!(net > 0)) return 0;
  const u = num2(row2[COL.utilization]);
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
function materialDescOf(kind, row2, ph) {
  const seg = splitSize2(String(row2[COL.size] ?? ""));
  const widCm = num2(seg[1]);
  const thickCm = num2(seg[2]);
  if (kind === "board") {
    const nameStr = String(row2[COL.name] ?? "");
    const withUnit = [...nameStr.matchAll(/(\d+(?:\.\d+)?)\s*(?:mm|毫米|厘(?!米))/gi)];
    const thick = withUnit.length ? parseFloat(withUnit[withUnit.length - 1][1] ?? "0") || 0 : parseFloat(nameStr.match(/\d+(\.\d+)?/)?.[0] ?? "") || 0;
    return [ph.v1, ph.v2, thick].filter((x) => String(x ?? "") !== "").join("*");
  }
  if (kind === "sponge") return `2000*${ph.v1}*${thickCm * 10}`;
  if (kind === "wood") return `${ph.v1}*${widthOrZero(widCm) * 10}*${thickCm * 10}`;
  return String(ph.text ?? "").trim();
}
function widthOrZero(w) {
  return Number.isFinite(w) ? w : 0;
}

// src/app/editor/business/layout/util2d.ts
var num3 = (v) => {
  const n = parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};
function placeholdersOfRow(category, row2, sheetSpec) {
  const p = parseRemarkParams(String(row2[COL.remark] ?? ""), category);
  const ph = placeholdersOf(p.v1, p.v2);
  const L = num3(sheetSpec?.lengthMm);
  const W = num3(sheetSpec?.widthMm);
  if (materialKindOf(category) === "board" && L > 0 && W > 0) return { ...ph, boardCoeff: L * W / 1e6 };
  return ph;
}
function actualUsageSumOf(category, rows, sheetSpec) {
  const kind = materialKindOf(category);
  let sum = 0;
  for (const row2 of rows) sum += actualUsageOf(kind, row2, placeholdersOfRow(category, row2, sheetSpec));
  return sum;
}
function actualUsageWeightedSumOf(category, rows, sheetSpec) {
  const kind = materialKindOf(category);
  let sum = 0;
  for (const row2 of rows) {
    const actual = actualUsageOf(kind, row2, placeholdersOfRow(category, row2, sheetSpec));
    if (!(actual > 0)) continue;
    const u = num3(row2[COL.utilization]);
    sum += actual * (u > 0 ? u : 1);
  }
  return sum;
}
function solveUtilization2D(input) {
  const rows = input.rows ?? [];
  const actualSum = actualUsageSumOf(input.category, rows, input.sheetSpec);
  if (!(actualSum > 0)) {
    return { ok: false, reason: "\u8BE5\u6876\u51C0\u7528\u91CF\u4E3A 0\uFF08\u5C3A\u5BF8\u7F3A\u5BBD/\u7F3A\u957F\u6216\u6570\u91CF\u4E3A 0\uFF09\uFF0C\u7B97\u4E0D\u51FA\u5229\u7528\u7387", actualSum };
  }
  const consume = num3(input.usage?.value);
  if (!(consume > 0)) {
    return { ok: false, reason: "\u6392\u7248\u7528\u91CF\u4E3A 0\uFF08\u62FF\u4E0D\u5230\u5F20\u6570/\u957F\u5EA6/\u9762\u79EF\uFF09\uFF0C\u7B97\u4E0D\u51FA\u5229\u7528\u7387", actualSum };
  }
  const missingUtilRows = [];
  rows.forEach((row2, i) => {
    if (!(num3(row2[COL.utilization]) > 0)) missingUtilRows.push(i + 1);
  });
  if (missingUtilRows.length) {
    const n = missingUtilRows.length;
    const where = missingUtilRows.length <= 6 ? `\u7B2C ${missingUtilRows.join("\u3001")} \u884C` : `\u7B2C ${missingUtilRows.slice(0, 6).join("\u3001")} \u884C\u7B49 ${n} \u884C`;
    return {
      ok: false,
      reason: `\u6838\u5BF9\u8868\u6709 ${n} \u884C\u6CA1\u586B\u300C\u5229\u7528\u7387\u300D\uFF08${where}\uFF09\uFF1A\u53CD\u5199\u5229\u7528\u7387\u8981\u5148\u6709\u539F\u5229\u7528\u7387\u4F5C\u4F9D\u636E\uFF0C\u8BF7\u5148\u8865\u9F50\u518D\u6392\u7248`,
      actualSum,
      needsUtilInput: true,
      missingUtilRows
    };
  }
  const weightedSum = actualUsageWeightedSumOf(input.category, rows, input.sheetSpec);
  const util = weightedSum / consume;
  if (!(util > 0)) return { ok: false, reason: "\u7B97\u4E0D\u51FA\u6709\u6548\u5229\u7528\u7387", actualSum };
  return { ok: true, util, actualSum };
}

// src/app/editor/business/layout/usage.ts
var HIDE_BASE = 825;
var HIDE_VERSION_SCALE = 10;
var M2_TO_SF = 10.76;
var fail = (reason) => ({ ok: false, reason });
function sheetsSpan(input) {
  const L = Number(input.plateL) || 0;
  if (!(L > 0)) return "\u7ED3\u679C\u91CC\u6CA1\u6709\u677F\u957F\uFF08costproPlateL\uFF09\uFF0C\u662F\u65E7\u7ED3\u679C\uFF0C\u8BF7\u91CD\u6392";
  const n = Number(input.sheets) || input.plates.length || 0;
  if (!(n > 0)) return "\u7ED3\u679C\u91CC\u6CA1\u6709\u7528\u677F\u5F20\u6570\uFF0C\u8BF7\u91CD\u6392";
  const lastUsed = input.plates.length ? Number(input.plates[input.plates.length - 1].usedMm) || 0 : 0;
  return { n, L, lastUsed };
}
function hideUsage(input) {
  if (input.mode !== "sheets") return fail("\u5934\u5C42\u725B\u76AE\u8981\u6309\u76AE\u5F20\uFF08\u677F\u6750\u6A21\u5F0F\uFF09\u6392\u7248\u624D\u80FD\u7B97 SF \u7528\u91CF\uFF0C\u8FD9\u4EFD\u7ED3\u679C\u662F\u5377\u6750\u6A21\u5F0F");
  const version = Number(input.hideVersion) || 0;
  if (!(version > 0)) return fail("\u5907\u6CE8\u91CC\u62FF\u4E0D\u5230\u725B\u76AE\u7248\u672C\u6570\uFF08\u5982 (95)\uFF09");
  const used = input.plates.filter(plateHasParts);
  if (!used.length) return fail("\u7ED3\u679C\u91CC\u6CA1\u6709\u6392\u4E86\u4EF6\u7684\u76AE\uFF08\u7F3A\u9010\u5F20\u6570\u636E costproPlates\uFF09\uFF0C\u8BF7\u91CD\u6392");
  const last = lastSheetOf(input.plates);
  if (!last.ok) return fail(last.reason);
  const lastPlate = input.plates[last.pos];
  const noArea = used.filter((p) => p !== lastPlate && !(Number(p.sheetAreaMm2) > 0));
  if (noArea.length) {
    return fail(`\u7B2C ${noArea.map((p) => sheetNoOf(p)).join("\u3001")} \u5F20\u76AE\u7F3A\u771F\u5B9E\u9762\u79EF\uFF08sheetAreaMm2\uFF09\uFF0C\u662F\u65E7\u7ED3\u679C\uFF0C\u8BF7\u91CD\u6392`);
  }
  const lastFill = Number(lastPlate.fillDensity) || 0;
  const lastPartM2 = (Number(lastPlate.partAreaMm2) || 0) / 1e6;
  if (!(lastFill > 0) || !(lastPartM2 > 0)) {
    return fail(`\u6700\u540E\u4E00\u5F20\uFF08\u7B2C ${sheetNoOf(lastPlate)} \u5F20\uFF09\u7F3A\u96F6\u4EF6\u9762\u79EF\u6216\u586B\u5145\u5BC6\u5EA6\uFF0C\u8BF7\u91CD\u6392`);
  }
  const full = HIDE_BASE / (version * HIDE_VERSION_SCALE);
  let sum = 0;
  const parts = [...used].sort((a, b) => sheetNoOf(a) - sheetNoOf(b)).map((p) => {
    if (p === lastPlate) {
      sum += lastPartM2 * M2_TO_SF / full / (lastFill / 100);
      return `#${sheetNoOf(p)} \u96F6\u4EF6${lastPartM2.toFixed(3)}m\xB2\xF7\u5BC6\u5EA6${lastFill.toFixed(1)}%\uFF08\u6CA1\u6392\u6EE1\xB7\u6700\u540E\u4E00\u5F20\uFF09`;
    }
    const areaM22 = Number(p.sheetAreaMm2) / 1e6;
    sum += areaM22 * M2_TO_SF / full;
    return `#${sheetNoOf(p)} \u6574\u5F20${areaM22.toFixed(3)}m\xB2\uFF08\u6EE1\u76AE\uFF09`;
  });
  const skipped = input.plates.length - used.length;
  return {
    ok: true,
    value: sum,
    unit: "SF",
    formula: `\u725B\u76AE\u9010\u5F20\uFF08\u6EE1\u76AE=\u6574\u5F20\u9762\u79EF\uFF0C\u6CA1\u6392\u6EE1=\u96F6\u4EF6\u9762\u79EF\xF7\u586B\u5145\u5BC6\u5EA6\uFF09\uFF1A\u7248\u672C\u6570 ${version}\uFF5C\u6EE1\u76AE\u5F53\u91CF ${full.toFixed(4)}\uFF5C${parts.join(" ")}` + (skipped > 0 ? `\uFF5C\u53E6\u6709 ${skipped} \u5F20\u76AE\u6CA1\u6392\u4EF6\uFF0C\u4E0D\u8BA1` : "")
  };
}
function stripLengthUsage(input) {
  if (input.mode === "strip") {
    const usedMm2 = Number(input.stripUsedMm) || 0;
    if (!(usedMm2 > 0)) return fail("\u5377\u6750\u7ED3\u679C\u91CC\u6CA1\u6709\u6392\u7248\u957F\u5EA6\uFF08strip_width\uFF09\uFF0C\u8BF7\u91CD\u6392");
    return {
      ok: true,
      value: usedMm2 / 1e3,
      unit: "\u7C73",
      formula: `${input.category} \u5377\u6750\u6392\u7248\u957F\u5EA6 ${Math.round(usedMm2)} mm \u2192 ${(usedMm2 / 1e3).toFixed(3)} \u7C73\uFF08\xF71000 \u662F\u6BEB\u7C73\u6362\u7C73\uFF0C\u4E0D\u662F\u5BBD\u5E45\uFF1B\u5BBD\u5E45\u4E0D\u53C2\u4E0E\uFF09`
    };
  }
  const span = sheetsSpan(input);
  if (typeof span === "string") return fail(span);
  const usedMm = (span.n - 1) * span.L + span.lastUsed;
  if (!(usedMm > 0)) return fail("\u677F\u6750\u6A21\u5F0F\u7ED3\u679C\u91CC\u6392\u7248\u957F\u5EA6\u4E3A 0\uFF0C\u8BF7\u91CD\u6392");
  return {
    ok: true,
    value: usedMm / 1e3,
    unit: "\u7C73",
    formula: `${input.category} \u56FA\u5B9A\u677F\u6750 ${span.n} \u5F20 \xD7 \u677F\u957F ${Math.round(span.L)} mm\uFF08\u672B\u5F20\u5B9E\u6392 ${Math.round(span.lastUsed)} mm\uFF09 = ${Math.round(usedMm)} mm \u2192 ${(usedMm / 1e3).toFixed(3)} \u7C73\uFF08\xF71000 \u662F\u6BEB\u7C73\u6362\u7C73\uFF0C\u4E0D\u662F\u5BBD\u5E45\uFF1B\u5BBD\u5E45\u4E0D\u53C2\u4E0E\uFF09`
  };
}
function sheetCountUsage(input) {
  if (input.mode === "strip") {
    return fail(`\u6309\u5377\u6750\u6A21\u5F0F\u6392\u7684\u7ED3\u679C\u7528\u91CF\u5355\u4F4D\u662F\u7C73\uFF0C\u548C\u300C${input.category}\u300D\u7684\u91C7\u8D2D\u5355\u4F4D\u300C\u5F20\u300D\u5BF9\u4E0D\u4E0A\uFF0C\u4E0D\u80FD\u53CD\u63A8\uFF1B\u8BF7\u6309\u677F\u6750\u6A21\u5F0F\u91CD\u6392`);
  }
  const span = sheetsSpan(input);
  if (typeof span === "string") return fail(span);
  return {
    ok: true,
    value: span.n - 1 + span.lastUsed / span.L,
    unit: "\u5F20",
    formula: `${span.n} \u5F20 = \u524D ${Math.max(0, span.n - 1)} \u5F20\u6574\u5F20 + \u672B\u5F20\u5B9E\u6392 ${Math.round(span.lastUsed)} mm \xF7 \u677F\u957F ${Math.round(span.L)} mm`
  };
}
function layoutUsageOf(input) {
  const n = Number(input.sets) > 0 ? Number(input.sets) : 1;
  const kind = materialKindOf(input.category);
  const u = kind === "leather" ? hideUsage(input) : kind === "fabric" ? stripLengthUsage(input) : kind === "board" || kind === "sponge" ? sheetCountUsage(input) : fail(`\u300C${input.category}\u300D\u4E0D\u662F\u4E8C\u7EF4\u6392\u7248\u7269\u6599\uFF0C\u6CA1\u6709\u6392\u7248\u7528\u91CF\u53E3\u5F84`);
  if (!u.ok) return u;
  if (!(u.value > 0)) return fail("\u6392\u7248\u7528\u91CF\u7B97\u51FA\u6765\u662F 0\uFF0C\u8BF7\u68C0\u67E5\u7ED3\u679C");
  return { ...u, value: u.value / n, formula: `${u.formula}\uFF5C\xF7 \u5957\u6570 ${n}` };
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
      const row2 = cloneRow(r);
      row2[COL.qty] = String(per);
      row2[COL.split] = s;
      out.push(row2);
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
    const row2 = cloneRow(r);
    const Q = parseFloat(row2[COL.qty]) || 0;
    if (Q > 0 && splits.length > 1) row2[COL.qty] = String(Q * (rest.length / splits.length));
    row2[COL.split] = sortSpecs(rest).join("\uFF0C");
    return row2;
  });
}
function multiplySpec(data, spec, factor, overrideSpecs) {
  return mapDataRows(data, (r) => {
    const splits = splitSpecs(r[COL.split]);
    if (!splits.includes(spec)) return r;
    const grown = expandSpecList(splits, spec, factor, overrideSpecs);
    if (!grown.matched || !grown.changed) return r;
    const Q = parseFloat(r[COL.qty]) || 0;
    const row2 = cloneRow(r);
    row2[COL.split] = grown.list.join("\uFF0C");
    row2[COL.qty] = String(Q / splits.length * grown.list.length);
    return row2;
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
    const row2 = cloneRow(r);
    const fen = parseFloat(row2[COL.portions]) || 1;
    const unifyLen = parseFloat(bb) || 83;
    const E = -delta;
    const cat = trim(row2[COL.category]);
    const size = String(row2[COL.size] == null ? "" : row2[COL.size]);
    if (PROP_SCALE_CATEGORIES.has(cat)) {
      row2[COL.size] = size.replace(
        /^(\d+(?:\.\d+)?)(#\d+(?:\.\d+)?)?/,
        (_m, cur, marked) => {
          const curLen = parseFloat(cur);
          const srcLen = parseFloat(marked ? marked.slice(1) : cur);
          const newLen = curLen / unifyLen * (unifyLen - E / fen);
          return joinLenBase(newLen, srcLen);
        }
      );
    } else {
      row2[COL.size] = size.replace(/^(\d+(?:\.\d+)?)/, (m) => String(parseFloat(m) + delta / fen));
    }
    return row2;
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
    const row2 = cloneRow(r);
    row2[COL.unitPrice] = String(p);
    return row2;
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
    const row2 = cloneRow(r);
    row2[COL.utilization] = String(u);
    return row2;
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
  const table2 = [];
  const rids = [];
  for (const s of sources) {
    if (s.sourceKind !== "rows") continue;
    const payload = s.payload;
    table2.push((payload.c ?? []).slice());
    rids.push(String(payload.rid ?? s.identity ?? ""));
  }
  if (!table2.length) return null;
  return { table: table2, rids };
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
  for (const row2 of transformed) {
    const q = pool.get(fp(row2));
    if (q && q.length) out.push(q.shift());
    else {
      out.push(`t-new-${fresh}`);
      fresh += 1;
    }
  }
  return out;
}
var transformProducer = (node, ctx) => {
  const rowSources = ctx ? sourcesAtPort(ctx.nodes, ctx.connections, node.id, ctx.producers, "rows") : [];
  const ops = transformOpsOf(node);
  const upstream = rowsOf(rowSources);
  if (!upstream) return [];
  const HEAD = new Array(12).fill("");
  const transformedAll = applyTransforms([HEAD, ...upstream.table], ops);
  const transformed = transformedAll.slice(1);
  const rids = reattachRids(transformed, upstream);
  return transformed.map((cells2, i) => ({
    fromNodeId: node.id,
    /*
     * 真身 = 变换卡自己。
     * 变换会删行/加行/重新贴 rid（reattachRids），产出的行已经不是上游那一份了，
     * 所以归属到变换卡；下游按真身分组时它就是独立一组（没有底图，imagePath 为空）。
     */
    ownerNodeId: node.id,
    fromPort: "rows",
    sourceKind: "rows",
    identity: rids[i],
    payload: { rid: rids[i], c: cells2.slice() }
  }));
};

// src/app/editor/business/dxf/use-dxf-parts.ts
var import_react = __toESM(require_react(), 1);

// src/app/editor/business/nodeLabels.ts
var LABEL_PRESETS = [
  { id: "canvas_label_preset_pending_check", name: "\u5F85\u6838\u5BF9", color: "#F7A74B", order: 0 },
  { id: "canvas_label_preset_checked", name: "\u5DF2\u6838\u5BF9", color: "#52992E", order: 1 },
  { id: "canvas_label_preset_needs_changes", name: "\u9700\u4FEE\u6539", color: "#F64E4B", order: 2 },
  { id: "canvas_label_preset_final", name: "\u5DF2\u5B9A\u7A3F", color: "#2698FF", order: 3 },
  { id: "canvas_label_preset_focus", name: "\u91CD\u70B9", color: "#9059FF", order: 4 }
];
var LABEL_PALETTE = LABEL_PRESETS.map((p) => p.color);
var PRESET_IDS = new Set(LABEL_PRESETS.map((p) => p.id));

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
      fromPort: "image",
      sourceKind: "image",
      identity: path,
      payload: { path, mimeType: String(biz?.attachment?.mimeType ?? "image/png") }
    });
  }
  const bizRows = (biz?.rows ?? []).filter((row2) => String(row2?.rid ?? "").trim());
  const parts = rowPartsOf(bizRows.map((row2) => ({ rid: String(row2.rid).trim(), c: row2.c ?? [], box: row2.box, splitOf: row2.splitOf })));
  for (const row2 of bizRows) {
    const rid = String(row2?.rid ?? "").trim();
    out.push({
      fromNodeId: node.id,
      /* 真身 = 图片自己（核对表/用料表拿到的是投影，见 rowsProducer）*/
      ownerNodeId: node.id,
      fromPort: "rows",
      sourceKind: "rows",
      identity: rid,
      payload: {
        rid,
        c: (row2.c ?? []).map((x) => String(x ?? "")),
        ...Array.isArray(row2.box) && row2.box.length === 4 ? { box: row2.box } : {},
        /* ★ 手改列标记随行流动（行的一部分）：丢了它，核对表重建后手改会被材料补全覆盖 */
        ...Array.isArray(row2.touched) && row2.touched.length ? { touched: row2.touched } : {},
        ...row2.splitOf ? { splitOf: row2.splitOf } : {},
        ...partFieldsOf(rid, parts.get(rid))
      }
    });
  }
  return out;
};
var dxfProducer = (node) => {
  const biz = businessOf(node);
  const sha = String(biz?.dxf?.sourceSha256 ?? "").trim();
  if (!sha) return [];
  const out = [];
  (biz?.rows ?? []).forEach((r, index) => {
    const rid = ridOfTaskRow(sha, index);
    out.push({
      fromNodeId: node.id,
      /* 真身 = DXF 卡自己（行由它解析产出）*/
      ownerNodeId: node.id,
      fromPort: "rows",
      sourceKind: "rows",
      identity: rid,
      payload: { rid, c: Array.isArray(r?.c) ? r.c.map((x) => String(x ?? "")) : [] }
    });
  });
  const path = String(biz?.attachment?.path ?? "");
  out.push({
    fromNodeId: node.id,
    fromPort: "parts",
    sourceKind: "dxf",
    identity: sha,
    payload: { sha256: sha, path, parts: path ? cachedDxfParts(path) ?? [] : [] }
  });
  return out;
};
var contourProducer = (node) => {
  const biz = businessOf(node);
  const frames = biz?.contour?.frames ?? [];
  const out = [];
  for (const frame of frames) {
    const path = String(frame?.source?.path ?? "").trim();
    const synthetic = Boolean(frame?.source?.synthetic);
    const contours3 = frame?.contours;
    if (!path && !synthetic || !Array.isArray(contours3) || contours3.length === 0) continue;
    out.push({
      fromNodeId: node.id,
      fromPort: "contours",
      sourceKind: "parts",
      identity: String(frame?.id ?? path),
      payload: {
        path,
        imageWidth: Number(frame?.imageWidth) || 0,
        imageHeight: Number(frame?.imageHeight) || 0,
        contours: contours3
      }
    });
  }
  return out;
};
var rowsProducer = (node, ctx) => {
  const cards = tableConfigOf(node).rowCards;
  const parts = rowPartsOf(cards);
  return cards.map((card) => ({
    fromNodeId: node.id,
    /*
     * ★ 2026-11-24 真身 = 沿行卡 src 一路追到的**非表格**节点（图片 / DXF / 变换），
     *   自有行（人工/导入/复制，src 指向自己或没有 src）真身就是本表。
     *   只看一跳不够：用料表的派生行 src 指向的是**核对表**（derivers/sheet.ts:109/122），
     *   图片 → 核对表 → 用料表 → 轮廓 时一跳得到的是核对表，配不上帧。
     *   以前不带真身，下游只能"取第一个来源"猜一行属于哪张图，多图多表必然丢行
     *   （2026-11-24 KS1315：两张核对表 12 行，轮廓卡只拿到 5 行）。
     */
    ownerNodeId: rowOwnerOf(node, card, ctx?.nodes),
    fromPort: "rows",
    sourceKind: "rows",
    identity: String(card.rid ?? ""),
    payload: {
      rid: String(card.rid ?? ""),
      c: card.c.slice(),
      ...card.box ? { box: card.box } : {},
      /* ★ 2026-11-24 拆分来源 + 零件身份（下游：用料表派生换号、轮廓合件配对、排版找几何）*/
      ...card.splitOf ? { splitOf: card.splitOf } : {},
      ...partFieldsOf(card.rid, parts.get(card.rid))
    }
  }));
};
function partFieldsOf(rid, info) {
  if (!info || !info.partKey || info.partKey === rid) return {};
  return { partKey: info.partKey, ...info.inferred ? { partInferred: true } : {} };
}
var ROW_OWNER_MAX_HOPS = 8;
function rowOwnerOf(node, card, nodes) {
  let curId = node.id;
  let cur = card;
  for (let hop = 0; hop < ROW_OWNER_MAX_HOPS && cur; hop++) {
    const src = cur.src;
    if (!src?.nodeId || src.nodeId === curId) return curId;
    const up = nodes?.find((n) => n.id === src.nodeId);
    const upType = up ? nodeTypeOf(up) : "";
    if (!up || upType !== "review" && upType !== "sheet") return src.nodeId;
    const rowId = rowIdOf(src);
    curId = up.id;
    cur = rowId ? tableConfigOf(up).rowCards.find((c) => String(c.rid ?? "") === rowId) : void 0;
  }
  return curId;
}
var nestingProducer = (node, ctx) => {
  if (!ctx) return [];
  const layout = businessOf(node)?.layout;
  const out = [];
  const pushIssue = (category, name, desc, code, reason) => {
    out.push({
      fromNodeId: node.id,
      fromPort: "usage",
      sourceKind: "layoutUtil",
      identity: utilIdentityKey(category, name, desc),
      payload: {
        category,
        ...name ? { name } : {},
        ...desc ? { desc } : {},
        issue: { code, reason }
      }
    });
  };
  const wood = layout?.wood;
  const sets = Math.max(1, Math.round(Number(wood?.sets) || 1));
  const kerfMm = Number(wood?.kerfMm) > 0 ? Number(wood?.kerfMm) : DEFAULT_KERF_MM;
  const woodRows = sourcesAtPorts(ctx.nodes, ctx.connections, node.id, ctx.producers, LAYOUT_ROW_PORTS).filter((s) => s.sourceKind === "rows").map((s) => (s.payload.c ?? []).slice());
  if (woodRows.length) {
    for (const r of layoutWood(buildWoodGroups(woodRows), sets, kerfMm)) {
      const name = String(r.name ?? "").trim();
      if (!(r.utilization > 0)) {
        pushIssue(WOOD_CATEGORY, name, String(r.desc ?? "").trim(), "notComputable", "\u51C0\u7528\u91CF\u6216\u6392\u7248\u7528\u91CF\u4E3A 0\uFF08\u5C3A\u5BF8\u7F3A\u957F\u3001\u6570\u91CF\u4E3A 0 \u6216\u6CA1\u6392\u51FA\u6599\uFF09\uFF0C\u7B97\u4E0D\u51FA\u5229\u7528\u7387");
        continue;
      }
      out.push({
        fromNodeId: node.id,
        fromPort: "usage",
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
          usageUnit: "\u6761",
          usageFormula: `\u6392\u7248\u7528\u91CF = \u603B\u6839\u6570 ${r.stocks.length} \u6839 \xF7 \u5957\u6570 ${sets} = ${r.layoutQtyPerSet.toFixed(4)} \u6761`
        }
      });
    }
  }
  const results = layout?.results ?? {};
  const bucketKeys = Object.keys(results);
  if (bucketKeys.length) {
    const tableRows = sourcesAtPorts(ctx.nodes, ctx.connections, node.id, ctx.producers, LAYOUT_ROW_PORTS).filter((s) => s.sourceKind === "rows").map((s) => {
      const p = s.payload;
      return { rid: String(p.rid ?? ""), c: (p.c ?? []).slice() };
    });
    for (const rawKey of bucketKeys) {
      const result = results[rawKey];
      if (!result) continue;
      const bCategory = String(result.category ?? rawKey).trim();
      const bName = String(result.name ?? "").trim();
      const bDesc = String(result.desc ?? "").trim();
      const category = bCategory;
      const bucketRows = tableRows.filter((r) => {
        const c = r.c;
        if (String(c[COL.category] ?? "").trim() !== bCategory) return false;
        if (!bName && !bDesc) return true;
        if (bName && String(c[COL.name] ?? "").trim() !== bName) return false;
        if (bDesc) {
          const rp = parseRemarkParams(String(c[COL.remark] ?? ""), bCategory);
          const rowDesc = materialDescOf(materialKindOf(bCategory), c, rp);
          if (rowDesc !== bDesc) return false;
        }
        return true;
      });
      if (!bucketRows.length) {
        pushIssue(category, bName, bDesc, "noRows", "\u6392\u7248\u5361\u300C\u6392\u6837\u6570\u636E\u300D\u53E3\u4E0A\u627E\u4E0D\u5230\u8FD9\u4E2A\u6876\u7684\u884C\uFF08\u6838\u5BF9\u8868\u6CA1\u8FDE\uFF0C\u6216\u884C\u7684\u7C7B\u522B/\u540D\u79F0/\u5907\u6CE8\u6539\u8FC7\uFF09\uFF0C\u7B97\u4E0D\u51FA\u5B9E\u9645\u7528\u91CF");
        continue;
      }
      const covered = Array.isArray(result.selectedRids) ? new Set(result.selectedRids.map(String)) : null;
      const rowsOfBucket = covered ? bucketRows.filter((r) => r.rid && covered.has(r.rid)) : bucketRows;
      if (!rowsOfBucket.length) {
        pushIssue(category, bName, bDesc, "noRows", "\u8FD9\u6B21\u6392\u7248\u9001\u6392\u7684\u884C\u5728\u8868\u91CC\u90FD\u627E\u4E0D\u5230\u4E86\uFF08\u884C\u88AB\u5220\u6216\u91CD\u65B0\u8BC6\u522B\u8FC7\uFF09\uFF0C\u8BF7\u91CD\u6392");
        continue;
      }
      const vers = rowsOfBucket.map((r) => parseRemarkParams(String(r.c[COL.remark] ?? ""), category).v1).filter((v) => v > 0);
      const hideVersion = vers.length ? vers.reduce((a, b) => a + b, 0) / vers.length : 0;
      const bucketPlates = Array.isArray(result.costproPlates) ? result.costproPlates : [];
      const usage = layoutUsageOf({
        category,
        mode: result.mode === "strip" ? "strip" : "sheets",
        stripUsedMm: Number(result.stripWidth) || 0,
        /*
         * ★ 2026-11-15 架构定稿：板长**只读结果自带**的 costproPlateL（后端返回）。
         *   原来写 `materialLengthMm || result.costproPlateL` —— 把界面当前值放第一位，
         *   于是改了板材规格没重排，反写利用率跟着飘
         *   （实测：同一份结果，界面板长 2440→1220，利用率从 69.76% 变 34.88%）。
         *   缺这个字段就是缺，**不回退界面值**（下面用 ok=false 明确拒绝）。
         */
        plateL: Number(result.costproPlateL) || 0,
        sheets: Number(result.sheets) || Number(result.costproSheets) || bucketPlates.length,
        plates: bucketPlates,
        hideVersion,
        /**
         * 套数 —— **只读结果自带**（后端回显的 `sets`），不再读界面 `params.sets`。
         *
         * 为什么必须除套数（用户 2026-11-13 指出的口径）：
         *   · 发请求时件数已乘套数（params.ts `qty * sets`）→ 后端结果是 **N 套总量**
         *   · layoutUsageOf 的约定是"三条最后都 ÷ 生产套数"（usage.ts:21）
         *   · 传 1 就等于没除 → 反推利用率 = 单套净用量 ÷ N套用量 → **偏小 N 倍**
         *
         * 为什么不能读界面值（2026-11-15 定稿）：
         *   读 `params.sets` 就是"用当前状态解释历史结果" —— 改了套数没重排，
         *   反写跟着飘。与板长、容器面积是同一个病根，一起关掉后门。
         *
         * 为什么只能由后端回显、不能反推：
         *   件数已经乘过了，后端看到 `qty=6` 时无法区分「6 件×1 套」与「2 件×3 套」，
         *   信息在请求侧就不可逆 —— 所以请求显式带 sets，结果原样回显。
         *   ⚠ 老结果没这个字段时按 1 处理，但**绝不回读界面值**（宁缺勿假）。
         */
        sets: Math.max(1, Math.trunc(Number(result.sets) || 0) || 1)
      });
      if (!usage.ok) {
        pushIssue(category, bName, bDesc, "usage", usage.reason);
        continue;
      }
      const solved = solveUtilization2D({
        category,
        rows: rowsOfBucket.map((r) => r.c),
        usage,
        /* 板材：分子按排版板规格（结果冻结的排版卡参数），与分母同一把尺子（用户 2026-11-24 定稿）*/
        sheetSpec: { lengthMm: Number(result.costproPlateL) || 0, widthMm: Number(result.costproPlateW) || 0 }
      });
      if (!solved.ok || !(solved.util > 0)) {
        pushIssue(
          category,
          bName,
          bDesc,
          solved.needsUtilInput ? "needsUtilInput" : "notComputable",
          solved.needsUtilInput ? `\u8FD9\u4E2A\u6876\u6709 ${solved.missingUtilRows?.length ?? 0} \u884C\u6CA1\u586B\u300C\u5229\u7528\u7387\u300D\uFF0C\u8981\u5148\u6709\u539F\u5229\u7528\u7387\u624D\u80FD\u53CD\u5199` : solved.reason ?? "\u7B97\u4E0D\u51FA\u6709\u6548\u5229\u7528\u7387"
        );
        continue;
      }
      out.push({
        fromNodeId: node.id,
        fromPort: "usage",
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
          usageUnit: usage.unit,
          usageFormula: usage.formula
        }
      });
    }
  }
  return out;
};
var groupProducer = (node, ctx) => {
  if (!ctx) return [];
  const members = groupOrderOf(ctx.nodes.filter((n) => n.groupId === node.id && n.kind !== "group"));
  const out = [];
  for (const member of members) {
    const produce = ctx.producers.get(nodeTypeOf(member));
    if (!produce) continue;
    for (const source of produce(member, ctx)) {
      out.push({
        ...source,
        /*
         * fromPort 用成员自己的真实出口（成员 producer 已填）。
         * 这里**不改**它 —— 组线没有自己的端口语义，硬塞一个会覆盖真实口，
         * 造成"折叠时 rows、还原后 table"那种不一致（S3 踩过）。
         */
        viaGroupId: node.id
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
  ["transform", transformProducer],
  /* ★ 2026-11-17：组 —— 产出成员源合集（唯一存在组的地方，见 groupProducer 注释）*/
  ["group", groupProducer]
]);

// src/app/editor/business/contour/frames.ts
function rowsOfFrame(frame, frameCount, groups) {
  const path = String(frame.source?.path ?? "");
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const g of groups) {
    const mine = g.imagePath ? g.imagePath === path : frameCount === 1;
    if (!mine) continue;
    for (const r of g.rows) {
      if (seen.has(r.rid)) continue;
      seen.add(r.rid);
      out.push(r);
    }
  }
  return out;
}

// src/app/editor/business/flow/queries.ts
function rowsGroupsOf(nodes, sources) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const byOwner = /* @__PURE__ */ new Map();
  for (const s of sources) {
    if (s.sourceKind !== "rows") continue;
    const owner = String(s.ownerNodeId || s.fromNodeId);
    const list = byOwner.get(owner);
    if (list) list.push(s);
    else byOwner.set(owner, [s]);
  }
  const groups = [];
  for (const [owner, list] of byOwner) {
    const producer = list.find((s) => s.fromNodeId !== owner)?.fromNodeId ?? owner;
    const seen = /* @__PURE__ */ new Set();
    const rows = [];
    for (const s of list) {
      if (s.fromNodeId !== producer) continue;
      const payload = s.payload;
      const rid = String(payload.rid ?? s.identity);
      if (!rid || seen.has(rid)) continue;
      seen.add(rid);
      rows.push({
        rid,
        c: (payload.c ?? []).slice(),
        ...Array.isArray(payload.box) && payload.box.length === 4 ? { box: payload.box } : {},
        ...payload.partKey ? { partKey: String(payload.partKey) } : {},
        ...payload.partInferred ? { partInferred: true } : {}
      });
    }
    if (!rows.length) continue;
    const imagePath = String(sources.find((s) => s.sourceKind === "image" && s.fromNodeId === owner)?.identity ?? "");
    const title = String(byId.get(owner)?.title ?? "").trim() || imagePath.split(/[\\/]/).pop() || "\u884C\u6570\u636E";
    groups.push({ ownerNodeId: owner, title, imagePath, rows });
  }
  return groups;
}

// src/app/editor/nodes/table/tableOps.ts
function writeCards(node, columns, cards, patch = {}) {
  const pp = node.params?.protocolParams ?? {};
  const table2 = pp.table ?? {};
  const { rows: _legacyRows, rowRids: _legacyRids, ...tableRest } = table2;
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
function setRowCards(node, cards) {
  const cfg = tableConfigOf(node);
  return writeCards(
    node,
    cfg.columns,
    cards.map((card) => ({ ...card, c: card.c.slice() }))
  );
}

// src/app/editor/business/table/sheetRowSource.ts
var SHEET_SUFFIX = ".sheet";
var REVIEW_SUFFIX = ".review";
function toCards(rows) {
  return rows.map((row2) => ({ ...row2, c: row2.c.slice() }));
}
function toRows(node) {
  return tableConfigOf(node).rowCards.map((card) => ({
    ...card,
    c: card.c.slice()
  }));
}
var sheetRowSource = {
  columns: REVIEW_COLUMNS,
  headers: REVIEW_HEADERS,
  rowsOf: (node) => toRows(node),
  /**
   * 写回：卡片里多了 origin；并且**保证节点上有列定义**。
   *
   * ★ 2026-11-08 根因修复：
   *   以前只调 setRowCards，它沿用节点现有的 columns；而用料表节点从来没被写入过列定义
   *   （columns=[]），于是 tableConfigOf 按列数规范化单元格时把每行内容裁成 []：
   *     · 卡片里看不到内容
   *     · origin 也被丢 → 派生行被判成人工行 → 连体同步永久失效
   *     · 同步每轮都认为"有变化" → 写回 → 又裁空 → 死循环（实测每秒 1 次保存）
   *   列定义的 owner 就是本数据源的标题表（REVIEW_HEADERS，与核对表同一套 12 列），
   *   写回时补齐它，上面四个症状一起消失。
   */
  commitRows: (node, rows) => {
    const columns = tableConfigOf(node).columns;
    const shape = columns.length ? columns : REVIEW_HEADERS.slice();
    return setTableShape(node, shape, toCards(rows));
  },
  role: "sheet",
  /** 核对表 + 用料表都参与学词（用料表是汇总，词更全） */
  isVocabSource: (node) => {
    const t = String(node.nodeType || "");
    return t.endsWith(SHEET_SUFFIX) || t.endsWith(REVIEW_SUFFIX);
  }
};

// src/app/editor/business/flow/derive.ts
var DERIVERS = /* @__PURE__ */ new Map();
function registerDeriver(nodeType, derive3) {
  DERIVERS.set(nodeType, derive3);
}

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
function withSplitOf(card, srcNodeId, payload) {
  const splitOf = String(payload?.splitOf ?? "").trim();
  const { splitOf: _old, ...rest } = card;
  void _old;
  return splitOf ? { ...rest, splitOf: sheetRowIdOf(srcNodeId, splitOf) } : rest;
}
function sameRows(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].rid !== b[i].rid) return false;
    if (a[i].src?.nodeId !== b[i].src?.nodeId || a[i].src?.identity !== b[i].src?.identity) return false;
    if (a[i].c.join("") !== b[i].c.join("")) return false;
    if ((a[i].splitOf ?? "") !== (b[i].splitOf ?? "")) return false;
  }
  return true;
}
var derive = (node, sources, _ctx) => {
  const cfg = tableConfigOf(node);
  const columns = cfg.columns.length ? cfg.columns : REVIEW_HEADERS.slice();
  const existing = cfg.rowCards;
  const rowSources = sources.filter((s) => s.sourceKind === "rows");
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
    const parsed = rowKeyParse(String(card.src.identity));
    const srcNodeId = parsed?.nodeId ?? card.src.nodeId;
    const srcRowId = rowIdOf(card.src);
    if (!srcNodeId || !srcRowId) continue;
    const rid = sheetRowIdOf(srcNodeId, srcRowId);
    const hit = rowSources.find((s) => s.fromNodeId === srcNodeId && s.identity === srcRowId);
    if (!hit) continue;
    wanted.add(rid);
    next.push(withSplitOf({
      ...card,
      rid,
      c: columns.map((_c, i) => {
        const cells2 = hit.payload.c ?? [];
        return String(cells2[i] ?? "");
      }),
      src: { nodeId: srcNodeId, identity: `${srcNodeId}|${srcRowId}` }
    }, srcNodeId, hit.payload));
  }
  for (const source of rowSources) {
    const rid = sheetRowIdOf(source.fromNodeId, source.identity);
    if (wanted.has(rid) || next.some((c) => c.rid === rid)) continue;
    wanted.add(rid);
    const cells2 = source.payload.c ?? [];
    const card = {
      rid,
      c: columns.map((_c, i) => String(cells2[i] ?? "")),
      src: { nodeId: source.fromNodeId, identity: `${source.fromNodeId}|${source.identity}` }
    };
    const box = source.payload.box;
    if (Array.isArray(box) && box.length === 4) card.box = box;
    next.push(withSplitOf(card, source.fromNodeId, source.payload));
  }
  const columnsChanged = cfg.columns.length !== columns.length || cfg.columns.some((c, i) => c !== columns[i]);
  if (!columnsChanged && sameRows(existing, next)) return { node };
  return { node: setTableShape(node, columns, next) };
};
registerDeriver("sheet", derive);

// src/app/editor/business/flow/derivers/review.ts
function rowIdOfSrc(src, nodes) {
  if (src.rowId) return src.rowId;
  const ident = String(src.identity ?? "");
  const tail = ident.startsWith(`${src.nodeId}|`) ? ident.slice(src.nodeId.length + 1) : ident;
  const legacy = /^dxf-(\d+)$/.exec(tail);
  if (!legacy) return tail;
  const sha = String(businessOf(nodes.find((n) => n.id === src.nodeId) ?? {})?.dxf?.sourceSha256 ?? "").trim();
  if (!sha) return tail;
  return ridOfTaskRow(sha, Number(legacy[1]));
}
function sameRows2(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i];
    const y = b[i];
    if (x.rid !== y.rid) return false;
    if (x.src?.nodeId !== y.src?.nodeId || rowIdOf(x.src) !== rowIdOf(y.src)) return false;
    if (x.c.join("") !== y.c.join("")) return false;
    if (!!x.box !== !!y.box) return false;
    if ((x.splitOf ?? "") !== (y.splitOf ?? "")) return false;
  }
  return true;
}
var derive2 = (node, sources, ctx) => {
  const columns = REVIEW_HEADERS.slice();
  const existing = tableConfigOf(node).rowCards;
  const selfId = node.id;
  const live = /* @__PURE__ */ new Set();
  const seeds = [];
  for (const source of sources) {
    if (source.sourceKind === "rows") {
      live.add(rowKeyOf(source.fromNodeId, source.identity));
      const payload = source.payload;
      seeds.push({
        rid: String(payload.rid ?? source.identity),
        c: (payload.c ?? []).map((x) => String(x ?? "")),
        fromNodeId: source.fromNodeId,
        rowId: String(payload.rid ?? source.identity),
        ...Array.isArray(payload.box) && payload.box.length === 4 ? { box: [payload.box[0], payload.box[1], payload.box[2], payload.box[3]] } : {},
        /* ★ 手改列标记随行流动：丢了它，核对表重建后手改会被材料补全覆盖 */
        ...Array.isArray(payload.touched) && payload.touched.length ? { touched: payload.touched.map((n) => Number(n)).filter((n) => Number.isFinite(n)) } : {},
        /* ★ 2026-11-24 拆分来源随行流动（核对表与真身同一个 rid 空间，原样带）*/
        ...payload.splitOf ? { splitOf: String(payload.splitOf) } : {}
      });
    }
  }
  const next = [];
  const usedRids = /* @__PURE__ */ new Set();
  for (const card of existing) {
    const src = card.src;
    if (!src) {
      next.push({ ...card, src: { nodeId: selfId, rowId: card.rid, identity: rowKeyOf(selfId, card.rid) } });
      usedRids.add(card.rid);
      continue;
    }
    const isOwn = src.nodeId === selfId;
    const rowId = isOwn ? src.rowId ?? card.rid : rowIdOfSrc(src, ctx.nodes);
    if (!isOwn && !live.has(rowKeyOf(src.nodeId, rowId))) continue;
    next.push({ ...card, src: { ...src, rowId, identity: rowKeyOf(src.nodeId, rowId) } });
    usedRids.add(card.rid);
  }
  for (const seed of seeds) {
    const src = { nodeId: seed.fromNodeId, rowId: seed.rowId, identity: rowKeyOf(seed.fromNodeId, seed.rowId) };
    const at = next.findIndex((x) => x.rid === seed.rid);
    if (at >= 0) {
      const cur = next[at];
      const nextCard = {
        ...cur,
        src,
        ...cur.box ? {} : seed.box ? { box: seed.box } : {},
        /* 拆分来源与 box 同属"绑定关系"：本行还没有时从真身补上 */
        ...cur.splitOf ? {} : seed.splitOf ? { splitOf: seed.splitOf } : {}
      };
      next[at] = nextCard;
      usedRids.add(seed.rid);
    } else {
      next.push({
        rid: seed.rid,
        c: columns.map((_c, i) => String(seed.c[i] ?? "")),
        src,
        ...seed.box ? { box: seed.box } : {},
        /* ★ 手改列标记来自真身（图片/图纸节点），新表第一次铺行时一并带到行上 */
        ...seed.touched && seed.touched.length ? { touched: seed.touched } : {},
        ...seed.splitOf ? { splitOf: seed.splitOf } : {}
      });
    }
    usedRids.add(seed.rid);
  }
  if (sameRows2(existing, next) && existing.length === next.length) return { node };
  return { node: setTableShape(node, columns, next) };
};
registerDeriver("review", derive2);

// src/app/editor/business/table/review-rows-store.ts
function reviewRowsOf(node) {
  return tableConfigOf(node).rowCards.map((card) => ({ ...card, c: card.c.slice() }));
}
function commitReviewRows(node, rows) {
  return setRowCards(
    node,
    // 整条搬：内容之外的 box 等特征原样写回，不许在提交时被裁掉
    rows.map((row2) => ({ ...row2, c: row2.c.slice() }))
  );
}

// src/app/editor/business/table/reviewRowSource.ts
var REVIEW_SUFFIX2 = ".review";
var reviewRowSource = {
  columns: REVIEW_COLUMNS,
  headers: REVIEW_HEADERS,
  rowsOf: (node) => reviewRowsOf(node),
  commitRows: (node, rows) => commitReviewRows(node, rows),
  role: "review",
  /** 核对表是候选词的主要来源 */
  isVocabSource: (node) => String(node.nodeType || "").endsWith(REVIEW_SUFFIX2)
};

// src/app/editor/business/table/tableRowSource.ts
function tableKindOf(node) {
  const nodeType = String(node?.nodeType || "");
  if (nodeType.endsWith(".review")) return "review";
  if (nodeType.endsWith(".sheet")) return "sheet";
  return "plain";
}
function tableRowSourceOf(node) {
  const kind = tableKindOf(node);
  if (kind === "review") return reviewRowSource;
  if (kind === "sheet") return sheetRowSource;
  return null;
}

// src/app/editor/business/flow/commit.ts
function splitIdentity(identity) {
  return rowKeyParse(identity);
}
function rowSourceOfNode(node) {
  return tableRowSourceOf(node);
}
function resolveTrueOwner(nodes, start) {
  let cur = start;
  for (let depth = 0; depth < 5; depth += 1) {
    const node = nodes.find((n) => n.id === cur.nodeId);
    if (!node) return cur;
    const source = rowSourceOfNode(node);
    if (!source) return cur;
    const card = tableConfigOf(node).rowCards.find((r) => r.rid === cur.rowId);
    if (!card) return cur;
    if (!card.src || card.src.nodeId === node.id) return { nodeId: node.id, rowId: card.rid };
    const up = splitIdentity(card.src.identity);
    if (!up) return { nodeId: node.id, rowId: card.rid };
    cur = up;
  }
  return cur;
}
function withCellsInOwner(node, rowId, cells2) {
  const source = rowSourceOfNode(node);
  if (source) {
    const rows2 = source.rowsOf(node);
    const at = rows2.findIndex((r) => r.rid === rowId);
    if (at < 0) return node;
    const next = rows2.slice();
    next[at] = { ...next[at], c: cells2.map((x) => String(x ?? "")) };
    return source.commitRows(node, next);
  }
  const rows = businessOf(node)?.rows;
  if (!Array.isArray(rows)) return node;
  let changed = false;
  const nextRows = rows.map((row2) => {
    if (String(row2?.rid ?? "") !== rowId) return row2;
    changed = true;
    return { ...row2, c: cells2.map((x) => String(x ?? "")) };
  });
  return changed ? withBusiness(node, { rows: nextRows }) : node;
}
function commitTableRows(nodes, nodeId, rows, patch = {}) {
  const target = nodes.find((n) => n.id === nodeId);
  const source = target ? rowSourceOfNode(target) : null;
  if (!target || !source) return nodes;
  let selfNode = source.commitRows(target, rows);
  const role = businessOf(selfNode)?.role;
  if (Object.keys(patch).length || !role) {
    selfNode = withBusiness(selfNode, { ...patch, role: role ?? source.role });
  }
  const updates = /* @__PURE__ */ new Map([[nodeId, selfNode]]);
  const snapshot = nodes.map((n) => updates.get(n.id) ?? n);
  for (const row2 of rows) {
    const src = row2.src;
    if (!src) continue;
    if (src.nodeId === nodeId) continue;
    const split = splitIdentity(src.identity);
    if (!split) continue;
    const owner = resolveTrueOwner(snapshot, split);
    if (owner.nodeId === nodeId) continue;
    const ownerNode = updates.get(owner.nodeId) ?? snapshot.find((n) => n.id === owner.nodeId);
    if (!ownerNode) continue;
    const nextOwner = withCellsInOwner(ownerNode, owner.rowId, row2.c);
    if (nextOwner !== ownerNode) updates.set(owner.nodeId, nextOwner);
  }
  const rootOwner = findRootOwnerNode(snapshot, nodeId);
  if (rootOwner) {
    const rootRows = rows.map((row2) => row2.splitOf ? { ...row2, splitOf: rootRowIdOf(snapshot, nodeId, row2.splitOf) } : row2);
    const nextRoot = appendRowsIntoRoot(rootOwner, rootRows);
    if (nextRoot !== rootOwner) updates.set(rootOwner.id, nextRoot);
  }
  return nodes.map((n) => updates.get(n.id) ?? n);
}
function rootRowIdOf(nodes, tableId, rid) {
  const table2 = nodes.find((n) => n.id === tableId);
  const card = table2 ? tableConfigOf(table2).rowCards.find((c) => c.rid === rid) : void 0;
  if (!card?.src || card.src.nodeId === tableId) return rid;
  const up = splitIdentity(card.src.identity);
  return up ? resolveTrueOwner(nodes, up).rowId : rid;
}
function findRootOwnerNode(nodes, tableId) {
  const table2 = nodes.find((n) => n.id === tableId);
  if (!table2) return null;
  const cards = tableConfigOf(table2).rowCards;
  for (const card of cards) {
    if (!card.src?.nodeId) continue;
    const owner = resolveTrueOwner(nodes, { nodeId: card.src.nodeId, rowId: card.src.rowId ?? card.rid });
    const node = nodes.find((n) => n.id === owner.nodeId);
    if (node && !rowSourceOfNode(node)) return node;
  }
  return null;
}
function appendRowsIntoRoot(root, rows) {
  const biz = businessOf(root);
  const current = Array.isArray(biz?.rows) ? biz.rows : [];
  const byRid = /* @__PURE__ */ new Map();
  for (const row2 of rows) {
    const rid = String(row2.rid ?? "");
    if (!rid) continue;
    byRid.set(rid, {
      rid,
      c: (row2.c ?? []).map((x) => String(x ?? "")),
      ...row2.box ? { box: row2.box } : {},
      ...row2.touched && row2.touched.length ? { touched: row2.touched } : {},
      ...row2.splitOf ? { splitOf: row2.splitOf } : {}
    });
  }
  const merged = [];
  const handled = /* @__PURE__ */ new Set();
  for (const row2 of current) {
    const rid = String(row2?.rid ?? "");
    if (!rid) continue;
    const next = byRid.get(rid);
    if (!next) {
      merged.push(row2);
      continue;
    }
    handled.add(rid);
    merged.push({
      ...row2,
      c: next.c,
      ...next.box ? { box: next.box } : {},
      ...next.touched ? { touched: next.touched } : {},
      ...next.splitOf ? { splitOf: next.splitOf } : {}
    });
  }
  for (const [rid, row2] of byRid) {
    if (handled.has(rid)) continue;
    merged.push(row2);
  }
  if (merged.length === current.length && merged.every((row2, i) => JSON.stringify(row2) === JSON.stringify(current[i]))) {
    return root;
  }
  return withBusiness(root, { rows: merged });
}

// scripts/assert-row-split.ts
var pass = 0;
var fail2 = 0;
var ok = (n, c, extra) => {
  if (c) {
    pass += 1;
    return;
  }
  fail2 += 1;
  console.log(`  \u2717 ${n}${extra === void 0 ? "" : "  " + JSON.stringify(extra)}`);
};
var eq = (n, a, b) => ok(`${n}\uFF08\u671F\u671B ${JSON.stringify(b)}\uFF0C\u5B9E\u9645 ${JSON.stringify(a)}\uFF09`, JSON.stringify(a) === JSON.stringify(b));
var read = (p) => readFileSync(p, "utf8");
var strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
var cells = (sub, size, qty, name = "9MM\u5939\u677F") => ["\u677F\u6750", name, sub, size, qty, "", "", "", "", "", "", ""];
var BOX_A = [0.12, 0.12, 0.18, 0.18];
var BOX_B = [0.42, 0.12, 0.48, 0.18];
var row = (rid, sub, qty, extra = {}) => ({ rid, c: cells(sub, "60*40", qty), box: BOX_A, ...extra });
var keys = (rows) => {
  const m = rowPartsOf(rows);
  return rows.map((r) => `${r.rid}>${m.get(r.rid)?.partKey}${m.get(r.rid)?.inferred ? "?" : ""}`);
};
var withParts = (rows) => {
  const m = rowPartsOf(rows);
  return rows.map((r) => {
    const info = m.get(r.rid);
    return { ...r, ...info && info.partKey !== r.rid ? { partKey: info.partKey, ...info.inferred ? { partInferred: true } : {} } : {} };
  });
};
{
  eq("A1 \u62C6\u5206\uFF1A\u590D\u5236\u884C\u5F52\u539F\u884C", keys([row("r0", "\u4FA7\u677F", "4"), row("r-1-aa", "\u4FA7\u677F", "2", { splitOf: "r0" })]), ["r0>r0", "r-1-aa>r0"]);
  eq("A2 \u518D\u62C6\uFF1A\u4ECE\u590D\u5236\u884C\u518D\u590D\u5236\u4ECD\u6307\u56DE\u539F\u884C\uFF08splitOf=\u539F\u884C\uFF09", keys([row("r0", "\u4FA7\u677F", "3"), row("r-1-aa", "\u4FA7\u677F", "2", { splitOf: "r0" }), row("r-1-bb", "\u4FA7\u677F", "1", { splitOf: "r0" })]), ["r0>r0", "r-1-aa>r0", "r-1-bb>r0"]);
  eq("A3 \u6539\u4E86\u5C3A\u5BF8 \u2192 \u72EC\u7ACB\u96F6\u4EF6", keys([row("r0", "\u4FA7\u677F", "4"), { ...row("r-1-aa", "\u4FA7\u677F", "2", { splitOf: "r0" }), c: cells("\u4FA7\u677F", "70*40", "2") }]), ["r0>r0", "r-1-aa>r-1-aa"]);
  eq("A4 \u6539\u4E86\u540D\u79F0 \u2192 \u72EC\u7ACB\u96F6\u4EF6", keys([row("r0", "\u4FA7\u677F", "4"), { ...row("r-1-aa", "\u4FA7\u677F", "2", { splitOf: "r0" }), c: cells("\u4FA7\u677F", "60*40", "2", "12MM\u5939\u677F") }]), ["r0>r0", "r-1-aa>r-1-aa"]);
  eq("A5 \u5220\u539F\u884C\uFF1A\u5144\u5F1F\u4ECD\u6309\u539F\u884C\u8EAB\u4EFD\u5408\u4EF6", keys([row("r-1-aa", "\u4FA7\u677F", "2", { splitOf: "r0" }), row("r-1-bb", "\u4FA7\u677F", "1", { splitOf: "r0" })]), ["r-1-aa>r0", "r-1-bb>r0"]);
  eq("A6 \u5220\u4E00\u4E2A\u5144\u5F1F\uFF1A\u5269\u4E0B\u7684\u7167\u65E7", keys([row("r0", "\u4FA7\u677F", "4"), row("r-1-bb", "\u4FA7\u677F", "1", { splitOf: "r0" })]), ["r0>r0", "r-1-bb>r0"]);
  eq("A7 \u2605\u8001\u590D\u5236\u884C\uFF08\u65E0 splitOf\uFF09\u540C\u6846\u540C\u5B50\u90E8\u4EF6\u540C\u5C3A\u5BF8 \u2192 \u63A8\u65AD", keys([row("r0", "\u4FA7\u677F", "4"), row("r-1-cc", "\u4FA7\u677F", "2")]), ["r0>r0", "r-1-cc>r0?"]);
  eq("A8 \u8001\u590D\u5236\u884C\u6846\u4E0D\u540C \u2192 \u4E0D\u63A8\u65AD", keys([row("r0", "\u4FA7\u677F", "4"), row("r-1-cc", "\u4FA7\u677F", "2", { box: BOX_B })]), ["r0>r0", "r-1-cc>r-1-cc"]);
  eq("A9 \u2605AI \u8BC6\u522B\u7684\u884C\uFF08\u975E r-1-\uFF09\u540C\u6846\u4E5F\u4E0D\u63A8\u65AD\uFF08\u4E0D\u731C\uFF09", keys([row("u1", "\u4FA7\u677F", "2"), row("u2", "\u4FA7\u677F", "1")]), ["u1>u1", "u2>u2"]);
  eq("A10 \u7528\u6599\u8868\u6D3E\u751F\u884C\uFF1A\u6765\u6E90\u662F r-1- \u590D\u5236\u884C \u2192 \u4E5F\u63A8\u65AD", keys([row("s-x-1", "\u4FA7\u677F", "4", { src: { nodeId: "R", rowId: "r0", identity: "R|r0" } }), row("s-x-2", "\u4FA7\u677F", "2", { src: { nodeId: "R", rowId: "r-1-cc", identity: "R|r-1-cc" } })]), ["s-x-1>s-x-1", "s-x-2>s-x-1?"]);
  eq("A11 \u6CA1\u62C6\u8FC7\u7684\u884C = \u81EA\u5DF1\uFF08\u5355\u884C\u884C\u4E3A\u4E0D\u53D8\uFF09", keys([row("r0", "\u4FA7\u677F", "6"), row("r1", "\u80CC\u677F", "2", { box: BOX_B })]), ["r0>r0", "r1>r1"]);
  eq("A12 splitOf \u6307\u81EA\u5DF1 / \u6210\u73AF\u4E0D\u6B7B\u5FAA\u73AF", keys([row("r0", "\u4FA7\u677F", "6", { splitOf: "r0" })]), ["r0>r0"]);
}
{
  const parts = mergePartRows(withParts([row("r0", "\u4FA7\u677F", "4"), row("r-1-aa", "\u4FA7\u677F", "2", { splitOf: "r0" }), row("r1", "\u80CC\u677F", "", { box: BOX_B })]));
  eq("B1 \u4E24\u4E2A\u96F6\u4EF6", parts.map((p) => p.partKey), ["r0", "r1"]);
  eq("B2 \u5408\u8BA1 6\u3001\u660E\u7EC6 4+2", [parts[0].total, parts[0].qtys], [6, [4, 2]]);
  eq("B3 \u4EE3\u8868\u884C\uFF1Arid = \u96F6\u4EF6\u8EAB\u4EFD\u3001\u6570\u91CF\u683C = \u5408\u8BA1", [parts[0].row.rid, parts[0].row.c[4]], ["r0", "6"]);
  eq("B4 \u63D0\u793A\u6587\u6848", partBreakdownText(parts[0]), "\xD76\uFF084+2\uFF0C\u5171 2 \u884C\uFF09");
  eq("B5 \u5355\u884C\u96F6\u4EF6\uFF1A\u6570\u91CF\u683C\u539F\u6837\uFF08\u7A7A\u4E0D\u5199\u6210 1\uFF09\u3001\u65E0\u660E\u7EC6\u6587\u6848", [parts[1].row.c[4], partBreakdownText(parts[1])], ["", ""]);
  const src = { ...row("r0", "\u4FA7\u677F", "6"), src: { nodeId: "IMG", rowId: "r0", identity: "IMG|r0" }, touched: [7] };
  const copy = splitCopyOf(src, [src], "r-1-new");
  ok("B6 \u590D\u5236\u884C\uFF1A\u65B0 rid\u3001\u53BB src\u3001\u5E26 splitOf\u3001box/touched \u6CBF\u7528", copy.rid === "r-1-new" && !("src" in copy) && copy.splitOf === "r0" && copy.box === BOX_A && copy.touched?.[0] === 7, copy);
  const copy2 = splitCopyOf(copy, [src, copy], "r-1-new2");
  eq("B7 \u590D\u5236\u590D\u5236\u884C \u2192 \u4ECD\u6307\u539F\u884C", copy2.splitOf, "r0");
  const indep = { ...copy, c: cells("\u4FA7\u677F", "70*40", "2") };
  eq("B8 \u590D\u5236\u4E00\u6761\u5DF2\u6539\u6210\u72EC\u7ACB\u7684\u884C \u2192 \u6307\u5B83\u81EA\u5DF1", splitCopyOf(indep, [src, indep], "r-1-x").splitOf, "r-1-new");
  eq("B9 findPart\uFF1A\u96F6\u4EF6\u8EAB\u4EFD / \u6210\u5458 rid \u90FD\u8BA4", [findPart(parts, "r0")?.partKey, findPart(parts, "r-1-aa")?.partKey, findPart(parts, "nope")], ["r0", "r0", null]);
}
var sq = (x, y, s) => [{ x, y }, { x: x + s, y }, { x: x + s, y: y + s }, { x, y: y + s }];
var contours2 = () => [{ id: "A", points: sq(100, 100, 200) }, { id: "B", points: sq(400, 100, 200) }];
{
  const raw = [row("r0", "\u4FA7\u677F", "4"), row("r-1-aa", "\u4FA7\u677F", "2")];
  const before = bindRowsToContours({ rows: raw.map((r) => ({ rid: r.rid, c: r.c, box: r.box })), contours: contours2(), imageWidth: 1e3, imageHeight: 1e3 });
  const a0 = before.contours.find((c) => c.id === "A");
  ok("C0 \uFF08\u590D\u73B0\uFF09\u6CA1\u6709\u96F6\u4EF6\u8EAB\u4EFD\uFF1A\u53EA\u7ED1\u539F\u884C\u3001\xD74\uFF0C\u590D\u5236\u884C\u6CA1\u914D\u4E0A", a0.partRowId === "r0" && a0.copyCount === 4 && before.pairs.length === 1, a0);
  const split = withParts([row("r0", "\u4FA7\u677F", "4"), row("r-1-aa", "\u4FA7\u677F", "2", { splitOf: "r0" })]);
  const res = bindRowsToContours({ rows: split, contours: contours2(), imageWidth: 1e3, imageHeight: 1e3 });
  const a = res.contours.find((c) => c.id === "A");
  ok("C1 \u2605\u5408\u4EF6\u540E\u8F6E\u5ED3\u7ED1\u96F6\u4EF6\u8EAB\u4EFD\u3001\u4EF6\u6570 6", a.partRowId === "r0" && a.copyCount === 6, a);
  eq("C2 \u6458\u8981\uFF1A2 \u884C / 1 \u4E2A\u96F6\u4EF6 / \u7ED1\u4E0A 1", [res.stats.rows, res.stats.parts, res.stats.paired], [2, 1, 1]);
  ok("C3 \u65C1\u8FB9\u7684\u8F6E\u5ED3 B \u4E0D\u88AB\u590D\u5236\u884C\u62A2\u8D70", !res.contours.find((c) => c.id === "B").partRowId);
  eq("C4 bindTotalOf \u7528\u96F6\u4EF6\u6570\uFF1B\u8001\u6458\u8981\u6CA1 parts \u2192 \u884C\u6570", [bindTotalOf({ rows: 2, parts: 1 }), bindTotalOf({ rows: 3 })], [1, 3]);
  const legacy = withParts([row("r0", "\u4FA7\u677F", "4"), row("r-1-cc", "\u4FA7\u677F", "2")]);
  const res2 = bindRowsToContours({ rows: legacy, contours: contours2(), imageWidth: 1e3, imageHeight: 1e3 });
  ok("C5 \u2605\u8001\u590D\u5236\u884C\u63A8\u65AD\u540E\u540C\u6837\u5408\u4EF6 \xD76", res2.contours.find((c) => c.id === "A").copyCount === 6);
  const noBox = withParts([{ ...row("r0", "\u4FA7\u677F", "4"), box: void 0 }, { ...row("r-1-aa", "\u4FA7\u677F", "2", { splitOf: "r0" }), box: void 0 }]);
  eq("C6 \u6CA1\u6846\u7684\u96F6\u4EF6\uFF1A\u6210\u5458\u884C\u5168\u90E8\u8BB0\u5165\u8DF3\u8FC7", bindRowsToContours({ rows: noBox, contours: contours2(), imageWidth: 1e3, imageHeight: 1e3 }).skippedRids, ["r0", "r-1-aa"]);
}
{
  const split = withParts([row("r0", "\u4FA7\u677F", "4"), row("r-1-aa", "\u4FA7\u677F", "2", { splitOf: "r0" })]);
  const s1 = bindingStateOf({ partRowId: "r0" }, split);
  ok("D1 \u7ED1\u96F6\u4EF6\u8EAB\u4EFD \u2192 ok\uFF0C\u5408\u8BA1 6\u30012 \u884C", s1.state === "ok" && s1.part?.total === 6 && s1.part.rows.length === 2);
  ok("D2 \u8001\u7ED1\u5B9A\u6307\u5411\u590D\u5236\u884C rid \u2192 \u4ECD\u7B97\u7ED1\u7740", bindingStateOf({ partRowId: "r-1-aa" }, split).state === "ok");
  const rootGone = withParts([row("r-1-aa", "\u4FA7\u677F", "2", { splitOf: "r0" }), row("r-1-bb", "\u4FA7\u677F", "1", { splitOf: "r0" })]);
  const s3 = bindingStateOf({ partRowId: "r0" }, rootGone);
  ok("D3 \u2605\u5220\u4E86\u539F\u884C\uFF1A\u7ED1\u5B9A\u4ECD\u6709\u6548\uFF0C\u5408\u8BA1\u53D8 3", s3.state === "ok" && s3.part?.total === 3);
  const edited = withParts([row("r0", "\u4FA7\u677F", "5"), row("r-1-aa", "\u4FA7\u677F", "2", { splitOf: "r0" })]);
  eq("D4 \u6539\u6570\u91CF \u2192 \u5408\u8BA1\u5B9E\u65F6\u53D8\uFF085+2\uFF09", bindingStateOf({ partRowId: "r0" }, edited).part?.total, 7);
  ok("D5 \u5168\u5220\u4E86 \u2192 \u5931\u6548", bindingStateOf({ partRowId: "r0" }, []).state === "stale");
}
var image = (id, path, rows) => ({
  id,
  kind: "image",
  nodeType: "infinite-canvas.template-image",
  x: 0,
  y: 0,
  title: `\u56FE${id}`,
  params: { business: { role: "template", attachment: { path, mimeType: "image/png" }, rows } }
});
var table = (id, type, cards) => ({
  id,
  kind: "table",
  nodeType: `infinite-canvas.${type}`,
  x: 0,
  y: 0,
  params: { business: { role: type }, protocolParams: { table: { kind: "table", columns: Array.from({ length: 12 }, (_x, i) => `\u5217${i}`), rowCards: cards } } }
});
var contourNode = { id: "C", kind: "contour", nodeType: "infinite-canvas.contour", x: 0, y: 0 };
var conn = (from, fromPort, toPort) => ({ id: `${from}->C:${toPort}`, from, to: "C", fromPort, toPort, kind: "flow" });
var proj = (up, r) => ({ ...r, src: { nodeId: up, rowId: r.rid, identity: `${up}|${r.rid}` } });
{
  const aRows = [row("a0", "\u4FA7\u677F", "4"), row("r-1-a1", "\u4FA7\u677F", "2", { splitOf: "a0" })];
  const bRows = [row("b0", "\u80CC\u677F", "3", { box: BOX_B })];
  const nodes = [contourNode, image("IA", "a.png", aRows), image("IB", "b.png", bRows), table("RA", "review", aRows.map((r) => proj("IA", r))), table("RB", "review", bRows.map((r) => proj("IB", r)))];
  const conns = [conn("RA", "rows", "rows"), conn("RB", "rows", "rows"), conn("IA", "image", "image"), conn("IB", "image", "image")];
  const sources = collectInboundSources(nodes, conns, "C", SOURCE_PRODUCERS);
  const groups = rowsGroupsOf(nodes, sources);
  const ga = groups.find((g) => g.ownerNodeId === "IA");
  eq("E1 \u2605\u62C6\u5206\u884C\u5F52\u539F\u884C\u90A3\u5F20\u56FE", ga?.rows.map((r) => `${r.rid}:${r.partKey ?? "-"}`), ["a0:-", "r-1-a1:a0"]);
  const fa = rowsOfFrame({ source: { nodeId: "IA", path: "a.png", mimeType: "image/png" } }, 2, groups);
  eq("E2 \u5E27 a.png \u62FF\u5230\u4E24\u884C\uFF08\u542B\u62C6\u5206\u884C\uFF09\uFF0C\u5E27 b.png \u4E0D\u4E32", [fa.map((r) => r.rid), rowsOfFrame({ source: { nodeId: "IB", path: "b.png", mimeType: "image/png" } }, 2, groups).map((r) => r.rid)], [["a0", "r-1-a1"], ["b0"]]);
  const bound = bindRowsToContours({ rows: fa, contours: contours2(), imageWidth: 1e3, imageHeight: 1e3 });
  ok("E3 \u8BE5\u5E27\u914D\u5BF9 \xD76", bound.contours.find((c) => c.id === "A").copyCount === 6);
  const plain = sources.filter((s) => s.sourceKind === "rows" && s.identity === "b0").map((s) => s.payload);
  ok("E4 \u6CA1\u62C6\u8FC7\u7684\u884C payload \u4E0D\u5E26 partKey\uFF08\u4E0E\u4EE5\u524D\u9010\u5B57\u4E00\u81F4\uFF09", plain.length > 0 && plain.every((p) => p.partKey === void 0));
}
{
  const n = table("T", "review", [{ rid: "r0", c: cells("\u4FA7\u677F", "60*40", "4") }, { rid: "r-1-aa", c: cells("\u4FA7\u677F", "60*40", "2"), splitOf: "r0" }]);
  eq("F1 tableConfigOf \u8BFB\u51FA splitOf", tableConfigOf(n).rowCards.map((c) => c.splitOf ?? "-"), ["-", "r0"]);
  const shaped = setTableShape(n, tableConfigOf(n).columns, tableConfigOf(n).rowCards);
  eq("F2 setTableShape \u6574\u6761\u642C\uFF08\u64A4\u9500\u5FEB\u7167/\u91CD\u5199\u90FD\u5E26\u7740\uFF09", tableConfigOf(shaped).rowCards[1].splitOf, "r0");
  const sheet = table("S", "sheet", []);
  const committed = sheetRowSource.commitRows(sheet, [
    { rid: "s-1", c: cells("\u4FA7\u677F", "60*40", "4"), src: { nodeId: "R", rowId: "r0", identity: "R|r0" }, touched: [7] },
    { rid: "r-1-q", c: cells("\u4FA7\u677F", "60*40", "2"), splitOf: "s-1" }
  ]);
  const sc = tableConfigOf(committed).rowCards;
  ok("F3 \u2605\u7528\u6599\u8868\u63D0\u4EA4\u6574\u6761\u642C\uFF08src / touched / splitOf \u4E0D\u518D\u88AB\u88C1\u6389\uFF09", sc[0].src?.nodeId === "R" && sc[0].touched?.[0] === 7 && sc[1].splitOf === "s-1", sc);
  const src = (from, r) => ({ fromNodeId: from, ownerNodeId: from, fromPort: "rows", sourceKind: "rows", identity: r.rid, payload: { rid: r.rid, c: r.c, ...r.splitOf ? { splitOf: r.splitOf } : {} } });
  const up = [{ rid: "r0", c: cells("\u4FA7\u677F", "60*40", "4") }, { rid: "r-1-aa", c: cells("\u4FA7\u677F", "60*40", "2"), splitOf: "r0" }];
  const rv = derive2(table("R", "review", []), up.map((r) => src("IMG", r)), { nodes: [], connections: [] }).node;
  eq("F4 \u6838\u5BF9\u8868\u6D3E\u751F\u5E26 splitOf\uFF08\u540C rid \u7A7A\u95F4\uFF09", tableConfigOf(rv).rowCards.map((c) => c.splitOf ?? "-"), ["-", "r0"]);
  const rv2 = derive2(table("R", "review", [{ rid: "r0", c: cells("\u4FA7\u677F", "60*40", "4"), src: { nodeId: "IMG", rowId: "r0", identity: "IMG|r0" } }, { rid: "r-1-aa", c: cells("\u4FA7\u677F", "60*40", "2"), src: { nodeId: "IMG", rowId: "r-1-aa", identity: "IMG|r-1-aa" } }]), up.map((r) => src("IMG", r)), { nodes: [], connections: [] }).node;
  eq("F5 \u5DF2\u6709\u6295\u5F71\u884C\u7F3A splitOf \u2192 \u4ECE\u771F\u8EAB\u8865\u4E0A\uFF08\u5224\u53D8\u5316\u542B splitOf\uFF09", tableConfigOf(rv2).rowCards[1].splitOf, "r0");
  const sh = derive(table("S", "sheet", []), up.map((r) => src("R", r)), { nodes: [], connections: [] }).node;
  eq("F6 \u2605\u7528\u6599\u8868\u6D3E\u751F\uFF1AsplitOf \u6362\u6210\u7528\u6599\u8868\u7684\u53F7", tableConfigOf(sh).rowCards.map((c) => c.splitOf ?? "-"), ["-", sheetRowIdOf("R", "r0")]);
  const shAgain = derive(sh, [src("R", up[0]), src("R", { ...up[1], splitOf: void 0 })], { nodes: [], connections: [] }).node;
  eq("F7 \u6765\u6E90\u53BB\u6389 splitOf \u2192 \u7528\u6599\u8868\u4E5F\u53BB\u6389\uFF08\u4E0D\u7559\u65E7\u503C\uFF09", tableConfigOf(shAgain).rowCards[1].splitOf, void 0);
  const img = image("IMG", "a.png", [{ rid: "r0", c: cells("\u4FA7\u677F", "60*40", "6") }]);
  const rev = table("R", "review", [{ rid: "r0", c: cells("\u4FA7\u677F", "60*40", "6"), src: { nodeId: "IMG", rowId: "r0", identity: "IMG|r0" } }]);
  const after = commitTableRows([img, rev], "R", [
    { rid: "r0", c: cells("\u4FA7\u677F", "60*40", "4"), src: { nodeId: "IMG", rowId: "r0", identity: "IMG|r0" } },
    { rid: "r-1-zz", c: cells("\u4FA7\u677F", "60*40", "2"), splitOf: "r0" }
  ]);
  const imgRows = businessOf(after.find((x) => x.id === "IMG")).rows ?? [];
  eq("F8 \u2605\u6838\u5BF9\u8868\u590D\u5236\u884C\u843D\u5230\u56FE\u7247\u771F\u8EAB\uFF1A\u5E26 splitOf\u3001\u539F\u884C\u6570\u91CF\u6539\u6210 4", imgRows.map((r) => `${r.rid}:${r.c[4]}:${r.splitOf ?? "-"}`), ["r0:4:-", "r-1-zz:2:r0"]);
  const s1 = sheetRowIdOf("R", "r0");
  const sheetT = table("S", "sheet", [{ rid: s1, c: cells("\u4FA7\u677F", "60*40", "6"), src: { nodeId: "R", identity: "R|r0" } }]);
  const after2 = commitTableRows([img, rev, sheetT], "S", [
    { rid: s1, c: cells("\u4FA7\u677F", "60*40", "4"), src: { nodeId: "R", identity: "R|r0" } },
    { rid: "r-1-yy", c: cells("\u4FA7\u677F", "60*40", "2"), splitOf: s1 }
  ]);
  const imgRows2 = businessOf(after2.find((x) => x.id === "IMG")).rows ?? [];
  eq("F9 \u7528\u6599\u8868\u63D0\u4EA4\u4E0D\u5F80\u56FE\u7247\u8FFD\u52A0\uFF08\u884C\u8EAB\u4EFD\u4E0D\u4E32\u5C42\uFF09", imgRows2.map((r) => r.rid), ["r0"]);
  const sRows = tableConfigOf(after2.find((x) => x.id === "S")).rowCards;
  eq("F10 \u7528\u6599\u8868\u590D\u5236\u884C\u81EA\u5E26 splitOf \u2192 \u7528\u6599\u8868\u5185\u5408\u4EF6", [sRows[1].splitOf, keys(sRows)], [s1, [`${s1}>${s1}`, `r-1-yy>${s1}`]]);
}
{
  const queries = strip(read("src/app/editor/business/flow/queries.ts"));
  const contourDer = strip(read("src/app/editor/business/flow/derivers/contour.ts"));
  const node = strip(read("src/app/editor/business/nodes/contourNode.tsx"));
  const core = strip(read("src/app/editor/business/table/TableEditorCore.tsx"));
  const binding = strip(read("src/app/editor/business/contour/row-binding.ts"));
  ok("G1 \u2605\u6392\u7248\uFF1Arid \u2192 partKey \u2192 \u540D\u79F0", /geoByRid\.get\(rid\) \?\? \(partKey \? geoByRid\.get\(partKey\) : undefined\) \?\? \(partName/.test(queries));
  ok("G2 \u2605\u8F6E\u5ED3\u6E05\u7406\uFF1A\u6D3B\u8EAB\u4EFD\u542B partKey", /aliveRowIds\.add\(partKey\)/.test(contourDer));
  ok("G3 \u2605\u6309\u884C\u751F\u6210\u6309\u96F6\u4EF6", /planSynthFrames\(parts\.map\(\(p\) => \(\{ rid: p\.partKey, cells: p\.row\.c \}\)\)\)/.test(node));
  ok("G4 \u2605\u4E0B\u62C9\u6309\u96F6\u4EF6\uFF08partOption\uFF09\uFF0Cvalue = \u96F6\u4EF6\u8EAB\u4EFD", /value=\{p\.partKey\}/.test(node) && /activePart\?\.partKey/.test(node) && /parts\.map\(partOption\)/.test(node) && !/rowOption/.test(node));
  ok("G5 \u624B\u52A8\u7ED1\u5B9A\u7ED1\u5408\u4EF6\u4EE3\u8868\u884C", /manualBindPatch\(part\.row\)/.test(node));
  ok("G6 \u2605\u4E24\u5904\u590D\u5236\u884C\u5171\u7528 splitCopyOf\uFF0C\u4E0D\u518D\u5404\u5199\u4E00\u4EFD", (core.match(/splitCopyOf\(/g) ?? []).length === 2 && !/delete copy\.src/.test(core));
  ok("G7 \u914D\u5BF9\u524D\u5408\u4EF6\uFF08mergePartRows\uFF09\uFF0C\u7B97\u6CD5\u6587\u4EF6\u4E0D\u52A8", /const rowParts = mergePartRows\(allRows\)/.test(binding));
  ok("G8 \u72B6\u6001\u80F6\u56CA\u603B\u6570 = \u96F6\u4EF6\u6570", /已绑 \$\{stats\.paired\}\/\$\{stats\.parts\}/.test(node));
}
console.log(`[\u62C6\u5206\u884C\u5408\u4EF6] \u901A\u8FC7 ${pass} \u6761${fail2 ? `\uFF0C\u5931\u8D25 ${fail2} \u6761` : ""}`);
if (fail2) process.exit(1);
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
