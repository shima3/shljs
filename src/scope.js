// Which names are declared where a command line stands, so that `>$ name`
// assigns to a visible variable or declares a new one (PLAN 3.6). The source
// given here has each command line replaced by `__shljs_cmd(N);`.

import { parse } from "acorn";

// The names a pattern binds: `a`, `{a, b: [c]}`, `...d`, `e = 1`.
function patternNames(p, out = []) {
  if (!p) return out;
  switch (p.type) {
    case "Identifier": out.push(p.name); break;
    case "ObjectPattern":
      for (const q of p.properties) patternNames(q.type === "RestElement" ? q.argument : q.value, out);
      break;
    case "ArrayPattern": for (const q of p.elements) patternNames(q, out); break;
    case "AssignmentPattern": patternNames(p.left, out); break;
    case "RestElement": patternNames(p.argument, out); break;
  }
  return out;
}

const isNode = (x) => x && typeof x === "object" && typeof x.type === "string";
const isFunction = (n) => n.type === "FunctionDeclaration" || n.type === "FunctionExpression" || n.type === "ArrowFunctionExpression";

// `name = function ...` or `name = (...) => ...` in a declaration: the
// function that the name holds (PLAN 5.5).
function declaredFunction(d, scope) {
  if (d.id.type === "Identifier" && d.init && (d.init.type === "FunctionExpression" || d.init.type === "ArrowFunctionExpression")) {
    scope.fns.set(d.id.name, d.init);
  }
}

// The name JavaScript gives an arrow function where it stands: that of the
// variable, the property, the field, the assigned name (also by ||=, &&=
// and ??=), the default value of a name, or "default" of export default
// (PLAN 5.32, S9's review of #89).
function arrowName(node) {
  const p = node.parent;
  const key = (k, computed) => (!computed && k.type === "Identifier" ? k.name : !computed && k.type === "Literal" ? String(k.value) : null);
  if (!p) return null;
  if (p.type === "VariableDeclarator" && p.init === node && p.id.type === "Identifier") return p.id.name;
  if (p.type === "Property" && p.value === node && p.kind === "init") return key(p.key, p.computed);
  if (p.type === "PropertyDefinition" && p.value === node) return key(p.key, p.computed);
  if (p.type === "AssignmentExpression" && p.right === node && ["=", "||=", "&&=", "??="].includes(p.operator) && p.left.type === "Identifier") return p.left.name;
  if (p.type === "AssignmentPattern" && p.right === node && p.left.type === "Identifier") return p.left.name;
  if (p.type === "ExportDefaultDeclaration" && p.declaration === node) return "default";
  return null;
}

// The `var` declarations of a function or the program, through its blocks
// but not into nested functions.
function hoistedVars(node, scope) {
  for (const [key, v] of Object.entries(node)) {
    if (key === "type" || key === "start" || key === "end" || key === "parent") continue;
    for (const c of Array.isArray(v) ? v : [v]) {
      if (!isNode(c) || isFunction(c) || c.type === "ClassBody") continue;
      if (c.type === "VariableDeclaration" && c.kind === "var") {
        for (const d of c.declarations) {
          for (const n of patternNames(d.id)) scope.names.set(n, "var");
          declaredFunction(d, scope);
        }
      }
      hoistedVars(c, scope);
    }
  }
}

// The declarations directly in a list of statements: let, const, class and
// function (a function in a block is block scoped in a module).
function lexicalDecls(body, scope) {
  for (let s of body) {
    if (s.type === "ExportNamedDeclaration" || s.type === "ExportDefaultDeclaration") s = s.declaration ?? s;
    if (!s) continue;
    if (s.type === "VariableDeclaration" && s.kind !== "var") {
      for (const d of s.declarations) {
        for (const n of patternNames(d.id)) scope.names.set(n, s.kind);
        declaredFunction(d, scope);
      }
    } else if ((s.type === "FunctionDeclaration" || s.type === "ClassDeclaration") && s.id) {
      scope.names.set(s.id.name, s.type === "ClassDeclaration" ? "class" : "function");
      if (s.type === "FunctionDeclaration") scope.fns.set(s.id.name, s);
    } else if (s.type === "ImportDeclaration") {
      for (const sp of s.specifiers) {
        scope.names.set(sp.local.name, "import");
        scope.imports.set(sp.local.name, s);
      }
    }
  }
}

const newScope = (parent) => ({ names: new Map(), fns: new Map(), imports: new Map(), captured: new Set(), parent });

// The function that name holds where scope is, if it is declared as one
// (function f, const f = () => ...); else null.
function resolveFn(scope, name) {
  for (let s = scope; s; s = s.parent) {
    if (s.names.has(name)) return s.fns.get(name) ?? null;
    if (s.captured.has(name)) return null;
  }
  return null;
}

// Sets node.parent through the tree.
function setParents(node) {
  for (const [key, v] of Object.entries(node)) {
    if (key === "parent" || key === "loc") continue;
    for (const c of Array.isArray(v) ? v : [v]) {
      if (isNode(c)) { c.parent = node; setParents(c); }
    }
  }
}

// Whether an identifier is used as a value: not a name that is declared, a
// property name, a label, an export, the callee of a call, the left side of
// an assignment or the operand of typeof.
function isValueUse(node) {
  const p = node.parent;
  if (!p) return false;
  switch (p.type) {
    case "CallExpression": case "NewExpression": return p.callee !== node;
    case "MemberExpression": return p.object === node || p.computed;
    case "Property": return p.value === node && (p.shorthand || p.key !== node || p.computed) && p.parent.type !== "ObjectPattern";
    case "MethodDefinition": case "PropertyDefinition": return p.computed && p.key === node;
    case "FunctionDeclaration": case "FunctionExpression": case "ArrowFunctionExpression":
    case "ClassDeclaration": case "ClassExpression":
      return p.body === node;
    case "VariableDeclarator": return p.init === node;
    case "AssignmentExpression": return p.right === node;
    case "AssignmentPattern": return p.right === node;
    case "UnaryExpression": return p.operator !== "typeof";
    case "LabeledStatement": case "BreakStatement": case "ContinueStatement":
    case "ExportSpecifier": case "ExportDefaultDeclaration":
    case "ImportSpecifier": case "ImportDefaultSpecifier": case "ImportNamespaceSpecifier":
    case "ArrayPattern": case "RestElement": case "CatchClause": case "MetaProperty":
      return false;
    default: return true;
  }
}

// What a function is, for making it async: "constructor", "get", "set",
// "method" or its node type.
function kindOf(node) {
  const p = node.parent;
  if (p && p.type === "MethodDefinition" && p.value === node) return p.kind;
  if (p && p.type === "Property" && p.value === node && (p.method || p.kind !== "init")) return p.kind === "init" ? "method" : p.kind;
  return node.type;
}

// How name is declared where scope is: by the source, or by an earlier
// `>$ name` (in `captured`, filled as the command lines are generated in
// order). Returns null if it is not declared.
function lookup(scope, name) {
  for (let s = scope; s; s = s.parent) {
    if (s.names.has(name)) return s.names.get(name);
    if (s.captured.has(name)) return "let";
  }
  return null;
}

// For `>$ name` at a command line in scope: how name is declared, or null,
// and then the line declares it with let. Called for the command lines in
// the order of the source, so that the first `>$ name` of a scope declares
// it and the later ones assign to it.
//
// In the scope of a switch, a `let` in one case is skipped when another case
// is entered, so the name is declared for the whole switch instead
// (`hoist`), and the case assigns to it: then declare returns "switch". (A
// `let` cannot stand just after the `{` of a switch, before its cases.)
// declared has the names that earlier inputs of the interactive mode
// declared at the top level, with their kinds: such a name is not declared
// again (PLAN 5.20).
function declare(scope, name, declared = null) {
  const kind = lookup(scope, name);
  if (kind !== null) return kind;
  if (declared?.has(name)) return declared.get(name);
  scope.captured.add(name);
  if (scope.hoist === undefined) return null;
  scope.hoist.add(name);
  return "switch";
}

// Parses `src` and returns {found, hoisted}: found has, for each command line
// N, a function that tells
// how `name` is declared there for a `>$ name`: null if it is not (the line
// then declares it), else "let", "const", "var", "function", "class",
// "import" or "param".
//
// fnStarts has the positions of the command functions (`async function`
// there); commands tells, for each, where its mark goes: {name, line, at},
// where at is "prelude" (the top level), the position just after the `{` of
// the block or function body that declares it, or null (a case of a switch).
// exprCommands has the command functions that are expressions (PLAN 5.23),
// as {start, end}.
//
// known has the names of the async functions that earlier inputs of the
// interactive mode declared at the top level (PLAN 5.6): a call of such a
// name that this source does not declare gets await. top tells, for each
// name declared at the top level, whether it is an async function.
const KNOWN = { type: "Known", async: true };

// importStarts has the positions of the `import command` declarations, and
// knownCommands maps the names that earlier inputs of the interactive mode
// declared at the top level to "command" (a command function) or
// "namespace" (of `import command * as`) (PLAN 5.20), or "variable" (a
// variable that holds a function$ expression, PLAN 5.23). named has, for each
// command line N, a function that tells whether a bare first word name
// calls a command function by its name: "function" (a command function),
// "import" (a name of `import command`), "known" (of an earlier input),
// { spaces } (no name is declared, and spaces has the names of the
// namespaces of `import command * as` to look the name up in when it runs)
// or null (an external command, also for the name of a command function in
// its own body), or { variable: true } (an external command too, but a
// variable there holds a function$ expression, PLAN 5.23). topCommands maps
// each name declared at the top level to "command", "namespace", "variable"
// or null.
export function analyze(src, fnStarts = new Set(), known = null, importStarts = new Set(), knownCommands = null, declared = null) {
  const ast = parse(src, {
    ecmaVersion: "latest", sourceType: "module", allowHashBang: true,
    allowAwaitOutsideFunction: true, locations: true,
  });
  setParents(ast);
  const found = new Map();
  const named = new Map();
  // The functions that the visit is in, outermost first.
  const around = [];
  const switches = [];
  const commands = [];
  const exprCommands = [];
  // For await (PLAN 3.11, 5.5): the function that the visit is in (null at
  // the top level), whether it is in parameters, and what it found.
  let cur = null;
  let inParams = false;
  const infos = new Map(); // function node -> info
  const calls = []; // {call, target, info, inParams}
  const passed = []; // {node, target, name}: a function given to a call
  const others = []; // static blocks and class fields
  // The `for (... of ...)` at the top level and in functions written async,
  // not command functions: they become `for await (... of
  // __shljs.each(...))` (PLAN 5.50).
  const eachForOfs = [];
  let program = null;
  infos.set(KNOWN, { node: KNOWN, kind: "known", cmdLine: null, forOfs: [] });

  function visit(node, scope) {
    if (!isNode(node)) return;
    switch (node.type) {
      case "Program": {
        const s = newScope(scope);
        program = s;
        s.insertAt = "prelude";
        hoistedVars(node, s);
        lexicalDecls(node.body, s);
        for (const c of node.body) visit(c, s);
        return;
      }
      case "FunctionDeclaration":
      case "FunctionExpression":
      case "ArrowFunctionExpression": {
        const command = fnStarts.has(node.start);
        if (command && node.type === "FunctionDeclaration") {
          commands.push({ name: node.id.name, line: node.loc.start.line, at: scope.insertAt ?? null });
        }
        // An expression (PLAN 5.23, 5.32): marked where it is; an arrow
        // gets the name JavaScript gives it (const up = $ (...) => ...).
        if (command && node.type !== "FunctionDeclaration") {
          exprCommands.push({ start: node.start, end: node.end, name: node.type === "ArrowFunctionExpression" ? arrowName(node) : null });
        }
        const info = { node, kind: kindOf(node), command, cmdLine: null, forOfs: [] };
        infos.set(node, info);
        const s = newScope(scope);
        if (node.body.type === "BlockStatement") s.insertAt = node.body.start + 1;
        if (node.type === "FunctionExpression" && node.id) {
          s.names.set(node.id.name, "function");
          s.fns.set(node.id.name, node);
        }
        for (const p of node.params) for (const n of patternNames(p)) s.names.set(n, "param");
        const [outer, outerParams] = [cur, inParams];
        cur = info;
        around.push(node);
        inParams = true;
        for (const p of node.params) visit(p, s);
        inParams = false;
        if (node.body.type === "BlockStatement") {
          hoistedVars(node.body, s);
          lexicalDecls(node.body.body, s);
          for (const c of node.body.body) visit(c, s);
        } else {
          visit(node.body, s);
        }
        around.pop();
        [cur, inParams] = [outer, outerParams];
        return;
      }
      case "BlockStatement":
      case "StaticBlock": {
        const s = newScope(scope);
        s.insertAt = src.indexOf("{", node.start) + 1;
        lexicalDecls(node.body, s);
        // A static block cannot await, nor be made async.
        const outer = cur;
        if (node.type === "StaticBlock") { cur = { node, kind: "static block", cmdLine: null, forOfs: [] }; others.push(cur); }
        for (const c of node.body) visit(c, s);
        cur = outer;
        return;
      }
      case "PropertyDefinition": {
        // Nor can the value of a class field.
        if (node.computed) visit(node.key, scope);
        const outer = cur;
        cur = { node, kind: "class field", cmdLine: null, forOfs: [] };
        others.push(cur);
        visit(node.value, scope);
        cur = outer;
        return;
      }
      case "CallExpression": {
        if (node.callee.type === "Identifier" && !node.optional) {
          let target = resolveFn(scope, node.callee.name);
          if (!target && known && known.has(node.callee.name) && lookup(scope, node.callee.name) === null) target = KNOWN;
          calls.push({ call: node, target, info: cur, inParams });
        } else if (node.callee.type === "FunctionExpression" || node.callee.type === "ArrowFunctionExpression") {
          calls.push({ call: node, target: node.callee, info: cur, inParams });
        }
        for (const a of node.arguments) {
          if (a.type === "FunctionExpression" || a.type === "ArrowFunctionExpression") passed.push({ node: a, target: a, name: a.id?.name ?? null });
        }
        break;
      }
      case "Identifier": {
        // A name of a function used as a value, not called (PLAN 5.5).
        if (isValueUse(node)) passed.push({ node, target: resolveFn(scope, node.name), name: node.name });
        return;
      }
      case "SwitchStatement": {
        visit(node.discriminant, scope);
        const s = newScope(scope);
        // Where the switch is, for the names its cases declare with `>$`.
        s.start = node.start;
        s.end = node.end;
        s.hoist = new Set();
        switches.push(s);
        for (const k of node.cases) lexicalDecls(k.consequent, s);
        for (const k of node.cases) { visit(k.test, s); for (const c of k.consequent) visit(c, s); }
        return;
      }
      case "ForStatement":
      case "ForInStatement":
      case "ForOfStatement": {
        if (node.type === "ForOfStatement" && !node.await && cur && cur.command) cur.forOfs.push(node);
        else if (node.type === "ForOfStatement" && !node.await && (cur === null || (cur.node.async && infos.has(cur.node)))) eachForOfs.push(node);
        const s = newScope(scope);
        const init = node.type === "ForStatement" ? node.init : node.left;
        if (init && init.type === "VariableDeclaration" && init.kind !== "var") {
          for (const d of init.declarations) for (const n of patternNames(d.id)) s.names.set(n, init.kind);
        }
        for (const [key, v] of Object.entries(node)) if (key !== "type" && key !== "parent" && key !== "loc") visitAll(v, s);
        return;
      }
      case "CatchClause": {
        const s = newScope(scope);
        for (const n of patternNames(node.param)) s.names.set(n, "let");
        visit(node.body, s);
        return;
      }
      case "ClassExpression":
      case "ClassDeclaration": {
        const s = newScope(scope);
        if (node.id) s.names.set(node.id.name, "class");
        visit(node.superClass, scope);
        visit(node.body, s);
        return;
      }
      case "ExpressionStatement": {
        const e = node.expression;
        if (e.type === "CallExpression" && e.callee.type === "Identifier" && e.callee.name === "__shljs_cmd") {
          found.set(e.arguments[0].value, (name) => declare(scope, name, declared));
          const inside = new Set(around);
          named.set(e.arguments[0].value, (name) => commandName(scope, name, inside));
          // `__shljs_cmd(N, 0)`: a line that ends in `&`, which gets no await.
          // `__shljs_cmd(N, 1, f)`: `$ bashroom cmd |$ f` (PLAN 5.45), waited
          // for, and f is JavaScript.
          if (cur && cur.cmdLine === null && e.arguments.length !== 2) cur.cmdLine = node.loc.start.line;
          if (e.arguments.length === 3) visit(e.arguments[2], scope);
          return;
        }
        break;
      }
    }
    for (const [key, v] of Object.entries(node)) {
      if (key === "type" || key === "start" || key === "end" || key === "loc" || key === "parent") continue;
      visitAll(v, scope);
    }
  }
  function visitAll(v, scope) {
    if (Array.isArray(v)) for (const c of v) visit(c, scope);
    else visit(v, scope);
  }

  // How a bare first word name is a command function where scope is (see
  // named above); inside has the functions that the command line is in.
  function commandName(scope, name, inside) {
    for (let s = scope; s; s = s.parent) {
      if (s.names.has(name)) {
        const kind = s.names.get(name);
        if (kind === "function") {
          const fn = s.fns.get(name);
          return fn && fnStarts.has(fn.start) && !inside.has(fn) ? "function" : null;
        }
        if (kind === "import") return importKind(s, name) === "command" ? "import" : null;
        // A variable that holds a function$ expression (PLAN 5.23): an
        // external command still, with a warning (S9's review of #86).
        if (kind === "let" || kind === "const" || kind === "var") {
          const fn = s.fns.get(name);
          return fn && fn.type !== "FunctionDeclaration" && fnStarts.has(fn.start) ? { variable: true } : null;
        }
        return null;
      }
      if (s.captured.has(name)) return null;
    }
    if (knownCommands?.get(name) === "command") return "known";
    if (knownCommands?.get(name) === "variable") return { variable: true };
    // default is the key of the default export, not a name there (M4's
    // review, shima3/shljs#44).
    const spaces = name === "default" ? [] : namespaces(scope);
    return spaces.length > 0 ? { spaces } : null;
  }

  // How name, imported in scope s, is of `import command`: "command",
  // "namespace" or null (another import).
  function importKind(s, name) {
    const decl = s.imports.get(name);
    if (!importStarts.has(decl.start)) return null;
    const sp = decl.specifiers.find((x) => x.local.name === name);
    return sp.type === "ImportNamespaceSpecifier" ? "namespace" : "command";
  }

  // The names of the namespaces of `import command * as` that are seen
  // where scope is, those of earlier inputs first.
  function namespaces(scope) {
    const sees = (name) => {
      for (let s = scope; s; s = s.parent) {
        if (s.names.has(name)) return s === program && s.names.get(name) === "import" && importKind(s, name) === "namespace" ? "here" : null;
        if (s.captured.has(name)) return null;
      }
      return knownCommands?.get(name) === "namespace" ? "known" : null;
    };
    const known = knownCommands ? [...knownCommands.keys()].filter((n) => sees(n) === "known") : [];
    return [...known, ...[...program.imports.keys()].filter((n) => sees(n) === "here")];
  }

  visit(ast, null);
  // After the command lines have been generated: the switches whose cases
  // declare names with `>$`, as [start, end, names] (positions in src).
  const hoisted = () => switches.filter((s) => s.hoist.size > 0).map((s) => [s.start, s.end, [...s.hoist]]);
  const result = makeAsync(src, infos, others, calls, passed);
  // Before the inserts of makeAsync at the same place, which come first in
  // join: `__shljs.each(await f())`, and its `)` after theirs.
  for (const f of eachForOfs) {
    result.inserts.unshift([f.start + 3, " await"], [f.right.start, "__shljs.each("]);
    result.inserts.push([f.right.end, ")"]);
  }
  const top = new Map();
  for (const name of [...program.names.keys(), ...program.captured]) {
    const fn = program.fns.get(name);
    top.set(name, Boolean(fn && (fn.async || result.made.has(infos.get(fn)))));
  }
  // How each name of the top level is declared (a `>$ name`: let). Called
  // after the command lines have been generated, which declare their names.
  const topKinds = () => new Map([...program.names, ...[...program.captured].map((n) => [n, "let"])]);
  // For the rc file (PLAN 5.20): the import declarations at the top level,
  // and the import() calls whose argument is a string literal.
  const imports = ast.body.filter((s) => s.type === "ImportDeclaration");
  const dynImports = [];
  (function walk(node) {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!isNode(node)) return;
    if (node.type === "ImportExpression" && node.source.type === "Literal" && typeof node.source.value === "string") dynImports.push(node.source);
    for (const key of Object.keys(node)) if (key !== "parent") walk(node[key]);
  })(ast);
  const topCommands = new Map();
  for (const name of top.keys()) {
    const kind = program.names.get(name);
    const c = kind === undefined || kind === "import" ? null : commandName(program, name, new Set());
    const command = kind === undefined ? null
      : kind === "import" ? importKind(program, name)
        : typeof c === "string" ? "command" : c?.variable ? "variable" : null;
    topCommands.set(name, command);
  }
  return { found, named, hoisted, commands, exprCommands, top, topKinds, topCommands, imports, dynImports, ...result };
}

// Whether node is where an expression statement begins.
function startsStatement(node) {
  for (let n = node; n.parent; n = n.parent) {
    if (n.parent.start !== node.start) return false;
    if (n.parent.type === "ExpressionStatement") return true;
  }
  return false;
}

const canBeAsync = (info) => ["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression", "method"].includes(info.kind) && !info.node.generator;
const what = (info) => {
  if (info.node.generator) return "generator";
  return { get: "getter", set: "setter", constructor: "constructor" }[info.kind] ?? (canBeAsync(info) ? "function" : info.kind);
};

// Which functions become async and where `await` goes (PLAN 3.11, 5.5).
// Returns {inserts, warnings, errors}: inserts are [position, text] in src,
// warnings and errors [line, message].
function makeAsync(src, infos, others, calls, passed) {
  const inserts = [];
  const warnings = [];
  const errors = [];
  // A function with a command line is made async; so is one that calls an
  // async function of this file by its name where the call gets await,
  // until nothing changes. One where no await goes stays as it is (PLAN
  // 5.36): f().catch(...) does not make it async.
  const made = new Set();
  const isAsync = (info) => Boolean(info.node.async) || made.has(info);
  for (const info of [...infos.values(), ...others]) {
    if (info.cmdLine === null || info.node.async) continue;
    if (infos.has(info.node) && canBeAsync(info)) made.add(info);
    else errors.push([info.cmdLine, `a command line cannot be in a ${what(info)}, which cannot be async`]);
  }
  const calleeOf = (c) => (c.target ? infos.get(c.target) : undefined);
  // `f().then(...)`, `.catch` and `.finally`, and `f()()` use the promise
  // that f returns: no await. So does a function written async there and
  // called at once, whose value goes in a variable (PLAN 5.47):
  // `const p = (async () => { ... })();`.
  const usesPromise = (c) => {
    const p = c.call.parent;
    if (c.target === c.call.callee && c.call.callee.async) {
      if (p.type === "VariableDeclarator" && p.init === c.call) return true;
      if (p.type === "AssignmentExpression" && p.operator === "=" && p.right === c.call) return true;
    }
    if (p.type === "MemberExpression" && p.object === c.call && !p.computed && ["then", "catch", "finally"].includes(p.property.name)) return true;
    return p.type === "CallExpression" && p.callee === c.call;
  };
  for (let changed = true; changed;) {
    changed = false;
    for (const c of calls) {
      const t = calleeOf(c);
      if (!t || !isAsync(t) || usesPromise(c) || c.inParams || !c.info || isAsync(c.info) || !infos.has(c.info.node) || !canBeAsync(c.info)) continue;
      made.add(c.info);
      changed = true;
    }
  }
  const nameOf = (c) => (c.call.callee.type === "Identifier" ? c.call.callee.name : "the function");
  for (const c of calls) {
    const t = calleeOf(c);
    if (!t || !isAsync(t)) continue;
    const p = c.call.parent;
    if (p.type === "AwaitExpression" || usesPromise(c)) continue;
    // `f().length` and `f()[0]` use the value that f gives.
    const member = p.type === "MemberExpression" && p.object === c.call;
    const line = c.call.loc.start.line;
    if (c.inParams) { warnings.push([line, `${nameOf(c)} is async, but a parameter cannot wait for it; it gives a promise`]); continue; }
    if (c.info && !isAsync(c.info)) {
      warnings.push([line, `${nameOf(c)} is async, but a ${what(c.info)} cannot wait for it; it gives a promise`]);
      continue;
    }
    // `await x ** 2` is a syntax error, and `await f().length` reads the
    // length of the promise: these need parentheses. A line that begins with
    // `(` would continue the line before it, so then `;` goes first.
    if (member || (p.type === "BinaryExpression" && p.operator === "**" && p.left === c.call)) {
      inserts.push([c.call.start, `${startsStatement(c.call) ? ";" : ""}(await `], [c.call.end, ")"]);
    } else {
      inserts.push([c.call.start, "await "]);
    }
  }
  for (const info of made) {
    const p = info.node.parent;
    let at = info.node.start;
    if ((p.type === "MethodDefinition" || p.type === "Property") && p.value === info.node) {
      at = p.computed ? src.lastIndexOf("[", p.key.start) : p.key.start;
    }
    inserts.push([at, "async "]);
  }
  // In a command function, `for (x of input)` reads a data stream.
  for (const info of infos.values()) {
    if (info.command) for (const f of info.forOfs) inserts.push([f.start + 3, " await"]);
  }
  // A function made async and given to another function: nobody waits for
  // it (forEach, setTimeout, ...).
  for (const u of passed) {
    const t = u.target ? infos.get(u.target) : undefined;
    if (!t || !made.has(t)) continue;
    const name = u.name ? `${u.name} ` : "this function ";
    const p = u.node.parent;
    if ((p.type === "CallExpression" || p.type === "NewExpression") && p.arguments.includes(u.node)) {
      warnings.push([u.node.loc.start.line, `${name}becomes async (it runs commands), and the function it is given to may not wait for it; use for ... of instead of forEach, or await what it returns`]);
    } else {
      warnings.push([u.node.loc.start.line, `${name}becomes async (it runs commands), and is used here as a value: where it is called by another name, write await`]);
    }
  }
  // A method (or a function kept in a property) made async: its calls
  // (obj.m()) get no await.
  for (const info of made) {
    const p = info.node.parent;
    let name = null;
    if ((p.type === "MethodDefinition" || p.type === "Property" || p.type === "PropertyDefinition") && p.value === info.node) {
      name = p.computed ? "this method" : `the method ${p.key.name ?? p.key.value}`;
    } else if (p.type === "AssignmentExpression" && p.right === info.node && p.left.type === "MemberExpression") {
      name = "this function";
    }
    if (name) warnings.push([info.node.loc.start.line, `${name} becomes async (it runs commands): calls of it as a method (obj.m()) get no await, so write await where it is called`]);
  }
  return { inserts, warnings, errors, made };
}
