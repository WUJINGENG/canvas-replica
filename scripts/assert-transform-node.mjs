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

// node_modules/react/cjs/react-jsx-runtime.production.js
var require_react_jsx_runtime_production = __commonJS({
  "node_modules/react/cjs/react-jsx-runtime.production.js"(exports) {
    "use strict";
    var REACT_ELEMENT_TYPE = /* @__PURE__ */ Symbol.for("react.transitional.element");
    var REACT_FRAGMENT_TYPE = /* @__PURE__ */ Symbol.for("react.fragment");
    function jsxProd(type, config, maybeKey) {
      var key = null;
      void 0 !== maybeKey && (key = "" + maybeKey);
      void 0 !== config.key && (key = "" + config.key);
      if ("key" in config) {
        maybeKey = {};
        for (var propName in config)
          "key" !== propName && (maybeKey[propName] = config[propName]);
      } else maybeKey = config;
      config = maybeKey.ref;
      return {
        $$typeof: REACT_ELEMENT_TYPE,
        type,
        key,
        ref: void 0 !== config ? config : null,
        props: maybeKey
      };
    }
    exports.Fragment = REACT_FRAGMENT_TYPE;
    exports.jsx = jsxProd;
    exports.jsxs = jsxProd;
  }
});

// node_modules/react/cjs/react-jsx-runtime.development.js
var require_react_jsx_runtime_development = __commonJS({
  "node_modules/react/cjs/react-jsx-runtime.development.js"(exports) {
    "use strict";
    "production" !== process.env.NODE_ENV && (function() {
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
      function jsxDEVImpl(type, config, maybeKey, isStaticChildren, debugStack, debugTask) {
        var children = config.children;
        if (void 0 !== children)
          if (isStaticChildren)
            if (isArrayImpl(children)) {
              for (isStaticChildren = 0; isStaticChildren < children.length; isStaticChildren++)
                validateChildKeys(children[isStaticChildren]);
              Object.freeze && Object.freeze(children);
            } else
              console.error(
                "React.jsx: Static children should always be an array. You are likely explicitly calling React.jsxs or React.jsxDEV. Use the Babel transform instead."
              );
          else validateChildKeys(children);
        if (hasOwnProperty.call(config, "key")) {
          children = getComponentNameFromType(type);
          var keys = Object.keys(config).filter(function(k) {
            return "key" !== k;
          });
          isStaticChildren = 0 < keys.length ? "{key: someKey, " + keys.join(": ..., ") + ": ...}" : "{key: someKey}";
          didWarnAboutKeySpread[children + isStaticChildren] || (keys = 0 < keys.length ? "{" + keys.join(": ..., ") + ": ...}" : "{}", console.error(
            'A props object containing a "key" prop is being spread into JSX:\n  let props = %s;\n  <%s {...props} />\nReact keys must be passed directly to JSX without using spread:\n  let props = %s;\n  <%s key={someKey} {...props} />',
            isStaticChildren,
            children,
            keys,
            children
          ), didWarnAboutKeySpread[children + isStaticChildren] = true);
        }
        children = null;
        void 0 !== maybeKey && (checkKeyStringCoercion(maybeKey), children = "" + maybeKey);
        hasValidKey(config) && (checkKeyStringCoercion(config.key), children = "" + config.key);
        if ("key" in config) {
          maybeKey = {};
          for (var propName in config)
            "key" !== propName && (maybeKey[propName] = config[propName]);
        } else maybeKey = config;
        children && defineKeyPropWarningGetter(
          maybeKey,
          "function" === typeof type ? type.displayName || type.name || "Unknown" : type
        );
        return ReactElement(
          type,
          children,
          maybeKey,
          getOwner(),
          debugStack,
          debugTask
        );
      }
      function validateChildKeys(node) {
        isValidElement(node) ? node._store && (node._store.validated = 1) : "object" === typeof node && null !== node && node.$$typeof === REACT_LAZY_TYPE && ("fulfilled" === node._payload.status ? isValidElement(node._payload.value) && node._payload.value._store && (node._payload.value._store.validated = 1) : node._store && (node._store.validated = 1));
      }
      function isValidElement(object) {
        return "object" === typeof object && null !== object && object.$$typeof === REACT_ELEMENT_TYPE;
      }
      var React = require_react(), REACT_ELEMENT_TYPE = /* @__PURE__ */ Symbol.for("react.transitional.element"), REACT_PORTAL_TYPE = /* @__PURE__ */ Symbol.for("react.portal"), REACT_FRAGMENT_TYPE = /* @__PURE__ */ Symbol.for("react.fragment"), REACT_STRICT_MODE_TYPE = /* @__PURE__ */ Symbol.for("react.strict_mode"), REACT_PROFILER_TYPE = /* @__PURE__ */ Symbol.for("react.profiler"), REACT_CONSUMER_TYPE = /* @__PURE__ */ Symbol.for("react.consumer"), REACT_CONTEXT_TYPE = /* @__PURE__ */ Symbol.for("react.context"), REACT_FORWARD_REF_TYPE = /* @__PURE__ */ Symbol.for("react.forward_ref"), REACT_SUSPENSE_TYPE = /* @__PURE__ */ Symbol.for("react.suspense"), REACT_SUSPENSE_LIST_TYPE = /* @__PURE__ */ Symbol.for("react.suspense_list"), REACT_MEMO_TYPE = /* @__PURE__ */ Symbol.for("react.memo"), REACT_LAZY_TYPE = /* @__PURE__ */ Symbol.for("react.lazy"), REACT_ACTIVITY_TYPE = /* @__PURE__ */ Symbol.for("react.activity"), REACT_CLIENT_REFERENCE = /* @__PURE__ */ Symbol.for("react.client.reference"), ReactSharedInternals = React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE, hasOwnProperty = Object.prototype.hasOwnProperty, isArrayImpl = Array.isArray, createTask = console.createTask ? console.createTask : function() {
        return null;
      };
      React = {
        react_stack_bottom_frame: function(callStackForError) {
          return callStackForError();
        }
      };
      var specialPropKeyWarningShown;
      var didWarnAboutElementRef = {};
      var unknownOwnerDebugStack = React.react_stack_bottom_frame.bind(
        React,
        UnknownOwner
      )();
      var unknownOwnerDebugTask = createTask(getTaskName(UnknownOwner));
      var didWarnAboutKeySpread = {};
      exports.Fragment = REACT_FRAGMENT_TYPE;
      exports.jsx = function(type, config, maybeKey) {
        var trackActualOwner = 1e4 > ReactSharedInternals.recentlyCreatedOwnerStacks++;
        return jsxDEVImpl(
          type,
          config,
          maybeKey,
          false,
          trackActualOwner ? Error("react-stack-top-frame") : unknownOwnerDebugStack,
          trackActualOwner ? createTask(getTaskName(type)) : unknownOwnerDebugTask
        );
      };
      exports.jsxs = function(type, config, maybeKey) {
        var trackActualOwner = 1e4 > ReactSharedInternals.recentlyCreatedOwnerStacks++;
        return jsxDEVImpl(
          type,
          config,
          maybeKey,
          true,
          trackActualOwner ? Error("react-stack-top-frame") : unknownOwnerDebugStack,
          trackActualOwner ? createTask(getTaskName(type)) : unknownOwnerDebugTask
        );
      };
    })();
  }
});

// node_modules/react/jsx-runtime.js
var require_jsx_runtime = __commonJS({
  "node_modules/react/jsx-runtime.js"(exports, module) {
    "use strict";
    if (process.env.NODE_ENV === "production") {
      module.exports = require_react_jsx_runtime_production();
    } else {
      module.exports = require_react_jsx_runtime_development();
    }
  }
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
  [BUSINESS_NODE_TYPES.transform]: "transform"
};
var BUSINESS_FLOW = {
  [BUSINESS_NODE_TYPES.productImage]: [BUSINESS_NODE_TYPES.templateImage, BUSINESS_NODE_TYPES.dxf],
  [BUSINESS_NODE_TYPES.templateImage]: [BUSINESS_NODE_TYPES.review, FUTURE_NODE_TYPES.contour],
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
    FUTURE_NODE_TYPES.nesting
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

// src/app/editor/quickMenuIcons.ts
var QUICK_MENU_ICONS = {
  TEXT: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M208,56V88a8,8,0,0,1-16,0V64H136V192h24a8,8,0,0,1,0,16H96a8,8,0,0,1,0-16h24V64H64V88a8,8,0,0,1-16,0V56a8,8,0,0,1,8-8H200A8,8,0,0,1,208,56Z"></path></svg>',
  UPLOAD: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M213.66,82.34l-56-56A8,8,0,0,0,152,24H56A16,16,0,0,0,40,40V216a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V88A8,8,0,0,0,213.66,82.34ZM160,51.31,188.69,80H160ZM200,216H56V40h88V88a8,8,0,0,0,8,8h48V216Zm-42.34-77.66a8,8,0,0,1-11.32,11.32L136,139.31V184a8,8,0,0,1-16,0V139.31l-10.34,10.35a8,8,0,0,1-11.32-11.32l24-24a8,8,0,0,1,11.32,0Z"></path></svg>',
  IMAGE_COMPARE: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M208,32H48A16,16,0,0,0,32,48V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V48A16,16,0,0,0,208,32ZM48,48H208v77.38l-24.69-24.7a16,16,0,0,0-22.62,0L53.37,208H48ZM208,208H76l96-96,36,36v60ZM96,120A24,24,0,1,0,72,96,24,24,0,0,0,96,120Zm0-32a8,8,0,1,1-8,8A8,8,0,0,1,96,88Z"></path></svg>',
  TONE: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M208,32H48A16,16,0,0,0,32,48V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V48A16,16,0,0,0,208,32ZM48,48H208v77.38l-24.69-24.7a16,16,0,0,0-22.62,0L53.37,208H48ZM208,208H76l96-96,36,36v60ZM96,120A24,24,0,1,0,72,96,24,24,0,0,0,96,120Zm0-32a8,8,0,1,1-8,8A8,8,0,0,1,96,88Z"></path></svg>',
  GROUP: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M80,48a8,8,0,0,1-8,8H40V72a8,8,0,0,1-16,0V56A16,16,0,0,1,40,40H72A8,8,0,0,1,80,48ZM32,152a8,8,0,0,0,8-8V112a8,8,0,0,0-16,0v32A8,8,0,0,0,32,152Zm40,48H40V184a8,8,0,0,0-16,0v16a16,16,0,0,0,16,16H72a8,8,0,0,0,0-16Zm72,0H112a8,8,0,0,0,0,16h32a8,8,0,0,0,0-16Zm80-24a8,8,0,0,0-8,8v16H184a8,8,0,0,0,0,16h32a16,16,0,0,0,16-16V184A8,8,0,0,0,224,176Zm0-72a8,8,0,0,0-8,8v32a8,8,0,0,0,16,0V112A8,8,0,0,0,224,104Zm-8-64H184a8,8,0,0,0,0,16h32V72a8,8,0,0,0,16,0V56A16,16,0,0,0,216,40Zm-72,0H112a8,8,0,0,0,0,16h32a8,8,0,0,0,0-16Z"></path></svg>',
  JUNCTION: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M232,64a32,32,0,1,0-40,31v17a8,8,0,0,1-8,8H96a23.84,23.84,0,0,0-8,1.38V95a32,32,0,1,0-16,0v66a32,32,0,1,0,16,0V144a8,8,0,0,1,8-8h88a24,24,0,0,0,24-24V95A32.06,32.06,0,0,0,232,64ZM64,64A16,16,0,1,1,80,80,16,16,0,0,1,64,64ZM96,192a16,16,0,1,1-16-16A16,16,0,0,1,96,192ZM200,80a16,16,0,1,1,16-16A16,16,0,0,1,200,80Z"></path></svg>',
  STICKY: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M88,96a8,8,0,0,1,8-8h64a8,8,0,0,1,0,16H96A8,8,0,0,1,88,96Zm8,40h64a8,8,0,0,0,0-16H96a8,8,0,0,0,0,16Zm32,16H96a8,8,0,0,0,0,16h32a8,8,0,0,0,0-16ZM224,48V156.69A15.86,15.86,0,0,1,219.31,168L168,219.31A15.86,15.86,0,0,1,156.69,224H48a16,16,0,0,1-16-16V48A16,16,0,0,1,48,32H208A16,16,0,0,1,224,48ZM48,208H152V160a8,8,0,0,1,8-8h48V48H48Zm120-40v28.7L196.69,168Z"></path></svg>',
  GENERATOR: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M48,64a8,8,0,0,1,8-8H72V40a8,8,0,0,1,16,0V56h16a8,8,0,0,1,0,16H88V88a8,8,0,0,1-16,0V72H56A8,8,0,0,1,48,64ZM184,192h-8v-8a8,8,0,0,0-16,0v8h-8a8,8,0,0,0,0,16h8v8a8,8,0,0,0,16,0v-8h8a8,8,0,0,0,0-16Zm56-48H224V128a8,8,0,0,0-16,0v16H192a8,8,0,0,0,0,16h16v16a8,8,0,0,0,16,0V160h16a8,8,0,0,0,0-16ZM219.31,80,80,219.31a16,16,0,0,1-22.62,0L36.68,198.63a16,16,0,0,1,0-22.63L176,36.69a16,16,0,0,1,22.63,0l20.68,20.68A16,16,0,0,1,219.31,80Zm-54.63,32L144,91.31l-96,96L68.68,208ZM208,68.69,187.31,48l-32,32L176,100.69Z"></path></svg>',
  MIDJOURNEY: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M48,64a8,8,0,0,1,8-8H72V40a8,8,0,0,1,16,0V56h16a8,8,0,0,1,0,16H88V88a8,8,0,0,1-16,0V72H56A8,8,0,0,1,48,64ZM184,192h-8v-8a8,8,0,0,0-16,0v8h-8a8,8,0,0,0,0,16h8v8a8,8,0,0,0,16,0v-8h8a8,8,0,0,0,0-16Zm56-48H224V128a8,8,0,0,0-16,0v16H192a8,8,0,0,0,0,16h16v16a8,8,0,0,0,16,0V160h16a8,8,0,0,0,0-16ZM219.31,80,80,219.31a16,16,0,0,1-22.62,0L36.68,198.63a16,16,0,0,1,0-22.63L176,36.69a16,16,0,0,1,22.63,0l20.68,20.68A16,16,0,0,1,219.31,80Zm-54.63,32L144,91.31l-96,96L68.68,208ZM208,68.69,187.31,48l-32,32L176,100.69Z"></path></svg>',
  AGENT: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M248,124a56.11,56.11,0,0,0-32-50.61V72a48,48,0,0,0-88-26.49A48,48,0,0,0,40,72v1.39a56,56,0,0,0,0,101.2V176a48,48,0,0,0,88,26.49A48,48,0,0,0,216,176v-1.41A56.09,56.09,0,0,0,248,124ZM88,208a32,32,0,0,1-31.81-28.56A55.87,55.87,0,0,0,64,180h8a8,8,0,0,0,0-16H64A40,40,0,0,1,50.67,86.27,8,8,0,0,0,56,78.73V72a32,32,0,0,1,64,0v68.26A47.8,47.8,0,0,0,88,128a8,8,0,0,0,0,16,32,32,0,0,1,0,64Zm104-44h-8a8,8,0,0,0,0,16h8a55.87,55.87,0,0,0,7.81-.56A32,32,0,1,1,168,144a8,8,0,0,0,0-16,47.8,47.8,0,0,0-32,12.26V72a32,32,0,0,1,64,0v6.73a8,8,0,0,0,5.33,7.54A40,40,0,0,1,192,164Zm16-52a8,8,0,0,1-8,8h-4a36,36,0,0,1-36-36V80a8,8,0,0,1,16,0v4a20,20,0,0,0,20,20h4A8,8,0,0,1,208,112ZM60,120H56a8,8,0,0,1,0-16h4A20,20,0,0,0,80,84V80a8,8,0,0,1,16,0v4A36,36,0,0,1,60,120Z"></path></svg>',
  TABLE: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M224,48H32a8,8,0,0,0-8,8V192a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A8,8,0,0,0,224,48ZM40,112H80v32H40Zm56,0H216v32H96ZM216,64V96H40V64ZM40,160H80v32H40Zm176,32H96V160H216v32Z"></path></svg>',
  DIRECTOR3D: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M208,56H180.28L166.65,35.56A8,8,0,0,0,160,32H96a8,8,0,0,0-6.65,3.56L75.71,56H48A24,24,0,0,0,24,80V192a24,24,0,0,0,24,24H208a24,24,0,0,0,24-24V80A24,24,0,0,0,208,56Zm8,136a8,8,0,0,1-8,8H48a8,8,0,0,1-8-8V80a8,8,0,0,1,8-8H80a8,8,0,0,0,6.66-3.56L100.28,48h55.43l13.63,20.44A8,8,0,0,0,176,72h32a8,8,0,0,1,8,8ZM128,88a44,44,0,1,0,44,44A44.05,44.05,0,0,0,128,88Zm0,72a28,28,0,1,1,28-28A28,28,0,0,1,128,160Z"></path></svg>',
  HISTORY_ASSET: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm0,192a88,88,0,1,1,88-88A88.1,88.1,0,0,1,128,216Zm64-88a8,8,0,0,1-8,8H128a8,8,0,0,1-8-8V72a8,8,0,0,1,16,0v48h48A8,8,0,0,1,192,128Z"></path></svg>'
};

// src/app/editor/business/nodes/transformNode.tsx
var import_react4 = __toESM(require_react(), 1);

// src/shared/scopes.ts
var V = { "data-v-11564ed9": "" };

// src/app/editor/nodes/BodyContext.tsx
var import_react = __toESM(require_react(), 1);
var import_jsx_runtime = __toESM(require_jsx_runtime(), 1);
var Ctx = (0, import_react.createContext)(null);
function useBodyDoc() {
  const v = (0, import_react.useContext)(Ctx);
  if (!v) throw new Error("\u6B63\u6587\u5FC5\u987B\u653E\u5728 BodyDocProvider \u5185\uFF08\u89C6\u56FE\u5C42\u6CE8\u5165\uFF09");
  return v;
}

// src/app/editor/nodes/table/tableModel.ts
var TABLE_MAX_COLUMNS = 200;
var TABLE_MAX_ROWS = 5e3;
var TABLE_MAX_CELL_CHARS = 2e4;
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

// src/app/editor/business/flow/source.ts
function inboundConnections(connections, nodeId) {
  return connections.filter((c) => c.to === nodeId);
}
function collectInboundSources(nodes, connections, nodeId, producers) {
  const ctx = { nodes, connections, producers };
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out = [];
  for (const conn of inboundConnections(connections, nodeId)) {
    const upstream = byId.get(conn.from);
    if (!upstream) continue;
    const produce = producers.get(nodeTypeOf(upstream));
    if (!produce) continue;
    for (const source of produce(upstream, ctx)) {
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
var round2 = (n) => Math.round(n * 100) / 100;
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
function expandSpecList(list, spec2, factor, overrideSpecs) {
  const src = Array.isArray(list) ? list.slice() : [];
  const idx = src.indexOf(spec2);
  if (idx < 0) return { list: src, matched: false, changed: false };
  const before = src.join("");
  const f = Number.isFinite(Number(factor)) && Number(factor) > 1 ? Math.floor(Number(factor)) : 1;
  let insertion;
  if (Array.isArray(overrideSpecs) && overrideSpecs.length) {
    insertion = overrideSpecs.slice();
  } else if (f <= 1) {
    insertion = [spec2];
  } else if (/左|右/.test(spec2)) {
    const partner = /左/.test(spec2) ? spec2.replace("\u5DE6", "\u53F3") : spec2.replace("\u53F3", "\u5DE6");
    insertion = f === 2 ? /左/.test(spec2) ? [spec2, partner] : [partner, spec2] : Array(f).fill(spec2);
  } else {
    insertion = Array(f).fill(spec2);
  }
  const rest = src.filter((_, i) => i !== idx);
  const merged = [...rest.slice(0, idx), ...insertion, ...rest.slice(idx)];
  const next = sortSpecs(merged);
  return { list: next, matched: true, changed: next.join("") !== before };
}
function removeSpecFrom(list, spec2) {
  const src = Array.isArray(list) ? list : [];
  const next = src.filter((s) => s !== spec2);
  return { list: sortSpecs(next), matched: next.length !== src.length };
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
function deleteSpec(data, spec2) {
  return mapDataRows(data, (r) => {
    const splits = splitSpecs(r[COL.split]);
    if (splits.length === 0 || !splits.includes(spec2)) return r;
    const rest = splits.filter((s) => s !== spec2);
    if (rest.length === 0) return null;
    const row = cloneRow(r);
    const Q = parseFloat(row[COL.qty]) || 0;
    if (Q > 0 && splits.length > 1) row[COL.qty] = String(Q * (rest.length / splits.length));
    row[COL.split] = sortSpecs(rest).join("\uFF0C");
    return row;
  });
}
function multiplySpec(data, spec2, factor, overrideSpecs) {
  return mapDataRows(data, (r) => {
    const splits = splitSpecs(r[COL.split]);
    if (!splits.includes(spec2)) return r;
    const grown = expandSpecList(splits, spec2, factor, overrideSpecs);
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
function adjustSize(data, delta, spec2) {
  if (!delta) return data;
  const source = spec2 ? expandSpecRows(data) : data;
  return mapDataRows(source, (r) => {
    if (spec2 && !splitSpecs(r[COL.split]).includes(spec2)) return r;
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
function applyReviewTransforms(reviewData, transforms) {
  if (!reviewData) return reviewData;
  const out = { ...reviewData };
  let specList = splitSpecs(reviewData.productSpec);
  let deltaTotal = 0;
  for (const t of transforms ?? []) {
    if (!t) continue;
    if (t.type === "deleteSpec" && t.spec) {
      const r = removeSpecFrom(specList, t.spec);
      if (!r.matched) continue;
      specList = r.list;
      const seg = Number(t.segmentLength);
      if (Number.isFinite(seg) && seg) deltaTotal -= seg;
    } else if (t.type === "multiplySpec" && t.spec) {
      const r = expandSpecList(specList, t.spec, t.factor, t.overrideSpecs);
      if (!r.matched || !r.changed) continue;
      specList = r.list;
      const seg = Number(t.segmentLength);
      if (Number.isFinite(seg) && seg) deltaTotal += seg;
    } else if ((t.type === "adjustSize" || t.type === "adjustSizeBySpec") && t.delta) {
      const n = t.spec ? 1 : specList.length || 1;
      deltaTotal += t.delta * n;
    }
  }
  out.productSpec = specList.join("+");
  const sizeText = String(reviewData.productSize || "").trim();
  const sizeMatch = sizeText.match(/(\d+(?:\.\d+)?)/);
  if (sizeMatch && deltaTotal !== 0) {
    const newLen = parseFloat(sizeMatch[1]) + deltaTotal;
    out.productSize = sizeText.replace(sizeMatch[1], String(round2(Math.max(0, newLen))));
  }
  return out;
}

// src/app/editor/business/transform/transformParams.ts
var TRANSFORM_ROLE = "transform";
function withTransform(node, patch) {
  return withBusiness(node, { role: TRANSFORM_ROLE, ...patch });
}
function transformOpsOf(node) {
  const data = businessOf(node);
  const ops = data?.transform?.ops;
  return Array.isArray(ops) ? ops : [];
}
function setTransformOps(node, ops) {
  return withTransform(node, {
    transform: { ops: ops.slice(), at: Date.now() }
  });
}
function hasTransform(node) {
  return transformOpsOf(node).length > 0;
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
var transformProducer = (node, ctx) => {
  const rowSources = ctx ? sourcesAtPort(ctx.nodes, ctx.connections, node.id, ctx.producers, "rows") : [];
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
var import_react2 = __toESM(require_react(), 1);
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
    const contours = frame?.contours;
    if (!path || !Array.isArray(contours) || contours.length === 0) continue;
    out.push({
      fromNodeId: node.id,
      fromPort: "",
      sourceKind: "parts",
      identity: String(frame?.id ?? path),
      payload: {
        path,
        imageWidth: Number(frame?.imageWidth) || 0,
        imageHeight: Number(frame?.imageHeight) || 0,
        contours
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
var nestingProducer = (node, ctx) => {
  if (!ctx) return [];
  const layout = businessOf(node)?.layout;
  const out = [];
  const wood = layout?.wood;
  const sets = Math.max(1, Math.round(Number(wood?.sets) || 1));
  const kerfMm = Number(wood?.kerfMm) > 0 ? Number(wood?.kerfMm) : DEFAULT_KERF_MM;
  const woodRows = sourcesAtPort(ctx.nodes, ctx.connections, node.id, ctx.producers, "sheet").filter((s) => s.sourceKind === "rows").map((s) => (s.payload.c ?? []).slice());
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
    const tableRows = sourcesAtPort(ctx.nodes, ctx.connections, node.id, ctx.producers, "rows").filter((s) => s.sourceKind === "rows").map((s) => (s.payload.c ?? []).slice());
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
function sourcesAtPortOf(nodes, connections, nodeId, portId) {
  return sourcesAtPort(nodes, connections, nodeId, SOURCE_PRODUCERS, portId);
}

// src/app/editor/business/bom/table1.ts
function table1Of(rows) {
  const width = REVIEW_HEADERS.length;
  const body = rows.map((row) => {
    const cells = row.c ?? [];
    const out = new Array(width);
    for (let i = 0; i < width; i += 1) {
      const v = cells[i];
      out[i] = v == null ? "" : String(v);
    }
    return out;
  });
  return [REVIEW_HEADERS.slice(), ...body];
}
function rowsFromTable1(table1Data, prefix = "transform") {
  const body = table1Data.slice(1);
  return body.map((row, i) => {
    const c = new Array(REVIEW_HEADERS.length).fill("");
    for (let k = 0; k < c.length; k += 1) {
      const v = row[k];
      c[k] = v == null ? "" : String(v);
    }
    return { rid: `${prefix}-${i}`, c };
  });
}

// src/app/editor/business/transform/transformControls.tsx
var import_react3 = __toESM(require_react(), 1);
var import_jsx_runtime2 = __toESM(require_jsx_runtime(), 1);
function optionsOf(rows, col, skipEmpty = true) {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (let i = 1; i < rows.length; i += 1) {
    const v = String(rows[i]?.[col] ?? "").trim();
    if (!v) continue;
    if (skipEmpty && (v === "G" || v === "g")) continue;
    if (seen.has(v)) continue;
    seen.add(v);
    out.push(v);
  }
  return out;
}
function specOptions(rows) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (let i = 1; i < rows.length; i += 1) {
    for (const s of splitSpecs(String(rows[i]?.[10] ?? ""))) {
      const t = s.trim();
      if (!t || seen.has(t)) continue;
      seen.add(t);
      out.push(t);
    }
  }
  return out;
}
function partOptions(rows) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (let i = 1; i < rows.length; i += 1) {
    const p = classifyPart(rows[i]?.[2]);
    if (!p || seen.has(p)) continue;
    seen.add(p);
    out.push(p);
  }
  return out;
}
function Select(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
    "select",
    {
      className: "transform-select",
      value: props.value,
      disabled: props.disabled,
      onChange: (e) => props.onChange(e.target.value),
      onPointerDown: (e) => e.stopPropagation(),
      ...V,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "", children: props.placeholder }),
        props.options.map((o) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: o, children: o }, o))
      ]
    }
  );
}
function TransformControls({ node, rows, onAdd, editable }) {
  const specs = (0, import_react3.useMemo)(() => specOptions(rows), [rows]);
  const parts = (0, import_react3.useMemo)(() => partOptions(rows), [rows]);
  const categories = (0, import_react3.useMemo)(() => optionsOf(rows, 0), [rows]);
  const names = (0, import_react3.useMemo)(() => optionsOf(rows, 1), [rows]);
  const [spec2, setSpec] = (0, import_react3.useState)("");
  const [factor, setFactor] = (0, import_react3.useState)("2");
  const [part, setPart] = (0, import_react3.useState)("");
  const [category, setCategory] = (0, import_react3.useState)("");
  const [name, setName] = (0, import_react3.useState)("");
  const [price, setPrice2] = (0, import_react3.useState)("");
  const [util, setUtil] = (0, import_react3.useState)("");
  const [sizeStep, setSizeStep] = (0, import_react3.useState)("10");
  const sizeDelta = (0, import_react3.useMemo)(() => {
    let sum = 0;
    for (const op of transformOpsOf(node)) {
      if (op.type === "adjustSize" || op.type === "adjustSizeBySpec") sum += Number(op.delta) || 0;
    }
    return sum;
  }, [node]);
  const disabled = !editable || rows.length <= 1;
  const noSpec = !spec2;
  const sizeStepNum = round2(Math.abs(Number(sizeStep)));
  const sizeStepOk = Number.isFinite(sizeStepNum) && sizeStepNum > 0;
  const TABS = [
    { id: "spec", label: "\u89C4\u683C" },
    { id: "part", label: "\u90E8\u4EF6" },
    { id: "size", label: "\u5C3A\u5BF8" },
    { id: "price", label: "\u4EF7\u683C" },
    { id: "util", label: "\u5229\u7528\u7387" }
  ];
  const [tab, setTab] = (0, import_react3.useState)("spec");
  const categorySelect = /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Select, { value: category, onChange: setCategory, placeholder: "\u9009\u7C7B\u522B", options: categories, disabled });
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "mj-mode-tabs tf-tabs", ...V, children: TABS.map((t) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
      "button",
      {
        type: "button",
        className: tab === t.id ? "on" : "",
        onPointerDown: (e) => e.stopPropagation(),
        onClick: () => setTab(t.id),
        ...V,
        children: t.label
      },
      t.id
    )) }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "transform-controls", ...V, children: [
      tab === "spec" ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "transform-row", ...V, children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "transform-group", ...V, children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Select, { value: spec2, onChange: setSpec, placeholder: "\u9009\u89C4\u683C", options: specs, disabled }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "button",
            {
              type: "button",
              className: "transform-btn danger",
              title: noSpec ? "\u5148\u9009\u8981\u5220\u9664\u7684\u89C4\u683C" : `\u5220\u9664\u300C${spec2}\u300D\u8FD9\u4E2A\u89C4\u683C\uFF08\u6574\u884C\u53EA\u4E3A\u5B83\u670D\u52A1\u65F6\u6574\u884C\u5220\u6389\uFF09`,
              disabled: disabled || noSpec,
              onPointerDown: (e) => e.stopPropagation(),
              onClick: () => {
                if (noSpec) return;
                onAdd({ type: "deleteSpec", spec: spec2 });
              },
              ...V,
              children: "\u5220\u89C4\u683C"
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "transform-group", ...V, children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "input",
            {
              className: "transform-input num",
              type: "number",
              min: 2,
              max: 9,
              value: factor,
              disabled,
              onChange: (e) => setFactor(e.target.value),
              onPointerDown: (e) => e.stopPropagation(),
              ...V
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
            "button",
            {
              type: "button",
              className: "transform-btn accent",
              title: noSpec ? "\u5148\u9009\u8981\u590D\u5236\u7684\u89C4\u683C" : `\u628A\u300C${spec2}\u300D\u590D\u5236\u6210 ${factor} \u4EFD`,
              disabled: disabled || noSpec,
              onPointerDown: (e) => e.stopPropagation(),
              onClick: () => {
                const f = Math.max(2, Math.min(9, Math.round(Number(factor) || 2)));
                if (noSpec) return;
                onAdd({ type: "multiplySpec", spec: spec2, factor: f });
              },
              ...V,
              children: [
                "\xD7",
                factor
              ]
            }
          )
        ] })
      ] }) : null,
      tab === "part" ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "transform-row", ...V, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "transform-group", ...V, children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Select, { value: part, onChange: setPart, placeholder: "\u9009\u90E8\u4EF6", options: parts, disabled }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "button",
          {
            type: "button",
            className: "transform-btn warn",
            title: part ? `\u53EA\u4FDD\u7559\u300C${part}\u300D\u7C7B\u90E8\u4EF6\uFF0C\u5176\u4F59\u884C\u5220\u9664` : "\u5148\u9009\u8981\u4FDD\u7559\u7684\u90E8\u4EF6",
            disabled: disabled || !part,
            onPointerDown: (e) => e.stopPropagation(),
            onClick: () => {
              if (part) onAdd({ type: "filterPart", part });
            },
            ...V,
            children: "\u53EA\u7559"
          }
        )
      ] }) }) : null,
      tab === "size" ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "transform-row", ...V, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "transform-group size", ...V, children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "transform-label", ...V, children: "\u5C3A\u5BF8" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "input",
          {
            className: "transform-input",
            type: "number",
            min: 0.1,
            step: "0.1",
            value: sizeStep,
            disabled,
            title: "\u6BCF\u6B65\u52A0\u51CF\u591A\u5C11\uFF08\u53EF\u5C0F\u6570\uFF0C\u5982 7 \u6216 0.5\uFF09",
            onChange: (e) => setSizeStep(e.target.value),
            onPointerDown: (e) => e.stopPropagation(),
            ...V
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "button",
          {
            type: "button",
            className: "transform-btn danger sq",
            title: `\u6240\u6709\u5305\u677F\u975E G \u7684\u884C\uFF0C\u957F\u5EA6\u51CF ${sizeStepOk ? sizeStepNum : "?"}`,
            disabled: disabled || !sizeStepOk,
            onPointerDown: (e) => e.stopPropagation(),
            onClick: () => onAdd({ type: "adjustSize", delta: -sizeStepNum }),
            ...V,
            children: "\u2212"
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: `transform-delta${sizeDelta === 0 ? "" : sizeDelta > 0 ? " up" : " down"}`, ...V, children: sizeDelta === 0 ? "0" : `${sizeDelta > 0 ? "+" : ""}${sizeDelta}` }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "button",
          {
            type: "button",
            className: "transform-btn accent sq",
            title: `\u6240\u6709\u5305\u677F\u975E G \u7684\u884C\uFF0C\u957F\u5EA6\u52A0 ${sizeStepOk ? sizeStepNum : "?"}`,
            disabled: disabled || !sizeStepOk,
            onPointerDown: (e) => e.stopPropagation(),
            onClick: () => onAdd({ type: "adjustSize", delta: sizeStepNum }),
            ...V,
            children: "+"
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "transform-unit", ...V, children: sizeStepOk ? `\u6BCF\u6B65 ${sizeStepNum}` : "\u6B65\u957F\u65E0\u6548" })
      ] }) }) : null,
      tab === "price" ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "transform-row", ...V, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "transform-group", ...V, children: [
        categorySelect,
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Select, { value: name, onChange: setName, placeholder: "\u5168\u90E8\u540D\u79F0", options: names, disabled }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "input",
          {
            className: "transform-input",
            type: "number",
            min: 0,
            step: "0.01",
            placeholder: "\u5355\u4EF7",
            value: price,
            disabled,
            onChange: (e) => setPrice2(e.target.value),
            onPointerDown: (e) => e.stopPropagation(),
            ...V
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "button",
          {
            type: "button",
            className: "transform-btn",
            title: category ? `\u628A\u300C${category}${name ? " / " + name : ""}\u300D\u7684\u5355\u4EF7\u6539\u6210 ${price || "?"}` : "\u5148\u9009\u7C7B\u522B",
            disabled: disabled || !category || price === "",
            onPointerDown: (e) => e.stopPropagation(),
            onClick: () => {
              const p = Number(price);
              if (!category || !Number.isFinite(p)) return;
              onAdd({ type: "setPrice", category, ...name ? { name } : {}, price: p });
              setPrice2("");
            },
            ...V,
            children: "\u6539\u4EF7"
          }
        )
      ] }) }) : null,
      tab === "util" ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "transform-row", ...V, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "transform-group", ...V, children: [
        categorySelect,
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "input",
          {
            className: "transform-input",
            type: "number",
            min: 1,
            max: 100,
            step: "1",
            placeholder: "\u5229\u7528\u7387%",
            value: util,
            disabled,
            onChange: (e) => setUtil(e.target.value),
            onPointerDown: (e) => e.stopPropagation(),
            ...V
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "button",
          {
            type: "button",
            className: "transform-btn",
            title: category ? `\u628A\u300C${category}\u300D\u7684\u5229\u7528\u7387\u6539\u6210 ${util || "?"}%` : "\u5148\u9009\u7C7B\u522B",
            disabled: disabled || !category || util === "",
            onPointerDown: (e) => e.stopPropagation(),
            onClick: () => {
              const u = Number(util);
              if (!category || !Number.isFinite(u) || u <= 0) return;
              onAdd({ type: "setUtil", category, util: u / 100 });
              setUtil("");
            },
            ...V,
            children: "\u6539\u7387"
          }
        )
      ] }) }) : null
    ] })
  ] });
}

// src/app/editor/business/transform/transformOps.ts
function opKey(op) {
  switch (op.type) {
    case "deleteSpec":
      return `deleteSpec|${op.spec}`;
    case "multiplySpec":
      return `multiplySpec|${op.spec}`;
    case "filterPart":
      return `filterPart|${op.part}`;
    case "adjustSize":
    case "adjustSizeBySpec":
      return `adjustSize|${op.spec ?? ""}|${op.delta}`;
    case "setPrice":
      return `setPrice|${op.category}|${op.name ?? ""}`;
    /* 自动（排版给的）与手工的 setUtil 是两类，键必须区分 ——
       否则手工那条会被自动的当成"同键已存在"而互相覆盖 */
    case "setUtil":
      return `setUtil|${op.category}|${op.name ?? ""}|${op.desc ?? ""}`;
    default:
      return String(op.type ?? "");
  }
}
function transformLabel(t) {
  switch (t.type) {
    case "deleteSpec":
      return `\u5220\u300C${t.spec}\u300D`;
    case "multiplySpec":
      return `\u300C${t.spec}\u300D\xD7${t.factor}`;
    case "filterPart":
      return `\u53EA\u7B97\u300C${t.part}\u300D`;
    case "adjustSize":
    case "adjustSizeBySpec":
      return `\u5C3A\u5BF8 ${t.delta > 0 ? "+" : ""}${t.delta}${t.spec ? `\uFF08${t.spec}\uFF09` : ""}`;
    case "setPrice":
      return `\u4EF7 ${t.category}${t.name ? "/" + t.name : ""} = ${t.price}`;
    case "setUtil":
      return `\u5229\u7528\u7387 ${t.category}${t.name ? " / " + t.name : ""}${t.desc ? " / " + t.desc : ""} = ${Math.round((Number(t.util) || 0) * 100)}%`;
    default:
      return String(t.type ?? "");
  }
}

// src/app/editor/business/transform/transformLayoutUtil.ts
var MAX_PLAUSIBLE_UTIL = 10;
function isPlausibleUtil(u) {
  return Number.isFinite(u) && u > 0 && u < MAX_PLAUSIBLE_UTIL;
}
function layoutSuggestionsOf(sources) {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const s of sources) {
    if (s.sourceKind !== "layoutUtil") continue;
    const p = s.payload;
    const category = String(p?.category ?? "").trim();
    const name = String(p?.name ?? "").trim();
    const desc = String(p?.desc ?? "").trim();
    const util = Number(p?.util);
    if (!category || !isPlausibleUtil(util)) continue;
    const k = s.identity || `${category}\0${name}\0${desc}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const usage = Number(p?.usage);
    out.push({
      category,
      name,
      desc,
      util,
      usage: Number.isFinite(usage) && usage > 0 ? usage : 0,
      formula: String(p?.usageFormula ?? "").trim()
    });
  }
  return out;
}
function usageText(value) {
  if (!Number.isFinite(value) || value <= 0) return "";
  const rounded = Math.round(value * 100) / 100;
  const shown = rounded === 0 ? 0.01 : rounded;
  return String(Number(shown.toFixed(2)));
}
function suggestionToOp(s) {
  return {
    type: "setUtil",
    category: s.category,
    ...s.name ? { name: s.name } : {},
    ...s.desc ? { desc: s.desc } : {},
    util: s.util
  };
}

// src/app/editor/business/nodes/transformNode.tsx
var import_jsx_runtime3 = __toESM(require_jsx_runtime(), 1);
function TransformNode({ node }) {
  const doc = useBodyDoc();
  const conns = (0, import_react4.useMemo)(
    () => doc.connections().map((c, i) => ({
      id: `c-${i}`,
      from: c.from,
      to: c.to,
      fromPort: "",
      toPort: c.toPort ?? "",
      kind: c.kind === "ref" ? "ref" : "flow"
    })),
    [doc]
  );
  const upstream = (0, import_react4.useMemo)(() => {
    return sourcesAtPortOf(doc.allNodes(), conns, node.id, "rows").filter((s) => s.sourceKind === "rows").map((s) => {
      const payload = s.payload;
      return { rid: String(payload.rid ?? s.identity), c: (payload.c ?? []).slice() };
    });
  }, [doc, conns, node.id]);
  const suggestions = (0, import_react4.useMemo)(
    () => layoutSuggestionsOf(sourcesAtPortOf(doc.allNodes(), conns, node.id, "util")),
    [doc, conns, node.id]
  );
  const ops = (0, import_react4.useMemo)(() => transformOpsOf(node), [node]);
  const addOp = (0, import_react4.useCallback)(
    (op) => {
      doc.updateNode(node.id, (cur) => setTransformOps(cur, [...transformOpsOf(cur), op]));
    },
    [doc, node.id]
  );
  const removeOp = (0, import_react4.useCallback)(
    (index) => {
      doc.updateNode(node.id, (cur) => {
        const list = [...transformOpsOf(cur)];
        if (index < 0 || index >= list.length) return cur;
        list.splice(index, 1);
        return setTransformOps(cur, list);
      });
    },
    [doc, node.id]
  );
  const transformed = (0, import_react4.useMemo)(() => {
    if (!upstream.length) return null;
    return applyTransforms(table1Of(upstream), ops);
  }, [upstream, ops]);
  const review = (0, import_react4.useMemo)(() => {
    const id = doc.canvasIdentity;
    return applyReviewTransforms(
      { productSpec: id?.productSpec ?? "", productSize: id?.productSize ?? "" },
      ops
    );
  }, [doc.canvasIdentity, ops]);
  const srcCount = upstream.length;
  const outCount = transformed ? Math.max(0, transformed.length - 1) : 0;
  const hasOps = ops.length > 0;
  const utilCount = suggestions.length;
  const hasRows = srcCount > 0;
  const connected = hasRows || utilCount > 0;
  const status = !connected ? "\u672A\u63A5\u4E0A\u6E38" : !hasRows ? `\u5DF2\u63A5\u6392\u7248 \xB7 ${utilCount} \u6761\u5229\u7528\u7387\u5EFA\u8BAE` : hasOps ? `${srcCount} \u2192 ${outCount} \u884C` : `${srcCount} \u884C \xB7 \u672A\u53D8\u6362`;
  const statusTone = !connected ? "warn" : hasRows && hasOps ? "ok" : "muted";
  const chips = hasOps ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "mj-actions tf-actions", ...V, children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "tf-actions-title", ...V, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { ...V, children: "\u5DF2\u5E94\u7528\u64CD\u4F5C" }) }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "transform-chips", ...V, children: ops.map((t, i) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "transform-chip", title: "\u70B9 \xD7 \u64A4\u9500\u8FD9\u6761\u64CD\u4F5C", ...V, children: [
      transformLabel(t),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
        "button",
        {
          type: "button",
          className: "transform-chip-x",
          title: "\u5220\u9664\u8FD9\u6761\u64CD\u4F5C",
          onPointerDown: (e) => e.stopPropagation(),
          onClick: (e) => {
            e.stopPropagation();
            removeOp(i);
          },
          ...V,
          children: "\xD7"
        }
      )
    ] }, `${t.type}-${i}`)) })
  ] }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "tf-note", ...V, children: "\u8FD8\u6CA1\u6709\u53D8\u6362\u64CD\u4F5C\u3002" });
  const statusCls = statusTone === "ok" ? "tf-ok" : statusTone === "warn" ? "tf-warn" : "";
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "transform-card-body", ...V, children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("header", { className: "tf-head", title: "\u62D6\u52A8\u53D8\u6362\u5361\u7247", ...V, children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { "aria-hidden": "true", dangerouslySetInnerHTML: { __html: QUICK_MENU_ICONS.GROUP }, ...V }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { ...V, children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("b", { ...V, children: "\u53D8\u6362" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("small", { ...V, children: "\u5B50\u90E8\u4EF6 / \u89C4\u683C / \u5C3A\u5BF8 / \u5229\u7528\u7387" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("i", { className: statusCls, ...V, children: status })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "tf-stats", ...V, children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "tf-stat", ...V, children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("b", { ...V, children: srcCount }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("small", { ...V, children: "\u4E0A\u6E38\u884C" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "tf-stat", ...V, children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("b", { ...V, children: outCount }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("small", { ...V, children: "\u53D8\u6362\u540E" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "tf-stat", ...V, children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("b", { ...V, children: ops.length }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("small", { ...V, children: "\u64CD\u4F5C" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "tf-stat", ...V, children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("b", { ...V, children: utilCount }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("small", { ...V, children: utilCount ? "\u5229\u7528\u7387\u5EFA\u8BAE" : "\u65E0\u5229\u7528\u7387\u5EFA\u8BAE" })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "tf-note", ...V, children: [
      "\u89C4\u683C ",
      String(review?.productSpec || "\u2014"),
      " \xB7 \u5C3A\u5BF8 ",
      String(review?.productSize || "\u2014")
    ] }),
    connected ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
        TransformControls,
        {
          node,
          rows: upstream.map((r) => r.c),
          onAdd: addOp,
          editable: doc.editable(node.id)
        }
      ),
      suggestions.length ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "mj-actions tf-actions", ...V, children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "tf-actions-title", ...V, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { ...V, children: "\u4E0A\u6E38\u5EFA\u8BAE\uFF08\u70B9\u300C\u91C7\u7528\u300D\u624D\u751F\u6548\uFF09" }) }),
        suggestions.map((g) => {
          const op = suggestionToOp(g);
          const adopted = ops.some((t) => opKey(t) === opKey(op));
          return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "transform-row", ...V, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "transform-group", ...V, children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "transform-label", ...V, children: [
              g.category,
              g.name ? " / " + g.name : "",
              g.desc ? " / " + g.desc : ""
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
              "span",
              {
                className: "transform-delta",
                title: g.formula || (g.usage ? `\u6392\u7248\u7528\u91CF ${usageText(g.usage)}\uFF08\u6682\u65E0\u7B97\u5F0F\uFF09` : "\u8FD9\u6761\u5EFA\u8BAE\u6CA1\u5E26\u6392\u7248\u7528\u91CF"),
                ...V,
                children: [
                  g.usage ? `${usageText(g.usage)} \xB7 ` : "",
                  Math.round(g.util * 100),
                  "%"
                ]
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              "button",
              {
                type: "button",
                className: "transform-btn",
                disabled: !doc.editable(node.id) || adopted,
                title: adopted ? "\u8FD9\u6761\u5EFA\u8BAE\u5DF2\u7ECF\u662F\u64CD\u4F5C\u4E86\uFF08\u5728\u4E0B\u65B9\u80F6\u56CA\u91CC\u64A4\u9500\uFF09" : "\u91C7\u7528\u8FD9\u6761\u5EFA\u8BAE = \u52A0\u4E00\u6761\u6539\u5229\u7528\u7387\u64CD\u4F5C",
                onPointerDown: (e) => e.stopPropagation(),
                onClick: () => addOp(op),
                ...V,
                children: adopted ? "\u5DF2\u91C7\u7528" : "\u91C7\u7528"
              }
            )
          ] }) }, `${g.category}|${g.name}|${g.desc}`);
        })
      ] }) : null,
      chips,
      !hasRows ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "tf-note", ...V, children: [
        "\u5DF2\u6536\u5230 ",
        utilCount,
        " \u6761\u6392\u7248\u5229\u7528\u7387\u5EFA\u8BAE\uFF08\u89C1\u4E0A\u65B9\uFF0C\u70B9\u300C\u91C7\u7528\u300D\u624D\u751F\u6548\uFF09\u3002\u8FD8\u8981\u628A\u300C\u7528\u6599\u8868\u300D\u6216\u300C\u6838\u5BF9\u8868\u300D\u8FDE\u5230\u5DE6\u8FB9\u300C\u6570\u636E\u300D\u8F93\u5165\u53E3\uFF0C\u624D\u80FD\u6539\u8FD9\u4E9B\u884C\u3002"
      ] }) : null
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "tf-note", ...V, children: "\u628A\u300C\u7528\u6599\u8868\u300D\u6216\u300C\u6838\u5BF9\u8868\u300D\u8FDE\u5230\u5DE6\u8FB9\u300C\u6570\u636E\u300D\u8F93\u5165\u53E3\uFF08\u6539\u884C\u6570\u636E\uFF09\uFF0C\u628A\u300C\u6392\u7248\u300D\u8FDE\u5230\u300C\u5229\u7528\u7387\u300D\u8F93\u5165\u53E3\uFF08\u5E26\u6750\u6599\u5229\u7528\u7387\uFF09\u3002" })
  ] });
}

// src/app/editor/business/nodes/transformNodes.tsx
var TRANSFORM_BUSINESS_NODES = [
  {
    definition: {
      type: BUSINESS_NODE_TYPES.transform,
      kind: "panel",
      version: 1,
      stateVersion: 1,
      title: "\u53D8\u6362",
      category: "data",
      /*
       * 360 × 470 = 标的 Midjourney 卡的实际尺寸。
       *
       * 宽度 360 的证据（硬）：标的 CSS 有容器查询
       *   @container (max-width:340px){ .mj-engine-row{grid-template-columns:1fr} }
       *   360 - 2×14(内边距) = 332 ≤ 340 → 触发「平台/模型」上下堆叠（实测截图正是单列）。
       *   若用 430，内容宽 402 > 340 → 不会触发单列，与截图矛盾。
       *   （430 那个数出自 L51790 的专用创建函数 Jg，属另一条历史路径，不是设计基线。）
       *
       * 高度 470 的证据：visualHeight.ts L80-83（无 mjTaskId → 470，有 → 670）。
       * 控件一多靠卡片内部滚动，与标的同一种取舍。
       */
      defaultSize: { width: 360, height: 470 },
      inputs: [
        { id: "rows", title: "\u6570\u636E", type: "table" },
        /* 第二个输入：排版算出的材料利用率（可选；不接就用上游行里的原值）*/
        /* multiple: true —— 排版那边输出口就是 multiple（多类别利用率），
        声明不一致会导致线连不上（用户实测"有画布但变换里没出现"）*/
        { id: "util", title: "\u5229\u7528\u7387", type: "table", multiple: true }
      ],
      /** 输出与输入同构（12 列行）→ BOM 直接吃 */
      outputs: [{ id: "rows", title: "\u6570\u636E", type: "table" }]
    },
    menu: { label: "\u53D8\u6362", icon: QUICK_MENU_ICONS.GROUP },
    /* rows ← 用料表（要改的那张表）；util ← 排版（利用率）。
       BUSINESS_FLOW: sheet → transform、nesting → transform */
    ports: {
      inputs: {
        rows: { accepts: ["sheet"] },
        util: { accepts: ["nesting"] }
      }
    },
    body: TransformNode
  }
];

// src/app/editor/business/table/tableMetrics.ts
function colPercents(widths) {
  const total = widths.reduce((a, w) => a + w, 0);
  if (!total) return widths.map(() => "0%");
  return widths.map((w) => `${(w / total * 100).toFixed(4)}%`);
}

// scripts/assert-transform-node.ts
import { readFileSync as readFileSyncNode } from "node:fs";
var INDEX_SRC = readFileSyncNode("src/app/editor/business/nodes/index.tsx", "utf8");
var pass = 0;
var fail = 0;
var ok = (n, c, extra) => {
  if (c) pass += 1;
  else {
    fail += 1;
    console.log(`  \u2717 ${n}${extra !== void 0 ? "  " + JSON.stringify(extra) : ""}`);
  }
};
ok("A1 \u6709 transform \u7C7B\u578B", typeof BUSINESS_NODE_TYPES.transform === "string");
ok("A2 \u7C7B\u578B\u4EE5\u547D\u540D\u7A7A\u95F4\u5F00\u5934", BUSINESS_NODE_TYPES.transform.startsWith("infinite-canvas."));
var spec = TRANSFORM_BUSINESS_NODES[0];
ok("B1 \u53EA\u6709\u4E00\u6761\u58F0\u660E", TRANSFORM_BUSINESS_NODES.length === 1);
ok("B2 type \u7528\u5E38\u91CF", spec?.definition.type === BUSINESS_NODE_TYPES.transform);
ok("B3 kind=panel", spec?.definition.kind === "panel");
ok("B4 \u6709\u8F93\u5165 rows", spec?.definition.inputs?.[0]?.id === "rows");
ok("B5 \u6709\u8F93\u51FA rows\uFF08\u4E0E\u8F93\u5165\u540C\u6784\uFF09", spec?.definition.outputs?.[0]?.id === "rows");
ok(
  "B6 \u5C3A\u5BF8 360\xD7470\uFF08\u5BF9\u9F50\u6807\u7684 MJ \u5361\uFF1B\u5185\u5BB9\u8D85\u51FA\u7528\u5185\u90E8\u6EDA\u52A8\uFF09",
  spec?.definition.defaultSize?.width === 360 && spec?.definition.defaultSize?.height === 470,
  spec?.definition.defaultSize
);
ok("B7 \u6709\u6B63\u6587\u7EC4\u4EF6", typeof spec?.body === "function");
ok("B8 \u5DF2\u5E76\u5165\u603B\u6E05\u5355\uFF08\u6E90\u7801\u542B\u6CE8\u518C\uFF09", /TRANSFORM_BUSINESS_NODES/.test(INDEX_SRC) && /import \{ TRANSFORM_BUSINESS_NODES \}/.test(INDEX_SRC));
{
  const ND_SRC = readFileSyncNode("src/app/editor/business/nodes/transformNodes.tsx", "utf8");
  ok("B9 util \u8F93\u5165\u53E3 multiple=true\uFF08\u5BF9\u9F50\u6392\u7248\u8F93\u51FA\uFF09", /id: "util", title: "利用率", type: "table", multiple: true/.test(ND_SRC));
  ok(
    "B10 \u5361\u7247\u5C55\u793A\u6536\u5230\u7684\u6392\u7248\u5229\u7528\u7387\u5EFA\u8BAE\uFF08suggestions\uFF09",
    /suggestions/.test(readFileSyncNode("src/app/editor/business/nodes/transformNode.tsx", "utf8")) && /layoutSuggestionsOf/.test(readFileSyncNode("src/app/editor/business/nodes/transformNode.tsx", "utf8"))
  );
}
ok("C1 role \u6620\u5C04 = transform", BUSINESS_ROLE_OF_TYPE[BUSINESS_NODE_TYPES.transform] === "transform");
ok(
  "C2 \u7528\u6599\u8868\u4E0B\u6E38\u542B \u53D8\u6362 \u4E0E BOM",
  (BUSINESS_FLOW[BUSINESS_NODE_TYPES.sheet] ?? []).includes(BUSINESS_NODE_TYPES.transform) && (BUSINESS_FLOW[BUSINESS_NODE_TYPES.sheet] ?? []).includes("infinite-canvas.bom")
);
ok(
  "C3 \u53D8\u6362\u4E0B\u6E38\u53EA\u6709 BOM",
  JSON.stringify(BUSINESS_FLOW[BUSINESS_NODE_TYPES.transform]) === JSON.stringify(["infinite-canvas.bom"]),
  BUSINESS_FLOW[BUSINESS_NODE_TYPES.transform]
);
ok(
  "C4 \u53D8\u6362\u4E0D\u662F\u4EFB\u4F55\u8282\u70B9\u7684\u7956\u5148\u73AF\uFF08\u81EA\u8EAB\u4E0D\u5728\u81EA\u5DF1\u4E0B\u6E38\uFF09",
  !(BUSINESS_FLOW[BUSINESS_NODE_TYPES.transform] ?? []).includes(BUSINESS_NODE_TYPES.transform)
);
ok("D1 TRANSFORM_ROLE = transform", TRANSFORM_ROLE === "transform");
{
  const node = {
    id: "n1",
    params: { business: { role: "transform", transform: { ops: [{ type: "adjustSize", delta: -5 }], at: 1 } } }
  };
  ok("D2 \u80FD\u8BFB\u51FA\u64CD\u4F5C\u5217\u8868", transformOpsOf(node).length === 1);
  ok("D3 hasTransform", hasTransform(node) === true);
}
{
  const node = { id: "n2", params: {} };
  ok("D4 \u65E0\u4E1A\u52A1\u6570\u636E \u2192 \u7A7A\u6570\u7EC4\uFF08\u4E0D\u629B\u9519\uFF09", JSON.stringify(transformOpsOf(node)) === "[]");
  const written = setTransformOps(node, [{ type: "adjustSize", delta: 3 }]);
  ok("D5 \u5199\u5165\u5E26 role", written.params.business.role === "transform");
}
{
  const rows = [
    { rid: "r1", c: ["\u5939\u677F", "A", "\u5EA7\u67B6", "300", "2", "200", "1", "", "0.8", "10", "\u5DE6\u5355", "\u8F66\u5DE5"] }
  ];
  const t1 = table1Of(rows);
  const back = rowsFromTable1(t1, "t");
  ok("E1 \u5F80\u8FD4\u5217\u6570\u4E00\u81F4", back[0].c.length === REVIEW_HEADERS.length);
  ok("E2 \u5F80\u8FD4\u5185\u5BB9\u4E00\u81F4", JSON.stringify(back[0].c) === JSON.stringify(rows[0].c));
  ok("E3 rid \u4E0B\u6807\u6D3E\u751F", back[0].rid === "t-0");
  const back2 = rowsFromTable1(t1, "t");
  ok("E4 rid \u7A33\u5B9A\uFF08\u540C\u6837\u8F93\u5165\u540C rid\uFF09", back2[0].rid === back[0].rid);
}
ok("F1 \u5176\u5B83\u8282\u70B9\u4ECD\u6CE8\u518C\u5728\u603B\u6E05\u5355", ["BOM_BUSINESS_NODES", "LAYOUT_BUSINESS_NODES", "CONTOUR_BUSINESS_NODES", "TABLE_BUSINESS_NODES", "PANEL_BUSINESS_NODES", "IMAGE_BUSINESS_NODES"].every((k) => INDEX_SRC.includes(k)));
ok("F2 BOM \u8282\u70B9\u4ECD\u5728", INDEX_SRC.includes("BOM_BUSINESS_NODES"));
ok("F3 colPercents \u4ECD\u53EF\u7528", colPercents([1, 1]).join(",") === "50.0000%,50.0000%");
{
  const CSS = readFileSyncNode("src/styles/canvas-app.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const bodyOf = (sel) => {
    const want = sel.replace(/\s+/g, " ").trim();
    let i = 0;
    while (i < CSS.length) {
      const open = CSS.indexOf("{", i);
      if (open < 0) break;
      let depth = 0;
      let close = -1;
      for (let k = open; k < CSS.length; k += 1) {
        if (CSS[k] === "{") depth += 1;
        else if (CSS[k] === "}") {
          depth -= 1;
          if (depth === 0) {
            close = k;
            break;
          }
        }
      }
      if (close < 0) break;
      const got = CSS.slice(i, open).replace(/\s+/g, " ").trim();
      if (got === want) return CSS.slice(open + 1, close);
      i = close + 1;
    }
    return "";
  };
  const body = bodyOf(".transform-card-body[data-v-11564ed9]");
  ok("G1 \u5361\u9762\u5706\u89D2\u7528\u4EE4\u724C --r-lg", /border-radius:\s*var\(--r-lg\)/.test(body), body.slice(0, 120));
  ok("G2 \u5361\u9762\u5E95\u8272\u7528\u4EE4\u724C --canvas-unified-node-surface", /background:\s*var\(--canvas-unified-node-surface\)/.test(body));
  ok("G3 \u5361\u9762\u8FB9\u6846\u8D70 --line", /border:\s*1px solid var\(--line\)/.test(body));
  ok("G4 \u5361\u9762\u9634\u5F71\u8D70 --canvas-card-shadow", /box-shadow:\s*var\(--canvas-card-shadow\)/.test(body));
  ok("G5 \u5361\u9762\u6587\u5B57\u8D70 --ink", /(^|;)\s*color:\s*var\(--ink\)/.test(body));
  const mjOn = bodyOf(".mj-mode-tabs button.on[data-v-11564ed9]");
  ok(
    "G6 \u9875\u7B7E\u9009\u4E2D\u6001\u6807\u51C6 = \u6807\u7684 .mj-mode-tabs\uFF08param-active \u84DD\uFF09",
    /background:\s*var\(--canvas-param-active\)/.test(mjOn) && /color:\s*var\(--canvas-param-active-text\)/.test(mjOn),
    mjOn.slice(0, 120)
  );
  ok("G7 \u53D8\u6362\u5361\u4E0D\u53E6\u9020\u9875\u7B7E hover\uFF08\u6807\u7684\u8FD9\u5957\u6CA1\u6709 hover\uFF09", bodyOf(".tf-tabs button[data-v-11564ed9]:hover") === "");
  ok("G8 \u5C31\u7EEA\u6001\u8D70 --good", /color:\s*var\(--good\)/.test(bodyOf(".tf-head > i.tf-ok[data-v-11564ed9]")));
  ok("G9 \u8B66\u793A\u6001\u8D70 --warn", /color:\s*var\(--warn\)/.test(bodyOf(".tf-head > i.tf-warn[data-v-11564ed9]")));
  const literals = [];
  const re = /\.(transform-[a-z0-9-]+|tf-[a-z0-9-]+)[^{]*\{([^}]*)\}/g;
  for (const m of CSS.matchAll(re)) {
    for (const d of m[2].split(";")) {
      if (!/^(color|background|background-color|border-color|border|box-shadow|fill|stroke)\b/.test(d.trim())) continue;
      if (/[#][0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(d)) literals.push(`${m[1].slice(0, 40)}: ${d.trim().slice(0, 60)}`);
    }
  }
  ok("G10 \u53D8\u6362\u5361\u989C\u8272\u58F0\u660E\u65E0\u5B57\u9762\u8272\u503C", literals.length === 0, literals.slice(0, 6));
}
{
  const CSS = readFileSyncNode("src/styles/canvas-app.css", "utf8");
  const literals = (CSS.match(/#2698ff/gi) || []).length;
  ok("H1 \u5B57\u9762\u84DD\u53EA\u5269\u4EE4\u724C\u5B9A\u4E49\u90A3 1 \u5904", literals === 1, { literals });
  ok("H2 \u5B9A\u4E49\u5728 :root\uFF08\u5168\u5C40\u53EF\u89C1\uFF09", /:root\{[\s\S]{0,4000}?--review-selection:\s*#2698ff/.test(CSS));
  ok("H3 \u5C40\u90E8\u5B9A\u4E49\u5DF2\u5220\uFF08\u4E0D\u7559\u4E24\u5904 owner\uFF09", !/\.review-table-editor[^{}]*\{[^{}]*--review-selection:/.test(CSS));
  ok("H4 \u9009\u4E2D\u6001\u89C4\u5219\u5F15\u7528\u4EE4\u724C", /\.node\.kind-panel\.selected \.biz-panel[^}]*var\(--review-selection\)/.test(CSS));
  ok(
    "H5 \u53D8\u6362\u5361\u6709\u9009\u4E2D\u6001\u4E14\u8D70\u4EE4\u724C",
    /\.node\.selected \.transform-card-body[^}]*var\(--review-selection\)/.test(CSS)
  );
  ok("H6 \u65E0\u6B8B\u7559 #2698ffXX \u5E26 alpha \u5199\u6CD5", !/#2698ff[0-9a-fA-F]{2}\b/.test(CSS));
}
{
  const CSS = readFileSyncNode("src/styles/canvas-app.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const CTRL = readFileSyncNode("src/app/editor/business/transform/transformControls.tsx", "utf8");
  const NODE = readFileSyncNode("src/app/editor/business/nodes/transformNode.tsx", "utf8");
  const bodyOf = (sel) => {
    const want = sel.replace(/\s+/g, " ").trim();
    let i = 0;
    while (i < CSS.length) {
      const open = CSS.indexOf("{", i);
      if (open < 0) break;
      let d = 0;
      let close = -1;
      for (let k = open; k < CSS.length; k += 1) {
        if (CSS[k] === "{") d += 1;
        else if (CSS[k] === "}") {
          d -= 1;
          if (!d) {
            close = k;
            break;
          }
        }
      }
      if (close < 0) break;
      if (CSS.slice(i, open).replace(/\s+/g, " ").trim() === want) return CSS.slice(open + 1, close);
      i = close + 1;
    }
    return "";
  };
  ok("I1 \u9875\u7B7E\u590D\u7528\u6807\u7684 .mj-mode-tabs", /className="mj-mode-tabs tf-tabs"/.test(CTRL), CTRL.match(/className="[^"]*tf-tabs[^"]*"/)?.[0]);
  const tabsBody = bodyOf(".tf-tabs[data-v-11564ed9]");
  ok("I2 .tf-tabs \u53EA\u58F0\u660E\u5217\u6570\uFF08\u989C\u8272\u4EA4\u7ED9 mj-mode-tabs\uFF09", /grid-template-columns/.test(tabsBody) && !/background|color|border/.test(tabsBody), tabsBody);
  ok("I3 \u9875\u7B7E\u6309\u94AE/\u9009\u4E2D\u6001\u4E0D\u518D\u53E6\u5199\u4E00\u5957", bodyOf(".tf-tabs button[data-v-11564ed9]") === "" && bodyOf(".tf-tabs button.on[data-v-11564ed9]") === "");
  ok("I4 \u64CD\u4F5C\u533A\u590D\u7528\u6807\u7684 .mj-actions", /className="mj-actions tf-actions"/.test(NODE) && bodyOf(".tf-actions[data-v-11564ed9]") === "");
  const bordered = [];
  for (const sel of [".transform-btn", ".transform-select", ".transform-input", ".transform-chip", ".tf-stat[data-v-11564ed9]"]) {
    const b = bodyOf(sel);
    if (b && /border:\s*1px/.test(b)) bordered.push(sel);
  }
  ok("I5 \u53D8\u6362\u5361\u63A7\u4EF6\u65E0\u63CF\u8FB9\uFF08\u4E0E\u9879\u76EE\u4E00\u81F4\uFF09", bordered.length === 0, bordered);
  ok("I6 \u8BED\u4E49\u6309\u94AE\u4E0D\u518D\u751F\u9020 border-color \u6DF7\u5408", !/\.transform-btn\.(accent|danger|warn)\s*\{[^}]*border-color/.test(CSS));
  ok("I7 hover \u7528\u9879\u76EE\u4EE4\u724C --canvas-param-hover", /var\(--canvas-param-hover\)/.test(bodyOf(".transform-btn:hover:not(:disabled)")));
}
console.log(`
[\u53D8\u6362\u8282\u70B9\u9AA8\u67B6] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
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

react/cjs/react-jsx-runtime.production.js:
  (**
   * @license React
   * react-jsx-runtime.production.js
   *
   * Copyright (c) Meta Platforms, Inc. and affiliates.
   *
   * This source code is licensed under the MIT license found in the
   * LICENSE file in the root directory of this source tree.
   *)

react/cjs/react-jsx-runtime.development.js:
  (**
   * @license React
   * react-jsx-runtime.development.js
   *
   * Copyright (c) Meta Platforms, Inc. and affiliates.
   *
   * This source code is licensed under the MIT license found in the
   * LICENSE file in the root directory of this source tree.
   *)
*/
