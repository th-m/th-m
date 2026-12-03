import { execFile } from "node:child_process";
import { constants } from "node:fs";
import { lstat, open, realpath } from "node:fs/promises";
import { basename, isAbsolute, join, relative, sep } from "node:path";
import { promisify } from "node:util";
import ts from "typescript";
import { safeHandlerPath, safeProjectPath } from "../node-editors/runtime/settings.ts";
import { describeDurableWorkflow, durableOperation, durableOperationName, durableSdkNames } from "./durable-handler.ts";
import type { HandlerTraceReport, TraceLink, TraceStep } from "../node-editors/runtime/trace-data.ts";

const exec = promisify(execFile);
const maxSourceBytes = 128 * 1024;
const maxSteps = 120;

export type HandlerTraceOptions = {
  workspaceRoot: string;
  repoPath: string;
  projectId: string;
  mode: "live" | "draft";
  deployedRevision?: string | null;
  handlerPath?: string;
  handlerExport?: string;
  durable?: boolean;
  bindings?: Record<string, string>;
};

type HandlerFunction = ts.FunctionDeclaration | ts.FunctionExpression | ts.ArrowFunction | ts.MethodDeclaration;
type SymbolTarget = { value: ts.Expression | HandlerFunction | undefined; declaration: ts.Node };

const fixtureHandlers = {
  "10000000-0000-4000-8000-000000000005": {
    path: "samples/atlas-documents.ts",
    binding: { documents: "Document (sample Database binding)" },
    content: [
      'import { documents } from "./bindings";',
      '',
      'export async function handler(request: { publishedOnly: boolean }) {',
      '  const rows = await documents.select("Document");',
      '  const visible = request.publishedOnly ? rows.filter((row) => row.published) : rows;',
      '  return Response.json(visible.map((row) => ({ id: row.id, title: row.title })));',
      '}',
    ].join("\n"),
  },
  "20000000-0000-4000-8000-000000000005": {
    path: "samples/juniper-projects.ts",
    binding: { projects: "Projects (sample data binding)" },
    content: [
      'import { projects } from "./bindings";',
      '',
      'export async function handler(request: { archived: boolean }) {',
      '  const records = await projects.list();',
      '  if (request.archived) return Response.json(records.filter((row) => row.archived));',
      '  return Response.json(records.map((row) => ({ id: row.id, name: row.name })));',
      '}',
    ].join("\n"),
  },
};

async function readBoundFile(root: string, projectPath: string, handlerPath: string): Promise<string> {
  let cursor = root;
  for (const part of `${projectPath}/${handlerPath}`.split("/")) {
    cursor = join(cursor, part);
    if ((await lstat(cursor)).isSymbolicLink()) throw new Error("Symlink paths are unsupported.");
  }
  const candidate = await realpath(join(root, projectPath, handlerPath));
  const fromProject = relative(join(root, projectPath), candidate);
  if (!fromProject || fromProject === ".." || fromProject.startsWith(`..${sep}`) || isAbsolute(fromProject)) {
    throw new Error("Handler is outside the bound project.");
  }

  const file = await open(candidate, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = await file.stat();
    if (!info.isFile() || info.size > maxSourceBytes) throw new Error("Handler is not a supported file.");
    const buffer = Buffer.alloc(maxSourceBytes + 1);
    let length = 0;
    while (length < buffer.length) {
      const { bytesRead } = await file.read(buffer, length, buffer.length - length, length);
      if (bytesRead === 0) break;
      length += bytesRead;
    }
    if (length > maxSourceBytes) throw new Error("Handler exceeds the size limit.");
    return buffer.toString("utf8", 0, length);
  } finally {
    await file.close();
  }
}

async function readDeployedFile(root: string, revision: string, path: string): Promise<string> {
  if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(revision)) throw new Error("Invalid revision.");
  const git = (args: string[], limit = maxSourceBytes) => exec("git", ["-C", root, ...args], {
    maxBuffer: limit, timeout: 3_000, env: { PATH: process.env.PATH, GIT_NO_REPLACE_OBJECTS: "1", GIT_OPTIONAL_LOCKS: "0" },
  });
  const { stdout: tree } = await git(["ls-tree", revision, "--", path], 8192);
  const entry = /^(100644|100755) blob ([0-9a-f]+)\t([^\n]+)\n$/.exec(tree);
  if (!entry || entry[3] !== path) throw new Error("The revision has no regular handler file.");
  const { stdout: content } = await git(["cat-file", "blob", entry[2]]);
  return content;
}

function unavailable(revision: string | null, message: string): HandlerTraceReport {
  return { source: "unavailable", revision, message, steps: [], links: [] };
}

export async function loadHandlerTrace(options: HandlerTraceOptions): Promise<HandlerTraceReport> {
  const { workspaceRoot, repoPath, projectId, mode, handlerPath, handlerExport, durable, bindings } = options;
  const revision = mode === "live" ? options.deployedRevision ?? null : null;
  if (mode === "live" && !revision) return unavailable(null, "No deployed handler revision is recorded.");
  if (!safeProjectPath(repoPath)) return unavailable(revision, "The bound Nx project path is unavailable.");
  if (handlerPath && !safeHandlerPath(handlerPath)) {
    return unavailable(revision, "Choose a TypeScript handler path inside the bound Nx project.");
  }

  const root = await realpath(workspaceRoot).catch(() => undefined);
  const fixture = fixtureHandlers[projectId as keyof typeof fixtureHandlers];
  const project = root && await lstat(join(root, repoPath)).catch(() => undefined);
  if (mode === "draft" && !project && fixture && !handlerPath) {
    const resource = Object.keys(fixture.binding)[0];
    const source = durable ? [
      'import { withDurableExecution } from "@aws/durable-execution-sdk-js";',
      `import { ${resource} } from "./bindings";`,
      "",
      "export const handler = withDurableExecution(async (_event, context) => {",
      `  const records = await context.step("load-records", async () => ${resource}.list());`,
      '  await context.wait("wait-for-index", { seconds: 45 });',
      '  return await context.step("prepare-index", async () => records.map((record) => record.id));',
      "});",
    ].join("\n") : fixture.content;
    const path = durable ? fixture.path.replace(/\.ts$/, "-durable.ts") : fixture.path;
    return { source: "sample", revision: null, path, sourceText: source,
      ...traceHandler(source, path, "handler", fixture.binding, durable) };
  }
  if (!handlerPath) return unavailable(revision, "Set the handler path in the Compute settings to inspect its data flow.");
  if (!root) return unavailable(revision, "The bound local workspace is unavailable.");

  const path = `${repoPath}/${handlerPath}`;
  try {
    const content = revision ? await readDeployedFile(root, revision, path)
      : await readBoundFile(root, repoPath, handlerPath);
    return { source: revision ? "deployed" : "workspace", revision, path, sourceText: content,
      ...traceHandler(content, path, handlerExport?.trim() || "handler", bindings, durable) };
  } catch {
    return unavailable(revision, revision ? "The recorded deployed handler revision is unavailable locally."
      : "The handler file is unavailable in the bound Nx project.");
  }
}

function isFunction(node: ts.Node): node is HandlerFunction {
  return ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node);
}

function selectedHandler(source: ts.SourceFile, name: string, wrappers: Set<string>):
  { handler: HandlerFunction; wrapped: boolean } | undefined {
  const declarations = new Map<string, ts.Expression | HandlerFunction>();
  let alias: string | undefined;
  let defaultExpression: ts.Expression | undefined;
  for (const statement of source.statements) {
    if (ts.isFunctionDeclaration(statement)) {
      if (statement.name) declarations.set(statement.name.text, statement);
      if (name === "default" && statement.modifiers?.some(mod => mod.kind === ts.SyntaxKind.DefaultKeyword)) {
        return { handler: statement, wrapped: false };
      }
    } else if (ts.isVariableStatement(statement)) {
      for (const { name, initializer } of statement.declarationList.declarations) {
        if (ts.isIdentifier(name) && initializer) declarations.set(name.text, initializer);
      }
    } else if (name === "default" && ts.isExportAssignment(statement) && !statement.isExportEquals) {
      defaultExpression = statement.expression;
    } else if (ts.isExportDeclaration(statement) && !statement.moduleSpecifier
        && !statement.isTypeOnly && statement.exportClause && ts.isNamedExports(statement.exportClause)) {
      const match = statement.exportClause.elements.find(item => !item.isTypeOnly && item.name.text === name);
      if (match) alias = match.propertyName?.text ?? match.name.text;
    }
  }

  let current = defaultExpression ?? declarations.get(alias ?? name);
  const seen = new Set<string>();
  let wrapped = false;
  while (current) {
    if (isFunction(current)) return { handler: current, wrapped };
    if (ts.isCallExpression(current) && wrappers.has(qualifier(current.expression) ?? "")) {
      current = current.arguments[0];
      wrapped = true;
      continue;
    }
    if (ts.isParenthesizedExpression(current) || ts.isAsExpression(current) || ts.isSatisfiesExpression(current)) {
      current = current.expression;
      continue;
    }
    if (!ts.isIdentifier(current) || seen.has(current.text)) return;
    seen.add(current.text);
    current = declarations.get(current.text);
  }
}

function labelExpression(expression: ts.Node): string {
  return expression.getText().replace(/\s+/g, " ").slice(0, 96);
}

function qualifier(expression: ts.Expression): string | undefined {
  if (ts.isIdentifier(expression)) return expression.text;
  if (ts.isPropertyAccessExpression(expression)) {
    const owner = qualifier(expression.expression);
    return owner && `${owner}.${expression.name.text}`;
  }
}

function referenceBinding(expression: ts.Expression, bindings: Record<string, string>): string | undefined {
  const key = qualifier(expression);
  if (!key) return;
  const owner = key.includes(".") ? key.slice(0, key.lastIndexOf(".")) : key;
  if (Object.hasOwn(bindings, key)) return bindings[key];
  if (Object.hasOwn(bindings, owner)) return bindings[owner];
}

function visibleSymbol(node: ts.Node, name: string): SymbolTarget | undefined {
  for (let child = node, parent = node.parent; parent; child = parent, parent = parent.parent) {
    if (isFunction(parent)) {
      const parameter = parent.parameters.find(item => ts.isIdentifier(item.name) && item.name.text === name);
      if (parameter) return { value: parameter.initializer, declaration: parameter };
    }
    if (!ts.isBlock(parent) && !ts.isSourceFile(parent)) continue;
    let target: SymbolTarget | undefined;
    for (const statement of parent.statements) {
      if (ts.isFunctionDeclaration(statement) && statement.name?.text === name) {
        target = { value: statement, declaration: statement };
      }
      if (statement.pos >= child.pos || !ts.isVariableStatement(statement)) continue;
      for (const variable of statement.declarationList.declarations) {
        if (ts.isIdentifier(variable.name) && variable.name.text === name) {
          target = { value: variable.initializer, declaration: variable };
        }
      }
    }
    if (target) return target;
  }
}

const mutatingMethods = new Set(["add", "clear", "copyWithin", "delete", "fill", "pop", "push", "reverse", "set", "shift",
  "sort", "splice", "unshift"]);
const staticMutators = new Set(["Object.assign", "Object.defineProperty", "Object.defineProperties",
  "Object.setPrototypeOf", "Reflect.set", "Reflect.deleteProperty", "Reflect.defineProperty"]);

function receiverNames(target: ts.Expression): string[] {
  if (ts.isIdentifier(target)) return [target.text];
  if (ts.isPropertyAccessExpression(target) || ts.isElementAccessExpression(target) || ts.isParenthesizedExpression(target)
    || ts.isNonNullExpression(target)) return receiverNames(target.expression);
  if (ts.isArrayLiteralExpression(target)) return target.elements.flatMap(receiverNames);
  if (ts.isSpreadElement(target)) return receiverNames(target.expression);
  if (ts.isObjectLiteralExpression(target)) return target.properties.flatMap((item) => {
    if (ts.isShorthandPropertyAssignment(item)) return [item.name.text];
    if (ts.isPropertyAssignment(item)) return receiverNames(item.initializer);
    if (ts.isSpreadAssignment(item)) return receiverNames(item.expression);
    return [];
  });
  return [];
}

function writesIn(source: ts.SourceFile): Map<string, ts.Node[]> {
  const writes = new Map<string, ts.Node[]>();
  const visit = (node: ts.Node) => {
    let targets: string[] = [];
    if (ts.isBinaryExpression(node) && node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment
        && node.operatorToken.kind <= ts.SyntaxKind.LastAssignment) {
      targets = receiverNames(node.left);
    } else if ((ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node))
        && (node.operator === ts.SyntaxKind.PlusPlusToken || node.operator === ts.SyntaxKind.MinusMinusToken)) {
      targets = receiverNames(node.operand);
    } else if (ts.isDeleteExpression(node)) {
      targets = receiverNames(node.expression);
    } else if (ts.isCallExpression(node)) {
      const callee = qualifier(node.expression);
      if (callee && staticMutators.has(callee) && node.arguments[0]) targets = receiverNames(node.arguments[0]);
      else if (ts.isPropertyAccessExpression(node.expression) && mutatingMethods.has(node.expression.name.text)) {
        targets = receiverNames(node.expression.expression);
      }
    }
    for (const target of targets) {
      const existing = writes.get(target);
      if (existing) existing.push(node);
      else writes.set(target, [node]);
    }
    node.forEachChild(visit);
  };
  source.forEachChild(visit);
  return writes;
}

function enclosingFunction(node: ts.Node): HandlerFunction | undefined {
  for (let current = node.parent; current; current = current.parent) if (isFunction(current)) return current;
}

function returnValues(functionNode: HandlerFunction): ts.ReturnStatement[] {
  const returns: ts.ReturnStatement[] = [];
  const walk = (node: ts.Node) => {
    if (ts.isReturnStatement(node)) returns.push(node);
    if (!ts.isFunctionLike(node)) node.forEachChild(walk);
  };
  functionNode.body?.forEachChild(walk);
  return returns;
}

function alwaysExits(node: ts.Statement): boolean {
  if (ts.isReturnStatement(node) || ts.isThrowStatement(node)) return true;
  if (ts.isBlock(node)) return node.statements.some(alwaysExits);
  return ts.isIfStatement(node) && Boolean(node.elseStatement)
    && alwaysExits(node.thenStatement) && alwaysExits(node.elseStatement!);
}

function returnGuards(statement: ts.ReturnStatement, body: ts.Block): { condition: ts.Expression; branch: string }[] | undefined {
  const guards: { condition: ts.Expression; branch: string }[] = [];
  for (let node: ts.Node = statement; node !== body && node.parent; node = node.parent) {
    const parent = node.parent;
    if (ts.isIfStatement(parent)) {
      guards.unshift({ condition: parent.expression, branch: node === parent.thenStatement ? "True" : "False" });
    }
    if (!ts.isBlock(parent)) continue;
    const previous: typeof guards = [];
    for (const sibling of parent.statements) {
      if (sibling === node) break;
      if (alwaysExits(sibling)) return;
      if (!ts.isIfStatement(sibling)) continue;
      if (alwaysExits(sibling.thenStatement)) previous.push({ condition: sibling.expression, branch: "False" });
      if (sibling.elseStatement && alwaysExits(sibling.elseStatement)) previous.push({ condition: sibling.expression, branch: "True" });
    }
    guards.unshift(...previous);
  }
  return guards;
}

const operations: Partial<Record<string, string>> = {
  filter: "Filter records", map: "Transform records", flatMap: "Expand records", reduce: "Aggregate values",
  sort: "Sort records", slice: "Slice values", find: "Find a record", some: "Check any record",
  every: "Check all records", json: "Serialize response", stringify: "Serialize JSON",
  parse: "Parse JSON", all: "Combine async results", allSettled: "Collect async outcomes",
};

export function traceHandler(
  text: string, path: string, exportName = "handler", bindings: Record<string, string> = {}, expectsDurable = false,
): Pick<HandlerTraceReport, "message" | "steps" | "links" | "durableFlow"> {
  const source = ts.createSourceFile(basename(path), text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const { wrappers, contextTypes } = durableSdkNames(source);
  const selection = selectedHandler(source, exportName, wrappers);
  const handler = selection?.handler;
  if (!handler?.body) return { message: `Handler ${exportName} was not found in this TypeScript file.`, steps: [], links: [] };

  const typedContext = handler.parameters.find(parameter => parameter.type && ts.isTypeReferenceNode(parameter.type)
    && contextTypes.has(parameter.type.typeName.getText(source)));
  const context = typedContext ?? (selection?.wrapped ? handler.parameters[1] : undefined);

  const steps: TraceStep[] = [];
  const links: TraceLink[] = [];
  const activeFunctions = new Set<HandlerFunction>([handler]);
  const writes = writesIn(source);

  function mayHaveChanged(name: string, target: SymbolTarget, usage: ts.Node): boolean {
    const useFn = enclosingFunction(usage);
    return (writes.get(name) ?? []).some(write => {
      if (write === usage || visibleSymbol(write, name)?.declaration !== target.declaration) return false;
      // Module initialization and closure execution need not follow the handler body’s source order.
      return enclosingFunction(write) !== useFn || write.getStart(source) < usage.getStart(source);
    });
  }

  function isDurableContext(node: ts.Expression): boolean {
    return context !== undefined && ts.isIdentifier(node) && ts.isIdentifier(context.name) && node.text === context.name.text
      && visibleSymbol(node, node.text)?.declaration === context;
  }

  function append(kind: TraceStep["kind"], label: string, at: ts.Node, parent?: string,
    edgeLabel?: string, binding?: string): string {
    const pos = source.getLineAndCharacterOfPosition(at.getStart(source));
    const id = `step-${steps.length + 1}`;
    steps.push({ id, kind, label, location: { line: pos.line + 1, column: pos.character + 1 }, binding });
    if (parent) links.push({ from: parent, to: id, label: edgeLabel });
    return id;
  }

  function traceReturns(fn: HandlerFunction, parent: string, depth: number) {
    if (!fn.body) return;
    if (!ts.isBlock(fn.body)) {
      traceValue(fn.body, parent, depth);
      return;
    }
    for (const statement of returnValues(fn)) {
      if (!statement.expression || steps.length >= maxSteps) continue;
      const guards = returnGuards(statement, fn.body);
      if (!guards) continue;
      let previous = parent;
      for (const guard of guards) {
        if (steps.length >= maxSteps) break;
        previous = append("branch", labelExpression(guard.condition), guard.condition, previous, guard.branch);
      }
      traceValue(statement.expression, previous, depth);
    }
  }

  function traceValue(value: ts.Expression, parent: string, depth: number, edgeLabel?: string) {
    if (steps.length >= maxSteps) return;
    if (depth > 28) {
      append("unresolved", "Trace depth limit reached", value, parent, edgeLabel);
      return;
    }
    const next = (child: ts.Expression, owner = parent, label = edgeLabel) => traceValue(child, owner, depth + 1, label);

    if (ts.isAwaitExpression(value) || ts.isParenthesizedExpression(value) || ts.isAsExpression(value)
      || ts.isSatisfiesExpression(value) || ts.isNonNullExpression(value)) {
      next(value.expression);
      return;
    }
    if (ts.isConditionalExpression(value)) {
      const branch = append("branch", labelExpression(value.condition), value.condition, parent, edgeLabel);
      next(value.whenTrue, branch, "True");
      next(value.whenFalse, branch, "False");
      return;
    }
    if (ts.isCallExpression(value) || ts.isNewExpression(value)) {
      const callee = value.expression;
      const argumentsList = value.arguments ?? [];
      const receiver = qualifier(callee)?.split(".")[0];
      const receiverTarget = receiver && visibleSymbol(value, receiver);
      if (receiver && receiverTarget && mayHaveChanged(receiver, receiverTarget, value)) {
        append("unresolved", `Reassigned or mutated callable ${receiver}`, value, parent, edgeLabel);
        return;
      }
      if (ts.isCallExpression(value)) {
        const durable = durableOperation(callee, isDurableContext);
        if (durable) {
          const name = durableOperationName(value);
          const title = name ? `Durable ${durable} · ${name}` : `Durable ${durable}`;
          const operation = append(durable === "step" || durable === "wait" ? "operation" : "unresolved", title, value, parent, edgeLabel);
          if (durable === "step") {
            const argument = argumentsList[name ? 1 : 0];
            const callback = argument && ts.isIdentifier(argument) ? visibleSymbol(argument, argument.text)?.value : argument;
            if (callback && isFunction(callback)) traceReturns(callback, operation, depth + 1);
            else append("unresolved", "Step callback could not be resolved", value, operation);
          }
          return;
        }
      }
      const binding = referenceBinding(callee, bindings);
      if (binding) {
        append("source", binding, value, parent, edgeLabel, binding);
        return;
      }
      if (ts.isIdentifier(callee)) {
        const target = visibleSymbol(value, callee.text)?.value;
        if (target && isFunction(target) && target.body && !activeFunctions.has(target)) {
          const operation = append("operation", `Call ${callee.text}`, value, parent, edgeLabel);
          activeFunctions.add(target);
          traceReturns(target, operation, depth + 1);
          activeFunctions.delete(target);
          for (const argument of argumentsList) next(argument, operation, "Argument");
          return;
        }
      }
      const method = ts.isPropertyAccessExpression(callee) ? callee.name.text : undefined;
      const knownOperation = method && Object.hasOwn(operations, method) ? operations[method] : undefined;
      const name = qualifier(callee);
      if (knownOperation && ts.isPropertyAccessExpression(callee)) {
        const operation = append("operation", knownOperation, value, parent, edgeLabel);
        if (!["Response", "JSON", "Promise"].includes(callee.expression.getText())) {
          next(callee.expression, operation, "Input");
        }
        for (const argument of argumentsList) {
          if (!isFunction(argument)) next(argument, operation, "Argument");
          else if (argument.body && !ts.isBlock(argument.body)) next(argument.body, operation, "Callback");
          else traceReturns(argument, operation, depth + 1);
        }
      } else if (name === "Response") {
        const operation = append("operation", "Build response", value, parent, edgeLabel);
        if (argumentsList[0]) next(argumentsList[0], operation, "Body");
      } else {
        append("unresolved", `Unresolved call ${labelExpression(callee)}`, value, parent, edgeLabel);
      }
      return;
    }
    if (ts.isIdentifier(value)) {
      const target = visibleSymbol(value, value.text);
      if (target && mayHaveChanged(value.text, target, value)) {
        append("unresolved", `Reassigned or mutated value ${value.text}`, value, parent, edgeLabel);
        return;
      }
      if (target?.value && !isFunction(target.value)) {
        next(target.value);
        return;
      }
      const binding = Object.hasOwn(bindings, value.text) ? bindings[value.text] : undefined;
      if (binding) append("source", binding, value, parent, edgeLabel, binding);
      else if (target && ts.isParameter(target.declaration)) {
        const input = target.declaration.parent === handler ? "Handler input" : "Function input";
        append("source", `${input} ${value.text}`, value, parent, edgeLabel);
      }
      else if (!["undefined", "NaN", "Infinity"].includes(value.text)) {
        append("unresolved", `Unresolved value ${value.text}`, value, parent, edgeLabel);
      }
      return;
    }
    if (ts.isPropertyAccessExpression(value) || ts.isElementAccessExpression(value)) {
      next(value.expression);
      return;
    }
    if (ts.isObjectLiteralExpression(value)) {
      for (const property of value.properties) {
        if (ts.isPropertyAssignment(property)) next(property.initializer, parent, labelExpression(property.name));
        else if (ts.isShorthandPropertyAssignment(property)) next(property.name, parent, property.name.text);
        else if (ts.isSpreadAssignment(property)) next(property.expression, parent, "Spread");
      }
      return;
    }
    if (ts.isArrayLiteralExpression(value)) {
      for (const item of value.elements) next(item, parent, "Item");
      return;
    }
    if (ts.isBinaryExpression(value)) {
      const operation = append("operation", `Apply ${value.operatorToken.getText()}`, value, parent, edgeLabel);
      next(value.left, operation, "Left");
      next(value.right, operation, "Right");
      return;
    }
    if (!ts.isLiteralExpression(value) && ![ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword, ts.SyntaxKind.NullKeyword].includes(value.kind)) {
      append("unresolved", `Unsupported expression ${ts.SyntaxKind[value.kind]}`, value, parent, edgeLabel);
    }
  }

  const root = append("served", "Served value", handler);
  traceReturns(handler, root, 0);
  const durableFlow = context ? describeDurableWorkflow(source, handler.body, isDurableContext, !!selection?.wrapped) : expectsDurable
    ? { status: "unavailable" as const, steps: [], links: [], message: "No AWS DurableContext is visible in this handler." }
    : undefined;
  return { steps, links, durableFlow, message: steps.length >= maxSteps ? "The trace reached its display limit." : undefined };
}
