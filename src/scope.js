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

// The `var` declarations of a function or the program, through its blocks
// but not into nested functions.
function hoistedVars(node, scope) {
  for (const [key, v] of Object.entries(node)) {
    if (key === "type" || key === "start" || key === "end") continue;
    for (const c of Array.isArray(v) ? v : [v]) {
      if (!isNode(c) || isFunction(c) || c.type === "ClassBody") continue;
      if (c.type === "VariableDeclaration" && c.kind === "var") {
        for (const d of c.declarations) for (const n of patternNames(d.id)) scope.names.set(n, "var");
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
      for (const d of s.declarations) for (const n of patternNames(d.id)) scope.names.set(n, s.kind);
    } else if ((s.type === "FunctionDeclaration" || s.type === "ClassDeclaration") && s.id) {
      scope.names.set(s.id.name, s.type === "ClassDeclaration" ? "class" : "function");
    } else if (s.type === "ImportDeclaration") {
      for (const sp of s.specifiers) scope.names.set(sp.local.name, "import");
    }
  }
}

const newScope = (parent) => ({ names: new Map(), captured: new Set(), parent });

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
function declare(scope, name) {
  const kind = lookup(scope, name);
  if (kind !== null) return kind;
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
export function analyze(src, fnStarts = new Set()) {
  const ast = parse(src, {
    ecmaVersion: "latest", sourceType: "module", allowHashBang: true,
    allowAwaitOutsideFunction: true, locations: true,
  });
  const found = new Map();
  const switches = [];
  const commands = [];

  function visit(node, scope) {
    if (!isNode(node)) return;
    switch (node.type) {
      case "Program": {
        const s = newScope(scope);
        s.insertAt = "prelude";
        hoistedVars(node, s);
        lexicalDecls(node.body, s);
        for (const c of node.body) visit(c, s);
        return;
      }
      case "FunctionDeclaration":
      case "FunctionExpression":
      case "ArrowFunctionExpression": {
        if (node.type === "FunctionDeclaration" && fnStarts.has(node.start)) {
          commands.push({ name: node.id.name, line: node.loc.start.line, at: scope.insertAt ?? null });
        }
        const s = newScope(scope);
        if (node.body.type === "BlockStatement") s.insertAt = node.body.start + 1;
        if (node.type === "FunctionExpression" && node.id) s.names.set(node.id.name, "function");
        for (const p of node.params) for (const n of patternNames(p)) s.names.set(n, "param");
        for (const p of node.params) visit(p, s);
        if (node.body.type === "BlockStatement") {
          hoistedVars(node.body, s);
          lexicalDecls(node.body.body, s);
          for (const c of node.body.body) visit(c, s);
        } else {
          visit(node.body, s);
        }
        return;
      }
      case "BlockStatement":
      case "StaticBlock": {
        const s = newScope(scope);
        s.insertAt = src.indexOf("{", node.start) + 1;
        lexicalDecls(node.body, s);
        for (const c of node.body) visit(c, s);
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
        const s = newScope(scope);
        const init = node.type === "ForStatement" ? node.init : node.left;
        if (init && init.type === "VariableDeclaration" && init.kind !== "var") {
          for (const d of init.declarations) for (const n of patternNames(d.id)) s.names.set(n, init.kind);
        }
        for (const [key, v] of Object.entries(node)) if (key !== "type") visitAll(v, s);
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
          found.set(e.arguments[0].value, (name) => declare(scope, name));
          return;
        }
        break;
      }
    }
    for (const [key, v] of Object.entries(node)) {
      if (key === "type" || key === "start" || key === "end" || key === "loc") continue;
      visitAll(v, scope);
    }
  }
  function visitAll(v, scope) {
    if (Array.isArray(v)) for (const c of v) visit(c, scope);
    else visit(v, scope);
  }

  visit(ast, null);
  // After the command lines have been generated: the switches whose cases
  // declare names with `>$`, as [start, end, names] (positions in src).
  const hoisted = () => switches.filter((s) => s.hoist.size > 0).map((s) => [s.start, s.end, [...s.hoist]]);
  return { found, hoisted, commands };
}
